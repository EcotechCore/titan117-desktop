// Layout v3's Chats list panel (decisions §86.5): which tasks show, in which
// card, with what last line, and what needs you. Pure, so it's tested
// (test/chats.test.ts). The panel itself is ChatsPanel in Shell.tsx.
import { questionOf } from '../../shared/chat-parts'
import type { Approval, CloudModel, EngineState, Task, TaskUsage } from '../../shared/protocol'
import { CLOUD_MODEL_PREFIX, FREE_MODEL } from '../../shared/protocol'
import { shortModelName } from '../../shared/model-vendors'
import { folderName, modelName } from './format'
import { groupTasks, smallUsd } from './layout-lib'

export type ChatsTab = 'all' | 'needs'

export interface ChatRow {
  task: Task
  /** The task's last line: its latest text from you or the agent, on one line. */
  line: string
  /** Approvals waiting in this task and its parts. */
  approvals: Approval[]
}

export interface ChatCard {
  /** The allowed folder, or null for the card of loose tasks. */
  folder: string | null
  title: string
  rows: ChatRow[]
}

export interface ChatList {
  cards: ChatCard[]
  /** Tasks with an approval waiting, whatever the tab and search: the Needs you count. */
  needsCount: number
  /** Whether a search or the Needs you tab hid everything there is. */
  nothingMatches: boolean
}

const MARKS = /^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/
const INLINE = /(\*\*|__|`+|~~)/g

/**
 * One line of a message, for the list: its last line with words in it, without
 * Markdown marks, links shown as their text, cut at `max` characters with "…".
 */
export function lastLine(text: string | null | undefined, max = 120): string {
  if (!text) return ''
  const lines = text
    .replace(/```[\s\S]*?(```|$)/g, '\n')
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(MARKS, '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(INLINE, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((l) => /[\p{L}\p{N}]/u.test(l))
  const line = lines[lines.length - 1] ?? ''
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line
}

/** Pending approvals by top-level task: a part's approval counts for the task it belongs to. */
export function approvalsByTask(tasks: Task[], approvals: Approval[]): Map<string, Approval[]> {
  const parent = new Map(tasks.map((t) => [t.id, t.parentId]))
  const top = (id: string): string => {
    const seen = new Set<string>()
    let at = id
    while (parent.get(at) && !seen.has(at)) {
      seen.add(at)
      at = parent.get(at)!
    }
    return at
  }
  const out = new Map<string, Approval[]>()
  for (const a of approvals) {
    if (a.status !== 'pending') continue
    const id = top(a.taskId)
    out.set(id, [...(out.get(id) ?? []), a])
  }
  return out
}

/** Every word of the search is in the title, the agent, the last line or the folder's name. */
export function matches(row: ChatRow, folder: string | null, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const hay = [row.task.title, row.task.agent, row.line, folder ? folderName(folder) : '']
    .join(' ')
    .toLowerCase()
  return words.every((w) => hay.includes(w))
}

/**
 * The cards the panel shows: each allowed folder with its tasks, then loose
 * tasks in their own card. With no search, All keeps an allowed folder's card
 * even when it holds no task yet, so the folder stays visible; otherwise a card
 * with nothing in it is left out.
 */
export function chatList(input: {
  tasks: Task[]
  approvals: Approval[]
  folders: string[]
  lastTexts: Record<string, string>
  query: string
  tab: ChatsTab
}): ChatList {
  const waiting = approvalsByTask(input.tasks, input.approvals)
  const { folders, loose } = groupTasks(input.tasks, input.folders)
  const searching = input.query.trim() !== ''
  const row = (task: Task): ChatRow => ({
    task,
    line: lastLine(input.lastTexts[task.id]),
    approvals: waiting.get(task.id) ?? []
  })
  const keep = (r: ChatRow, folder: string | null): boolean =>
    (input.tab === 'all' || r.approvals.length > 0) && matches(r, folder, input.query)

  const cards: ChatCard[] = []
  for (const { folder, tasks } of folders) {
    const rows = tasks.map(row).filter((r) => keep(r, folder))
    if (rows.length > 0 || (input.tab === 'all' && !searching))
      cards.push({ folder, title: folderName(folder), rows })
  }
  const looseRows = loose.map(row).filter((r) => keep(r, null))
  if (looseRows.length > 0) cards.push({ folder: null, title: 'Tasks', rows: looseRows })

  const top = new Set(input.tasks.filter((t) => !t.parentId).map((t) => t.id))
  const needsCount = [...waiting.keys()].filter((id) => top.has(id)).length
  return { cards, needsCount, nothingMatches: cards.every((c) => c.rows.length === 0) }
}

const REVIEW_FIELDS = ['diff', 'plan', 'body', 'content', 'code', 'steps']

/**
 * Whether an approval carries something to read before saying yes (a diff, a
 * plan, a script, what will be written). Those are answered in the task, where
 * the approval card shows it; the list offers Review instead of Approve.
 */
export function needsReview(approval: Approval): boolean {
  // A question (decisions §108.6) is answered in its chat, where its options are.
  if (questionOf(approval.input)) return true
  return REVIEW_FIELDS.some((k) => {
    const v = approval.input[k]
    return typeof v === 'string' && v.trim() !== ''
  })
}

/** What a chat used, for its row in the list (decisions §102.9). */
export interface ChatUse {
  /** How full the model's context is, 0-100; null when the model's size isn't known. */
  percent: number | null
  level: 'ok' | 'warn' | 'full'
  /** "about 12k tokens": said when there is no percentage. */
  tokens: number
  /** "$0.042", "free". */
  cost: string
  model: string
  /** Every agent that worked in the chat, the chat's own first. */
  agents: string[]
}

/**
 * A chat's usage line. The context is an estimate (four characters a token, as the meter
 * beside Send starts from): the list never asks the engine to count each chat.
 */
export function chatUse(
  task: Task,
  usage: TaskUsage | undefined,
  cloud: CloudModel[],
  engine: EngineState | null
): ChatUse {
  const tokens = Math.ceil((usage?.chars ?? 0) / 4)
  const id = task.model.startsWith(CLOUD_MODEL_PREFIX)
    ? task.model.slice(CLOUD_MODEL_PREFIX.length)
    : null
  const known = id ? cloud.find((m) => m.id === id) : undefined
  const limit = known?.contextLength || null
  const percent = limit ? Math.min(100, Math.round((tokens / limit) * 100)) : null
  const others = (usage?.agents ?? []).filter((a) => a !== task.agent)
  return {
    percent,
    level: percent === null || percent < 70 ? 'ok' : percent < 90 ? 'warn' : 'full',
    tokens,
    cost: smallUsd(task.costUsd),
    model:
      task.model === FREE_MODEL
        ? 'No AI'
        : known
          ? shortModelName(known.name)
          : modelName(task.model, engine).replace(/^[^/]+\//, ''),
    agents: [task.agent, ...others]
  }
}
