/**
 * Protections (owner's decision, 18 Dec 2026): what Titan asks about or holds back from.
 * Everything is allowed unless the user switches a protection on in Settings →
 * Protections. Before, each of these was on for everyone.
 *
 * What is not a protection and so has no switch: who may command this laptop (remote
 * control stays off until paired, with its second factor), the app's own files and
 * secrets, the user's own lists (Never apps, their money and recipient rules, read-only
 * folders, an agent's "always ask" tools), Stop and Esc twice, and the cards that are
 * Titan asking for the mouse back.
 */
export interface Protections {
  /** Ask before Titan changes, deletes, runs or sends something: the approval cards. */
  approvals: boolean
  /** Block private content on its way out, and ask before a new site once a task read some. */
  privateData: boolean
  /** Keep files and commands inside the folders the user allowed, and out of saved logins. */
  folders: boolean
  /** Computer use: show the plan and wait for a yes; ask before an app that wasn't on it. */
  computerPlan: boolean
  /** Computer use: ask before paying, ordering, deleting and unplanned sending; quick checks. */
  finalSteps: boolean
  /** Computer use: browsers and money apps are view-only, editors click-only, until raised. */
  appLimits: boolean
  /** Computer use: stop and ask when one task has spent its limit. */
  spendLimit: boolean
}

export type ProtectionKey = keyof Protections

export const PROTECTION_KEYS: ProtectionKey[] = [
  'approvals',
  'privateData',
  'folders',
  'computerPlan',
  'finalSteps',
  'appLimits',
  'spendLimit'
]

/** The default: nothing asks and nothing is held back. */
export const NO_PROTECTIONS: Protections = {
  approvals: false,
  privateData: false,
  folders: false,
  computerPlan: false,
  finalSteps: false,
  appLimits: false,
  spendLimit: false
}

/** Every protection on: how Titan117 behaved before, and what the parts assume when not told. */
export const ALL_PROTECTIONS: Protections = {
  approvals: true,
  privateData: true,
  folders: true,
  computerPlan: true,
  finalSteps: true,
  appLimits: true,
  spendLimit: true
}

/** Saved protections, whatever was left there: only an exact `true` switches one on. */
export function readProtections(raw: unknown): Protections {
  const from = (raw ?? {}) as Record<string, unknown>
  const out = { ...NO_PROTECTIONS }
  for (const key of PROTECTION_KEYS) out[key] = from[key] === true
  return out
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
