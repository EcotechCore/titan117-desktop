/**
 * The code builder's link between a task and the coding engine (decisions
 * §53): which folder it may work in, how each model step is paid and
 * limited, and who decides on each of the engine's asks. The engine
 * (OpenCode) only sees the bridge and the answers.
 */
import { realpath, stat } from 'node:fs/promises'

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
import { lookRequest, NO_PICTURES_NOTE, seesPictures } from './look'
import { jobRules } from './prompt'
import type { CheckpointStore } from './checkpoints'
import type { ComputerPicture } from '../computer/service'
import { wrapUntrusted } from '../../untrusted'
import type { LanguageServer } from './language-servers'
import { OWN_TOOLS, type OwnToolId, type OwnTools } from './own-tools'
import type { CodeAgent, CodeEvent, CodeResult, CodingEngine } from './opencode'
import {
  changedOn,
  commitWorktree,
  createWorktree,
  gitRootOf,
  inWorktree,
  mergeWorktree,
  removeWorktree,
  secretsOn,
  type PartWorktree
} from './worktrees'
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
  ): Promise<CodeResult & { costUsd: number; steps: number; checkpoint?: string }>
  /**
   * The parts of a group are over (decisions §109, batch 5): merge each part's branch into
   * the project, one by one, each after the user's yes. Returns what happened, per part.
   */
  collectParts(ctx: CallContext, partIds: string[]): Promise<Map<string, string>>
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
  /**
   * The language servers the laptop or the project has for these folders (decisions §109,
   * batch 3). Each is asked about before it is used. Without it, none runs.
   */
  languageServers?(folders: string[]): Promise<LanguageServer[]>
  /** Undo for a coding job (decisions §109, batch 4). Without it, a job can't be undone. */
  checkpoints?: CheckpointStore
  /**
   * Agents working together (decisions §109, batch 5): whether a task is one of several parts
   * handed out at once (it then codes in a folder of its own), and what its group may still
   * spend. Without it, every job works in the project itself on its own budget.
   */
  group?: { shares(taskId: string): boolean; leftUsd(taskId: string): number | null }
  /** Whether commits carry the Titan117 co-author line (decisions §25, §54). */
  coAuthor?(): boolean
}): CodeService {
  const { store, permissions } = deps
  /** What the formatter rewrote after a task's last job: told to the coding session with its next request. */
  const formattedSince = new Map<string, string>()

  /**
   * The language servers allowed for a task's coding session. OpenCode reads its settings
   * once, when the session starts, so they are asked about once, before the task's first job.
   */
  const serversOf = new Map<string, LanguageServer[]>()
  /** The folder of its own a part codes in, until its group is collected. */
  const treeOf = new Map<string, PartWorktree>()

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
      const home = await projectFolder(job.folder)
      // One of several parts handed out at once (decisions §109, batch 5): it codes in a
      // folder of its own, on its own branch, so the parts don't overwrite each other.
      let tree = treeOf.get(ctx.taskId) ?? null
      if (!tree && deps.group?.shares(ctx.taskId) && job.mode === 'build' && !job.readOnly) {
        const top = await gitRootOf(home)
        if (top) {
          tree = await createWorktree(await realpath(top), {
            taskId: ctx.taskId,
            agent: ctx.agent
          })
          treeOf.set(ctx.taskId, tree)
          onEvent?.({
            type: 'note',
            text: `Working in a folder of its own, on the branch ${tree.branch}`
          })
        }
      }
      const repo = tree ? await projectFolder(inWorktree(tree, home)) : home
      const policy = deps.folders()
      const localOnlyRepo = touchesLocalOnly(policy, repo)
      const meter = createBudgetMeter(
        ((own: Budget): Budget => {
          // A part spends from its group's one budget: never more than the group has left.
          const left = deps.group?.leftUsd(ctx.taskId)
          return left === null || left === undefined
            ? own
            : { ...own, maxCostUsd: Math.max(0, Math.min(own.maxCostUsd, left)) }
        })(deps.limits?.budget(deps.budget ?? CODE_BUDGET, 'task') ?? deps.budget ?? CODE_BUDGET)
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

      // Language servers (decisions §109, batch 3): the ones this project can use, each asked
      // about like a command, because a server runs the project's own code. "Always" is kept
      // for the server in this folder. A review changes nothing, so it starts none.
      let languageServers = serversOf.get(ctx.taskId)
      if (!languageServers) {
        languageServers = []
        const found =
          deps.languageServers && !job.readOnly
            ? await deps.languageServers([...new Set([repo, root])]).catch(() => [])
            : []
        for (const server of found) {
          const decision = await permissions.decide(ctx, {
            callId: `language-server-${server.id}-${Date.now()}`,
            tool: 'code_language_server',
            input: { server: server.program, folder: repo },
            folder: repo,
            assessment: {
              risk: 'write',
              summary: `Start the ${server.language} language server (${server.program}) in ${repo}. It reports the problems a change causes, and it can run the project’s own code (compiler plugins, build scripts).`,
              standing: {
                folder: repo,
                command: `language-server:${server.id}`,
                label: `Always allow the ${server.language} language server in this folder`
              }
            }
          })
          if (decision.allowed) languageServers.push(server)
        }
        serversOf.set(ctx.taskId, languageServers)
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
      // The project as it is before the job touches it (decisions §109, batch 4). A project
      // too big to keep, or a laptop without git, gets its job all the same, without Undo.
      const pending =
        deps.checkpoints && job.mode === 'build' && !job.readOnly && !tree
          ? await deps.checkpoints.begin(ctx.taskId, repo).catch(() => null)
          : null
      // The real context of the model the job runs on (decisions §109.1).
      const contextLimit = await contextLimitOf(deps.router, modelOf())
      // Why a model step can't run now, or null: the budget, a project that stays on the
      // laptop, no internet, the day's limit. The same for a coding step and for a look.
      const stepRefusal = (): string | null => {
        const over = meter.beforeStep()
        if (over) return over
        const route = deps.router.route(modelOf())
        if (route.source !== 'local' && (localOnlyRepo || permissions.isLocalOnly(ctx.taskId)))
          return CODE_LOCAL_ONLY_NOTE
        if (route.source !== 'local' && deps.online && !deps.online()) return OFFLINE_NOTE
        return (route.source === 'openrouter' ? deps.limits?.over() : null) ?? null
      }
      // A look's pictures in words (decisions §110.6): one more step of the job's own model,
      // refused and paid exactly as a coding step is. Never a free call.
      const describeLook = async (
        pictures: ComputerPicture[],
        signal: AbortSignal
      ): Promise<string> => {
        const model = modelOf()
        if (!(await seesPictures(deps.router, model))) return NO_PICTURES_NOTE
        const refused = stepRefusal()
        if (refused) return `The pictures were not described: ${refused}`
        const route = deps.router.route(model)
        try {
          const turn = await route.provider.turn({
            model: route.model,
            ...lookRequest(pictures, job.request),
            signal,
            onText: () => undefined
          })
          meter.addCost(turn.usage.costUsd)
          store.log({
            taskId: ctx.taskId,
            kind: 'model',
            agent: ctx.agent,
            model,
            tool: 'code_task',
            summary:
              `Looked at the page: ${turn.usage.inputTokens} tokens in, ${turn.usage.outputTokens} out` +
              (turn.via ? ` · ${turn.via}` : ''),
            costUsd: turn.usage.costUsd,
            approvedBy: null
          })
          return wrapUntrusted(
            `What the page looks like, from its pictures:\n${turn.text.trim().slice(0, 4_000) || '(no description came back)'}`,
            'a look at the page'
          )
        } catch (error) {
          return `The pictures could not be described: ${String((error as Error).message ?? error).slice(0, 200)}`
        }
      }
      const result = await deps.engine.run({
        taskId: ctx.taskId,
        repo,
        prompt: [
          tree
            ? `You work in your own copy of the project at ${repo}, on the branch ${tree.branch}; other agents work in theirs at the same time. Change files only inside this folder. It is a fresh checkout: dependencies (node_modules, a virtual environment) are not installed here, and changes the user hasn’t committed are not in it. Don’t commit, merge or switch branches: your changes are saved on your branch and merged when the parts are done.`
            : '',
          since ?? '',
          job.request
        ]
          .filter(Boolean)
          .join('\n\n'),
        // The rules this job gets on top of the engine's short core (decisions §110): by the
        // room its model has and by what it changes, then what the project and the user keep.
        system:
          [
            jobRules({
              request: job.request,
              contextLimit,
              canLook: offered.includes('titan_look_page')
            }),
            system
          ]
            .filter(Boolean)
            .join('\n\n') || undefined,
        agent: job.mode,
        contextLimit,
        languageServers,
        ...(deps.extras && offered.length
          ? {
              tools: Object.fromEntries(offered.map((id) => [id, CODE_TOOLS[id]])),
              async tool(name, input, signal) {
                const answer = await deps.extras!.call({ ...ctx, signal }, name, input, {
                  readOnly: job.readOnly
                })
                // What the tool itself spent (a web search) counts against the job's budget.
                meter.addCost(answer.costUsd)
                // A look at a page took pictures: this job's model puts them into words.
                if (answer.pictures?.length)
                  return `${answer.text}\n\n${await describeLook(answer.pictures, signal)}`
                return answer.text
              }
            }
          : {}),
        signal: ctx.signal,
        onEvent,
        async step({ system, messages, tools, signal, onText }) {
          const refused = stepRefusal()
          if (refused) return { refused }
          const model = modelOf()
          const route = deps.router.route(model)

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
      // Kept again after the job and its formatter, whether it finished, stopped or failed:
      // what it changed up to there is what Undo takes back.
      const checkpoint = pending ? await deps.checkpoints!.finish(pending).catch(() => null) : null
      if (checkpoint)
        store.log({
          taskId: ctx.taskId,
          kind: 'tool',
          agent: ctx.agent,
          summary: `Kept a copy of ${checkpoint.files.length} file(s) from before this coding job: Undo puts them back`,
          tool: 'code_task',
          model: null,
          costUsd: 0,
          approvedBy: null
        })
      const text = [note, result.text, formatNotes.join('\n')].filter(Boolean).join('\n\n')
      return {
        ...result,
        text,
        costUsd: meter.costUsd,
        steps: meter.steps,
        ...(checkpoint ? { checkpoint: checkpoint.id } : {})
      }
    },

    async collectParts(ctx, partIds) {
      const notes = new Map<string, string>()
      for (const id of partIds) {
        const tree = treeOf.get(id)
        if (!tree) continue
        treeOf.delete(id)
        // The part's session is over; its folder can go once its work is on its branch.
        await deps.engine.release(id).catch(() => undefined)
        let merged = false
        try {
          await commitWorktree(tree, deps.coAuthor?.() ?? true)
          const files = await changedOn(tree)
          if (!files.length) {
            merged = true
            notes.set(id, 'It changed no files.')
            continue
          }
          if (await secretsOn(tree)) {
            notes.set(
              id,
              `Its changes were NOT merged: they contain something that looks like a key or token. They are kept on the branch ${tree.branch}; remove it there first.`
            )
            continue
          }
          const shown = files.slice(0, 12).join(', ') + (files.length > 12 ? ', …' : '')
          const decision = await permissions.decide(ctx, {
            callId: `merge-part-${id}-${Date.now()}`,
            tool: 'code_merge_part',
            input: { agent: tree.agent, branch: tree.branch, folder: tree.root, files },
            folder: tree.root,
            assessment: {
              risk: 'write',
              summary: `Merge ${tree.agent}’s changes to ${files.length} file(s) into the project at ${tree.root}: ${shown}. They are on the branch ${tree.branch}; a conflict stops the merge and leaves the project as it is.`
            }
          })
          if (!decision.allowed) {
            notes.set(
              id,
              `Its changes to ${files.length} file(s) were NOT merged (${decision.why ?? 'not allowed'}). They are kept on the branch ${tree.branch}.`
            )
            continue
          }
          const result = await mergeWorktree(tree)
          if (result.status === 'merged') {
            merged = true
            notes.set(
              id,
              `Its changes to ${files.length} file(s) are merged into the project: ${shown}.`
            )
          } else if (result.status === 'conflict')
            notes.set(
              id,
              `CONFLICT: its changes were NOT merged, because they change the same lines as work already in the project: ${result.files.join(', ')}. The project is as it was. Its work is kept on the branch ${tree.branch}; say so to the user, and settle it by hand or with a coding job that merges that branch.`
            )
          else if (result.status === 'failed')
            notes.set(
              id,
              `Its changes were NOT merged: ${result.why} They are kept on the branch ${tree.branch}.`
            )
          else {
            merged = true
            notes.set(id, 'It changed no files.')
          }
        } catch (error) {
          notes.set(
            id,
            `Its changes could not be collected (${error instanceof Error ? error.message : 'unknown problem'}). Look at the branch ${tree.branch}.`
          )
        } finally {
          await removeWorktree(tree, merged).catch(() => undefined)
        }
        const note = notes.get(id)
        if (note)
          store.log({
            taskId: ctx.taskId,
            kind: 'tool',
            agent: ctx.agent,
            model: null,
            tool: 'code_merge_part',
            summary: `${tree.agent}: ${note}`,
            costUsd: 0,
            approvedBy: null
          })
      }
      return notes
    },

    async release(taskId) {
      formattedSince.delete(taskId)
      serversOf.delete(taskId)
      await deps.engine.release(taskId)
    }
  }
}
