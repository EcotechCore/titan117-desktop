/**
 * Instant phrases (decisions §90.8). Inside a running computer-use task, after
 * its plan card, a message from the user that is one of a short list runs with
 * no model call and no credits:
 *
 *     scroll down | scroll up [N]        next tab | previous tab
 *     go back                            again
 *     stop                               open <one of the task's apps>
 *
 * Nothing runs here. A phrase becomes the matching `computer_*` call, and the
 * runtime sends that call through the permission layer like a line the model
 * wrote: the app's level, the task's apps, the pause and every card apply.
 * A phrase never presses a final step: the keys it can press are listed below,
 * and none of them is Enter, Space, Delete or a shortcut that sends.
 *
 * The reader is strict. Anything longer than a phrase ("scroll down and click
 * Send", "open the report and fix it") is a task for the model, not a phrase.
 *
 * The idea, and the shape of the grammar, come from freefall's
 * `src/freefall/instant.py` (MIT; see SOURCES.md). The list is ours and shorter.
 */

/** A call a phrase stands for: the same shape as a line's (`computer/lines.ts`). */
export interface PhraseCall {
  name: 'computer_scroll' | 'computer_key' | 'computer_open_app'
  input: Record<string, unknown>
}

export type Phrase =
  | { kind: 'call'; call: PhraseCall }
  /** The last phrase's call once more. */
  | { kind: 'again' }
  /** Stop the task, as the bar's Stop does. */
  | { kind: 'stop' }

/** Every key a phrase can press. None is a final step (decisions §89.3). */
export const PHRASE_KEYS = ['ctrl+tab', 'ctrl+shift+tab', 'alt+left'] as const

const MAX_PHRASE = 80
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
const STOP = /^(?:stop|stop\s+it|stop\s+now|stop\s+the\s+task)$/

/** The phrase a message is, or null: then it is an ordinary message. */
export function matchPhrase(message: string): Phrase | null {
  if (typeof message !== 'string' || message.length > MAX_PHRASE || /[\r\n]/.test(message.trim()))
    return null
  const said = message
    .trim()
    .replace(POLITE, '')
    .replace(/[.!\s]+$/, '')
    .replace(POLITE_END, '')
    .trim()
  if (!said) return null
  const low = said.toLowerCase().replace(/\s+/g, ' ')

  if (STOP.test(low)) return { kind: 'stop' }
  if (AGAIN.test(low)) return { kind: 'again' }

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
