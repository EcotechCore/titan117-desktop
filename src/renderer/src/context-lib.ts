// The context meter beside the message box (decisions §98): how full the model's context is,
// and with what. Messages and tool calls are counted from the chat; the rest is what the
// runtime measured on the task's last model call (GET /v1/tasks/:id/context). About four
// characters make a token, as the Task tab has always counted. No model is asked.
//
// After a compaction (decisions §107.2) a model reads a summary in place of the older
// messages, so only the summary and the messages after it are counted.
import type { Compaction, ContextParts, StoredMessage } from '../../shared/protocol'

export type ContextPart =
  'system' | 'memory' | 'tools' | 'skills' | 'summary' | 'calls' | 'messages'

export interface ContextView {
  /** Tokens in use, all parts together. */
  used: number
  /** The model's context window, when known. */
  limit: number | null
  /** 0–100, when the limit is known. */
  percent: number | null
  parts: { id: ContextPart; label: string; tokens: number }[]
  /** Whether the system, memory, tools and skills parts were measured (the task ran a step). */
  measured: boolean
  /** green under 60%, amber under 85%, red from 85%. */
  level: 'ok' | 'warn' | 'full'
}

export const PART_LABELS: Record<ContextPart, string> = {
  system: 'System prompt',
  memory: 'Memory',
  tools: 'Tools',
  skills: 'Skills and agents',
  summary: 'Summary of earlier messages',
  calls: 'Tool calls and results',
  messages: 'Messages'
}

const tokens = (chars: number): number => Math.ceil(chars / 4)

/** The compaction a model reads from: the one that covers the most. */
export function lastCompaction(compactions: Compaction[] | undefined): Compaction | null {
  let last: Compaction | null = null
  for (const c of compactions ?? [])
    if (
      !last ||
      c.upToSeq > last.upToSeq ||
      (c.upToSeq === last.upToSeq && c.createdAt >= last.createdAt)
    )
      last = c
  return last
}

export function contextView(
  messages: StoredMessage[],
  measured: ContextParts | null,
  limit: number | null,
  compaction: Compaction | null = null
): ContextView {
  let said = 0
  let calls = 0
  // What stands in for the older part: the user's own words (shortened, as the engine
  // copies them) and the notes.
  let asked = 0
  for (const { message, seq } of messages) {
    if (compaction && seq <= compaction.upToSeq) {
      if (message.role === 'user') asked += Math.min(message.text.length, 1200)
      continue
    }
    if (message.role === 'user') said += message.text.length
    else if (message.role === 'tool') calls += message.output.length
    else if (!message.free) {
      // A free action's answer is shown, never sent to a model (decisions §73).
      said += message.text.length
      calls += message.toolCalls?.length ? JSON.stringify(message.toolCalls).length : 0
    }
  }
  const sizes: Record<ContextPart, number> = {
    system: tokens(measured?.system ?? 0),
    memory: tokens(measured?.memory ?? 0),
    tools: tokens(measured?.tools ?? 0),
    skills: tokens(measured?.skills ?? 0),
    summary: compaction ? tokens(compaction.summary.length + Math.min(asked, 10_000) + 600) : 0,
    calls: tokens(calls),
    messages: tokens(said)
  }
  const used = Object.values(sizes).reduce((a, b) => a + b, 0)
  const percent = limit ? Math.min(100, Math.round((used / limit) * 100)) : null
  return {
    used,
    limit,
    percent,
    measured: measured !== null,
    parts: (Object.keys(PART_LABELS) as ContextPart[]).map((id) => ({
      id,
      label: PART_LABELS[id],
      tokens: sizes[id]
    })),
    level: percent === null || percent < 60 ? 'ok' : percent < 85 ? 'warn' : 'full'
  }
}

/** "12.4k", "850", "1.2M". */
export function tokenCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k`
  return String(n)
}

/**
 * Whether "Compact" may have something to do (decisions §107.3): at least a request, its
 * answer and one more message since the last compaction. The engine has the last word.
 */
export function canCompact(messages: StoredMessage[], compaction: Compaction | null): boolean {
  return messages.filter((m) => m.seq > (compaction?.upToSeq ?? 0)).length >= 3
}

/** How many messages a compaction stands in for, counting from the one before it. */
export function compactedCount(
  messages: StoredMessage[],
  compaction: Compaction,
  before: Compaction | null
): number {
  return messages.filter((m) => m.seq <= compaction.upToSeq && m.seq > (before?.upToSeq ?? 0))
    .length
}
