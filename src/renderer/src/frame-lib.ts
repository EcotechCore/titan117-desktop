// Layout v3 (decisions §86): where each icon in the column goes, which one is lit
// for the open screen, which list panel a screen has, and Settings' own list and
// search. No React here, so the tests can run it in Node.
import type { Icon } from './ui'
import type { SettingsPage, View } from './state'

export type IconName = Parameters<typeof Icon>[0]['name']

/** The fixed icons in the column (§86.4). Pinned sidebar apps are `app:<id>`. */
export type RailId =
  | 'chats'
  | 'automations'
  | 'recordings'
  | 'apps'
  | 'library'
  | 'more'
  | 'marketplace'
  | 'credits'
  | 'help'
  | 'settings'
  | 'account'

/** What an icon opens. Help and More open a menu, so they have none. */
export function railTarget(id: RailId): View | null {
  switch (id) {
    case 'chats':
      return { kind: 'start' }
    case 'automations':
      return { kind: 'automations' }
    case 'recordings':
      return { kind: 'recordings' }
    case 'apps':
      return { kind: 'apps' }
    case 'library':
      return { kind: 'library' }
    case 'marketplace':
      return { kind: 'marketplace' }
    case 'credits':
      return { kind: 'settings', page: 'plan' }
    case 'settings':
      return { kind: 'settings' }
    case 'account':
      return { kind: 'settings', page: 'profile' }
    case 'more':
    case 'help':
      return null
  }
}

/** More (§86.4.7). Where Agents finally lives is for the owner to confirm (§86.5). */
export const MORE_ITEMS: { view: View; title: string; icon: IconName }[] = [
  // Learning (decisions §100.1): pinned by default (rail-pins.ts DEFAULT_PINS), here when unpinned.
  { view: { kind: 'learning' }, title: 'Learning', icon: 'brain' },
  { view: { kind: 'code' }, title: 'Code', icon: 'code' },
  { view: { kind: 'marketing' }, title: 'Marketing', icon: 'tag' },
  { view: { kind: 'team' }, title: 'Team', icon: 'users' },
  { view: { kind: 'remote' }, title: 'Remote control', icon: 'phone' },
  { view: { kind: 'compare' }, title: 'Compare models', icon: 'chart' },
  { view: { kind: 'agents' }, title: 'Agents', icon: 'users' }
]

const MORE_KINDS = new Set<View['kind']>([
  'code',
  'marketing',
  'team',
  'compare',
  'agents',
  'learning',
  'memory',
  'skills'
])

/** A More screen pinned in the column (§86.4): its pin id, title and icon. */
export function screenPin(id: string): (typeof MORE_ITEMS)[number] | null {
  if (!id.startsWith('screen:')) return null
  return MORE_ITEMS.find((m) => m.view.kind === id.slice(7)) ?? null
}

/** Which pin is lit for a screen, when it is pinned: a sidebar app or a More screen. */
export function pinActive(view: View, pinned: string[]): string | null {
  if (view.kind === 'sidebar-app')
    return pinned.includes(`app:${view.id}`) ? `app:${view.id}` : null
  // Memory and Skills are tabs of Learning now (decisions §100.1).
  const kind = view.kind === 'memory' || view.kind === 'skills' ? 'learning' : view.kind
  return pinned.includes(`screen:${kind}`) ? `screen:${kind}` : null
}

/** Screens that open with Settings' list beside them. */
const SETTINGS_KINDS = new Set<View['kind']>([
  'settings',
  'setup',
  'connectors',
  'models',
  'keys',
  'search',
  'remote'
])

/** Which icon is lit for a screen. */
export function railActive(view: View): RailId | `app:${string}` | null {
  switch (view.kind) {
    case 'start':
    case 'task':
    case 'approvals':
      return 'chats'
    case 'automations':
      return 'automations'
    case 'recordings':
      return 'recordings'
    case 'apps':
      return 'apps'
    case 'sidebar-app':
      return `app:${view.id}`
    case 'library':
    case 'documents':
    case 'artifacts':
      return 'library'
    // Add-ons (what you installed) stays a screen of its own, under the Marketplace icon.
    case 'marketplace':
    case 'addons':
      return 'marketplace'
    case 'settings':
      return view.page === 'plan' ? 'credits' : view.page === 'profile' ? 'account' : 'settings'
  }
  if (MORE_KINDS.has(view.kind)) return 'more'
  if (SETTINGS_KINDS.has(view.kind)) return 'settings'
  return null
}

/**
 * The list panel beside the sheet: Chats' folders and tasks, Settings' pages,
 * Automations' small month and kinds (§86.6), the recordings (§86.7), the
 * Library's folders and agents (§86.8, also beside the full screens it links
 * to: Folder reading and All artifacts), or none.
 */
export function listPanel(
  view: View
): 'chats' | 'settings' | 'automations' | 'recordings' | 'library' | null {
  if (view.kind === 'start' || view.kind === 'task') return 'chats'
  if (view.kind === 'automations') return 'automations'
  if (view.kind === 'recordings') return 'recordings'
  if (view.kind === 'library' || view.kind === 'documents' || view.kind === 'artifacts')
    return 'library'
  if (SETTINGS_KINDS.has(view.kind)) return 'settings'
  return null
}

// ---------- Settings (§86.10) ----------

export interface SettingsEntry {
  id: string
  label: string
  icon: IconName
  view: View
  /** What's on the page, so the search finds a setting by what it does. */
  words: string
  /** Opens a screen outside Settings. */
  link?: boolean
}

export interface SettingsGroup {
  title: string
  entries: SettingsEntry[]
}

const page = (p: SettingsPage): View => ({ kind: 'settings', page: p })

export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    title: '',
    entries: [
      {
        id: 'general',
        label: 'General',
        icon: 'gear',
        view: page('general'),
        words:
          'cost limits spend money a day a task free actions takeover when a free action does not work keep computer awake sleep your rules who may be written to folders that stay local web library pages read'
      },
      {
        id: 'appearance',
        label: 'Appearance',
        icon: 'brush',
        view: page('appearance'),
        words: 'theme light dark colours colors motion reduce animation font figtree'
      },
      {
        id: 'avatars',
        label: 'Avatars',
        icon: 'shapes',
        view: page('avatars'),
        words: 'avatar face faces chat picture shape colour color builder bloub'
      },
      {
        id: 'sound',
        label: 'Notifications and sound',
        icon: 'bell',
        view: page('sound'),
        words:
          'notifications desktop sound on actions task finishes needs you style soft click volume listen'
      },
      {
        id: 'voice',
        label: 'Voice',
        icon: 'mic',
        view: page('voice'),
        words:
          'voice talk talking speak speech microphone language read aloud answers whisper talk key talk bar'
      },
      {
        id: 'keyboard',
        label: 'Keyboard',
        icon: 'keyboard',
        view: page('keyboard'),
        words: 'shortcuts keys ctrl k search new task ctrl n sidebar ctrl b back forward panel'
      }
    ]
  },
  {
    title: 'Account',
    entries: [
      {
        id: 'profile',
        label: 'Profile',
        icon: 'user',
        view: page('profile'),
        words: 'account sign in sign out titan117 account page'
      },
      {
        id: 'plan',
        label: 'Plan and credits',
        icon: 'card',
        view: page('plan'),
        words: 'plan credits used today cost see plans billing'
      },
      {
        id: 'remote',
        label: 'Remote control',
        icon: 'phone',
        view: { kind: 'remote' },
        words:
          'remote control phone browser pair telegram slack sync between laptops two-factor lost device'
      }
    ]
  },
  {
    title: 'This computer',
    entries: [
      {
        id: 'engine',
        label: 'Engine and health',
        icon: 'chip',
        view: { kind: 'setup' },
        words:
          'engine running restart version setup checklist health check hardware graphics memory disk space what you use titan117 for'
      },
      {
        id: 'screen',
        label: 'Ask about the screen',
        icon: 'screen',
        view: page('screen'),
        words: 'ask about the screen shortcut picture crop keys'
      },
      {
        id: 'profiles',
        label: 'Browser profiles',
        icon: 'globe',
        view: page('profiles'),
        words: 'browser profiles sign-ins cookies clear agent sites'
      },
      {
        id: 'computer',
        label: 'Computer use',
        icon: 'pointer',
        view: page('computer'),
        words:
          'computer use desktop apps excel never use view only full raise browser banking limit per task screenshots mouse keyboard'
      },
      {
        id: 'protections',
        label: 'Protections',
        icon: 'shield',
        view: page('protections'),
        words:
          'protections approvals ask approve deny permission allow private data folders plan card paying deleting safety security'
      },
      {
        id: 'updates',
        label: 'Updates',
        icon: 'down',
        view: page('updates'),
        words: 'updates version restart install download'
      }
    ]
  },
  {
    title: 'Customize',
    entries: [
      {
        id: 'connectors',
        label: 'Connectors',
        icon: 'plug',
        view: { kind: 'connectors' },
        words: 'connectors mail calendar accounts services connect'
      },
      {
        id: 'models',
        label: 'Models and keys',
        icon: 'model',
        view: { kind: 'models' },
        words: 'models local cloud default model own api keys provider'
      },
      {
        id: 'search',
        label: 'Web search',
        icon: 'search',
        view: { kind: 'search' },
        words: 'web search provider search key'
      },
      {
        id: 'addons',
        label: 'Add-ons',
        icon: 'box',
        view: { kind: 'addons' },
        words: 'add-ons addons marketplace install agents skills tools apps',
        link: true
      }
    ]
  }
]

const ALL_ENTRIES = SETTINGS_GROUPS.flatMap((g) => g.entries)

/** The entry lit in Settings' list for a screen, or null. */
export function settingsEntryFor(view: View): string | null {
  switch (view.kind) {
    case 'settings':
      return view.page ?? 'general'
    case 'setup':
      return 'engine'
    case 'keys':
      return 'models'
  }
  // A link (Add-ons) opens a screen of its own, outside Settings.
  return ALL_ENTRIES.find((e) => !e.link && e.view.kind === view.kind)?.id ?? null
}

/** The title of a Settings page, for the toolbar. */
export function settingsLabel(view: View): string | null {
  const id = settingsEntryFor(view)
  return ALL_ENTRIES.find((e) => e.id === id)?.label ?? null
}

/** Settings' search: every word typed must be in the entry's name or what's on its page. */
export function filterSettings(query: string): SettingsGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return SETTINGS_GROUPS
  return SETTINGS_GROUPS.map((g) => ({
    title: g.title,
    entries: g.entries.filter((e) => {
      const text = `${g.title} ${e.label} ${e.words}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
  })).filter((g) => g.entries.length > 0)
}

/** A pinned app's tile colour: the same app keeps the same colour (§86.4.6). Each reads 4.5:1 with white. */
const TILES = [
  '#c2410c',
  '#be185d',
  '#7c3aed',
  '#1d4ed8',
  '#0f766e',
  '#15803d',
  '#a16207',
  '#4b5563'
]

export function tileColor(id: string): string {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TILES[h % TILES.length]
}

/** Plan names as the account shows them. */
export const PLAN_NAME: Record<string, string> = {
  starter: 'Starter',
  pro: 'Pro',
  max: 'Max',
  team: 'Team seat',
  agency: 'Agency seat',
  custom: 'Custom'
}
