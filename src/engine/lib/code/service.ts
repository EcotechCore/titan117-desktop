/**
 * The code builder's link between a task and the coding engine (decisions
 * §53): which folder it may work in, how each model step is paid and
 * limited, and who decides on each of the engine's asks. The engine
 * (OpenCode) only sees the bridge and the answers.
 */
import { stat } from 'node:fs/promises'

import { createBudgetMeter, type Budget } from '../../budgets'
import { contextLimitOf } from '../../context-limit'
import {
  checkWritable,
  isInsideFolder,
  PermissionError,
  resolveAllowed,
  touchesLocalOnly,
  type FolderPolicy
} from '../folders'
import { OFFLINE_NOTE } from '../online'
import type { LimitService } from '../limits'
import type { Logger } from '../log'
import type { CallContext, PermissionLayer } from '../../permissions'
import type { Router } from '../../router'
import type { Store } from '../../store'
import { projectScope, type MemoryStore } from '../../memory'
import { projectRootOf } from '../git'
import type { ShellResult } from '../shell'
import { assessAsk, type EngineAsk } from './assess'
import { CODE_TOOLS, type CodeExtras } from './extras'
import { planFormat } from './format'
import { projectInstructions } from './instructions'
import { OWN_TOOLS, type OwnToolId, type OwnTools } from './own-tools'
import type { CodeAgent, CodeEvent, CodeResult, CodingEngine } from './opencode'
import type { Effort } from '../../../shared/protocol'

/** A coding job takes many small steps: more than a chat task, still capped. */
export const CODE_BUDGET: Budget = {
  maxSteps: 150,
  // Time waiting for approvals doesn't count; the model steps are what's limited.
  maxSeconds: 60 * 60,
  maxCostUsd: 3,
  maxRepeats: 4
}

export const CODE_LOCAL_ONLY_NOTE =
  'This project is in a folder kept for local models only, so a cloud model may not work on it. Choose a local model.'

export interface CodeJob {
  /** The project folder, inside the allowed folders. */
  folder: string
  request: string
  mode: CodeAgent
  /** A review (13.10): every file change is refused, whatever is approved. */
  readOnly?: boolean
  /** The user's own coding tool to use instead of our engine (13.14). */
  tool?: OwnToolId
  /** A model for this job instead of the task's (the app builder's roles, 6.10). */
  model?: string
}

export interface CodeService {
  run(
    ctx: CallContext,
    job: CodeJob,
    onEvent?: (event: CodeEvent) => void
  ): Promise<CodeResult & { costUsd: number; steps: number }>
  /** The task ended: stop its engine. */
  release(taskId: string): Promise<void>
}

export function createCodeService(deps: {
  engine: CodingEngine
  router: Router
  store: Store
  permissions: PermissionLayer
  folders(): FolderPolicy
  online?(): boolean
  /** Cost limits the user set (decisions §72). */
  limits?: LimitService
  log: Logger
  /** Project memory (13.8). */
  memory?: MemoryStore
  /** The user's own coding tools (13.14). */
  ownTools?: OwnTools
  budget?: Budget
  /**
   * Run one command line in a folder, for the formatter after a job (decisions §109.4).
   * Called only after the command was decided on like any other. Without it, nothing is formatted.
   */
  runCommand?(ctx: CallContext, command: string, cwd: string): Promise<ShellResult>
  /** Our tools inside a coding job (decisions §109, batch 2). Without it, the job has none. */
  extras?: CodeExtras
}): CodeService {
  const { store, permissions } = deps
  /** What the formatter rewrote after a task's last job: told to the coding session with its next request. */
  const formattedSince = new Map<string, string>()

  /** The folder itself when a command may run and write there, else null. */
  async function usable(folder: string): Promise<string | null> {
    try {
      return await checkWritable(deps.folders(), folder)
    } catch {
      return null
    }
  }

  /** The real folder, checked like a write: allowed, not the app's, not credentials, not read-only. */
  async function projectFolder(folder: string): Promise<string> {
    const real = await checkWritable(deps.folders(), folder)
    const info = await stat(real).catch(() => null)
    if (!info?.isDirectory()) throw new PermissionError(`"${folder}" is not a folder.`)
    return real
  }

  return {
    async run(ctx, job, onEvent) {
      const repo = await projectFolder(job.folder)
      const policy = deps.folders()
      const localOnlyRepo = touchesLocalOnly(policy, repo)
      const meter = createBudgetMeter(
        deps.limits?.budget(deps.budget ?? CODE_BUDGET, 'task') ?? deps.budget ?? CODE_BUDGET
      )
      // Project memory (13.8): the conventions and decisions the user keeps for this repository.
      const root = await projectRootOf(repo)
      const notes = deps.memory?.list({ scopes: [projectScope(root)], limit: 50 }) ?? []
      const memoryText = notes.length
        ? [
            'Project memory: conventions and decisions the user keeps for this project. Follow them.',
            ...notes.map((m) => `- ${m.text}`)
          ].join('\n')
        : undefined
      if (memoryText) permissions.sawPrivate(ctx.taskId, memoryText, 'memory', true)
      // The project's own AGENTS.md and CLAUDE.md (decisions §109.3), for our engine: the user's
      // own coding tools read these files themselves.
      const own = await projectInstructions(policy, [...new Set([root, repo])])
      if (own) permissions.sawPrivate(ctx.taskId, own.text, 'the project’s instructions', true)
      // Our tools inside the job (decisions §109, batch 2): the ones this task's agent may use.
      const offered = deps.extras?.offered(ctx.taskId) ?? []
      const system =
        [memoryText, own?.text, deps.extras?.system(ctx.taskId, offered)]
          .filter(Boolean)
          .join('\n\n') || undefined
      let seenToolMessages = 0

      // Every ask, from our engine or the user's own tool, is decided by the same rules.
      const decide = async (
        ask: EngineAsk,
        folder = repo
      ): Promise<{ allowed: boolean; why?: string }> => {
        const assessed = await assessAsk(ask, folder, deps.folders())
        if (job.readOnly && ask.permission === 'edit')
          assessed.assessment = {
            ...assessed.assessment,
            refuse: 'this is a review: it changes nothing.'
          }
        // The user's own tool asking: its name on the card and in the activity log.
        const asker = job.tool ? OWN_TOOLS.find((t) => t.id === job.tool)?.name : undefined
        return permissions.decide(ctx, {
          callId: ask.tool?.callID ?? ask.id,
          tool: assessed.tool,
          input: assessed.input,
          folder,
          assessment: asker
            ? { ...assessed.assessment, summary: `${asker}: ${assessed.assessment.summary}` }
            : assessed.assessment
        })
      }

      // The user's own coding tool (13.14), on their own plan; our engine is the fallback.
      let note: string | undefined
      if (job.tool && deps.ownTools && (localOnlyRepo || permissions.isLocalOnly(ctx.taskId)))
        // The user's own tool sends what it reads to its maker's cloud (7.7).
        note =
          'That coding tool uses a cloud model, and this folder or task is for local models only. Titan117’s own coding engine did the job instead.'
      else if (job.tool && deps.ownTools) {
        const own = await deps.ownTools.run({
          tool: job.tool,
          repo,
          prompt: memoryText ? `${memoryText}\n\n${job.request}` : job.request,
          mode: job.readOnly ? 'plan' : job.mode,
          signal: ctx.signal,
          decide,
          async readAllowed(path) {
            try {
              const real = await resolveAllowed(deps.folders(), path)
              return isInsideFolder(real, repo)
            } catch {
              return false
            }
          },
          approveJob: (summary) =>
            permissions.decide(ctx, {
              callId: `own-tool-${job.tool}`,
              tool: `code_tool_${job.tool}`,
              input: { tool: job.tool, folder: repo },
              assessment: { risk: 'external', summary }
            }),
          onEvent: (text) => onEvent?.({ type: 'note', text })
        })
        if (own.usedTool) {
          store.log({
            taskId: ctx.taskId,
            kind: 'tool',
            agent: ctx.agent,
            model: null,
            tool: 'code_task',
            summary: `Ran ${OWN_TOOLS.find((t) => t.id === job.tool)?.name ?? job.tool} on your own plan: ${own.status}`,
            costUsd: 0,
            approvedBy: null
          })
          // Their usage is on the user's own plan: no credits, no steps of ours.
          return {
            status: own.status,
            text: own.text,
            error: own.error,
            files: own.files,
            costUsd: 0,
            steps: 0
          }
        }
        note = `${own.note ?? 'That coding tool isn’t available.'} Titan117’s own coding engine did the job instead.`
      }

      const modelOf = (): string => job.model ?? store.getTask(ctx.taskId)?.model ?? ctx.model
      // The effort chosen in the chat (decisions §102.1, §109.2); a part thinks as its task does.
      const effortOf = (): Effort | null => {
        const task = store.getTask(ctx.taskId)
        return (
          task?.effort ?? (task?.parentId ? store.getTask(task.parentId)?.effort : null) ?? null
        )
      }
      const since = formattedSince.get(ctx.taskId)
      formattedSince.delete(ctx.taskId)
      const result = await deps.engine.run({
        taskId: ctx.taskId,
        repo,
        prompt: since ? `${since}\n\n${job.request}` : job.request,
        system,
        agent: job.mode,
        // The real context of the model the job runs on (decisions §109.1).
        contextLimit: await contextLimitOf(deps.router, modelOf()),
        ...(deps.extras && offered.length
          ? {
              tools: Object.fromEntries(offered.map((id) => [id, CODE_TOOLS[id]])),
              async tool(name, input, signal) {
                const answer = await deps.extras!.call({ ...ctx, signal }, name, input, {
                  readOnly: job.readOnly
                })
                // What the tool itself spent (a web search) counts against the job's budget.
                meter.addCost(answer.costUsd)
                return answer.text
              }
            }
          : {}),
        signal: ctx.signal,
        onEvent,
        async step({ system, messages, tools, signal, onText }) {
          const over = meter.beforeStep()
          if (over) return { refused: over }
          const model = modelOf()
          const route = deps.router.route(model)
          if (route.source !== 'local' && (localOnlyRepo || permissions.isLocalOnly(ctx.taskId)))
            return { refused: CODE_LOCAL_ONLY_NOTE }
          if (route.source !== 'local' && deps.online && !deps.online())
            return { refused: OFFLINE_NOTE }
          const daily = route.source === 'openrouter' ? deps.limits?.over() : null
          if (daily) return { refused: daily }

          // What the engine read (files, command output) is private: it may not leave in a web request.
          // Our own tools' answers were judged by the permission layer when they ran: a web page
          // isn't private (an address from a search must stay usable), a connector's answer is.
          const toolMessages = messages.filter((m) => m.role === 'tool')
          for (const m of toolMessages.slice(seenToolMessages))
            if (m.role === 'tool' && !(m.name in CODE_TOOLS))
              permissions.sawPrivate(ctx.taskId, m.output, 'the coding engine')
          seenToolMessages = toolMessages.length

          const effort = effortOf()
          const turn = await route.provider.turn({
            model: route.model,
            system,
            messages,
            tools,
            ...(effort ? { effort } : {}),
            signal,
            onText
          })
          meter.addCost(turn.usage.costUsd)
          store.log({
            taskId: ctx.taskId,
            kind: 'model',
            agent: ctx.agent,
            model,
            tool: 'code_task',
            summary:
              `Coding engine: ${turn.usage.inputTokens} tokens in, ${turn.usage.outputTokens} out` +
              (turn.via ? ` · ${turn.via}` : ''),
            costUsd: turn.usage.costUsd,
            approvedBy: null
          })
          for (const call of turn.toolCalls) {
            const loop = meter.onToolCall(call)
            if (loop) return { refused: loop }
          }
          return turn
        },
        decide
      })

      // The project's own formatter on the files the job changed (decisions §109.4): a command
      // of ours, asked like any other. A review and a plan change nothing, so nothing is formatted.
      const formatNotes: string[] = []
      if (
        deps.runCommand &&
        result.status === 'done' &&
        job.mode === 'build' &&
        !job.readOnly &&
        result.files.length &&
        !ctx.signal.aborted
      ) {
        const folders = [repo, ...(root !== repo && (await usable(root)) ? [root] : [])]
        const rewritten: string[] = []
        for (const plan of planFormat(
          repo,
          folders,
          result.files.map((f) => f.file)
        )) {
          const decision = await decide(
            {
              id: `format-${plan.name.toLowerCase()}-${Date.now()}`,
              sessionID: '',
              permission: 'bash',
              patterns: [plan.command],
              metadata: { command: plan.command },
              always: []
            },
            plan.cwd
          )
          if (!decision.allowed) {
            formatNotes.push(
              `${plan.name} wasn’t run on the changed files: ${decision.why ?? 'not allowed.'}`
            )
            continue
          }
          onEvent?.({
            type: 'note',
            text: `Formatting ${plan.files.length} file(s) with ${plan.name}`
          })
          try {
            const ran = await deps.runCommand(ctx, plan.command, plan.cwd)
            if (ran.exitCode === 0 && !ran.timedOut) {
              rewritten.push(...plan.files)
              formatNotes.push(`Formatted with ${plan.name}: ${plan.files.join(', ')}`)
            } else
              formatNotes.push(
                `${plan.name} didn’t finish (${ran.timedOut ? 'it took too long' : `exit ${ran.exitCode}`}); the files are as the job left them or partly formatted. ${(ran.stderr || ran.stdout).trim().slice(0, 400)}`.trim()
              )
          } catch (error) {
            formatNotes.push(
              `${plan.name} couldn’t be run: ${error instanceof Error ? error.message : 'unknown problem'}`
            )
          }
        }
        if (rewritten.length)
          formattedSince.set(
            ctx.taskId,
            `Since your last turn the project’s formatter rewrote these files: ${rewritten.join(', ')}. Read a file again before you change it.`
          )
      }
      const text = [note, result.text, formatNotes.join('\n')].filter(Boolean).join('\n\n')
      return { ...result, text, costUsd: meter.costUsd, steps: meter.steps }
    },

    async release(taskId) {
      formattedSince.delete(taskId)
      await deps.engine.release(taskId)
    }
  }
}
