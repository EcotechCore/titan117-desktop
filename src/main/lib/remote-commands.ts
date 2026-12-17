/**
 * Runs remote commands on this laptop (decisions §64.7), whoever sent them:
 * a paired browser or phone (remote.ts) or a linked chat (telegram.ts). One
 * list of commands for all of them (guardrails §9: the web and phone can do
 * everything a chat can), and every one goes through the engine's own local
 * API, so a remote task gets exactly the approvals a local one gets. Answers
 * are always marked remote: the permission layer refuses them for laptop-only
 * approvals.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { extname, join, basename, resolve, sep } from 'node:path'

import {
  safeFileName,
  type RemoteApproval,
  type RemoteChoices,
  type RemoteCommand,
  type RemoteLine,
  type RemoteStep,
  type RemoteTask
} from '../../shared/remote-protocol'
import { CLOUD_MODEL_PREFIX, LOCAL_MODEL_PREFIX } from '../../shared/protocol'

export type EngineCall = <T>(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  body?: unknown
) => Promise<T>

interface EngineTask {
  id: string
  title: string
  agent: string
  status: string
  note: string | null
  updatedAt: number
}

interface EngineTaskDetail {
  task: EngineTask
  messages: { message: { role: string; text?: string } }[]
  activity: { at: number; kind: string; summary: string }[]
}

export interface RemoteState {
  tasks: RemoteTask[]
  approvals: RemoteApproval[]
}

export type CommandResult =
  | { ok: true; taskId?: string; text?: string; choices?: RemoteChoices }
  | { ok: false; error: string }

/** Telegram allows 20 MB downloads (core.telegram.org/bots/faq); our own sealed files are smaller. */
export const CHANNEL_MAX_FILE_BYTES = 20 * 1024 * 1024

export class RemoteCommands {
  /** Which tasks were started remotely, and from where (shown on every device). */
  private readonly startedFrom = new Map<string, string>()

  constructor(
    private readonly deps: {
      engine: EngineCall
      /** The folder files sent from a phone or chat are saved in; one of the allowed folders. */
      inboxFolder(): string | null
      /** A quiet notification on the laptop (decisions §64.8). */
      notify(title: string, body: string): void
      /** Tell the other paired devices and channels a task started remotely. */
      alertOthers(text: string, except: string): void
    }
  ) {}

  sourceOf(taskId: string): string | null {
    return this.startedFrom.get(taskId) ?? null
  }

  /**
   * `secondFactor`: the sender's proof of a fresh second factor was checked
   * (remote.ts); the engine still accepts it only for a category switched on.
   */
  async run(
    command: RemoteCommand,
    source: string,
    checked: {
      secondFactor?: boolean
      /** Sent by a paired browser or phone, not a chat channel (decisions §89.6). */
      device?: boolean
    } = {}
  ): Promise<CommandResult> {
    try {
      switch (command.type) {
        case 'task.start': {
          // The laptop's default model (Models screen), as for a task typed on the laptop.
          // Where it was started decides whether it may use desktop apps (decisions §89.6):
          // from a paired browser or phone yes, from a chat never.
          const body: Record<string, unknown> = {
            text: command.text,
            startedFrom: checked.device ? 'device' : 'chat'
          }
          let ownModel: string | null = null
          if (command.agent) {
            const agent = (await this.agents()).find((a) => a.id === command.agent)
            if (!agent) return { ok: false, error: 'That agent is no longer on the laptop.' }
            body['agent'] = agent.name
            ownModel = agent.model
          }
          if (ownModel) body['model'] = ownModel
          else if (command.model) {
            // Only what the laptop itself offers, asked again now (decisions §70.3).
            if (!(await this.models()).some((m) => m.id === command.model))
              return { ok: false, error: 'That model isn’t available on the laptop now.' }
            body['model'] = command.model
          } else {
            const { defaultModel } = await this.deps.engine<{ defaultModel: string | null }>(
              'GET',
              '/v1/state'
            )
            // A simple request runs without AI, so it needs no model (decisions §73).
            if (defaultModel) body['model'] = defaultModel
            else {
              const { action } = await this.deps.engine<{ action: unknown }>(
                'POST',
                '/v1/actions',
                { text: command.text }
              )
              if (!action)
                return { ok: false, error: 'Choose a default model on the laptop first.' }
            }
          }
          const { task } = await this.deps.engine<{ task: EngineTask }>('POST', '/v1/tasks', body)
          this.startedFrom.set(task.id, source)
          const text = `Task started from ${source}: ${task.title}`
          this.deps.notify('Remote task started', text)
          this.deps.alertOthers(text, source)
          return { ok: true, taskId: task.id }
        }
        case 'task.reply': {
          const { task } = await this.deps.engine<{ task: EngineTask }>(
            'POST',
            `/v1/remote-messages/${encodeURIComponent(command.taskId)}`,
            { text: command.text }
          )
          const text = `Reply from ${source}: ${task.title}`
          this.deps.notify('Remote reply', text)
          this.deps.alertOthers(text, source)
          return { ok: true, taskId: task.id }
        }
        case 'choices.get':
          return { ok: true, choices: await this.choices() }
        case 'task.list':
        case 'task.get':
          return { ok: true }
        case 'approval.answer':
          await this.deps.engine(
            'POST',
            `/v1/remote-approvals/${encodeURIComponent(command.approvalId)}`,
            {
              answer: command.answer,
              ...(checked.secondFactor ? { secondFactor: true } : {})
            }
          )
          return { ok: true }
        case 'task.cancel':
          await this.deps.engine('POST', `/v1/tasks/${encodeURIComponent(command.taskId)}/cancel`)
          return { ok: true }
        case 'file.find':
        case 'file.get':
          // Only remote.ts answers these, for a paired device with a proof (decisions §75): never a chat.
          return { ok: false, error: 'Files can’t be fetched from here.' }
        case 'screen.list':
        case 'screen.capture':
        case 'app.picture':
          // Only remote.ts answers these, for a paired browser or phone (decisions §78.7): never a chat.
          return { ok: false, error: 'Pictures can be seen only on the web or phone Remote page.' }
        case 'file.add': {
          const bytes = Buffer.from(command.data, 'base64')
          const saved = await this.saveFile(command.name, bytes)
          return { ok: true, text: `Saved as ${saved}` }
        }
      }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'That didn’t work.' }
    }
  }

  /**
   * A file the user sent from their phone or chat, saved as their own file in
   * the inbox folder, never over another file and never outside the folder.
   */
  async saveFile(name: string, bytes: Uint8Array): Promise<string> {
    const folder = this.deps.inboxFolder()
    if (!folder) throw new Error('Choose an inbox folder for remote files on the laptop first.')
    const { folders } = await this.deps.engine<{ folders: string[] }>('GET', '/v1/state')
    const root = resolve(folder)
    if (!folders.some((f) => root === resolve(f) || root.startsWith(resolve(f) + sep)))
      throw new Error('The inbox folder is no longer one of the allowed folders.')
    if (bytes.length > CHANNEL_MAX_FILE_BYTES) throw new Error('That file is too large.')
    const clean = safeFileName(name) ?? 'file'
    const ext = extname(clean)
    const stem = basename(clean, ext)
    let target = join(root, clean)
    for (let i = 2; existsSync(target); i++) target = join(root, `${stem} (${i})${ext}`)
    if (!resolve(target).startsWith(root + sep)) throw new Error('Not a file name.')
    writeFileSync(target, bytes, { flag: 'wx' })
    return basename(target)
  }

  private async agents(): Promise<{ id: string; name: string; model: string | null }[]> {
    const { agents } = await this.deps.engine<{
      agents: { id: string; name: string; model: string | null }[]
    }>('GET', '/v1/agents')
    return agents
  }

  /** The models ready to use here: downloaded, on the user's own keys, and cloud ones when signed in for them. */
  private async models(): Promise<RemoteChoices['models']> {
    const m = await this.deps.engine<{
      local: { id: string; name: string; state: string }[]
      own: { id: string; name: string }[]
      cloud: { id: string; name: string }[]
      cloudKey: boolean
    }>('GET', '/v1/models')
    return [
      ...m.local
        .filter((l) => l.state === 'ready')
        .map((l) => ({ id: LOCAL_MODEL_PREFIX + l.id, name: l.name, source: 'local' as const })),
      ...m.own.map((o) => ({ id: o.id, name: o.name, source: 'own' as const })),
      ...(m.cloudKey ? m.cloud : []).map((c) => ({
        id: CLOUD_MODEL_PREFIX + c.id,
        name: c.name,
        source: 'cloud' as const
      }))
    ]
  }

  private async choices(): Promise<RemoteChoices> {
    const [agents, models, state] = await Promise.all([
      this.agents(),
      this.models(),
      this.deps.engine<{ defaultModel: string | null }>('GET', '/v1/state')
    ])
    return {
      agents: agents.map((a) => ({ id: a.id, name: a.name, ownModel: a.model !== null })),
      models,
      defaultModel: state.defaultModel
    }
  }

  /** Whether a task is a schedule's run (Automations, decisions §61), and the schedule's name. */
  async scheduleOf(taskId: string): Promise<string | null> {
    const { schedules } = await this.deps.engine<{
      schedules: { name: string; lastTaskId: string | null }[]
    }>('GET', '/v1/automations')
    return schedules.find((s) => s.lastTaskId === taskId)?.name ?? null
  }

  /** Ready posts whose time has come, with the pictures that fit (decisions §64.13). */
  async shareable(): Promise<
    {
      id: string
      platform: string
      text: string
      files: { name: string; type: string; data: string }[]
      left: string[]
    }[]
  > {
    const { posts } = await this.deps.engine<{
      posts: {
        id: string
        platform: string
        text: string
        files: { name: string; type: string; data: string }[]
        left: string[]
      }[]
    }>('GET', '/v1/remote-share')
    return posts
  }

  async state(): Promise<RemoteState> {
    const s = await this.deps.engine<{
      tasks: EngineTask[]
      approvals: RemoteApproval[]
    }>('GET', '/v1/remote')
    return {
      tasks: s.tasks.map((t) => this.toRemote(t)),
      approvals: s.approvals
    }
  }

  async task(taskId: string): Promise<{
    task: RemoteTask
    steps: RemoteStep[]
    result: string | null
    approvals: RemoteApproval[]
    talk: RemoteLine[]
  }> {
    const detail = await this.deps.engine<EngineTaskDetail>(
      'GET',
      `/v1/tasks/${encodeURIComponent(taskId)}`
    )
    const { approvals } = await this.state()
    return {
      task: this.toRemote(detail.task, lastAnswer(detail)),
      steps: detail.activity
        .slice(-30)
        .map((a) => ({ at: a.at, kind: a.kind, text: a.summary.slice(0, 300) })),
      result: lastAnswer(detail),
      approvals: approvals.filter((a) => a.taskId === taskId),
      talk: lastLines(detail)
    }
  }

  private toRemote(t: EngineTask, lastLine: string | null = null): RemoteTask {
    return {
      id: t.id,
      title: t.title.slice(0, 200),
      status: t.status,
      agent: t.agent ?? null,
      updatedAt: t.updatedAt,
      startedFrom: this.startedFrom.get(t.id) ?? null,
      lastLine:
        (lastLine ?? t.note ?? null)
          ?.split('\n')
          .find((l) => l.trim())
          ?.slice(0, 300) ?? null
    }
  }
}

/** What you and the agent last wrote, without tool calls and results. */
export function lastLines(detail: EngineTaskDetail): RemoteLine[] {
  const lines: RemoteLine[] = []
  for (const { message } of detail.messages) {
    const text = message.text?.trim()
    if (text && (message.role === 'user' || message.role === 'assistant'))
      lines.push({ from: message.role === 'user' ? 'you' : 'agent', text: text.slice(0, 4000) })
  }
  return lines.slice(-12)
}

/** The agent's last answer in a task, in text. */
export function lastAnswer(detail: EngineTaskDetail): string | null {
  for (let i = detail.messages.length - 1; i >= 0; i--) {
    const m = detail.messages[i]!.message
    if (m.role !== 'assistant') continue
    const text = typeof m.text === 'string' ? m.text : ''
    if (text.trim()) return text.trim().slice(0, 4000)
  }
  return null
}
