/**
 * Events (decisions §76): what a source (mailbox, calendar, connector,
 * repository) has that is new, and the conditions that decide, without AI,
 * whether anything runs at all.
 *
 * Pure: no clock, no storage, no network. Everything in an item is data from
 * outside. It is compared and shown, never followed as an instruction.
 */
import { createHash } from 'node:crypto'

import { AutomationError } from './error'

export interface EventItem {
  /** The same thing has the same id at the next look. */
  id: string
  title: string
  from?: string
  at?: number
  text?: string
}

export type ConditionField = 'from' | 'title' | 'text' | 'amount'
export type ConditionOp = 'contains' | 'not' | 'over' | 'under'

export interface Condition {
  field: ConditionField
  op: ConditionOp
  value: string
}

export type EventSource =
  | { type: 'mail'; connector: string }
  | { type: 'calendar'; connector: string; what: 'new' | 'starting'; minutes?: number }
  /** A connector's reading tool; its list is compared with the last one. */
  | { type: 'connector'; connector: string; tool: string; input?: Record<string, unknown> }
  | { type: 'repository'; repo: string; what: 'commits' | 'issues' | 'pulls' | 'releases' }

export const MAX_CONDITIONS = 5
/** How many ids a trigger remembers. */
export const MAX_SEEN = 2000
export const MAX_ITEMS = 100
const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/
const CURRENCY = '€|\\$|£|lei|ron|eur|euro|usd|gbp|chf|pln|huf|czk|bgn|sek|nok|dkk|cad|aud|jpy|inr'

export function hash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 24)
}

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** "1.234,56", "1,234.56" and "1 234" as a number; null when it isn't one. */
export function parseNumber(raw: string): number | null {
  let s = raw.replace(/[\s\u00a0\u202f']/g, '')
  if (!/^\d[\d.,]*$/.test(s)) return null
  const dot = s.lastIndexOf('.')
  const comma = s.lastIndexOf(',')
  if (dot >= 0 && comma >= 0) {
    const decimal = dot > comma ? '.' : ','
    s = s.split(decimal === '.' ? ',' : '.').join('')
    s = s.replace(decimal, '.')
  } else {
    const mark = dot >= 0 ? '.' : comma >= 0 ? ',' : ''
    if (mark) {
      const parts = s.split(mark)
      // "1.234" and "1,234,567" are thousands; "12.5" and "12,50" are decimals.
      const thousands = parts.length > 2 || (parts[1].length === 3 && parts[0] !== '0')
      s = thousands ? parts.join('') : parts.join('.')
    }
  }
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const currencyName = (raw: string): string => {
  const c = raw.toLowerCase()
  return { '€': 'EUR', euro: 'EUR', $: 'USD', '£': 'GBP', lei: 'RON' }[c] ?? c.toUpperCase()
}

const NUMBER = "\\d{1,3}(?:[ .,'\\u00a0\\u202f]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?"
const MONEY = new RegExp(
  `(?:(?<![\\p{L}\\d])(${CURRENCY})\\s{0,2}(${NUMBER})(?!\\d)|(?<![\\d.,])(${NUMBER})\\s{0,2}(${CURRENCY})(?![\\p{L}\\d]))`,
  'giu'
)

/** Every amount of money written in a text, with its currency. A bare number isn't money. */
export function amounts(text: string): { value: number; currency: string }[] {
  const out: { value: number; currency: string }[] = []
  for (const m of text.slice(0, 50_000).matchAll(MONEY)) {
    const value = parseNumber(m[2] ?? m[3])
    if (value !== null) out.push({ value, currency: currencyName(m[1] ?? m[4]) })
    if (out.length >= 200) break
  }
  return out
}

function limit(value: string): { value: number; currency: string | null } | null {
  const m = new RegExp(`^\\s*(${NUMBER})\\s*(${CURRENCY})?\\s*$`, 'iu').exec(value)
  const n = m ? parseNumber(m[1]) : null
  return m && n !== null ? { value: n, currency: m[2] ? currencyName(m[2]) : null } : null
}

/** Check conditions from a model or the window. */
export function checkConditions(input: unknown): Condition[] {
  if (input === undefined || input === null) return []
  if (!Array.isArray(input)) throw new AutomationError('Conditions are a list.')
  if (input.length > MAX_CONDITIONS)
    throw new AutomationError(`At most ${MAX_CONDITIONS} conditions.`)
  return input.map((raw) => {
    const c = (raw ?? {}) as Record<string, unknown>
    const value = String(c.value ?? '').trim()
    if (!value || value.length > 200) throw new AutomationError('A condition needs a value.')
    if (c.field === 'amount') {
      if (c.op !== 'over' && c.op !== 'under')
        throw new AutomationError('An amount is "over" or "under".')
      if (!limit(value))
        throw new AutomationError('Give the amount as a number, like 500 or 500 EUR.')
      return { field: 'amount', op: c.op, value }
    }
    if (c.field !== 'from' && c.field !== 'title' && c.field !== 'text')
      throw new AutomationError('A condition looks at "from", "title", "text" or "amount".')
    if (c.op !== 'contains' && c.op !== 'not')
      throw new AutomationError('Text "contains" something, or does "not".')
    return { field: c.field, op: c.op, value }
  })
}

/** Every condition holds for this item. What can't be told (no amount) doesn't hold. */
export function matches(item: EventItem, conditions: Condition[]): boolean {
  return conditions.every((c) => {
    if (c.field === 'amount') {
      const want = limit(c.value)
      if (!want) return false
      const found = amounts(`${item.title}\n${item.text ?? ''}`).filter(
        (a) => !want.currency || a.currency === want.currency
      )
      if (!found.length) return false
      const most = Math.max(...found.map((a) => a.value))
      return c.op === 'over' ? most > want.value : most < want.value
    }
    let hay =
      c.field === 'from'
        ? (item.from ?? '')
        : c.field === 'title'
          ? item.title
          : `${item.title}\n${item.text ?? ''}`
    // An address is compared with the address, not with the name a sender chose.
    if (c.field === 'from' && c.value.includes('@')) {
      const address = /<([^<>]+)>\s*$/.exec(hay)
      if (address) hay = address[1]
    }
    const has = plain(hay).includes(plain(c.value))
    return c.op === 'contains' ? has : !has
  })
}

export function describeCondition(c: Condition): string {
  if (c.field === 'amount') return `the amount is ${c.op} ${c.value}`
  const field = { from: 'the sender', title: 'the title', text: 'the text' }[c.field]
  return `${field} ${c.op === 'contains' ? 'contains' : "doesn't contain"} "${c.value}"`
}

/** Check an event source from a model or the window. Whether it exists is checked by the hub. */
export function checkSource(input: unknown): EventSource {
  const s = (input ?? {}) as Record<string, unknown>
  const connector = String(s.connector ?? '').trim()
  if (s.type === 'repository') {
    const repo = String(s.repo ?? '')
      .trim()
      .replace(/^https:\/\/github\.com\//i, '')
      .replace(/(\.git)?\/?$/, '')
    if (!REPO.test(repo) || repo.split('/')[1].startsWith('.'))
      throw new AutomationError('Give the GitHub repository as owner/name.')
    if (!['commits', 'issues', 'pulls', 'releases'].includes(String(s.what)))
      throw new AutomationError('Look for "commits", "issues", "pulls" or "releases".')
    return { type: 'repository', repo, what: s.what as 'commits' }
  }
  if (!['mail', 'calendar', 'connector'].includes(String(s.type)))
    throw new AutomationError(
      'An event comes from "mail", "calendar", "connector" or "repository".'
    )
  if (!connector || connector.length > 60)
    throw new AutomationError('Which connector? Give its name.')
  if (s.type === 'mail') return { type: 'mail', connector }
  if (s.type === 'calendar') {
    if (s.what !== 'new' && s.what !== 'starting')
      throw new AutomationError('A calendar event is "new" or "starting".')
    if (s.what === 'new') return { type: 'calendar', connector, what: 'new' }
    const minutes = Math.round(Number(s.minutes ?? 30))
    if (!(minutes >= 5 && minutes <= 1440))
      throw new AutomationError('"Starting" is 5 to 1440 minutes before.')
    return { type: 'calendar', connector, what: 'starting', minutes }
  }
  const tool = String(s.tool ?? '').trim()
  if (!/^[a-z][a-z0-9_]{0,63}$/.test(tool))
    throw new AutomationError("Which of the connector's reading tools?")
  const given = s.input ?? {}
  if (typeof given !== 'object' || Array.isArray(given) || JSON.stringify(given).length > 2000)
    throw new AutomationError("The tool's input is an object.")
  return {
    type: 'connector',
    connector,
    tool,
    ...(Object.keys(given).length ? { input: given as Record<string, unknown> } : {})
  }
}

export function describeSource(s: EventSource): string {
  if (s.type === 'mail') return `a new mail arrives in ${s.connector}`
  if (s.type === 'calendar')
    return s.what === 'new'
      ? `a new event is added in ${s.connector}`
      : `an event in ${s.connector} starts within ${s.minutes} minutes`
  if (s.type === 'repository')
    return `${s.repo} has ${{ commits: 'a new commit', issues: 'a new issue', pulls: 'a new pull request', releases: 'a new release' }[s.what]}`
  return `${s.connector} has something new (${s.tool}${s.input ? ` ${JSON.stringify(s.input).slice(0, 200)}` : ''})`
}

const ID_KEYS = ['id', 'uid', 'gid', 'key', 'uuid', '_id', 'number', 'url', 'permalink']
const TITLE_KEYS = ['title', 'name', 'subject', 'summary', 'headline', 'content', 'description']
const FROM_KEYS = [
  'from',
  'sender',
  'author',
  'email',
  'customer_email',
  'customer',
  'creator',
  'user',
  'created_by'
]
const INNER_KEYS = ['email', 'address', 'name', 'login', 'display_name', 'plain_text', 'content']

function word(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim()
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>
    for (const key of INNER_KEYS) if (typeof v[key] === 'string' && v[key]) return v[key] as string
  }
  return ''
}

function pick(object: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const found = word(object[key])
    if (found) return found.slice(0, 300)
  }
  return ''
}

/** The longest list anywhere near the top of a result. */
function longestList(value: unknown, depth = 0): unknown[] | null {
  if (Array.isArray(value)) return value
  if (!value || typeof value !== 'object' || depth > 3) return null
  let best: unknown[] | null = null
  for (const inner of Object.values(value)) {
    const list = longestList(inner, depth + 1)
    if (list && (!best || list.length > best.length)) best = list
  }
  return best
}

/**
 * What a connector's answer lists, as items. Not a list: the answer is one
 * item, new whenever it changes.
 */
export function itemsFrom(result: unknown): EventItem[] {
  let value = result
  if (typeof value === 'string') {
    const text: string = value.trim()
    try {
      value = JSON.parse(text)
    } catch {
      return text
        ? [{ id: hash(text), title: text.split('\n')[0].slice(0, 200), text: text.slice(0, 8000) }]
        : []
    }
  }
  const list = longestList(value)
  if (!list) {
    const text = JSON.stringify(value) ?? ''
    if (!text || text === '{}' || text === 'null') return []
    const title =
      value && typeof value === 'object' ? pick(value as Record<string, unknown>, TITLE_KEYS) : text
    return [
      { id: hash(text), title: (title || 'Changed').slice(0, 200), text: text.slice(0, 8000) }
    ]
  }
  return list.slice(0, MAX_ITEMS).map((entry) => {
    const text = typeof entry === 'string' ? entry : JSON.stringify(entry)
    if (!entry || typeof entry !== 'object' || Array.isArray(entry))
      return { id: hash(text), title: text.slice(0, 200), text: text.slice(0, 4000) }
    const object = entry as Record<string, unknown>
    const id = pick(object, ID_KEYS)
    const from = pick(object, FROM_KEYS)
    return {
      id: id || hash(text),
      title: pick(object, TITLE_KEYS).slice(0, 200) || id || 'Item',
      ...(from ? { from } : {}),
      text: text.slice(0, 4000)
    }
  })
}

/** What arrived, for the agent: read through a tool, so it is wrapped as untrusted. */
export function itemsText(items: EventItem[]): string {
  const shown = items.slice(0, 20)
  return [
    `${items.length} new:`,
    ...shown.map((i, n) =>
      [
        `${n + 1}. ${i.title.slice(0, 300)}`,
        ...(i.from ? [`   From: ${i.from.slice(0, 200)}`] : []),
        ...(i.at ? [`   When: ${new Date(i.at).toISOString()}`] : []),
        ...(i.text ? [i.text.slice(0, 3000)] : [])
      ].join('\n')
    ),
    ...(items.length > shown.length ? [`(and ${items.length - shown.length} more)`] : [])
  ].join('\n\n')
}
