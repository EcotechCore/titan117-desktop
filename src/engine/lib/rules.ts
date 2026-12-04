/**
 * The user's own rules (decisions §77): who Titan117 may write to and how much
 * money an action may move. Settings on this laptop, set only in the window,
 * all off by default. A rule only ever adds a question or a stop: it never
 * skips an approval, and it never loosens a cost limit.
 *
 * When a rule can't tell (no address, no amount, another currency) it asks,
 * even under "never". Under "never" a clear break is refused, and the refusal
 * names the rule and tells the agent not to try another way.
 */
import type { Assessment } from '../tools/lib/define-tool'
import { amounts, parseNumber } from './automation/events'
import { getMeta, setMeta, type Db } from './db'

import type { RuleMode, Rules } from '../../shared/protocol'

export type { RuleMode, Rules }

export const NO_RULES: Rules = {
  people: { mode: 'off', allowed: [] },
  money: { mode: 'off', limit: null, currency: 'EUR' }
}

export class RuleError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RuleError'
  }
}

const MODES: RuleMode[] = ['off', 'ask', 'never']
const ADDRESS = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/
const DOMAIN = /^@?([a-z0-9-]+\.)+[a-z]{2,}$/i

/** Check rules from the window. */
export function checkRules(input: unknown): Rules {
  const from = (input ?? {}) as Record<string, Record<string, unknown> | undefined>
  const mode = (value: unknown): RuleMode => {
    if (value === undefined) return 'off'
    if (!MODES.includes(value as RuleMode)) throw new RuleError('A rule is off, ask or never.')
    return value as RuleMode
  }
  const raw = from.people?.allowed ?? []
  if (!Array.isArray(raw) || raw.length > 500)
    throw new RuleError('The people are a list of at most 500.')
  const allowed = [
    ...new Set(raw.map((a) => String(a).trim().toLowerCase().replace(/^@/, '')).filter(Boolean))
  ]
  for (const a of allowed)
    if (!ADDRESS.test(a) && !DOMAIN.test(a))
      throw new RuleError(`"${a.slice(0, 80)}" is not an email address or a domain like firm.com.`)
  const limit = from.money?.limit
  if (limit !== null && limit !== undefined && (typeof limit !== 'number' || !(limit >= 0)))
    throw new RuleError('The money limit is an amount, 0 or more, or empty.')
  const currency = String(from.money?.currency ?? 'EUR')
    .trim()
    .toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) throw new RuleError('The currency is a code like EUR or USD.')
  const money = {
    mode: mode(from.money?.mode),
    limit: typeof limit === 'number' ? limit : null,
    currency
  }
  if (money.mode !== 'off' && money.limit === null)
    throw new RuleError('Give the money limit, or turn the rule off.')
  return { people: { mode: mode(from.people?.mode), allowed }, money }
}

export interface RuleVerdict {
  /** A clear break under "never": nothing runs. */
  refuse?: string
  /** Asks every time, with this added to the card. */
  ask?: string
}

/** A call, as the rules see it. */
export interface RuleCall {
  tool: string
  input: Record<string, unknown>
  assessment: Assessment
  /** A tool from a connected service (MCP). */
  connector?: boolean
}

const WHERE = 'Setup → Your rules'
const DONT_RETRY = 'Do not try another way to do it: tell the user.'

/** Keys that name who a message goes to. */
const RECIPIENT_KEY =
  /^(to|cc|bcc|recipients?|attendees?|invitees?|guests?|participants?|send_?to|reply_?to)$/i
/** Connector tools that write to someone even when no address shows. */
const MESSAGE_VERB =
  /(^|_|-)(send|reply|forward|invite|share|post|message|email|mail|notify|comment|tweet)(_|-|$)/i
/** Connector tools that move money. */
const MONEY_VERB =
  /(^|_|-)(pay|payment|payments|charge|refund|transfer|payout|invoice|invoices|order|purchase|checkout|subscription|subscribe|bill|billing|quote|price|prices)(_|-|$)/i
const AMOUNT_KEY = /^(amount|total|price|sum|value|cost|unit_amount|amount_due|subtotal)$/i
const CURRENCY_KEY = /^currency(_code)?$/i
const EMAIL = /[^\s<>"'(),;:]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi
/** A command that mails, or that moves money through an API. */
const MAIL_COMMAND = /send-mailmessage|sendmail|\bsmtp|mailto:|\bmail\s+-s\b/i
const MONEY_COMMAND =
  /\b(charges?|refunds?|payouts?|transfers?|payment_intents|payments|checkout|invoices?)\b/i
const COMMANDS = new Set(['run_command', 'run_code', 'server_command', 'code_command'])
/** Built-in tools that write to people. */
const LIST_SENDS = new Set(['newsletter_send', 'sequence_save'])

function walk(
  value: unknown,
  visit: (key: string, value: unknown, siblings: Record<string, unknown>) => void,
  depth = 0
): void {
  if (depth > 6 || !value || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const v of value.slice(0, 200)) walk(v, visit, depth + 1)
    return
  }
  const record = value as Record<string, unknown>
  for (const [k, v] of Object.entries(record)) {
    visit(k, v, record)
    walk(v, visit, depth + 1)
  }
}

function emailsIn(value: unknown): string[] {
  const out: string[] = []
  const add = (v: unknown): void => {
    if (typeof v === 'string') for (const m of v.matchAll(EMAIL)) out.push(m[0].toLowerCase())
    else if (Array.isArray(v)) v.forEach(add)
    else if (v && typeof v === 'object') Object.values(v).forEach(add)
  }
  add(value)
  return [...new Set(out)]
}

export function addressAllowed(address: string, allowed: string[]): boolean {
  const a = address.toLowerCase()
  const domain = a.split('@')[1] ?? ''
  return allowed.some((rule) =>
    rule.includes('@') ? rule === a : domain === rule || domain.endsWith(`.${rule}`)
  )
}

/** The amounts an action names, with what is known about them. */
function moneyIn(
  input: Record<string, unknown>
): { value: number; currency: string | null; minor: boolean }[] {
  const found: { value: number; currency: string | null; minor: boolean }[] = []
  walk(input, (key, value, siblings) => {
    if (!AMOUNT_KEY.test(key)) return
    const sibling = Object.entries(siblings).find(([k]) => CURRENCY_KEY.test(k))?.[1]
    const currency = typeof sibling === 'string' ? sibling.toUpperCase() : null
    if (typeof value === 'number' && Number.isFinite(value))
      // Some services (Stripe) give amounts in cents: a whole number may be either.
      found.push({ value, currency, minor: Number.isInteger(value) })
    else if (typeof value === 'string') {
      const named = amounts(value)
      if (named.length) named.forEach((a) => found.push({ ...a, minor: false }))
      else {
        const n = parseNumber(value.trim())
        if (n !== null) found.push({ value: n, currency, minor: false })
      }
    }
  })
  walk(input, (key, value) => {
    if (typeof value === 'string' && !AMOUNT_KEY.test(key))
      amounts(value).forEach((a) => found.push({ ...a, minor: false }))
  })
  return found
}

/** Why the money rule asks or refuses this amount, or null when it is under the limit. */
export function moneyVerdict(
  rule: Rules['money'],
  found: { value: number; currency: string | null; minor: boolean }[]
): RuleVerdict | null {
  if (rule.mode === 'off' || rule.limit === null) return null
  const limit = `${rule.limit} ${rule.currency}`
  const ask = (why: string): RuleVerdict => ({
    ask: `Your money rule (over ${limit} asks${rule.mode === 'never' ? ', clearly over is refused' : ''}): ${why}`
  })
  if (!found.length) return ask('the amount can’t be seen, so check it before you approve.')
  const other = found.find((f) => f.currency && f.currency !== rule.currency)
  if (other) return ask(`it names ${other.currency}, not ${rule.currency}, so check the amount.`)
  const most = Math.max(...found.map((f) => f.value))
  if (most <= rule.limit) return null
  const surely = found.some(
    (f) => f.value > rule.limit! && (!f.minor || f.value / 100 > rule.limit!)
  )
  if (rule.mode === 'never' && surely)
    return {
      refuse: `your rule "Money" stops anything over ${limit}, and this is ${most}. Nothing ran. ${DONT_RETRY} They can change the limit in ${WHERE}, or do it themselves.`
    }
  return ask(
    surely
      ? `this is ${most}, over your limit.`
      : `this may be ${most} or ${most / 100} (some services count in cents), so check it.`
  )
}

/** What the rules say about one call. */
export function judge(rules: Rules, call: RuleCall): RuleVerdict | null {
  const notes: string[] = []
  const { tool, input, assessment } = call
  const command = COMMANDS.has(tool) && !!assessment.outgoing
  const text = command ? (assessment.outgoing ?? '') : ''

  // Who may be written to.
  const people = rules.people
  if (people.mode !== 'off') {
    const named = `your rule "Who may be written to"`
    let recipients: string[] = []
    let unsure = false
    if (LIST_SENDS.has(tool)) {
      if (people.mode === 'never')
        return {
          refuse: `${named} allows only the people on your list, and a newsletter or sequence goes to everyone on a mailing list. Nothing was sent. ${DONT_RETRY} They can change the rule in ${WHERE}.`
        }
      unsure = true
    } else if (call.connector && assessment.risk !== 'read') {
      walk(input, (key, value) => {
        if (RECIPIENT_KEY.test(key)) recipients.push(...emailsIn(value))
      })
      if (!recipients.length) {
        const any = emailsIn(input)
        if (any.length) {
          recipients = any
          unsure = people.mode === 'never'
        } else if (MESSAGE_VERB.test(tool)) unsure = true
      }
    } else if (command) {
      recipients = emailsIn(text)
      if (!recipients.length && MAIL_COMMAND.test(text)) unsure = true
    }
    const strangers = recipients.filter((r) => !addressAllowed(r, people.allowed))
    if (strangers.length && people.mode === 'never' && !unsure)
      return {
        refuse: `${named} allows only the people on your list, and ${strangers.slice(0, 3).join(', ')} ${strangers.length > 1 ? 'are' : 'is'} not on it. Nothing was sent. ${DONT_RETRY} They can add them in ${WHERE}.`
      }
    if (strangers.length)
      notes.push(
        `Your rule "Who may be written to": ${strangers.slice(0, 3).join(', ')} ${strangers.length > 1 ? 'are' : 'is'} not on your list.`
      )
    else if (unsure)
      notes.push(
        'Your rule "Who may be written to": who this goes to can’t be seen, so check before you approve.'
      )
  }

  // Money.
  if (rules.money.mode !== 'off') {
    const moves =
      (call.connector && assessment.risk !== 'read' && MONEY_VERB.test(tool)) ||
      (command && MONEY_COMMAND.test(text))
    if (moves) {
      const verdict = moneyVerdict(
        rules.money,
        command ? amounts(text).map((a) => ({ ...a, minor: false })) : moneyIn(input)
      )
      if (verdict?.refuse) return verdict
      if (verdict?.ask) notes.push(verdict.ask)
    }
  }
  return notes.length ? { ask: notes.join(' ') } : null
}

/** The money rule on a final step in the browser ("Pay €120"): what its label shows. */
export function judgeLabel(rules: Rules, label: string): RuleVerdict | null {
  if (rules.money.mode === 'off') return null
  const found = amounts(label).map((a) => ({ ...a, minor: false }))
  // A label without an amount already asks as a final step.
  return found.length ? moneyVerdict(rules.money, found) : null
}

/** An assessment that asks every time, never "always", with the rule's note. */
export function stricter(assessment: Assessment, note: string): Assessment {
  return {
    ...assessment,
    risk: assessment.alwaysAsks
      ? assessment.risk === 'read'
        ? 'write'
        : assessment.risk
      : 'external',
    summary: `${assessment.summary} · ${note}`
  }
}

export interface RuleService {
  get(): Rules
  set(next: Rules): void
}

export function createRules(deps: { db: Db }): RuleService {
  return {
    get: () => {
      const saved = getMeta<Partial<Rules>>(deps.db, 'rules', {})
      return {
        people: { ...NO_RULES.people, ...saved.people },
        money: { ...NO_RULES.money, ...saved.money }
      }
    },
    set: (next) => setMeta(deps.db, 'rules', next)
  }
}
