/**
 * Instant phrases (decisions §90.8, §100.10). Inside a running computer-use task, after
 * its plan card, a message from the user that is one of a short list runs with no model
 * call and no credits:
 *
 *     scroll down | scroll up [N]        next tab | previous tab
 *     go back                            again
 *     stop                               open <one of the task's apps>
 *     zoom in | zoom out                 press <key or shortcut>
 *     click | double click | right click (at the pointer)
 *     type "<text>"                      open <web address> | open mailto:…
 *     a little more                      (half of the last scroll, within 15 seconds)
 *
 * Nothing runs here. A phrase becomes the matching `computer_*` call, and the
 * runtime sends that call through the permission layer like a line the model
 * wrote: the app's level, the task's apps, the pause and every card apply. A key,
 * a click or typing that would pay, order or delete asks there (decisions §93), as
 * for the model's own lines; a password field is never typed into.
 *
 * The reader is strict. Anything longer than a phrase ("scroll down and click
 * Send", "open the report and fix it") is a task for the model, not a phrase.
 *
 * The idea, and the shape of the grammar, come from freefall's
 * `src/freefall/instant.py` (MIT; see SOURCES.md). The list is ours and shorter.
 */
import { readOpenTarget } from './open-target'

/** A call a phrase stands for: the same shape as a line's (`computer/lines.ts`). */
export interface PhraseCall {
  name:
    'computer_scroll' | 'computer_key' | 'computer_open_app' | 'computer_click' | 'computer_type'
  input: Record<string, unknown>
}

export type Phrase =
  | { kind: 'call'; call: PhraseCall }
  /** The last phrase's call once more. */
  | { kind: 'again' }
  /** Half of the last scroll, the same way, when it was at most 15 seconds ago. */
  | { kind: 'more' }
  /** Stop the task, as the bar's Stop does. */
  | { kind: 'stop' }

/** The keys the fixed phrases press. `press <key>` presses what the user names. */
export const PHRASE_KEYS = [
  'ctrl+tab',
  'ctrl+shift+tab',
  'alt+left',
  'ctrl+plus',
  'ctrl+minus'
] as const

/** "A little more" follows a scroll by at most this long (freefall's REPEAT_WINDOW_S). */
export const MORE_WITHIN_MS = 15_000

const MAX_PHRASE = 80
/** `type "…"` and `open …` may be longer: the text or the address. */
const MAX_LONG = 640
const MAX_TYPE = 500
const MAX_SCROLL = 20
const MAX_APP_NAME = 40

/** Words in front of or behind a phrase that change nothing. */
const POLITE = /^(?:please\s+|titan[,\s]+|can you\s+|could you\s+)+/i
const POLITE_END = /[\s,]+please$/i
/** Words that make it a task for the model rather than a phrase. */
const TASKY =
  /\b(and|then|in|into|on|onto|to|with|for|from|at|about|after|before|until|so|that|which|if)\b|[,;:!?"']/i
const ARTICLE = /^(a|an|some|this|that|new|it)\b/i
const APP_NAME = /^[\p{L}\p{N} .&+-]+$/u

const SCROLL = /^scroll\s+(up|down)(?:\s+(?:by\s+)?(\d{1,2})(?:\s+(?:times|steps|notches))?)?$/
const TAB = /^(?:(?:go|switch)\s+to\s+)?(?:the\s+)?(next|previous|prev)\s+tab$/
const BACK = /^(?:go\s+)?back$/
const AGAIN = /^(?:again|once\s+more|one\s+more\s+time|do\s+it\s+again)$/
const MORE = /^(?:a\s+(?:little|bit|tad)\s+more|(?:a\s+)?little\s+more|bit\s+more)$/
const STOP = /^(?:stop|stop\s+it|stop\s+now|stop\s+the\s+task)$/
const ZOOM = /^zoom\s+(in|out)$/
const CLICK = /^(double|right)?[\s-]?click(?:\s+(?:here|there|it))?$/
const PRESS = /^(?:press|hit)\s+(?:the\s+)?(.+?)(?:\s+keys?)?$/

/** Every key name `press` takes. A shortcut is up to three modifiers and one of these. */
const KEYS = new Set([
  ...'abcdefghijklmnopqrstuvwxyz0123456789'.split(''),
  ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`),
  'enter',
  'return',
  'tab',
  'escape',
  'esc',
  'space',
  'backspace',
  'delete',
  'del',
  'insert',
  'home',
  'end',
  'pageup',
  'pagedown',
  'up',
  'down',
  'left',
  'right',
  'plus',
  'minus',
  'comma',
  'period'
])
const MODIFIERS = new Set(['ctrl', 'control', 'alt', 'shift'])
const SPOKEN: Record<string, string> = {
  'page up': 'pageup',
  'page down': 'pagedown',
  'arrow up': 'up',
  'arrow down': 'down',
  'arrow left': 'left',
  'arrow right': 'right',
  'up arrow': 'up',
  'down arrow': 'down',
  'left arrow': 'left',
  'right arrow': 'right'
}

/** "ctrl s", "Ctrl+Shift+T", "page down": the keys, joined with +; null when they aren't keys. */
function readKeys(said: string): string | null {
  let words = said.toLowerCase().trim()
  for (const [spoken, name] of Object.entries(SPOKEN)) words = words.replace(spoken, name)
  const parts = words
    .split(/[\s+]+/)
    .filter(Boolean)
    .map((p) => (p === 'control' ? 'ctrl' : p === 'return' ? 'enter' : p === 'esc' ? 'escape' : p))
  if (!parts.length || parts.length > 4) return null
  const last = parts[parts.length - 1]
  const mods = parts.slice(0, -1)
  if (!KEYS.has(last) && !MODIFIERS.has(last)) return null
  if (!mods.every((m) => MODIFIERS.has(m)) || new Set(mods).size !== mods.length) return null
  return parts.join('+')
}

/** "type "March totals"": the text between the quotes. */
function quoted(text: string): string | null {
  const t = text.trim()
  const pairs: [string, string][] = [
    ['"', '"'],
    ['“', '”'],
    ["'", "'"]
  ]
  for (const [open, close] of pairs)
    if (t.length >= 2 && t.startsWith(open) && t.endsWith(close)) return t.slice(1, -1)
  return null
}

/** The phrase a message is, or null: then it is an ordinary message. */
export function matchPhrase(message: string): Phrase | null {
  if (typeof message !== 'string' || message.length > MAX_LONG || /[\r\n]/.test(message.trim()))
    return null
  const request = message.trim().replace(POLITE, '').replace(POLITE_END, '').trim()

  // Typing and opening carry text: read before the end of the sentence is trimmed.
  const typing = /^type\s+(.+)$/is.exec(request)
  if (typing) {
    const text = quoted(typing[1])
    if (text === null || !text || text.length > MAX_TYPE || /[\r\n\t]/.test(text)) return null
    return { kind: 'call', call: { name: 'computer_type', input: { text } } }
  }
  const opening = /^open\s+(.+)$/is.exec(request)
  if (opening) {
    const inQuotes = quoted(opening[1])
    const rest = (inQuotes ?? opening[1]).trim()
    // One word that isn't a plain name: an address, a draft or a folder (decisions §100.10).
    if (inQuotes !== null || !/\s/.test(rest)) {
      const read = readOpenTarget(rest.replace(/\.$/, '') || rest)
      if (read.kind === 'web' || read.kind === 'mail' || read.kind === 'folder')
        return {
          kind: 'call',
          call: {
            name: 'computer_open_app',
            input: { app: read.kind === 'folder' ? read.path : read.url }
          }
        }
      // Another scheme: the tool says why it isn't opened, instead of the model guessing.
      if (read.kind === 'refused' && /^[a-z][a-z0-9+.-]*:/i.test(rest))
        return { kind: 'call', call: { name: 'computer_open_app', input: { app: rest } } }
    }
  }

  if (request.length > MAX_PHRASE) return null
  const said = request.replace(/[.!\s]+$/, '').trim()
  if (!said) return null
  const low = said.toLowerCase().replace(/\s+/g, ' ')

  if (STOP.test(low)) return { kind: 'stop' }
  if (AGAIN.test(low)) return { kind: 'again' }
  if (MORE.test(low)) return { kind: 'more' }

  const scroll = SCROLL.exec(low)
  if (scroll) {
    const amount = scroll[2] === undefined ? null : Number(scroll[2])
    if (amount !== null && (amount < 1 || amount > MAX_SCROLL)) return null
    return {
      kind: 'call',
      call: {
        name: 'computer_scroll',
        // No point and no control: the window in front, which must be one of the task's apps.
        input: { direction: scroll[1], ...(amount === null ? {} : { amount }) }
      }
    }
  }

  const tab = TAB.exec(low)
  if (tab)
    return {
      kind: 'call',
      call: {
        name: 'computer_key',
        input: { keys: tab[1] === 'next' ? 'ctrl+tab' : 'ctrl+shift+tab' }
      }
    }

  if (BACK.test(low))
    return { kind: 'call', call: { name: 'computer_key', input: { keys: 'alt+left' } } }

  const zoom = ZOOM.exec(low)
  if (zoom)
    return {
      kind: 'call',
      call: { name: 'computer_key', input: { keys: zoom[1] === 'in' ? 'ctrl+plus' : 'ctrl+minus' } }
    }

  const click = CLICK.exec(low)
  if (click)
    return {
      kind: 'call',
      call: {
        name: 'computer_click',
        // Where the pointer is now: the user's own pointer, put there by them.
        input: {
          pointer: true,
          ...(click[1] === 'right' ? { button: 'right' } : {}),
          ...(click[1] === 'double' ? { clicks: 2 } : {})
        }
      }
    }

  const press = PRESS.exec(low)
  if (press) {
    const keys = readKeys(press[1])
    return keys ? { kind: 'call', call: { name: 'computer_key', input: { keys } } } : null
  }

  const open = /^open\s+(.+)$/i.exec(said)
  if (open) {
    const name = open[1]
      .replace(/^(the|my)\s+/i, '')
      .replace(/\s+(app|application|window)$/i, '')
      .trim()
    if (
      !name ||
      name.length > MAX_APP_NAME ||
      name.split(/\s+/).length > 4 ||
      !APP_NAME.test(name) ||
      ARTICLE.test(name) ||
      TASKY.test(name)
    )
      return null
    // Which apps are the task's is the tool's to say: anything else is refused there.
    return { kind: 'call', call: { name: 'computer_open_app', input: { app: name } } }
  }
  return null
}

/**
 * "A little more" (decisions §100.10): half of the last scroll, the same way, at the same
 * place, when it ran at most 15 seconds ago. Null: there is none to go on with.
 */
export function littleMore(
  last: { input: Record<string, unknown>; at: number } | null,
  now: number
): PhraseCall | null {
  if (!last || now - last.at < 0 || now - last.at > MORE_WITHIN_MS) return null
  const amount = Number(last.input['amount'] ?? 3)
  const half = Math.max(1, Math.ceil((Number.isFinite(amount) ? amount : 3) / 2))
  return { name: 'computer_scroll', input: { ...last.input, amount: half } }
}
