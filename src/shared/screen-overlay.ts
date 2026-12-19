/**
 * What Titan draws on the screen while a task uses desktop apps (decisions §92.3): one
 * see-through window over the screen holds the companion, the drawings of "Show me how"
 * and the marks of "Show me first".
 *
 * The engine says what is to be seen, in the screen's own pixels (the helper's). The main
 * process checks it, turns it into the overlay page's points and hands it to the page.
 * Nothing here can act: a scene is only something to draw.
 */

/** A point on the screen, in the screen's own pixels, as the helper counts them. */
export interface ScreenPoint {
  x: number
  y: number
}

export interface ScreenRect {
  x: number
  y: number
  width: number
  height: number
}

/** What the companion is doing (decisions §92.4). */
export type CompanionState =
  'idle' | 'listening' | 'thinking' | 'working' | 'paused' | 'error' | 'done'

export const COMPANION_STATES: readonly CompanionState[] = [
  'idle',
  'listening',
  'thinking',
  'working',
  'paused',
  'error',
  'done'
]

export interface Companion {
  state: CompanionState
  /** Where it is: the spot it is about to act on, or where it ended. Without one it stays near the pointer. */
  at?: ScreenPoint
  /** One plain sentence, for an error or a pause. */
  text?: string
  /** What the talk key heard for this task (decisions §99): shown for as long as it runs. */
  heard?: string
}

/** One drawing. `id` is how a later scene keeps, moves or erases it. */
export type OverlayMark =
  | { kind: 'box'; id: string; rect: ScreenRect; text?: string }
  | { kind: 'arrow'; id: string; from: ScreenPoint; to: ScreenPoint; text?: string }
  | { kind: 'step'; id: string; at: ScreenPoint; n: number; text?: string }
  | { kind: 'label'; id: string; at: ScreenPoint; text: string }
  | { kind: 'card'; id: string; at?: ScreenPoint; title?: string; text: string }

export interface OverlayScene {
  companion: Companion | null
  marks: OverlayMark[]
}

export const EMPTY_SCENE: OverlayScene = { companion: null, marks: [] }

/** No more than this is ever drawn at once, whatever a model asked for. */
export const MAX_MARKS = 40
export const MAX_MARK_TEXT = 200
export const MAX_CARD_TEXT = 600

/** Screens are at most this many pixels from the main screen's corner: anything further is not a point. */
const FAR = 100_000

function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= FAR
    ? Math.round(value)
    : null
}

function point(value: unknown): ScreenPoint | null {
  const from = (value ?? {}) as Record<string, unknown>
  const x = number(from['x'])
  const y = number(from['y'])
  return x === null || y === null ? null : { x, y }
}

function rect(value: unknown): ScreenRect | null {
  const from = (value ?? {}) as Record<string, unknown>
  const at = point(from)
  const width = number(from['width'])
  const height = number(from['height'])
  if (!at || width === null || height === null || width <= 0 || height <= 0) return null
  return { ...at, width, height }
}

/** Plain text of one line or a few: no control characters, and never longer than it may be. */
function text(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  // eslint-disable-next-line no-control-regex
  const clean = value.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim()
  if (!clean) return undefined
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

function mark(value: unknown): OverlayMark | null {
  const from = (value ?? {}) as Record<string, unknown>
  const id = typeof from['id'] === 'string' ? from['id'].slice(0, 40) : ''
  if (!id) return null
  const words = text(from['text'], MAX_MARK_TEXT)
  const said = words === undefined ? {} : { text: words }
  switch (from['kind']) {
    case 'box': {
      const r = rect(from['rect'])
      return r ? { kind: 'box', id, rect: r, ...said } : null
    }
    case 'arrow': {
      const a = point(from['from'])
      const b = point(from['to'])
      return a && b ? { kind: 'arrow', id, from: a, to: b, ...said } : null
    }
    case 'step': {
      const at = point(from['at'])
      const n = number(from['n'])
      return at && n !== null && n >= 1 && n <= 99 ? { kind: 'step', id, at, n, ...said } : null
    }
    case 'label': {
      const at = point(from['at'])
      return at && words ? { kind: 'label', id, at, text: words } : null
    }
    case 'card': {
      const body = text(from['text'], MAX_CARD_TEXT)
      if (!body) return null
      const at = point(from['at'])
      const title = text(from['title'], 80)
      return {
        kind: 'card',
        id,
        ...(at ? { at } : {}),
        ...(title ? { title } : {}),
        text: body
      }
    }
    default:
      return null
  }
}

/**
 * A scene as it may be drawn, whatever was sent: unknown kinds, points that aren't
 * numbers and marks past the limit are dropped, and every text is cut to its length.
 */
export function readScene(raw: unknown): OverlayScene {
  const from = (raw ?? {}) as Record<string, unknown>
  const marks: OverlayMark[] = []
  const seen = new Set<string>()
  for (const each of Array.isArray(from['marks']) ? from['marks'] : []) {
    if (marks.length >= MAX_MARKS) break
    const one = mark(each)
    if (!one || seen.has(one.id)) continue
    seen.add(one.id)
    marks.push(one)
  }
  const told = (from['companion'] ?? null) as Record<string, unknown> | null
  let companion: Companion | null = null
  if (told && COMPANION_STATES.includes(told['state'] as CompanionState)) {
    const at = point(told['at'])
    const words = text(told['text'], MAX_MARK_TEXT)
    const heard = text(told['heard'], MAX_MARK_TEXT)
    companion = {
      state: told['state'] as CompanionState,
      ...(at ? { at } : {}),
      ...(words ? { text: words } : {}),
      ...(heard ? { heard } : {})
    }
  }
  return { companion, marks }
}

/** Nothing to see: the overlay window is not shown at all. */
export function isEmptyScene(scene: OverlayScene): boolean {
  return scene.companion === null && scene.marks.length === 0
}

/** The first spot a scene is about, for choosing the screen it is drawn on. */
export function sceneAnchor(scene: OverlayScene): ScreenPoint | null {
  if (scene.companion?.at) return scene.companion.at
  for (const each of scene.marks) {
    if (each.kind === 'box')
      return { x: each.rect.x + each.rect.width / 2, y: each.rect.y + each.rect.height / 2 }
    if (each.kind === 'arrow') return each.to
    if (each.kind === 'card') {
      if (each.at) return each.at
      continue
    }
    return each.at
  }
  return null
}

/** Turns every point of a scene with `move`: from the screen's pixels to the overlay page's. */
export function mapScene(scene: OverlayScene, move: (p: ScreenPoint) => ScreenPoint): OverlayScene {
  const box = (r: ScreenRect): ScreenRect => {
    const a = move({ x: r.x, y: r.y })
    const b = move({ x: r.x + r.width, y: r.y + r.height })
    return { x: a.x, y: a.y, width: Math.max(1, b.x - a.x), height: Math.max(1, b.y - a.y) }
  }
  return {
    companion: scene.companion
      ? {
          ...scene.companion,
          ...(scene.companion.at ? { at: move(scene.companion.at) } : {})
        }
      : null,
    marks: scene.marks.map((each): OverlayMark => {
      switch (each.kind) {
        case 'box':
          return { ...each, rect: box(each.rect) }
        case 'arrow':
          return { ...each, from: move(each.from), to: move(each.to) }
        case 'card':
          return { ...each, ...(each.at ? { at: move(each.at) } : {}) }
        default:
          return { ...each, at: move(each.at) }
      }
    })
  }
}
