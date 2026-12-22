/**
 * Protections (decisions §93): what Titan asks about or holds back from. Each is a switch
 * in Settings → Protections. Only "Ask before paying, ordering and deleting" is on by
 * default; everything else is allowed until the user switches its protection on. Before,
 * each of these was on for everyone.
 *
 * What is not a protection and so has no switch (§93.4): who may command this laptop
 * (remote control stays off until paired, with its second factor), the app's own files
 * and secrets, the user's own lists (Never apps, their money and recipient rules,
 * read-only folders, an agent's "always ask" tools), terminals, admin tools and password
 * managers in desktop apps, password fields, the user's cost limits, marking outside
 * content as data, the log, Stop and Esc twice, and the pause itself: the user's own mouse
 * or keyboard in a window Titan is using always stops it at once. Whether Titan then asks
 * before it goes on is the `mouseKeyboard` switch (decisions §99).
 */
export interface Protections {
  /**
   * Ask before paying, ordering and deleting, in the whole app: desktop apps, the browser
   * tools, connectors, the file tools and the shell. The one protection on by default.
   */
  payOrderDelete: boolean
  /**
   * Ask before Titan changes, runs or sends something: the approval cards, and the small
   * model's quick checks in desktop apps.
   */
  approvals: boolean
  /** Block private content on its way out, and ask before a new site once a task read some. */
  privateData: boolean
  /** Keep files and commands inside the folders the user allowed, and out of saved logins. */
  folders: boolean
  /** Computer use: show the plan and wait for a yes; ask before an app that wasn't on it. */
  computerPlan: boolean
  /** Computer use: browsers and money apps are view-only, editors click-only, until raised. */
  appLimits: boolean
  /** Computer use: stop and ask when one task has spent its limit. */
  spendLimit: boolean
  /**
   * Computer use: ask before taking the mouse and keyboard (decisions §99). On: a card
   * before Titan takes them from an app the user is in, a card to go on after the user
   * took over, and a card before a one-window app the user is using. Off: Titan takes them
   * at once, goes on by itself 1.5 seconds after the user stops, and waits for that app
   * without a card. A task started from a paired device always asks.
   */
  mouseKeyboard: boolean
}

export type ProtectionKey = keyof Protections

export const PROTECTION_KEYS: ProtectionKey[] = [
  'payOrderDelete',
  'approvals',
  'privateData',
  'folders',
  'computerPlan',
  'appLimits',
  'spendLimit',
  'mouseKeyboard'
]

/** Every switch off: nothing asks and nothing is held back. */
export const NO_PROTECTIONS: Protections = {
  payOrderDelete: false,
  approvals: false,
  privateData: false,
  folders: false,
  computerPlan: false,
  appLimits: false,
  spendLimit: false,
  mouseKeyboard: false
}

/** Every protection on: how Titan117 behaved before, and what the parts assume when not told. */
export const ALL_PROTECTIONS: Protections = {
  payOrderDelete: true,
  approvals: true,
  privateData: true,
  folders: true,
  computerPlan: true,
  appLimits: true,
  spendLimit: true,
  mouseKeyboard: true
}

/** The default (decisions §93.2): only paying, ordering and deleting ask. */
export const DEFAULT_PROTECTIONS: Protections = { ...NO_PROTECTIONS, payOrderDelete: true }

/**
 * Saved protections, whatever was left there. A switch that is off by default is on only
 * for an exact `true`; the one that is on by default is off only for an exact `false`.
 */
export function readProtections(raw: unknown): Protections {
  const from = (raw ?? {}) as Record<string, unknown>
  const out = { ...DEFAULT_PROTECTIONS }
  for (const key of PROTECTION_KEYS)
    out[key] = DEFAULT_PROTECTIONS[key] ? from[key] !== false : from[key] === true
  return out
}

/**
 * The one-time notice for people who had the app before protections became switches
 * (decisions §93.5). `saved` is what the app wrote down earlier, if anything: someone who
 * had finished setup before this version sees the notice once; a new install never does.
 */
export type ProtectionsNotice = 'pending' | 'seen'

export function noticeFor(saved: unknown, setupDone: boolean): ProtectionsNotice {
  if (saved === 'pending' || saved === 'seen') return saved
  return setupDone ? 'pending' : 'seen'
}

/** A change from Settings: some of the switches, each on or off. Null when it is none. */
export function checkProtections(raw: unknown): Partial<Protections> | null {
  if (!raw || typeof raw !== 'object') return null
  const from = raw as Record<string, unknown>
  const out: Partial<Protections> = {}
  for (const key of PROTECTION_KEYS)
    if (typeof from[key] === 'boolean') out[key] = from[key] as boolean
    else if (from[key] !== undefined) return null
  return Object.keys(out).length ? out : null
}

/** How the activity log names an approval that was not asked for. */
export const NOT_ASKED = 'not asked (this protection is off in Settings)'

/**
 * The ask level, as the chat shows and changes it (decisions §102.3): three plain choices
 * over two of the switches. Everything else stays in Settings → Protections.
 *
 * - `changes`: asks before it changes, runs or sends anything, and before paying, ordering
 *   and deleting.
 * - `loss`: asks only before paying, ordering and deleting (the default).
 * - `none`: asks about neither. It can't be chosen in the chat: lowering the last ask is
 *   done in Settings, where what it means is written out.
 */
export type AskLevel = 'changes' | 'loss' | 'none'

export const ASK_LEVELS: { id: AskLevel; label: string; detail: string }[] = [
  {
    id: 'changes',
    label: 'Asks before changes',
    detail:
      'A card before Titan changes files, runs commands, sends or posts, and before paying, ordering and deleting.'
  },
  {
    id: 'loss',
    label: 'Asks before paying and deleting',
    detail: 'Titan works without stopping. It still asks before paying, ordering and deleting.'
  }
]

export function askLevelOf(p: Protections): AskLevel {
  if (p.approvals) return 'changes'
  return p.payOrderDelete ? 'loss' : 'none'
}

/** What the chat's label says for a level. */
export function askLevelLabel(level: AskLevel): string {
  return level === 'none' ? 'Doesn’t ask' : ASK_LEVELS.find((l) => l.id === level)!.label
}

/**
 * The switches a level chosen in the chat sets. Choosing one there never switches the ask
 * before paying, ordering and deleting off: both choices leave it on.
 */
export function askLevelChange(level: Exclude<AskLevel, 'none'>): Partial<Protections> {
  return { approvals: level === 'changes', payOrderDelete: true }
}
