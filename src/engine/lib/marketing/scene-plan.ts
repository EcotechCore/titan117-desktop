/**
 * A ready part for every line of a script, in one go (decisions §117.1): what
 * a cheap model would otherwise look up one scene at a time. Each line gets
 * the part that fits what it shows, written out as a scene to copy, with
 * `<what goes here>` where only the agent knows the words. No model is asked.
 */
import { VIDEO_PARTS, findParts, partOf } from './video-parts'
import type { VideoPart } from './video-part-kit'

/** One line of a video: what is said and what the scene shows while it is said. */
export interface PlanLine {
  say: string
  shows: string
  /** How long the scene lasts, when the voice was measured. */
  seconds?: number
}

export interface PlannedScene {
  part: VideoPart
  /** One or two other parts that would also do. */
  others: VideoPart[]
  /** The picture the line names, if it names one. */
  picture: string | null
  /** The scene to copy into promo_video. */
  scene: { part: string; fill: Record<string, unknown>; say: string; seconds?: number }
}

/** An area of a picture, by the words it shows: what `picture_areas` finds. */
export interface PlanArea {
  name: string
  area: [number, number, number, number]
}

const PICTURE_PATH = /[\w./\\ -]*[\w-]\.(?:png|jpe?g|webp)\b/i

/** The path of a picture a line names in what it shows, or null. */
export function pictureIn(shows: string): string | null {
  const found = PICTURE_PATH.exec(shows)
  if (!found) return null
  // "the screenshot marketing/brand/shots/home-desktop.png": the path is the last run without a space before it.
  const path = found[0].trim().split(/\s+/).pop() ?? ''
  return path.replace(/\\/g, '/').replace(/^["'“(]+/, '') || null
}

/** A scene that is only words: nothing of the product, no number, no picture. */
export const onlyWords = (part: VideoPart): boolean => part.group === 'words'

/** A part that can't be drawn without a picture. */
const needsPicture = (part: VideoPart): boolean =>
  part.slots.some((slot) => slot.picture && !slot.optional)
/** A part that shows one picture: the one a line names. */
const takesPicture = (part: VideoPart): boolean =>
  part.slots.filter((slot) => slot.picture && !slot.optional).length === 1 &&
  !part.slots.some((slot) => slot.picture && slot.list && !slot.optional)

/** A part's fill with every needed slot named by what goes in it. */
export function blankFill(part: VideoPart, picture?: string): Record<string, unknown> {
  const fill: Record<string, unknown> = {}
  for (const slot of part.slots) {
    if (slot.optional) continue
    const one = slot.picture
      ? (picture ?? '<the path of a picture>')
      : slot.area
        ? '<left top width height in percent>'
        : `<${slot.about.toLowerCase().replace(/[<>]/g, '')}, up to ${slot.max} characters>`
    // A list says what one item is once; the others are "<another>", or the same path.
    fill[slot.name] = slot.list
      ? Array.from({ length: slot.count![0] }, (_, i) => (i && !slot.picture ? '<another>' : one))
      : one
  }
  return fill
}

const plainWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter((word) => word.length > 2)

/** A picture's areas, the ones a line talks about first. */
export function rankAreas(say: string, areas: PlanArea[]): { area: PlanArea; score: number }[] {
  const said = new Set(plainWords(say))
  return areas
    .map((area, order) => ({
      area,
      order,
      score: plainWords(area.name).filter((word) => said.has(word)).length
    }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ area, score }) => ({ area, score }))
}

const place = (area: PlanArea): string => area.area.map((n) => Math.round(n)).join(' ')
const label = (area: PlanArea, max: number): string =>
  area.name.split(/\s+/).slice(0, 3).join(' ').slice(0, max)

/**
 * Put a picture's areas into a planned scene's fill: the areas the line talks
 * about, and their own words as labels. What can't be known stays `<…>`.
 */
export function placeAreas(planned: PlannedScene, areas: PlanArea[]): void {
  if (!areas.length) return
  const ranked = rankAreas(planned.scene.say, areas).map((r) => r.area)
  const { part, scene } = planned
  for (const slot of part.slots) {
    if (!slot.area || slot.optional) continue
    if (!slot.list) {
      scene.fill[slot.name] = place(ranked[0])
      const named = part.slots.find((s) => s.name === 'label' && !s.list && !s.picture)
      if (named && !named.optional) scene.fill.label = label(ranked[0], named.max)
      continue
    }
    const [least, most] = slot.count!
    const n = Math.max(least, Math.min(most, 3, ranked.length))
    if (ranked.length < n) continue
    const chosen = ranked.slice(0, n)
    scene.fill[slot.name] = chosen.map(place)
    // The part's other lists run beside the areas: the same number of lines in each.
    for (const other of part.slots) {
      if (!other.list || other.optional || other === slot || other.picture) continue
      const was = (scene.fill[other.name] as string[] | undefined)?.[0] ?? ''
      scene.fill[other.name] =
        other.name === 'labels'
          ? chosen.map((area) => label(area, other.max))
          : Array.from({ length: n }, () => was)
    }
  }
}

/**
 * A part for each line, in order: never the same part twice, not two parts of
 * only words in a row when another fits, the last line an ending.
 */
export function planScenes(lines: PlanLine[]): PlannedScene[] {
  const used = new Set<string>()
  const planned: PlannedScene[] = []
  lines.forEach((line, i) => {
    const picture = pictureIn(line.shows)
    const last = i === lines.length - 1 && lines.length > 1
    const asked = `${line.shows} ${picture ? 'screenshot of the app' : ''}`.trim()
    let pool = findParts(asked)
    if (!pool.length || pool.length > 60) pool = findParts(line.say)
    if (pool.length > 60) pool = []
    if (picture) pool = pool.filter(takesPicture)
    else pool = pool.filter((part) => !needsPicture(part))
    if (last && !picture) {
      const endings = findParts(asked, 'ending')
      // The last scene is an ending and nothing else.
      pool = [...endings, ...(partOf('cta-close') ? [partOf('cta-close')!] : [])].filter(
        (part) => part.group === 'ending' && !needsPicture(part)
      )
    }
    const fallback = picture
      ? ['punch-in', 'laptop-frame', 'browser-tabs', 'pull-back', 'tilt-glide']
      : last
        ? ['cta-close', 'logo-sting']
        : i === 0
          ? ['headline-slam', 'blur-in', 'word-rise']
          : ['word-rise', 'stat-trio', 'checklist', 'headline-slam']
    const free = [
      ...pool,
      ...fallback.map((id) => partOf(id)).filter((p): p is VideoPart => !!p)
    ].filter((part, n, all) => !used.has(part.id) && all.indexOf(part) === n)
    const before = planned[planned.length - 1]
    // Two scenes of only words in a row read as slides: another kind when one fits as well.
    const shows = (part: VideoPart): boolean =>
      !onlyWords(part) &&
      part.group !== 'overlay' &&
      !used.has(part.id) &&
      (picture ? takesPicture(part) : !needsPicture(part))
    const best =
      (before && onlyWords(before.part) && !last
        ? (free.find((part) => !onlyWords(part)) ??
          VIDEO_PARTS.find(
            (part) => shows(part) && part.group !== 'ending' && part.group !== 'opening'
          ))
        : undefined) ??
      free[0] ??
      partOf('word-rise')!
    used.add(best.id)
    planned.push({
      part: best,
      others: free.filter((part) => part !== best).slice(0, 2),
      picture,
      scene: {
        part: best.id,
        fill: blankFill(best, picture ?? undefined),
        say: line.say,
        ...(line.seconds ? { seconds: Number(line.seconds.toFixed(1)) } : {})
      }
    })
  })
  return planned
}

/** The plan as the agent reads it: one scene a line, ready to copy. */
export function describePlan(planned: PlannedScene[]): string[] {
  return planned.map(
    (p, i) =>
      `${i + 1}. ${JSON.stringify(p.scene)}${p.others.length ? ` (or: ${p.others.map((o) => o.id).join(', ')})` : ''}`
  )
}
