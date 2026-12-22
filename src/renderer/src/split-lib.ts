/**
 * The split view (decisions §109, batch 6): the middle of the window holds one
 * to four chats side by side. This is its layout, without any drawing: which
 * chats are shown, which one the message box writes to, and how wide each is.
 *
 * One, two and three chats stand as columns. Four stand two by two.
 */
export const MAX_PANES = 4
/** No pane gets narrower or shorter than this share of the middle. */
export const MIN_SHARE = 0.2
export const SPLIT_KEY = 'titan117.split'
/** What a chat carries while it is dragged from the list. */
export const CHAT_DRAG = 'application/x-titan117-chat'

export interface Split {
  /** The chats shown, in order. Empty or one: no split. */
  panes: string[]
  /** The pane the message box writes to. */
  active: number
  /** Each column's share of the width; they add up to 1. */
  cols: number[]
  /** With four panes: the top row's share of the height. */
  row: number
}

export const NO_SPLIT: Split = { panes: [], active: 0, cols: [1], row: 0.5 }

/** How many columns a number of panes stands in. */
export function columnsFor(panes: number): number {
  return panes >= 4 ? 2 : Math.max(1, panes)
}

function even(n: number): number[] {
  return Array.from({ length: n }, () => 1 / n)
}

/** Shares that fit the number of columns, each at least the smallest, adding up to 1. */
function fit(cols: number[], n: number): number[] {
  if (
    cols.length !== n ||
    cols.some((c) => !Number.isFinite(c) || c < MIN_SHARE - 1e-6) ||
    Math.abs(cols.reduce((a, b) => a + b, 0) - 1) > 1e-3
  )
    return even(n)
  return cols
}

function tidy(split: Split): Split {
  const panes = [...new Set(split.panes)].slice(0, MAX_PANES)
  return {
    panes,
    active: Math.min(Math.max(0, split.active), Math.max(0, panes.length - 1)),
    cols: fit(split.cols, columnsFor(panes.length)),
    row: Number.isFinite(split.row) ? Math.min(1 - MIN_SHARE, Math.max(MIN_SHARE, split.row)) : 0.5
  }
}

/** What was kept between launches, read with care: it can be edited by hand. */
export function readSplit(raw: string | null): Split {
  try {
    const value = JSON.parse(raw ?? 'null') as Partial<Split> | null
    if (!value || !Array.isArray(value.panes)) return NO_SPLIT
    return tidy({
      panes: value.panes.filter((p): p is string => typeof p === 'string' && p.length > 0),
      active: typeof value.active === 'number' ? Math.trunc(value.active) : 0,
      cols: Array.isArray(value.cols) ? value.cols.map(Number) : [1],
      row: typeof value.row === 'number' ? value.row : 0.5
    })
  } catch {
    return NO_SPLIT
  }
}

/** Chats that no longer exist leave the layout. */
export function prune(split: Split, exists: (id: string) => boolean): Split {
  if (split.panes.every(exists)) return split
  const activeId = split.panes[split.active]
  const panes = split.panes.filter(exists)
  return tidy({ ...split, panes, active: Math.max(0, panes.indexOf(activeId)) })
}

/**
 * The chat the window opened (from the list, a search, a new chat). One already
 * shown becomes the active pane; another takes the active pane's place.
 */
export function focus(split: Split, id: string): Split {
  const at = split.panes.indexOf(id)
  if (at >= 0) return at === split.active ? split : { ...split, active: at }
  if (!split.panes.length) return { ...split, panes: [id], active: 0, cols: [1] }
  const panes = [...split.panes]
  panes[split.active] = id
  return { ...split, panes }
}

/**
 * Put a chat beside the others: after the pane it was dropped on, or after the active
 * one. With four shown already it takes the place of the pane it was dropped on.
 * `activate`: the message box moves to it (a part opened beside its manager doesn't).
 */
export function openBeside(
  split: Split,
  id: string,
  options: { on?: number; activate?: boolean } = {}
): Split {
  const at = split.panes.indexOf(id)
  if (at >= 0) return options.activate ? { ...split, active: at } : split
  const on = Math.min(options.on ?? split.active, Math.max(0, split.panes.length - 1))
  if (split.panes.length >= MAX_PANES) {
    const panes = [...split.panes]
    panes[on] = id
    return { ...split, panes, active: options.activate ? on : split.active }
  }
  const panes = [...split.panes.slice(0, on + 1), id, ...split.panes.slice(on + 1)]
  const active = options.activate ? on + 1 : split.active > on ? split.active + 1 : split.active
  // The columns start even again: a new pane has no width of its own to keep.
  return { panes, active, cols: even(columnsFor(panes.length)), row: 0.5 }
}

/** Close a pane. The message box moves to its neighbour when it was the active one. */
export function closePane(split: Split, index: number): Split {
  if (index < 0 || index >= split.panes.length || split.panes.length < 2) return split
  const panes = split.panes.filter((_, i) => i !== index)
  const active =
    index < split.active
      ? split.active - 1
      : index === split.active
        ? Math.min(index, panes.length - 1)
        : split.active
  return { panes, active, cols: even(columnsFor(panes.length)), row: 0.5 }
}

/**
 * Drag the border between column `index` and the next to `at`, a share of the whole
 * width measured from the left. The two columns beside the border change; the rest stay.
 */
export function resizeColumns(split: Split, index: number, at: number): Split {
  const cols = fit(split.cols, columnsFor(split.panes.length))
  if (index < 0 || index >= cols.length - 1 || !Number.isFinite(at)) return split
  const before = cols.slice(0, index).reduce((a, b) => a + b, 0)
  const pair = cols[index] + cols[index + 1]
  const left = Math.min(pair - MIN_SHARE, Math.max(MIN_SHARE, at - before))
  const next = [...cols]
  next[index] = left
  next[index + 1] = pair - left
  return { ...split, cols: next }
}

/** Drag the border between the two rows (four panes) to `at`, a share of the height. */
export function resizeRows(split: Split, at: number): Split {
  if (!Number.isFinite(at)) return split
  return { ...split, row: Math.min(1 - MIN_SHARE, Math.max(MIN_SHARE, at)) }
}

/** `grid-template-columns` and `grid-template-rows` for the panes. */
export function gridOf(split: Split): { columns: string; rows: string } {
  const n = columnsFor(split.panes.length)
  const cols = fit(split.cols, n)
  return {
    columns: cols.map((c) => `minmax(0, ${(c * 100).toFixed(3)}fr)`).join(' '),
    rows:
      split.panes.length >= 4
        ? `minmax(0, ${(split.row * 100).toFixed(3)}fr) minmax(0, ${((1 - split.row) * 100).toFixed(3)}fr)`
        : 'minmax(0, 1fr)'
  }
}
