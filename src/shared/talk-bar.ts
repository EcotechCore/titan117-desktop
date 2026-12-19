/**
 * The talk bar (decisions §100.5): what it shows and what its buttons ask for. The window
 * that records sends a view; the bar sends back an action. Both are checked here, so a page
 * can't put anything else on the bar or ask the window for anything else. No React, no Node.
 */

/**
 * `listening`: the live level and what was heard so far. `typing`: Type instead, a text
 * field (the one state in which the bar may take the keyboard). `speaking`: an answer read
 * aloud (§100.8), with Stop. `note`: one sentence, for a moment (heard nothing, no microphone).
 */
export type TalkBarState = 'listening' | 'transcribing' | 'typing' | 'speaking' | 'note'

export interface TalkBarView {
  state: TalkBarState
  /** The microphone's level, 0 to 1. */
  level: number
  /** What was heard so far: an early draft, or the words. */
  heard: string
  draft: boolean
  /** For `note` and `speaking`. */
  note: string
  /** The talk key, as shown ("Ctrl + Alt + T"), or empty when it is off. */
  shortcut: string
}

export type TalkBarAction =
  | { kind: 'send' }
  | { kind: 'stop' }
  | { kind: 'type' }
  | { kind: 'typed'; text: string }
  | { kind: 'close' }

const STATES: readonly TalkBarState[] = ['listening', 'transcribing', 'typing', 'speaking', 'note']
const MAX_TEXT = 2000

/** Text without control characters (a tab and a new line stay), cut to `max`. */
const text = (value: unknown, max = MAX_TEXT): string =>
  typeof value === 'string'
    ? [...value]
        .filter((c) => c === '\t' || c === '\n' || c.charCodeAt(0) >= 32)
        .join('')
        .slice(0, max)
    : ''

/** A view from the window, or null for "no bar". */
export function readTalkBarView(raw: unknown): TalkBarView | null {
  if (!raw || typeof raw !== 'object') return null
  const v = raw as Record<string, unknown>
  if (!STATES.includes(v.state as TalkBarState)) return null
  const level = typeof v.level === 'number' && Number.isFinite(v.level) ? v.level : 0
  return {
    state: v.state as TalkBarState,
    level: Math.max(0, Math.min(1, level)),
    heard: text(v.heard),
    draft: v.draft === true,
    note: text(v.note, 400),
    shortcut: text(v.shortcut, 60)
  }
}

/** An action from the bar's page; anything else is dropped. */
export function readTalkBarAction(raw: unknown): TalkBarAction | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Record<string, unknown>
  switch (a.kind) {
    case 'send':
    case 'stop':
    case 'type':
    case 'close':
      return { kind: a.kind }
    case 'typed': {
      const words = text(a.text).trim()
      return words ? { kind: 'typed', text: words } : null
    }
    default:
      return null
  }
}
