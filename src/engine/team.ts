/**
 * Agents working together (4.6, 4.7) and agents on request (18.2), decisions
 * §59. A manager's parts run as their own tasks through the same runtime and
 * permission layer; every brief and answer goes on the message bus.
 */
import type { AgentDef, Task } from '../shared/protocol'
import { AgentError, checkAgent, TITAN, type AgentStore } from './lib/agents'
import { skillName, type SkillStore } from './lib/skills'
import type { CallContext, TeamService } from './permissions'
import type { Runtime } from './runtime'
import type { Store } from './store'
import type { NewAgent, PartResult } from './tools/lib/define-tool'

const MAX_SKILLS = 8
const MAX_POST = 2_000
const MAX_HELD = 30
/** How often a running group's spending is looked at. */
const WATCH_MS = 1_000

/** Parts handed out together: they share one budget, and each codes in a folder of its own. */
interface Group {
  rootTaskId: string
  parts: string[]
  capUsd: number | null
}
const MAX_SKILL_BODY = 20_000

/** The last thing an agent said in its task, or why it stopped. */
export function answerOf(store: Store, task: Task): string {
  const said = [...store.listMessages(task.id)]
    .reverse()
    .find((m) => m.message.role === 'assistant' && m.message.text.trim())
  const text = said?.message.role === 'assistant' ? said.message.text.trim() : ''
  if (task.status === 'done') return text
  const why = task.note ?? `It ended ${task.status}.`
  return text ? `${text}\n\n(Stopped: ${why})` : `Stopped: ${why}`
}

export function createTeamService(deps: {
  store: Store
  agents: AgentStore
  skills: SkillStore
  runtime: () => Runtime
  /** What one task may spend (the user's limit, decisions §72); null: no cost limit is known. */
  partBudgetUsd?(): number | null
  /** The parts are over: merge what each coded into the project (decisions §109, batch 5). */
  collect?(ctx: CallContext, partIds: string[]): Promise<Map<string, string>>
  watchMs?: number
}): TeamService & {
  /** For the coding engine: is this task one of several parts, and what may its group still spend. */
  shares(taskId: string): boolean
  leftUsd(taskId: string): number | null
} {
  const { store, agents, skills } = deps
  const groupOf = new Map<string, Group>()

  const groupBudgetUsd = (parts: number): number | null => {
    const one = deps.partBudgetUsd?.() ?? null
    return one === null || !Number.isFinite(one) ? null : one * parts
  }
  const spent = (group: Group): number =>
    group.parts.reduce((sum, id) => sum + (store.getTask(id)?.costUsd ?? 0), 0)
  /** The piece of work a task belongs to: its own id for a manager, its parent's for a part. */
  const rootOf = (task: Task): string => task.parentId ?? task.id

  return {
    async delegate(ctx: CallContext, parts): Promise<PartResult[]> {
      const task = store.getTask(ctx.taskId)
      if (!task) throw new AgentError('No such task.')
      if (task.parentId) throw new AgentError("A part of a task can't hand work on.")
      // Check every part before any starts.
      const team = agents.list().filter((a) => a.name !== task.agent)
      const chosen: AgentDef[] = parts.map((p) => {
        const def = agents.get(p.agent)
        if (!def || def.name === task.agent)
          throw new AgentError(
            `There is no agent called "${p.agent}" to hand this to. Your team: ${team
              .map((a) => a.name)
              .join(', ')}.`
          )
        return def
      })
      const runtime = deps.runtime()
      const group: Group = {
        rootTaskId: task.id,
        parts: [],
        capUsd: parts.length > 1 ? groupBudgetUsd(parts.length) : null
      }
      const started = chosen.map((def, i) => {
        const part = runtime.startPart({
          parentId: task.id,
          agent: def.name,
          text: parts[i].brief,
          model: task.model
        })
        store.addAgentMessage({
          rootTaskId: task.id,
          taskId: part.id,
          from: task.agent,
          to: def.name,
          kind: 'brief',
          text: parts[i].brief
        })
        group.parts.push(part.id)
        // Several at once: each codes in a folder of its own and spends from one budget.
        if (parts.length > 1) groupOf.set(part.id, group)
        return part
      })
      // Stopping the manager stops its parts.
      const stop = (): void => started.forEach((p) => runtime.cancel(p.id))
      ctx.signal.addEventListener('abort', stop, { once: true })
      // The group's one budget (decisions §109, batch 5): when it is used up, every part stops.
      let overBudget = false
      const watch =
        group.capUsd === null
          ? null
          : setInterval(() => {
              if (overBudget || spent(group) < group.capUsd!) return
              overBudget = true
              stop()
            }, deps.watchMs ?? WATCH_MS)
      let merges = new Map<string, string>()
      try {
        await Promise.all(started.map((p) => runtime.settled(p.id)))
        // What each part coded in its own folder goes into the project, one after another.
        if (deps.collect && parts.length > 1 && !ctx.signal.aborted)
          merges = await deps.collect(ctx, group.parts)
      } finally {
        if (watch) clearInterval(watch)
        ctx.signal.removeEventListener('abort', stop)
        for (const id of group.parts) groupOf.delete(id)
      }
      return started.map((p) => {
        const done = store.getTask(p.id) ?? p
        const said = answerOf(store, done)
        const answer = [
          said,
          overBudget
            ? `(Stopped: the group used up its budget of $${group.capUsd!.toFixed(2)}.)`
            : '',
          merges.get(p.id) ? `Its code: ${merges.get(p.id)}` : ''
        ]
          .filter(Boolean)
          .join('\n\n')
        store.addAgentMessage({
          rootTaskId: task.id,
          taskId: p.id,
          from: done.agent,
          to: task.agent,
          kind: 'answer',
          text: answer || '(no answer)'
        })
        return {
          agent: done.agent,
          taskId: p.id,
          status: done.status,
          answer,
          costUsd: done.costUsd
        }
      })
    },

    handOver(ctx: CallContext, agent: string, why: string): string {
      const task = store.getTask(ctx.taskId)
      if (!task) throw new AgentError('No such task.')
      if (task.parentId) throw new AgentError("A part of a task can't hand the chat over.")
      if (task.agent !== TITAN) throw new AgentError('Only Titan hands a chat over.')
      const def = agents.get(agent)
      if (!def || def.name === TITAN)
        throw new AgentError(
          `There is no agent called "${agent}" to hand this chat to. Your team: ${agents
            .list()
            .filter((a) => a.name !== TITAN)
            .map((a) => a.name)
            .join(', ')}.`
        )
      try {
        return deps.runtime().setAgent(task.id, def.name, { by: 'agent', why }).agent
      } catch (error) {
        throw new AgentError((error as Error).message)
      }
    },

    post(ctx: CallContext, input) {
      const task = store.getTask(ctx.taskId)
      if (!task) throw new AgentError('No such task.')
      const text = input.text.trim()
      if (!text) throw new AgentError('Say what to post.')
      if (text.length > MAX_POST)
        throw new AgentError(`A post is at most ${MAX_POST} characters. Say it shorter.`)
      const files = (input.files ?? []).map((f) => f.trim()).filter(Boolean)
      if (files.length > MAX_HELD) throw new AgentError(`Name at most ${MAX_HELD} files.`)
      const to = input.to?.trim()
      if (to && !agents.get(to)) throw new AgentError(`There is no agent called "${to}".`)
      store.addAgentMessage({
        rootTaskId: rootOf(task),
        taskId: task.id,
        from: task.agent,
        to: (to && agents.get(to)?.name) || 'everyone',
        kind: 'post',
        text: files.length ? `${text}\nFiles I hold: ${files.join(', ')}` : text
      })
    },

    board(ctx: CallContext) {
      const task = store.getTask(ctx.taskId)
      if (!task) throw new AgentError('No such task.')
      return store.listAgentMessages(rootOf(task)).filter((m) => m.kind === 'post')
    },

    groupBudgetUsd,

    shares: (taskId) => groupOf.has(taskId),

    leftUsd(taskId) {
      const group = groupOf.get(taskId)
      return !group || group.capUsd === null ? null : Math.max(0, group.capUsd - spent(group))
    },

    create(ctx: CallContext, input: NewAgent): AgentDef {
      const task = store.getTask(ctx.taskId)
      if (task?.agent !== TITAN) throw new AgentError('Only Titan makes new agents.')
      const source = `Titan, in the task "${(task.title ?? '').slice(0, 80)}"`
      // Check the agent and every skill before anything is written.
      const list = (input.skills ?? []).slice(0, MAX_SKILLS + 1)
      if (list.length > MAX_SKILLS) throw new AgentError(`At most ${MAX_SKILLS} skills at once.`)
      const named = list.map((s) => {
        let name: string
        try {
          name = skillName(s.name)
        } catch (error) {
          throw new AgentError((error as Error).message)
        }
        if (!s.steps.trim()) throw new AgentError(`The skill ${name} needs its steps.`)
        if (s.steps.length > MAX_SKILL_BODY) throw new AgentError(`The skill ${name} is too long.`)
        return { ...s, name }
      })
      const def = checkAgent(
        {
          name: input.name,
          role: input.role,
          team: input.team,
          tools: input.tools,
          instructions: input.instructions,
          manager: input.manager === true,
          memory: input.memory,
          color: input.color,
          skills: named.map((s) => s.name)
        },
        source
      )
      if (agents.get(def.name) || agents.get(def.id))
        throw new AgentError(`There is already an agent called ${def.name}.`)
      for (const s of named)
        skills.save({
          name: s.name,
          description: s.description,
          body: s.steps,
          source: `${source}, for ${def.name}`
        })
      return agents.save(def)
    }
  }
}
