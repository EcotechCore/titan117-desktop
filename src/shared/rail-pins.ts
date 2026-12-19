/**
 * Layout v3's icon column (decisions §86.4): what is pinned below the line, in
 * which order. Pins are sidebar apps (`app:<id>`) and More's screens
 * (`screen:<kind>`). Sidebar apps are pinned unless you unpinned them, so a
 * new one shows by itself; screens are pinned only when you (or first launch)
 * pin them. Chats, Automations, Recordings, Apps and Library stay fixed above
 * the line. No React and no Node here: the engine and the window share it.
 */

/** More's screens that can be pinned (frame-lib.ts MORE_ITEMS). */
export const PINNABLE_SCREENS = [
  'learning',
  'code',
  'marketing',
  'team',
  'remote',
  'compare',
  'agents'
] as const
export type PinnableScreen = (typeof PINNABLE_SCREENS)[number]

export interface RailPins {
  /** Pins in the order you left them. */
  order: string[]
  /** Sidebar apps you unpinned (they stay in Apps and More). */
  off: string[]
}

export const NO_PINS: RailPins = { order: [], off: [] }

/**
 * Screens pinned until you unpin them, like sidebar apps: Learning (decisions §100.1).
 * Unpinned, they are remembered in `off` and stay under More.
 */
export const DEFAULT_PINS: readonly string[] = ['screen:learning']

const offable = (id: string): boolean => id.startsWith('app:') || DEFAULT_PINS.includes(id)

const MAX = 40
const ID = /^(app:[A-Za-z0-9_-]{1,80}|screen:[a-z]+)$/

export function isPinId(id: unknown): id is string {
  if (typeof id !== 'string' || !ID.test(id)) return false
  return !id.startsWith('screen:') || (PINNABLE_SCREENS as readonly string[]).includes(id.slice(7))
}

/** Whatever was stored or sent, as valid pins (unknown ids dropped, no repeats). */
export function cleanPins(input: unknown): RailPins {
  const list = (v: unknown): string[] =>
    Array.isArray(v) ? [...new Set(v.filter(isPinId))].slice(0, MAX) : []
  const o = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const order = list(o.order)
  const off = list(o.off).filter((id) => offable(id) && !order.includes(id))
  return { order, off }
}

/**
 * The pins shown, in order: those you placed (when they still exist), then
 * sidebar apps you haven't placed or unpinned, in the order they were added.
 */
export function pinnedList(pins: RailPins, appIds: string[]): string[] {
  const apps = new Set(appIds.map((a) => `app:${a}`))
  const exists = (id: string): boolean => (id.startsWith('app:') ? apps.has(id) : isPinId(id))
  const placed = pins.order.filter(exists)
  const rest = [...DEFAULT_PINS, ...appIds.map((a) => `app:${a}`)].filter(
    (id) => !placed.includes(id) && !pins.off.includes(id)
  )
  return [...placed, ...rest]
}

/** Pin something at the end of the column (or where it is, when already pinned). */
export function pinItem(pins: RailPins, id: string, appIds: string[]): RailPins {
  if (!isPinId(id)) return pins
  const shown = pinnedList(pins, appIds)
  return {
    order: shown.includes(id) ? shown : [...shown, id],
    off: pins.off.filter((x) => x !== id)
  }
}

/** Unpin: it leaves the column; a sidebar app is remembered as unpinned. */
export function unpinItem(pins: RailPins, id: string, appIds: string[]): RailPins {
  return {
    order: pinnedList(pins, appIds).filter((x) => x !== id),
    off: offable(id) && !pins.off.includes(id) ? [...pins.off, id] : pins.off
  }
}

/** Move a pin to a place in the shown order (dragged, or moved up or down). */
export function movePin(pins: RailPins, id: string, to: number, appIds: string[]): RailPins {
  const shown = pinnedList(pins, appIds)
  const from = shown.indexOf(id)
  if (from < 0) return pins
  const next = shown.filter((x) => x !== id)
  next.splice(Math.max(0, Math.min(next.length, to)), 0, id)
  return { order: next, off: pins.off }
}

/**
 * First launch picks what's pinned (§86.4): "Build apps and sites" pins Code,
 * "Marketing" pins Marketing; the rest stays under More.
 */
export function pinsForInterests(pins: RailPins, interests: string[], appIds: string[]): RailPins {
  let next = pins
  if (interests.includes('apps')) next = pinItem(next, 'screen:code', appIds)
  if (interests.includes('marketing')) next = pinItem(next, 'screen:marketing', appIds)
  return next
}
