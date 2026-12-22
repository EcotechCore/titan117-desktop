/**
 * Tasks, messages, approvals and the activity timeline in the local
 * database. Everything stored is redacted first (guardrails §8). Changes are
 * announced on the event bus, which the local API streams to the window.
 */
import { randomUUID } from 'node:crypto'

import type {
  Activity,
  AgentMessage,
  ActivityKind,
  Approval,
  ApprovalStatus,
  ChatMessage,
  EngineEvent,
  PictureRef,
  Risk,
  StoredMessage,
  Compaction,
  Task,
  TaskOrigin,
  TaskStatus,
  TaskUsage
} from '../shared/protocol'
import { isEffort, type Effort } from '../shared/protocol'
import type { Db } from './lib/db'
import type { Picture } from './lib/pictures'
import { redact, redactDeep } from './redact'

export type Emit = (event: EngineEvent) => void

type Row = Record<string, unknown>

function toTask(r: Row): Task {
  return {
    id: r.id as string,
    title: r.title as string,
    agent: r.agent as string,
    model: r.model as string,
    status: r.status as TaskStatus,
    note: (r.note as string | null) ?? null,
    steps: r.steps as number,
    costUsd: r.cost_usd as number,
    mode: r.mode === 'research' ? 'research' : r.mode === 'guide' ? 'guide' : 'normal',
    parentId: (r.parent_id as string | null) ?? null,
    syncedFrom: (r.synced_from as string | null) ?? null,
    folder: (r.folder as string | null) ?? null,
    startedFrom:
      r.started_from === 'device' || r.started_from === 'chat' || r.started_from === 'automation'
        ? r.started_from
        : null,
    ...(r.desktop === 1 ? { desktop: true } : {}),
    ...(isEffort(r.effort) ? { effort: r.effort } : {}),
    ...(typeof r.environment === 'string' && r.environment ? { environment: r.environment } : {}),
    createdAt: r.created_at as number,
    updatedAt: r.updated_at as number
  }
}

function toApproval(r: Row): Approval {
  return {
    id: r.id as string,
    taskId: r.task_id as string,
    callId: r.call_id as string,
    tool: r.tool as string,
    risk: r.risk as Risk,
    summary: r.summary as string,
    input: JSON.parse(r.input as string) as Record<string, unknown>,
    status: r.status as ApprovalStatus,
    canAlways: r.can_always === 1,
    alwaysLabel: (r.always_label as string | null) ?? null,
    answeredBy: (r.answered_by as string | null) ?? null,
    createdAt: r.created_at as number,
    answeredAt: (r.answered_at as number | null) ?? null
  }
}

function toActivity(r: Row): Activity {
  return {
    id: r.id as string,
    taskId: r.task_id as string,
    at: r.at as number,
    kind: r.kind as ActivityKind,
    agent: r.agent as string,
    model: (r.model as string | null) ?? null,
    tool: (r.tool as string | null) ?? null,
    summary: r.summary as string,
    costUsd: r.cost_usd as number,
    approvedBy: (r.approved_by as string | null) ?? null,
    ...pictureOf(r.picture)
  }
}

/** The picture of a click, as it was saved; nothing when the row has none. */
function pictureOf(saved: unknown): { picture?: PictureRef } {
  if (typeof saved !== 'string' || !saved) return {}
  try {
    const p = JSON.parse(saved) as Partial<PictureRef>
    return typeof p.id === 'string' && typeof p.mime === 'string'
      ? { picture: { id: p.id, mime: p.mime, width: Number(p.width), height: Number(p.height) } }
      : {}
  } catch {
    return {}
  }
}

export interface Store {
  createTask(input: {
    title: string
    agent: string
    model: string
    mode?: Task['mode']
    parentId?: string | null
    /** A desktop task (decisions §99). */
    desktop?: boolean
    /** Chosen in the chat (decisions §102): the effort and the environment. */
    effort?: Effort | null
    environment?: string | null
  }): Task
  /** Where a task was started, when not at the laptop (decisions §89.6). Set once, as it starts. */
  markStartedFrom(id: string, from: TaskOrigin): void
  getTask(id: string): Task | null
  listTasks(): Task[]
  /**
   * Layout v3's Chats list (decisions §86.5): each listed task's latest text
   * from you or the agent, at most 400 characters, by task id. Tasks with no
   * text yet are left out. Already redacted, as every stored message is.
   */
  lastTexts(taskIds: string[]): Record<string, string>
  /**
   * What each listed task used, for the Chats list (decisions §102.9): the size of its
   * messages and every agent that worked in it or in a part of it. Sizes and names only.
   */
  usage(taskIds: string[]): Record<string, TaskUsage>
  /** The parts of a task handed to other agents (4.6). */
  listParts(taskId: string): Task[]
  /** The message bus between agents (4.7). */
  addAgentMessage(input: Omit<AgentMessage, 'id' | 'at'>): AgentMessage
  listAgentMessages(rootTaskId: string): AgentMessage[]
  updateTask(
    id: string,
    patch: Partial<
      Pick<
        Task,
        | 'status'
        | 'note'
        | 'model'
        | 'steps'
        | 'costUsd'
        | 'folder'
        | 'agent'
        | 'effort'
        | 'environment'
      >
    >
  ): Task
  addMessage(taskId: string, message: ChatMessage): StoredMessage
  listMessages(taskId: string): StoredMessage[]
  /** Keeps a compaction of a chat (decisions §107.2); its messages stay as they are. */
  addCompaction(input: Omit<Compaction, 'id' | 'createdAt'>): Compaction
  listCompactions(taskId: string): Compaction[]
  /** The one a model reads from, or null when the chat was never compacted. */
  lastCompaction(taskId: string): Compaction | null
  /** Keeps a picture the user put in a message (decisions §80); the message holds its id. */
  addPicture(taskId: string, picture: Picture): PictureRef
  /** A task's picture, or null when it isn't on this laptop (a conversation carried by sync). */
  getPicture(taskId: string, id: string): Picture | null
  /**
   * Conversations for sync (decisions §65.3): finished top-level tasks changed
   * after `since`, oldest first, each with its messages.
   */
  syncedTasksSince(since: number, limit?: number): SyncedTask[]
  /** A conversation from another laptop: kept when it's newer and this laptop isn't running it. */
  importSyncedTask(record: SyncedTask, from: string): boolean
  createApproval(input: {
    taskId: string
    callId: string
    tool: string
    risk: Risk
    summary: string
    input: Record<string, unknown>
    canAlways: boolean
    alwaysLabel?: string | null
  }): Approval
  answerApproval(id: string, status: ApprovalStatus, by: string): Approval
  getApproval(id: string): Approval | null
  listApprovals(filter: { taskId?: string; status?: ApprovalStatus }): Approval[]
  allowAlways(taskId: string, tool: string): void
  isAlwaysAllowed(taskId: string, tool: string): boolean
  /** Forgets a task's "always in this task" answers: a remote reply asks again (decisions §70.2). */
  clearAllows(taskId: string): void
  /** Sites a task may reach (security.md A3). */
  sites: {
    has(taskId: string, host: string): boolean
    add(taskId: string, host: string): void
    list(taskId: string): string[]
  }
  /** Shell commands always allowed in a folder (feature 3.8). */
  hasStanding(folder: string, command: string): boolean
  addStanding(folder: string, command: string): void
  log(entry: Omit<Activity, 'id' | 'at'>): Activity
  listActivity(taskId: string): Activity[]
  /** After a restart: nothing is running any more (checkpoints come in phase 5). */
  /** Tasks left running when the app stopped: marked stopped; their ids are returned (1.6). */
  closeInterrupted(): string[]
}

/** One conversation as it travels between the user's laptops (decisions §65.3). */
export interface SyncedTask {
  id: string
  title: string
  agent: string
  model: string
  status: TaskStatus
  note: string | null
  steps: number
  costUsd: number
  mode: 'normal' | 'research'
  createdAt: number
  updatedAt: number
  /** `agent`: who wrote it (decisions §108.1); missing from a laptop that didn't keep it. */
  messages: { createdAt: number; message: ChatMessage; agent?: string }[]
}

const SYNC_ID = /^[A-Za-z0-9_-]{1,80}$/
const FINISHED: TaskStatus[] = ['done', 'stopped', 'error']

/**
 * The tools that read or write what was learned: memory, skills and past tasks (decisions
 * §95). A conversation that syncs to the user's other laptops travels without what they
 * read or saved: learning stays on the laptop it happened on.
 */
const LEARNED_TOOLS = new Set([
  'memory_search',
  'memory_save',
  'memory_forget',
  'skill_read',
  'skill_save',
  'past_tasks'
])
const KEPT_HERE = 'Kept on the laptop it was learned on.'

/** A message as it syncs: the learned tools' inputs and results left out. */
export function withoutLearned(message: ChatMessage): ChatMessage {
  if (message.role === 'tool')
    return LEARNED_TOOLS.has(message.name) ? { ...message, output: KEPT_HERE } : message
  if (message.role !== 'assistant' || !message.toolCalls?.some((c) => LEARNED_TOOLS.has(c.name)))
    return message
  // The provider's own blocks repeat the inputs: they stay behind too.
  const rest = { ...message }
  delete rest.raw
  return {
    ...rest,
    toolCalls: message.toolCalls.map((c) => (LEARNED_TOOLS.has(c.name) ? { ...c, input: {} } : c))
  }
}

export const INTERRUPTED_NOTE = 'The app closed while this task was running.'

export function createStore(db: Db, emit: Emit): Store {
  const store: Store = {
    createTask({ title, agent, model, mode, parentId, desktop, effort, environment }) {
      const now = Date.now()
      const id = randomUUID()
      db.prepare(
        `insert into tasks (id, title, agent, model, status, mode, parent_id, desktop, effort, environment, created_at, updated_at)
         values (?, ?, ?, ?, 'running', ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        redact(title).slice(0, 120),
        agent,
        model,
        mode ?? 'normal',
        parentId ?? null,
        desktop ? 1 : 0,
        effort ?? null,
        environment ?? null,
        now,
        now
      )
      const task = store.getTask(id)!
      emit({ type: 'task', task })
      return task
    },

    markStartedFrom(id, from) {
      db.prepare('update tasks set started_from = ? where id = ?').run(from, id)
    },

    getTask(id) {
      const row = db.prepare('select * from tasks where id = ?').get(id) as Row | undefined
      return row ? toTask(row) : null
    },

    listTasks() {
      return (
        db.prepare('select * from tasks order by updated_at desc limit 200').all() as Row[]
      ).map(toTask)
    },

    lastTexts(taskIds) {
      const latest = db.prepare(
        'select message from messages where task_id = ? order by seq desc limit 12'
      )
      const out: Record<string, string> = {}
      for (const id of taskIds) {
        for (const row of latest.all(id) as Row[]) {
          // A row that doesn't read (salvaged after damage, decisions §85) is skipped:
          // the list must never stop the window from starting.
          let message: Partial<ChatMessage> | null
          try {
            message = JSON.parse(row.message as string) as Partial<ChatMessage>
          } catch {
            continue
          }
          if (!message || message.role === 'tool' || !('text' in message)) continue
          if (typeof message.text !== 'string' || !message.text.trim()) continue
          out[id] = message.text.slice(0, 400)
          break
        }
      }
      return out
    },

    listParts(taskId) {
      return (
        db
          .prepare('select * from tasks where parent_id = ? order by created_at')
          .all(taskId) as Row[]
      ).map(toTask)
    },

    addAgentMessage(input) {
      const message: AgentMessage = {
        ...input,
        id: randomUUID(),
        text: redact(input.text).slice(0, 20_000),
        at: Date.now()
      }
      db.prepare(
        `insert into agent_messages (id, root_task_id, task_id, from_agent, to_agent, kind, text, at)
         values (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        message.id,
        message.rootTaskId,
        message.taskId,
        message.from,
        message.to,
        message.kind,
        message.text,
        message.at
      )
      return message
    },

    listAgentMessages(rootTaskId) {
      return (
        db
          .prepare('select * from agent_messages where root_task_id = ? order by at, rowid')
          .all(rootTaskId) as Row[]
      ).map((r) => ({
        id: r.id as string,
        rootTaskId: r.root_task_id as string,
        taskId: r.task_id as string,
        from: r.from_agent as string,
        to: r.to_agent as string,
        kind: r.kind === 'answer' ? 'answer' : r.kind === 'post' ? 'post' : 'brief',
        text: r.text as string,
        at: r.at as number
      }))
    },

    usage(taskIds) {
      const size = db.prepare(
        'select coalesce(sum(length(message)), 0) as chars from messages where task_id = ?'
      )
      // Who worked: the agents its log names, oldest first, then those of its parts.
      const worked = db.prepare(
        `select agent from activity
         where task_id = ? or task_id in (select id from tasks where parent_id = ?)
         group by agent order by min(at)`
      )
      const out: Record<string, TaskUsage> = {}
      for (const id of taskIds) {
        const { chars } = size.get(id) as { chars: number }
        const agents = (worked.all(id, id) as Row[])
          .map((r) => r.agent)
          .filter((a): a is string => typeof a === 'string' && !!a)
        out[id] = { chars: Number(chars) || 0, agents }
      }
      return out
    },

    updateTask(id, patch) {
      const current = store.getTask(id)
      if (!current) throw new Error('No such task.')
      const next = { ...current, ...patch }
      db.prepare(
        `update tasks set status = ?, note = ?, model = ?, steps = ?, cost_usd = ?, folder = ?,
           agent = ?, effort = ?, environment = ?, updated_at = ?
         where id = ?`
      ).run(
        next.status,
        next.note ? redact(next.note) : null,
        next.model,
        next.steps,
        next.costUsd,
        next.folder ?? null,
        next.agent,
        next.effort ?? null,
        next.environment ?? null,
        Date.now(),
        id
      )
      const task = store.getTask(id)!
      emit({ type: 'task', task })
      return task
    },

    addMessage(taskId, message) {
      const id = randomUUID()
      const now = Date.now()
      const { seq } = db
        .prepare('select coalesce(max(seq), 0) + 1 as seq from messages where task_id = ?')
        .get(taskId) as { seq: number }
      const safe = redactDeep(message)
      // Who has the chat now (decisions §108.1): a later hand-over doesn't change this reply.
      const owner = db.prepare('select agent from tasks where id = ?').get(taskId) as
        { agent: string } | undefined
      const agent = owner?.agent || null
      db.prepare(
        'insert into messages (id, task_id, seq, message, created_at, agent) values (?, ?, ?, ?, ?, ?)'
      ).run(id, taskId, seq, JSON.stringify(safe), now, agent)
      const stored: StoredMessage = {
        id,
        taskId,
        seq,
        createdAt: now,
        message: safe,
        ...(agent ? { agent } : {})
      }
      emit({ type: 'message', message: stored })
      return stored
    },

    addPicture(taskId, picture) {
      const id = randomUUID()
      db.prepare(
        'insert into chat_pictures (id, task_id, mime, width, height, data, created_at) values (?, ?, ?, ?, ?, ?, ?)'
      ).run(id, taskId, picture.mime, picture.width, picture.height, picture.data, Date.now())
      return { id, mime: picture.mime, width: picture.width, height: picture.height }
    },

    getPicture(taskId, id) {
      const r = db
        .prepare('select mime, width, height, data from chat_pictures where task_id = ? and id = ?')
        .get(taskId, id) as Row | undefined
      if (!r) return null
      return {
        mime: r.mime === 'image/jpeg' ? 'image/jpeg' : 'image/png',
        width: r.width as number,
        height: r.height as number,
        data: Buffer.from(r.data as Uint8Array)
      }
    },

    listMessages(taskId) {
      return (
        db.prepare('select * from messages where task_id = ? order by seq').all(taskId) as Row[]
      ).map((r) => ({
        id: r.id as string,
        taskId: r.task_id as string,
        seq: r.seq as number,
        createdAt: r.created_at as number,
        message: JSON.parse(r.message as string) as ChatMessage,
        ...(typeof r.agent === 'string' && r.agent ? { agent: r.agent } : {})
      }))
    },

    addCompaction(input) {
      const compaction: Compaction = {
        ...input,
        summary: redactDeep(input.summary),
        id: randomUUID(),
        createdAt: Date.now()
      }
      db.prepare(
        `insert into compactions (id, task_id, up_to_seq, summary, model, auto, cost_usd, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        compaction.id,
        compaction.taskId,
        compaction.upToSeq,
        compaction.summary,
        compaction.model,
        compaction.auto ? 1 : 0,
        compaction.costUsd,
        compaction.createdAt
      )
      emit({ type: 'compaction', compaction })
      return compaction
    },

    listCompactions(taskId) {
      return (
        db
          .prepare('select * from compactions where task_id = ? order by up_to_seq, created_at')
          .all(taskId) as Row[]
      ).map((r) => ({
        id: r.id as string,
        taskId: r.task_id as string,
        upToSeq: r.up_to_seq as number,
        summary: r.summary as string,
        model: r.model as string,
        auto: r.auto === 1,
        costUsd: r.cost_usd as number,
        createdAt: r.created_at as number
      }))
    },

    lastCompaction(taskId) {
      return store.listCompactions(taskId).at(-1) ?? null
    },

    syncedTasksSince(since, limit = 20) {
      const rows = db
        .prepare(
          `select * from tasks where parent_id is null and status in ('done', 'stopped', 'error')
           and updated_at > ? order by updated_at limit ?`
        )
        .all(since, Math.min(200, Math.max(1, limit))) as Row[]
      return rows.map((r) => {
        const t = toTask(r)
        return {
          id: t.id,
          title: t.title,
          agent: t.agent,
          model: t.model,
          status: t.status,
          note: t.note,
          steps: t.steps,
          costUsd: t.costUsd,
          // Show me how is of this laptop's screen: carried elsewhere, it is a plain conversation.
          mode: t.mode === 'research' ? 'research' : 'normal',
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
          messages: store.listMessages(t.id).map((m) => ({
            createdAt: m.createdAt,
            message: withoutLearned(m.message),
            ...(m.agent ? { agent: m.agent } : {})
          }))
        }
      })
    },

    importSyncedTask(record, from) {
      if (
        !record ||
        typeof record.id !== 'string' ||
        !SYNC_ID.test(record.id) ||
        !FINISHED.includes(record.status) ||
        typeof record.title !== 'string' ||
        !Number.isFinite(record.updatedAt) ||
        !Number.isFinite(record.createdAt) ||
        !Array.isArray(record.messages)
      )
        return false
      const local = store.getTask(record.id)
      // A conversation running here is never replaced; an older copy never wins.
      if (local && (!FINISHED.includes(local.status) || local.updatedAt >= record.updatedAt))
        return false
      if (local?.parentId) return false
      const messages = record.messages.filter(
        (m) =>
          m &&
          typeof m.message === 'object' &&
          m.message !== null &&
          typeof m.message.role === 'string'
      )
      db.exec('begin')
      try {
        db.prepare(
          `insert into tasks (id, title, agent, model, status, note, steps, cost_usd, mode, created_at, updated_at, synced_from)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           on conflict (id) do update set title = excluded.title, agent = excluded.agent, model = excluded.model,
             status = excluded.status, note = excluded.note, steps = excluded.steps, cost_usd = excluded.cost_usd,
             mode = excluded.mode, updated_at = excluded.updated_at, synced_from = excluded.synced_from`
        ).run(
          record.id,
          redact(record.title.slice(0, 500)),
          String(record.agent ?? '').slice(0, 80),
          String(record.model ?? '').slice(0, 200),
          record.status,
          record.note ? redact(String(record.note).slice(0, 2000)) : null,
          Number(record.steps) || 0,
          Number(record.costUsd) || 0,
          record.mode === 'research' ? 'research' : 'normal',
          record.createdAt,
          record.updatedAt,
          from.slice(0, 60)
        )
        db.prepare('delete from messages where task_id = ?').run(record.id)
        const insert = db.prepare(
          'insert into messages (id, task_id, seq, message, created_at, agent) values (?, ?, ?, ?, ?, ?)'
        )
        messages.forEach((m, i) =>
          insert.run(
            randomUUID(),
            record.id,
            i + 1,
            JSON.stringify(redactDeep(m.message)),
            Number.isFinite(m.createdAt) ? m.createdAt : record.updatedAt,
            // A name only, as the task's own agent is: never read as anything else.
            typeof m.agent === 'string' && m.agent ? m.agent.slice(0, 80) : null
          )
        )
        db.exec('commit')
      } catch (error) {
        db.exec('rollback')
        throw error
      }
      emit({ type: 'task', task: store.getTask(record.id)! })
      return true
    },

    createApproval(input) {
      const id = randomUUID()
      db.prepare(
        `insert into approvals
           (id, task_id, call_id, tool, risk, summary, input, status, can_always, always_label, created_at)
         values (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
      ).run(
        id,
        input.taskId,
        input.callId,
        input.tool,
        input.risk,
        redact(input.summary),
        JSON.stringify(redactDeep(input.input)),
        input.canAlways ? 1 : 0,
        input.alwaysLabel ?? null,
        Date.now()
      )
      const approval = store.getApproval(id)!
      emit({ type: 'approval', approval })
      return approval
    },

    answerApproval(id, status, by) {
      db.prepare(
        `update approvals set status = ?, answered_by = ?, answered_at = ?
         where id = ? and status = 'pending'`
      ).run(status, by, Date.now(), id)
      const approval = store.getApproval(id)
      if (!approval) throw new Error('No such approval.')
      emit({ type: 'approval', approval })
      return approval
    },

    getApproval(id) {
      const row = db.prepare('select * from approvals where id = ?').get(id) as Row | undefined
      return row ? toApproval(row) : null
    },

    listApprovals({ taskId, status }) {
      const where: string[] = []
      const args: string[] = []
      if (taskId) {
        where.push('task_id = ?')
        args.push(taskId)
      }
      if (status) {
        where.push('status = ?')
        args.push(status)
      }
      const sql = `select * from approvals ${where.length ? `where ${where.join(' and ')}` : ''} order by created_at`
      return (db.prepare(sql).all(...args) as Row[]).map(toApproval)
    },

    allowAlways(taskId, tool) {
      db.prepare('insert or ignore into task_allows (task_id, tool) values (?, ?)').run(
        taskId,
        tool
      )
    },

    clearAllows(taskId) {
      db.prepare('delete from task_allows where task_id = ?').run(taskId)
    },

    isAlwaysAllowed(taskId, tool) {
      return !!db
        .prepare('select 1 from task_allows where task_id = ? and tool = ?')
        .get(taskId, tool)
    },

    sites: {
      has: (taskId, host) =>
        !!db.prepare('select 1 from task_sites where task_id = ? and host = ?').get(taskId, host),
      add(taskId, host) {
        db.prepare('insert or ignore into task_sites (task_id, host) values (?, ?)').run(
          taskId,
          host
        )
      },
      list: (taskId) =>
        (
          db.prepare('select host from task_sites where task_id = ? order by host').all(taskId) as {
            host: string
          }[]
        ).map((r) => r.host)
    },

    hasStanding(folder, command) {
      return !!db
        .prepare('select 1 from shell_allows where folder = ? and command = ?')
        .get(folder, command)
    },

    addStanding(folder, command) {
      db.prepare(
        'insert or ignore into shell_allows (folder, command, created_at) values (?, ?, ?)'
      ).run(folder, command, Date.now())
    },

    log(entry) {
      const id = randomUUID()
      const at = Date.now()
      const summary = redact(entry.summary).slice(0, 500)
      db.prepare(
        `insert into activity
           (id, task_id, at, kind, agent, model, tool, summary, cost_usd, approved_by, picture)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        entry.taskId,
        at,
        entry.kind,
        entry.agent,
        entry.model,
        entry.tool,
        summary,
        entry.costUsd,
        entry.approvedBy,
        entry.picture ? JSON.stringify(entry.picture) : null
      )
      const activity: Activity = { ...entry, id, at, summary }
      emit({ type: 'activity', activity })
      return activity
    },

    listActivity(taskId) {
      return (
        db
          .prepare('select * from activity where task_id = ? order by at, rowid')
          .all(taskId) as Row[]
      ).map(toActivity)
    },

    closeInterrupted() {
      const ids = (
        db.prepare(`select id from tasks where status in ('running', 'waiting')`).all() as {
          id: string
        }[]
      ).map((r) => r.id)
      db.prepare(
        `update approvals set status = 'expired', answered_at = ? where status = 'pending'`
      ).run(Date.now())
      db.prepare(
        `update tasks set status = 'stopped', note = ? where status in ('running', 'waiting')`
      ).run(INTERRUPTED_NOTE)
      return ids
    }
  }
  return store
}
