/**
 * Preferences the user states are remembered by themselves (decisions §100.3, ideas from
 * freefall's `Memory.swift`, MIT): "I use Edge", "always reply in Romanian", "remember that
 * our VAT number is in the Finance folder".
 *
 * Only ever called on the user's own words, typed or spoken at the laptop (the task routes
 * of the window). Never on a page, a file, an email, the screen, a tool's result or a paired
 * device's message: nothing else calls it.
 *
 * A small local check decides first. Only when it can't tell does the task's model get one
 * short question (PREFERENCE_QUESTION), after the task's run, counted in the task's cost.
 */
import { looksLikeSecret } from '../app-notes'

export const MAX_PREFERENCE_CHARS = 200

export type PreferenceVerdict = { kind: 'yes'; line: string } | { kind: 'no' } | { kind: 'unsure' }

/**
 * Clearly a lasting preference. `rest`: what follows the opening words is kept ("remember
 * that X"); `clause`: the whole clause; `short`: the clause up to its first comma ("I use
 * Edge, open example.com" keeps "I use Edge").
 */
const STRONG: { re: RegExp; keep: 'rest' | 'clause' | 'short' }[] = [
  { re: /^(?:please\s+)?remember(?:\s+that)?\s+(.+)$/i, keep: 'rest' },
  { re: /^(?:te\s+rog\s+)?(?:ține|tine)\s+minte(?:\s+(?:că|ca))?\s+(.+)$/i, keep: 'rest' },
  {
    re: /^(?:from now on|going forward|in future|in the future|de acum (?:înainte|inainte))[,:]?\s+(.+)$/i,
    keep: 'rest'
  },
  { re: /^(?:always|never)\s+.+$/i, keep: 'clause' },
  { re: /^(?:întotdeauna|intotdeauna|mereu|niciodată|niciodata)\s+.+$/i, keep: 'clause' },
  { re: /^i\s+(?:always\s+|usually\s+)?(?:use|prefer|work in|work with)\s+.+$/i, keep: 'short' },
  { re: /^i(?:'m| am)\s+using\s+.+$/i, keep: 'short' },
  { re: /^(?:eu\s+)?(?:folosesc|prefer|lucrez în|lucrez in)\s+.+$/i, keep: 'short' },
  { re: /^(?:call me|my name is|spune-mi|numele meu este)\s+.+$/i, keep: 'short' }
]

/** Maybe a preference: the model is asked. */
const WEAK =
  /\b(prefer|preferably|usually|by default|my (?:favourite|favorite|default|usual)|our (?:company|office|team)\b.*\bis\b|we (?:always|never|use)|i like|i don't like|i do not like|i hate)\b/i

/** One sentence or clause at a time; questions are never preferences. */
function clauses(text: string): string[] {
  return text
    .split(/(?<=[.!?;])\s+|\n+|,\s+(?:and|but|also)\s+|\s+and\s+(?=(?:always|never|remember)\b)/i)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** A clause as a memory line: one line, capitalised, ending without its full stop. */
function asLine(raw: string): string {
  const line = raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!]+$/, '')
  return line.charAt(0).toUpperCase() + line.slice(1)
}

/** A preference line the store may keep, or null: one line, short, nothing secret. */
export function cleanPreference(raw: string): string | null {
  const line = asLine(raw.split('\n')[0] ?? '')
  if (!line || line.length > MAX_PREFERENCE_CHARS) return null
  if (looksLikeSecret(line)) return null
  if (!/[\p{L}]/u.test(line)) return null
  return line
}

/** What the user's message says about a lasting preference. */
export function statedPreference(text: string): PreferenceVerdict {
  const all = text.trim()
  if (!all || all.length > 1000) return { kind: 'no' }
  let unsure = false
  for (const clause of clauses(all)) {
    if (clause.endsWith('?')) continue
    // "do you remember…", "can you remember…" are questions, whatever the punctuation.
    if (/^(do|can|could|did|will|would)\s+you\b/i.test(clause)) continue
    for (const { re, keep } of STRONG) {
      const match = re.exec(clause)
      if (!match) continue
      const line = cleanPreference(
        keep === 'rest' ? match[1] : keep === 'short' ? clause.split(/,\s/)[0] : clause
      )
      // Strong but secret, or too long: nothing is saved, and nothing is asked.
      if (!line) return { kind: 'no' }
      return { kind: 'yes', line }
    }
    if (WEAK.test(clause)) unsure = true
  }
  return unsure ? { kind: 'unsure' } : { kind: 'no' }
}

/** The one question the model gets when the local check can't tell. */
export const PREFERENCE_QUESTION = [
  'You decide whether a message from the user states a lasting preference or fact about them or their company that an assistant should remember for future tasks.',
  'Answer with exactly NO, or with that preference as one short line in the user’s own words (at most 200 characters).',
  'A one-off request is NO. Never include a password, key, code or card number.'
].join('\n')

/** The model's answer to PREFERENCE_QUESTION, as a line to keep or null. */
export function readPreferenceAnswer(answer: string): string | null {
  const first = answer.trim().split('\n')[0]?.trim() ?? ''
  if (!first || /^no\b\.?$/i.test(first)) return null
  return cleanPreference(first.replace(/^["“']|["”']$/g, ''))
}

const TOPICS: [topic: string, pattern: RegExp][] = [
  ['browser', /\b(edge|chrome|firefox|brave|opera|safari|browser)\b/i],
  [
    'language',
    /\b(english|romanian|română|romana|german|french|spanish|italian|dutch|portuguese|polish|hungarian|language|limba)\b/i
  ],
  ['name', /^(call me|my name is|spune-mi|numele meu)\b/i],
  ['signature', /\b(sign|signature|semn[aă]tur[aă])\b/i],
  ['mail', /\b(outlook|gmail|thunderbird|mail app)\b/i],
  ['currency', /\b(eur|euro|usd|dollars?|ron|lei|gbp|pounds?)\b/i]
]

/** What a preference is about, when a newer one should replace it; null when it can't tell. */
export function preferenceTopic(line: string): string | null {
  // A signature or a name wins over the browser or language words inside it.
  for (const topic of ['name', 'signature'])
    if (TOPICS.find(([t]) => t === topic)![1].test(line)) return topic
  return TOPICS.find(([, pattern]) => pattern.test(line))?.[0] ?? null
}
