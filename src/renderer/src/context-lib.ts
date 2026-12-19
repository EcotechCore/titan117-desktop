// The context meter beside the message box (decisions §98): how full the model's context is,
// and with what. Messages and tool calls are counted from the chat; the rest is what the
// runtime measured on the task's last model call (GET /v1/tasks/:id/context). About four
// characters make a token, as the Task tab has always counted. No model is asked.
import type { ContextParts, StoredMessage } from '../../shared/protocol'

export type ContextPart = 'system' | 'memory' | 'tools' | 'skills' | 'calls' | 'messages'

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
  calls: 'Tool calls and results',
  messages: 'Messages'
}

const tokens = (chars: number): number => Math.ceil(chars / 4)

export function contextView(
  messages: StoredMessage[],
  measured: ContextParts | null,
  limit: number | null
): ContextView {
  let said = 0
  let calls = 0
  for (const { message } of messages) {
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
 * "Compact now" without a model (decisions §98): a new chat that starts from the request and
 * the latest answer only, so the next step carries a small context. The words are put in the
 * message box for the user to read, change and send; nothing is sent by itself.
 */
export function compactBrief(title: string, messages: StoredMessage[], max = 2400): string {
  const first = messages.find((m) => m.message.role === 'user')?.message
  const last = [...messages]
    .reverse()
    .find((m) => m.message.role === 'assistant' && m.message.text.trim())?.message
  const cut = (text: string, n: number): string =>
    text.length > n ? `${text.slice(0, n).trimEnd()}…` : text
  const parts = [`Carrying on from the chat “${title}”.`]
  if (first && first.role === 'user')
    parts.push(`What I asked:\n${cut(first.text.trim(), max / 3)}`)
  if (last && last.role === 'assistant')
    parts.push(`Where it got to:\n${cut(last.text.trim(), (max * 2) / 3)}`)
  parts.push('Next: ')
  return parts.join('\n\n')
}
