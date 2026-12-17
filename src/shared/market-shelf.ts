/**
 * Our own marketplace (decisions §86.9): what the four shelves show. Agents
 * and Skills come from the web listing of items the Titan117 team wrote and
 * staff verified (`/api/v1/market/ours`); Connectors is today's connector
 * catalogue, grouped by what it's for; App templates are the app builder's
 * starters. No React and no Node here: the engine and the window share it.
 */
import {
  ADDON_CATEGORIES,
  parseAddonPage,
  type AddonCategory,
  type AddonPage
} from './addon-manifest'
import type { CatalogueEntry } from './connector-catalogue'

export const SHELVES = ['agents', 'skills', 'connectors', 'templates'] as const
export type Shelf = (typeof SHELVES)[number]

export const SHELF_TITLE: Record<Shelf, string> = {
  agents: 'Agents',
  skills: 'Skills',
  connectors: 'Connectors',
  templates: 'App templates'
}

/** One verified item from our listing, as the engine passes it on. */
export interface ShelfItem {
  fullName: string
  name: string
  type: string
  title: string
  description: string
  version: string
  license: string | null
  commit: string
  installs: number
  rating: number | null
  /** What its page says (decisions §86.15), in its author's lines; null when it says nothing. */
  page: AddonPage | null
  /** The skills it comes with, by name: its own skill files, never a claim. */
  comesWith: string[]
}

/** The category chips above the Agents and Skills shelves (decisions §86.15). */
export const CATEGORY_TITLE: Record<AddonCategory, string> = {
  money: 'Money',
  customers: 'Customers',
  sales: 'Sales',
  people: 'People',
  operations: 'Operations',
  growth: 'Growth'
}

/** The categories these items have, in the shelves' own order. */
export function categoriesOf(items: ShelfItem[]): AddonCategory[] {
  return ADDON_CATEGORIES.filter((c) => items.some((i) => i.page?.category === c))
}

const MAX_COMES_WITH = 20

/** The listing's page, checked again with the manifest's limits: a bad page is dropped, the item stays. */
function pageOf(raw: unknown): AddonPage | null {
  const parsed = parseAddonPage(raw)
  return parsed.ok ? parsed.page : null
}

function comesWith(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const names: string[] = []
  for (const value of raw.slice(0, MAX_COMES_WITH)) {
    const name = text(value, 60)
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}

const FULL_NAME = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/
const SHA = /^[0-9a-f]{40}$/

function text(value: unknown, max: number): string {
  return typeof value === 'string'
    ? value
        // eslint-disable-next-line no-control-regex -- removing control characters is the point
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .trim()
        .slice(0, max)
    : ''
}

/**
 * The listing's items, checked: only verified ones at their verified commit
 * (the web route sends only those; checked again here), with plain text.
 */
export function shelfItems(input: unknown): ShelfItem[] {
  if (!Array.isArray(input)) return []
  const out: ShelfItem[] = []
  for (const raw of input.slice(0, 200)) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    if (r.verified !== true || typeof r.commit !== 'string' || r.verifiedCommit !== r.commit)
      continue
    if (typeof r.fullName !== 'string' || !FULL_NAME.test(r.fullName) || !SHA.test(r.commit))
      continue
    const name = text(r.name, 30)
    if (!name) continue
    out.push({
      fullName: r.fullName,
      name,
      type: text(r.type, 20),
      title: text(r.title, 60) || name,
      description: text(r.description, 300),
      version: text(r.version, 20),
      license: text(r.license, 40) || null,
      commit: r.commit,
      installs: typeof r.installs === 'number' && r.installs >= 0 ? Math.floor(r.installs) : 0,
      rating: typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5 ? r.rating : null,
      page: pageOf(r.page),
      comesWith: comesWith(r.comesWith)
    })
  }
  return out
}

/** The address the install card takes: the repository at the verified commit. */
export function installAddress(item: ShelfItem): string {
  return `${item.fullName}@${item.commit}`
}

/** Which shelf an item goes on; null for kinds the shelves don't show yet. */
export function shelfOf(item: ShelfItem): Shelf | null {
  if (item.type === 'agent') return 'agents'
  if (item.type === 'skill') return 'skills'
  if (item.type === 'mcp-server') return 'connectors'
  if (item.type === 'app-template' || item.type === 'sidebar-app') return 'templates'
  return null
}

/** The Connectors shelf's groups, by what a small company uses them for (our own names). */
export const CONNECTOR_GROUPS = [
  'Email and calendar',
  'Work and projects',
  'Payments',
  'Customers and marketing',
  'Websites and code',
  'Other'
] as const
export type ConnectorGroup = (typeof CONNECTOR_GROUPS)[number]

const GROUP_OF: Record<string, ConnectorGroup> = {
  notion: 'Work and projects',
  atlassian: 'Work and projects',
  clickup: 'Work and projects',
  todoist: 'Work and projects',
  airtable: 'Work and projects',
  linear: 'Work and projects',
  stripe: 'Payments',
  paypal: 'Payments',
  intercom: 'Customers and marketing',
  klaviyo: 'Customers and marketing',
  mailerlite: 'Customers and marketing',
  attio: 'Customers and marketing',
  calendly: 'Customers and marketing',
  typeform: 'Customers and marketing',
  webflow: 'Websites and code',
  wix: 'Websites and code',
  github: 'Websites and code'
}

export function connectorGroup(entry: Pick<CatalogueEntry, 'id' | 'kind'>): ConnectorGroup {
  if (entry.kind === 'mail' || entry.kind === 'calendar') return 'Email and calendar'
  return GROUP_OF[entry.id] ?? 'Other'
}

/** Words to search a card by. */
export function matches(query: string, ...fields: string[]): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const hay = fields.join(' ').toLowerCase()
  return words.every((w) => hay.includes(w))
}
