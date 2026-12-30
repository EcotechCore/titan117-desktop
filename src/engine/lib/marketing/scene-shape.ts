/**
 * One list of scenes, every shape (the videos of 30 Dec 2026, decisions §117.1): an
 * upright video shows the phone-size twin of a desktop capture, saved beside it by
 * `page_capture` and `brand_from_site`, so its words can be read. The areas and the
 * camera's stops are moved to the same words in the twin, read on this laptop.
 * A scene whose areas can't be found in the twin keeps the picture it names.
 */
import { partOf } from './video-parts'
import type { PlanArea } from './scene-plan'

type Rect = [number, number, number, number]

export interface ShapeDeps {
  /** Whether a file is there. */
  exists(path: string): Promise<boolean>
  /** The named areas of a picture, read on this laptop; none when it has no words. */
  areas(path: string): Promise<PlanArea[]>
}

/** The phone-size twin of a desktop capture, by its name; null for any other picture. */
export function twinOf(path: string): string | null {
  const clean = path.replace(/\\/g, '/')
  return /-desktop\.(png|jpe?g|webp)$/i.test(clean)
    ? clean.replace(/-desktop\.(png|jpe?g|webp)$/i, '-phone.$1')
    : null
}

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .normalize('NFKD')
    // "1,500" is one word, as "1500" is.
    .replace(/(\d)[.,](?=\d)/g, '$1')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)

/** How alike two names are by their words: 1 for the same words, 0 for none shared. */
export function alikeNames(a: string, b: string): number {
  const x = new Set(words(a))
  const y = new Set(words(b))
  if (!x.size || !y.size) return 0
  let both = 0
  for (const word of x) if (y.has(word)) both++
  return (2 * both) / (x.size + y.size)
}

const parse = (value: unknown): Rect | null => {
  const nums = (
    Array.isArray(value)
      ? value
      : String(value ?? '')
          .trim()
          .split(/[\s,]+/)
  ).map(Number)
  return nums.length === 4 && nums.every((n) => Number.isFinite(n)) ? (nums as Rect) : null
}

/** The areas of a picture that a box holds: most of each lies inside it. */
function inside(rect: Rect, areas: PlanArea[]): PlanArea[] {
  const [l, t, w, h] = rect
  return areas.filter(({ area: [al, at, aw, ah] }) => {
    const across = Math.max(0, Math.min(l + w, al + aw) - Math.max(l, al))
    const down = Math.max(0, Math.min(t + h, at + ah) - Math.max(t, at))
    return aw > 0 && ah > 0 && (across * down) / (aw * ah) >= 0.5
  })
}

/** The same words in another picture: its area with the most alike name, when alike enough. */
function sameWords(area: PlanArea, to: PlanArea[]): PlanArea | null {
  let best: PlanArea | null = null
  let score = 0
  for (const other of to) {
    const s = alikeNames(area.name, other.name)
    if (s > score) {
      score = s
      best = other
    }
  }
  return score >= 0.6 ? best : null
}

const one = (n: number): number => Math.round(n * 10) / 10

/**
 * A box of one picture as a box of another that shows the same words (a desktop
 * capture and its phone twin): the areas it holds, found again by their words.
 * Null when none of its words is found there.
 */
export function mapArea(rect: Rect, from: PlanArea[], to: PlanArea[]): Rect | null {
  const held = inside(rect, from)
  const found = held.map((area) => sameWords(area, to)).filter((a): a is PlanArea => !!a)
  // Most of what the box holds must be found again, or it is another thing there.
  if (!found.length || found.length < held.length / 2) return null
  const left = Math.min(...found.map((a) => a.area[0]))
  const top = Math.min(...found.map((a) => a.area[1]))
  const right = Math.max(...found.map((a) => a.area[0] + a.area[2]))
  const bottom = Math.max(...found.map((a) => a.area[1] + a.area[3]))
  const pad = 1.5
  const l = Math.max(0, left - pad)
  const t = Math.max(0, top - pad)
  return [
    one(l),
    one(t),
    one(Math.max(4, Math.min(100, right + pad) - l)),
    one(Math.max(4, Math.min(100, bottom + pad) - t))
  ]
}

/** A camera stop of one picture as a stop on the same words of another, or null. */
export function mapStop(
  stop: { x: number; y: number; zoom?: number; when?: string },
  from: PlanArea[],
  to: PlanArea[]
): { x: number; y: number; zoom: number; when?: string } | null {
  const px = stop.x * 100
  const py = stop.y * 100
  let near: PlanArea | null = null
  let far = Infinity
  for (const area of from) {
    const [l, t, w, h] = area.area
    const dx = Math.max(l - px, 0, px - (l + w))
    const dy = Math.max(t - py, 0, py - (t + h))
    const d = Math.hypot(dx, dy)
    if (d < far) {
      far = d
      near = area
    }
  }
  if (!near || far > 12) return null
  const twin = sameWords(near, to)
  if (!twin) return null
  const [l, t, w, h] = twin.area
  const three = (n: number): number => Math.round(n * 1000) / 1000
  return {
    x: three((l + w / 2) / 100),
    y: three((t + h / 2) / 100),
    // A phone's page is narrow: its words are read with the whole width in the frame.
    zoom: three(Math.max(1, Math.min(1.25, 100 / (w + 16)))),
    ...(stop.when ? { when: stop.when } : {})
  }
}

/**
 * A scene as it is drawn in one shape. For an upright video, a scene that shows a
 * desktop capture shows its phone twin when there is one, its areas and camera stops
 * moved to the same words. Every other scene, and every other shape, comes back as it is.
 */
export async function sceneForShape(
  scene: unknown,
  format: string,
  deps: ShapeDeps
): Promise<unknown> {
  if (format !== 'portrait' || !scene || typeof scene !== 'object') return scene
  const s = scene as Record<string, unknown>
  // A picture scene: the picture, and its camera's stops.
  if (s.kind === 'image' && typeof s.image === 'string') {
    const twin = twinOf(s.image)
    if (!twin || !(await deps.exists(twin))) return scene
    const stops = Array.isArray(s.focus) ? (s.focus as Record<string, unknown>[]) : []
    if (!stops.length) return { ...s, image: twin }
    const from = await deps.areas(s.image)
    const to = await deps.areas(twin)
    const moved = stops
      .map((stop) =>
        mapStop(
          {
            x: Number(stop.x),
            y: Number(stop.y),
            ...(typeof stop.when === 'string' ? { when: stop.when } : {})
          },
          from,
          to
        )
      )
      .filter((stop): stop is NonNullable<typeof stop> => !!stop)
    // Stops that land on the same words are one stop.
    const apart = moved.filter(
      (stop, i) => !moved.slice(0, i).some((b) => b.x === stop.x && b.y === stop.y)
    )
    if (!apart.length) return scene
    return { ...s, image: twin, focus: apart }
  }
  // A ready part that shows one picture: the picture, and every area of it.
  if (typeof s.part === 'string' && s.fill && typeof s.fill === 'object') {
    const part = partOf(s.part)
    if (!part) return scene
    const pictures = part.slots.filter((slot) => slot.picture)
    if (pictures.length !== 1 || pictures[0].list) return scene
    const fill = s.fill as Record<string, unknown>
    const shown = fill[pictures[0].name]
    if (typeof shown !== 'string') return scene
    const twin = twinOf(shown)
    if (!twin || !(await deps.exists(twin))) return scene
    // A part that frames a laptop or a browser shows the desktop page: that is what it is for.
    if (['laptop-frame', 'browser-tabs', 'phone-and-laptop'].includes(part.id)) return scene
    const next: Record<string, unknown> = { ...fill, [pictures[0].name]: twin }
    const slots = part.slots.filter((slot) => slot.area && fill[slot.name] !== undefined)
    if (slots.length) {
      const from = await deps.areas(shown)
      const to = await deps.areas(twin)
      for (const slot of slots) {
        const value = fill[slot.name]
        const list = slot.list && Array.isArray(value) ? value : [value]
        const moved = list.map((v) => {
          const rect = parse(v)
          return rect ? mapArea(rect, from, to) : null
        })
        // One area that isn't in the twin: the scene keeps the picture it names.
        if (moved.some((rect) => !rect)) return scene
        const said = moved.map((rect) => rect!.join(' '))
        next[slot.name] = slot.list ? said : said[0]
      }
    }
    return { ...s, fill: next }
  }
  return scene
}

/** Every scene of a video as it is drawn in one shape. */
export async function scenesForShape(
  scenes: unknown[],
  format: string,
  deps: ShapeDeps
): Promise<unknown[]> {
  if (format !== 'portrait') return scenes
  const out: unknown[] = []
  for (const scene of scenes) out.push(await sceneForShape(scene, format, deps))
  return out
}
