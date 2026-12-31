/**
 * A ready part for every line of a script, in one go (decisions §117.1): what
 * a cheap model would otherwise look up one scene at a time. Each line gets
 * the part that fits what it shows, written out as a scene to copy, with
 * `<what goes here>` where only the agent knows the words. No model is asked.
 */
import { VIDEO_PARTS, findParts, partOf, type Entrance } from './video-parts'
import type { TransitionStyle } from '../../../shared/video'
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
  scene: {
    part: string
    fill: Record<string, unknown>
    say: string
    seconds?: number
    /** How the part arrives, and how the scene gives way to the next: chosen by `chooseMotion`. */
    enter?: Entrance
    leave?: TransitionStyle
  }
  /** What the line shows, in the script's words: the areas it names are looked for in them too. */
  shows?: string
  /**
   * A picture scene with a camera, in place of the part: for a screenshot several lines show,
   * so the camera moves on from one to the next (decisions §117.1).
   */
  plain?: Record<string, unknown>
}

/** What the plan knows of the company, to fill an ending without asking. */
export interface PlanBrand {
  name?: string
  website?: string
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

/**
 * How a scene is laid out, by the part it is made from: two scenes of one family in a row
 * look like the same scene twice (the videos of 30 Dec 2026 were the same card, scene
 * after scene). Parts not named here are of their group's family.
 */
const FAMILIES: Record<string, string> = {
  'punch-in': 'move',
  'pull-back': 'move',
  'tilt-glide': 'move',
  'scroll-stop': 'move',
  'step-closer': 'move',
  'through-title': 'move',
  'one-lit': 'mark',
  'areas-marked': 'mark',
  'freeze-mark': 'mark',
  'screen-tour': 'cursor',
  'cursor-clicks': 'cursor',
  'click-through': 'cursor',
  'phone-frame': 'device',
  'laptop-frame': 'device',
  'browser-tabs': 'device',
  'phone-and-laptop': 'device',
  'photo-band': 'photo',
  'words-and-shot': 'split'
}
/** The family of a part, by its id; of a picture scene with a camera: "camera". */
export const familyOfPart = (id: string): string => FAMILIES[id] ?? partOf(id)?.group ?? 'other'
/** The family of a planned scene. */
export const familyOf = (planned: PlannedScene): string =>
  planned.plain ? 'camera' : familyOfPart(planned.part.id)
/** The most scenes of one family a plan of `n` scenes holds: a third, and never fewer than two. */
export const familyLimit = (n: number): number => Math.max(2, Math.ceil(n / 3))

/** A scene that is only words: nothing of the product, no number, no picture. */
export const onlyWords = (part: VideoPart): boolean => part.group === 'words'

/**
 * Layouts the 31 Dec frames still shipped (decisions §118): three cards or
 * numbers in a row, a laptop mockup where the product should act. The planner
 * uses them only when the line asks for that look.
 */
const BANNED_DEFAULT: Record<string, RegExp> = {
  'stat-trio':
    /\b(three|3)\b.*\b(numbers?|figures?|stats?|facts?)\b|\b(numbers?|figures?|stats?)\b/i,
  'card-deal': /\b(cards?|dealt|grid of)\b/i,
  'grid-lights': /\b(grid|tiles|six features)\b/i,
  'laptop-frame': /\b(laptop|notebook|mockup|device frame)\b/i,
  'fast-three': /\b(trailer|hook|three words|fast cards)\b/i
}
export const bannedUnlessAsked = (part: VideoPart, line: PlanLine): boolean => {
  const ask = BANNED_DEFAULT[part.id]
  return !!ask && !ask.test(`${line.shows} ${line.say}`)
}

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
const SMALL_WORDS = new Set(
  'a an and are as at by for from her his in is it its my of on or our so that the their to we with you your'.split(
    ' '
  )
)
/**
 * A label from an area's own words: whole words while they fit, and never ending on a
 * small word or a comma ("Titan runs the", "in plain words," in the videos of 30 Dec 2026).
 */
export function labelFrom(name: string, max: number): string {
  const words = name.replace(/\s+/g, ' ').trim().split(' ')
  const kept: string[] = []
  for (const word of words.slice(0, 5)) {
    if ([...kept, word].join(' ').length > max) break
    kept.push(word)
  }
  while (kept.length > 1 && SMALL_WORDS.has(kept[kept.length - 1].toLowerCase().replace(/\W/g, '')))
    kept.pop()
  return (kept.join(' ') || name.slice(0, max)).replace(/[\s,;:.·–-]+$/, '')
}
const label = (area: PlanArea, max: number): string => labelFrom(area.name, max)

/**
 * A label for an area in a scene that says its words aloud: the first two words only,
 * since the build sends back a scene that shows the sentence being said.
 */
function labelUnsaid(area: PlanArea, max: number, say: string): string {
  const whole = label(area, max)
  const said = new Set(plainWords(say))
  const own = plainWords(whole)
  if (own.length <= 3 || own.filter((w) => said.has(w)).length < own.length * 0.6) return whole
  return labelFrom(whole.split(' ').slice(0, 2).join(' '), max)
}

/**
 * A captured section with little in it: at most three runs of words and two dozen words in
 * all ("How it works" and one line, in the videos of 30 Dec 2026). Shown as a card it is
 * mostly blank ground.
 */
export function sparse(areas: PlanArea[]): boolean {
  if (!areas.length || areas.length > 3) return false
  return areas.reduce((n, area) => n + area.name.split(/\s+/).filter(Boolean).length, 0) <= 24
}

/** A line cut to a length at a whole word, with no small word or comma left at its end. */
export function cutAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const kept = clean
    .slice(0, max + 1)
    .split(' ')
    .slice(0, -1)
  while (kept.length > 1 && SMALL_WORDS.has(kept[kept.length - 1].toLowerCase().replace(/\W/g, '')))
    kept.pop()
  return kept.join(' ').replace(/[\s,;:.·–-]+$/, '')
}

/** Most of a line's words are in what is said: on screen it would be the voice again. */
const mostlySaid = (text: string, say: string): boolean => {
  const said = new Set(plainWords(say))
  const own = plainWords(text)
  return own.length > 0 && own.filter((w) => said.has(w)).length >= own.length * 0.6
}

/** Areas that stand one right under another are one thing: the upper names it. */
function apart(areas: PlanArea[]): PlanArea[] {
  return areas.filter(
    (area, i) =>
      !areas.some((other, j) => {
        if (j === i) return false
        const [al, at, aw] = area.area
        const [ol, ot, ow, oh] = other.area
        const across = Math.min(al + aw, ol + ow) - Math.max(al, ol)
        // Under the other, close to it, and in its column.
        return at > ot && at - (ot + oh) < 6 && across > Math.min(aw, ow) * 0.5
      })
  )
}

/** The words a line is about: what it says, and what the script said it shows (without the picture's path). */
const about = (planned: PlannedScene): string =>
  `${planned.scene.say} ${(planned.shows ?? '').replace(PICTURE_PATH, ' ')}`

/** A photo's title from its file's name, which is the site's own words for it. */
export function titleFromFile(path: string, max: number): string {
  const name = (path.split('/').pop() ?? '')
    .replace(/\.\w+$/, '')
    .replace(/[-_]+\d+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim()
  return labelFrom(name.charAt(0).toUpperCase() + name.slice(1), max)
}

/**
 * The areas of a picture a line names: by the words it says, or else by what the script
 * said it shows. A word that stands in several areas counts for less in each, so "Starter
 * is fifteen a month" is the Starter card and not every card that says "a month", while
 * "Starter, Pro and Team" is all three.
 */
export function namedAreas(
  planned: PlannedScene,
  areas: PlanArea[]
): { area: PlanArea; score: number }[] {
  const telling = (text: string): string[] => plainWords(text).filter((w) => !SMALL_WORDS.has(w))
  const words = areas.map((area) => new Set(telling(area.name)))
  const weight = (word: string): number => 1 / words.filter((set) => set.has(word)).length
  const by = (text: string): { area: PlanArea; score: number }[] => {
    const asked = new Set(telling(text))
    // Once a word that only one area has is said, words that several share name nothing.
    const own = [...asked].some((w) => words.filter((set) => set.has(w)).length === 1)
    const scored = areas.map((area, i) => ({
      area,
      score: [...words[i]].reduce(
        (sum, w) => sum + (asked.has(w) && (!own || weight(w) === 1) ? weight(w) : 0),
        0
      )
    }))
    const top = Math.max(0, ...scored.map((r) => r.score))
    return top ? scored.filter((r) => r.score >= top / 2) : []
  }
  const said = by(planned.scene.say)
  return (said.length ? said : by((planned.shows ?? '').replace(PICTURE_PATH, ' '))).slice(0, 4)
}

/**
 * How close the camera goes to an area: close enough to read, never so close that the area
 * itself is cut (a heading two thirds of the picture wide is shown whole, with a little
 * around it), and never so that the frame's side cuts through what stands beside it: the
 * third plan's card was cut at the edge in the videos of 30 Dec 2026.
 */
export function wholeZoom(area: PlanArea, areas: PlanArea[]): number {
  const [l, t, w, h] = area.area
  const cx = l + w / 2
  const cy = t + h / 2
  // What is written stands in a box a little wider than its words (a card's edge).
  const edge = 3
  // Hardly closer is not worth a move: the picture is shown whole.
  const least = 1.15
  for (let zoom = Math.max(1, Math.min(1.33, 100 / (w + 10))); zoom >= least; zoom -= 0.03) {
    const wide = 100 / zoom
    const left = Math.max(0, Math.min(100 - wide, cx - wide / 2))
    const right = left + wide
    const top = Math.max(0, Math.min(100 - wide, cy - wide / 2))
    const bottom = top + wide
    const cut = areas.some((other) => {
      if (other === area) return false
      const [ol, ot, ow, oh] = other.area
      // Only what is in the frame at this distance can be cut by its sides.
      if (ot + oh < top || ot > bottom) return false
      const a = ol - edge
      const b = ol + ow + edge
      return (a < left && b > left + edge) || (a < right - edge && b > right)
    })
    if (!cut) return zoom
  }
  return 1
}

/**
 * A picture scene that fills the frame, its camera stopping on each area the line is about
 * in the order they are said (decisions §111.10). With no area: the picture, slowly pushed in.
 */
export function cameraScene(planned: PlannedScene, areas: PlanArea[]): Record<string, unknown> {
  const said = plainWords(planned.scene.say)
  const hit = namedAreas(planned, areas)
  const ranked = rankAreas(about(planned), areas)
  const chosen = (hit.length ? hit : ranked.slice(0, 1)).map((r) => {
    const word = plainWords(r.area.name).find((w) => !SMALL_WORDS.has(w) && said.includes(w))
    return { area: r.area, word, at: word ? said.indexOf(word) : Infinity }
  })
  chosen.sort((a, b) => a.at - b.at)
  const three = (n: number): number => Math.round(n * 1000) / 1000
  return {
    kind: 'image',
    image: planned.picture,
    fill: true,
    ...(chosen.length
      ? {
          focus: chosen.map(({ area, word }) => ({
            x: three((area.area[0] + area.area[2] / 2) / 100),
            y: three((area.area[1] + area.area[3] / 2) / 100),
            zoom: three(wholeZoom(area, areas)),
            ...(word ? { when: word } : {})
          }))
        }
      : {}),
    say: planned.scene.say,
    ...(planned.scene.seconds ? { seconds: planned.scene.seconds } : {})
  }
}

/** The scene of a planned line as it goes to promo_video. */
export const sceneOf = (planned: PlannedScene): Record<string, unknown> =>
  planned.plain ?? planned.scene

/** The part of a planned scene by another: the same line and picture, a blank fill. */
export function swapPart(planned: PlannedScene, part: VideoPart): void {
  planned.part = part
  planned.plain = undefined
  planned.scene = {
    part: part.id,
    fill: blankFill(part, planned.picture ?? undefined),
    say: planned.scene.say,
    ...(planned.scene.seconds ? { seconds: planned.scene.seconds } : {})
  }
}

/**
 * Finish the scenes that show a picture, once each picture's areas were read
 * (`areas.get(path)`: none for a photo or a picture with no words in it):
 * a photo is shown as a photo with its own name as the title; a screenshot that
 * several lines show becomes a picture scene whose camera moves to what each
 * line names; any other gets its areas filled in. Nothing is left to look up.
 */
export function finishPictures(planned: PlannedScene[], areas: Map<string, PlanArea[]>): void {
  const uses = new Map<string, number>()
  for (const one of planned)
    if (one.picture) uses.set(one.picture, (uses.get(one.picture) ?? 0) + 1)
  let photos = 0
  // Sparse captures already set in our own type, and how many of their runs of words were used.
  const typed = new Map<string, number>()
  for (const one of planned) {
    // A picture that couldn't be opened keeps its places to fill in: the build says it is missing.
    if (!one.picture || !takesPicture(one.part) || !areas.has(one.picture)) continue
    const read = areas.get(one.picture) ?? []
    if (!read.length) {
      // No words in it: a photo. The first is shown with its title, a later one plain.
      const band = partOf('photo-band')
      if (/\/photos\//.test(one.picture) && band && photos++ === 0) {
        swapPart(one, band)
        one.scene.fill.title = titleFromFile(one.picture, 34)
      } else if (one.part.slots.some((s) => !s.optional && !s.picture))
        one.plain = cameraScene(one, [])
      continue
    }
    // A section with little in it (a heading and a line or two) is mostly blank as a card:
    // its words are set in our own type, the capture small beside them. Once a plan.
    const beside = partOf('words-and-shot')
    // A later line on a capture already set in type: the camera is not sent over a near-empty
    // picture. Its next run of words comes in our own type, on a part of only words, and the
    // capture is not shown again (decisions §117.1).
    const at = planned.indexOf(one)
    const little = !!beside && sparse(read)
    // The first line on a sparse capture is the one set in type beside it. A line the plan had
    // already given that part further down (the presentation of 31 Dec 2026: the first line got
    // a circle on a near-empty capture, small in a white frame) gives it up to the first.
    const first = little && typed.get(one.picture) === undefined
    const elsewhere =
      first &&
      planned.some(
        (p, n) => n < at && !p.plain && p.part.id === beside!.id && p.picture !== one.picture
      )
    // A second sparse capture in one plan: its words in our own type, no capture.
    const used = typed.get(one.picture) ?? (elsewhere ? 0 : undefined)
    if (used !== undefined) {
      const before = at > 0 ? familyOf(planned[at - 1]) : ''
      const words = ['word-rise', 'headline-slam']
        .map((id) => partOf(id))
        .find((p): p is VideoPart => !!p && familyOfPart(p.id) !== before)
      if (words) {
        const shot = one.picture
        const rest = [...read].sort((a, b) => a.area[1] - b.area[1]).slice(used)
        const next = rest.find((area) => !mostlySaid(area.name, one.scene.say))
        one.picture = null
        swapPart(one, words)
        if (next) {
          const title = words.slots.find((slot) => slot.name === 'title')
          one.scene.fill.title = cutAtWord(next.name, title?.max ?? 44)
          typed.set(shot, used + rest.indexOf(next) + 1)
        }
        continue
      }
    }
    if (beside && first) {
      const [head, line] = [...read].sort((a, b) => a.area[1] - b.area[1])
      typed.set(one.picture, line ? 2 : 1)
      swapPart(one, beside)
      one.scene.fill.title = labelFrom(head.name, 34)
      const text = line ? cutAtWord(line.name, 80) : ''
      // Never the spoken sentence again on screen: the line is shown only when it says more.
      if (text && !mostlySaid(text, one.scene.say)) one.scene.fill.text = text
      continue
    }
    // Several lines on one picture, or one line that names several of its areas alike
    // ("Starter is fifteen, Pro is twenty-five"): the camera moves over the one picture.
    const hit = namedAreas(one, read)
    const kept = apart(hit.map((r) => r.area))
    const named = hit.filter((r) => kept.includes(r.area))
    if ((uses.get(one.picture) ?? 0) > 1 || named.length > 1) {
      const before = at > 0 ? familyOf(planned[at - 1]) : ''
      // Parts already in the plan: of the scenes before this one, and of later scenes that keep theirs.
      const taken = new Set(
        planned
          .filter(
            (p, n) => p !== one && !p.plain && (n < at || (uses.get(p.picture ?? '') ?? 0) <= 1)
          )
          .map((p) => p.part.id)
      )
      const free = (ids: string[]): VideoPart[] =>
        ids
          .map((id) => partOf(id))
          .filter((p): p is VideoPart => !!p && !taken.has(p.id) && familyOfPart(p.id) !== before)
      const still = named.every((r) => wholeZoom(r.area, read) <= 1.02)
      // Several areas the camera can't go closer to (three plans side by side fill the
      // picture's width): each is marked in turn, or a cursor visits each, on the whole picture.
      const many = named.length > 1 && still ? free(['areas-marked', 'cursor-clicks']) : []
      // One area, and the scene before is the same picture with a camera: another way to
      // show it, so the same card doesn't stand there twice.
      const single =
        named.length <= 1 && (before === 'camera' || still)
          ? free(
              BUTTON_WORDS.test(about(one))
                ? ['freeze-mark', 'one-lit', 'step-closer', 'punch-in']
                : ['one-lit', 'step-closer', 'freeze-mark', 'punch-in']
            )
          : []
      const was = { part: one.part, scene: one.scene }
      let done = false
      for (const other of [...many, ...single]) {
        if (!fits(other, named.length || 1, read.length)) continue
        swapPart(one, other)
        placeNamed(
          one,
          named.length
            ? saidOrder(
                one,
                named.map((r) => r.area)
              )
            : read.slice(0, 1)
        )
        if (!unfilled(one).length) {
          done = true
          break
        }
      }
      if (done) continue
      // What couldn't be filled from the picture goes back to the camera.
      one.part = was.part
      one.scene = was.scene
      one.plain = cameraScene(one, read)
      continue
    }
    placeAreas(one, read)
  }
}

/**
 * A part's labels put to the areas they name (the pricing video of 31 Dec 2026 named "Pro
 * plan" away from the Pro card). `areas` are the picture's own, as read from it.
 * - Several areas and labels: when another order of the labels matches the areas' own
 *   words better, the labels take that order.
 * - One area and one label: when the area given holds none of the label's words and exactly
 *   one area of the picture does, the area becomes that one.
 * The fill comes back as it was when nothing is to change.
 */
export function tieLabels(
  fill: Record<string, unknown>,
  part: VideoPart,
  areas: PlanArea[]
): Record<string, unknown> {
  if (!areas.length) return fill
  const telling = (text: string): string[] => plainWords(text).filter((w) => !SMALL_WORDS.has(w))
  const rect = (value: unknown): [number, number, number, number] | null => {
    const n = String(value ?? '')
      .trim()
      .split(/[\s,]+/)
      .map(Number)
    return n.length === 4 && n.every((v) => Number.isFinite(v))
      ? (n as [number, number, number, number])
      : null
  }
  // The words a given area holds: those of the picture's areas whose middle is in it, or that hold its middle.
  const wordsIn = (r: [number, number, number, number]): Set<string> => {
    const inside = (x: number, y: number, [l, t, w, h]: number[]): boolean =>
      x >= l - 1 && x <= l + w + 1 && y >= t - 1 && y <= t + h + 1
    return new Set(
      areas
        .filter(
          ({ area: a }) =>
            inside(a[0] + a[2] / 2, a[1] + a[3] / 2, r) ||
            inside(r[0] + r[2] / 2, r[1] + r[3] / 2, a)
        )
        .flatMap((a) => telling(a.name))
    )
  }
  const score = (label: unknown, words: Set<string>): number =>
    telling(String(label ?? '')).filter((w) => words.has(w)).length

  const list = part.slots.find((slot) => slot.area && slot.list)
  if (list) {
    const given = fill[list.name]
    const labels = fill.labels
    if (!Array.isArray(given) || !Array.isArray(labels) || labels.length !== given.length)
      return fill
    const n = given.length
    if (n < 2 || n > 5) return fill
    const words = given.map((g) => {
      const r = rect(g)
      return r ? wordsIn(r) : new Set<string>()
    })
    const orders: number[][] = []
    const walk = (order: number[]): void => {
      if (order.length === n) return void orders.push(order)
      for (let i = 0; i < n; i++) if (!order.includes(i)) walk([...order, i])
    }
    walk([])
    // order[j] is the label that goes to area j. The order given comes first, so it wins a tie.
    const total = (order: number[]): number =>
      order.reduce((sum, i, j) => sum + score(labels[i], words[j]), 0)
    const best = orders.reduce((a, b) => (total(b) > total(a) ? b : a), orders[0])
    return best.every((i, j) => i === j) ? fill : { ...fill, labels: best.map((i) => labels[i]) }
  }
  const single = part.slots.find((slot) => slot.area && !slot.list)
  const r = single ? rect(fill[single.name]) : null
  if (!single || !r || typeof fill.label !== 'string') return fill
  if (score(fill.label, wordsIn(r)) > 0) return fill
  const named = areas.filter((a) => score(fill.label, new Set(telling(a.name))) > 0)
  if (named.length !== 1) return fill
  return { ...fill, [single.name]: place(named[0]) }
}

/** Areas in the order a line says them: "Starter, Pro and Team" is left to right as said. */
function saidOrder(planned: PlannedScene, areas: PlanArea[]): PlanArea[] {
  const said = plainWords(planned.scene.say)
  const at = (area: PlanArea): number => {
    const word = plainWords(area.name).find((w) => !SMALL_WORDS.has(w) && said.includes(w))
    return word ? said.indexOf(word) : Infinity
  }
  return [...areas].sort((a, b) => at(a) - at(b))
}

/** Words that say something is pressed: a circle shows it. */
const BUTTON_WORDS = /\b(click|clicks|press|tap|button|order|sign up|buy|book|start|try)\b/i

/** Whether a part can show `n` named areas of a picture that has `all` areas. */
function fits(part: VideoPart, n: number, all: number): boolean {
  const list = part.slots.find((slot) => slot.area && slot.list && !slot.optional)
  if (!list) return true
  // A part that visits several areas takes the ones named, and others of the picture to make up its least.
  return all >= list.count![0] && n <= list.count![1]
}

/**
 * Put the areas a line names into a part's fill, in the order they are said, each with its
 * own words as the label. A part that needs more areas than are named takes the picture's next.
 */
export function placeNamed(planned: PlannedScene, areas: PlanArea[]): void {
  const { part, scene } = planned
  if (!areas.length) return
  for (const slot of part.slots) {
    if (!slot.area || slot.optional) continue
    if (!slot.list) {
      scene.fill[slot.name] = place(areas[0])
      const named = part.slots.find((s) => s.name === 'label' && !s.list && !s.picture)
      if (named && !named.optional) scene.fill.label = labelUnsaid(areas[0], named.max, scene.say)
      continue
    }
    const [least, most] = slot.count!
    if (areas.length < least) return
    const chosen = areas.slice(0, most)
    scene.fill[slot.name] = chosen.map(place)
    for (const other of part.slots) {
      if (!other.list || other.optional || other === slot || other.picture) continue
      if (other.name === 'labels') scene.fill.labels = chosen.map((a) => label(a, other.max))
    }
  }
  // A single label left to write is the area's own words.
  for (const slot of part.slots) {
    if (slot.name !== 'label' || slot.optional || slot.list) continue
    if (/^<.*>$/.test(String(scene.fill.label ?? '')))
      scene.fill.label = labelUnsaid(areas[0], slot.max, scene.say)
  }
}

/**
 * The site's own photos in a plan that has none (the bakery's video of 30 Dec 2026 showed
 * no bread): a scene of only words that names no picture shows a photo with its title,
 * two at most, never the first scene or the ending, and never beside another photo.
 */
export function placePhotos(planned: PlannedScene[], photos: string[]): void {
  const band = partOf('photo-band')
  if (!band || planned.length < 3) return
  const shown = new Set(planned.map((p) => p.picture).filter(Boolean))
  const free = photos.filter((path) => !shown.has(path))
  let put = planned.filter((p) => !p.plain && p.part.id === 'photo-band').length
  for (let i = 1; i < planned.length - 1 && free.length && put < 2; i++) {
    const one = planned[i]
    if (one.plain || one.picture || !onlyWords(one.part)) continue
    if (familyOf(planned[i - 1]) === 'photo' || familyOf(planned[i + 1]) === 'photo') continue
    const photo = free.shift()!
    one.picture = photo
    swapPart(one, band)
    one.scene.fill.title = titleFromFile(photo, 34)
    put++
  }
}

/** Whether a planned scene still has a `<what goes here>` for the agent to fill. */
export const unfilled = (planned: PlannedScene): string[] =>
  planned.plain
    ? []
    : Object.entries(planned.scene.fill)
        .filter(([, value]) =>
          (Array.isArray(value) ? value : [value]).some(
            (v) => typeof v === 'string' && /^<.*>$/.test(v)
          )
        )
        .map(([name]) => name)

/**
 * Put a picture's areas into a planned scene's fill: the areas the line talks
 * about, and their own words as labels. What can't be known stays `<…>`.
 */
export function placeAreas(planned: PlannedScene, areas: PlanArea[]): void {
  if (!areas.length) return
  const ranked = rankAreas(about(planned), areas).map((r) => r.area)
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
export function planScenes(lines: PlanLine[], brand: PlanBrand = {}): PlannedScene[] {
  const used = new Set<string>()
  const planned: PlannedScene[] = []
  lines.forEach((line, i) => {
    const picture = pictureIn(line.shows)
    const last = i === lines.length - 1 && lines.length > 1
    const asked = `${line.shows} ${picture ? 'screenshot of the app' : ''}`.trim()
    let pool = findParts(asked)
    if (!pool.length || pool.length > 60) pool = findParts(line.say)
    if (pool.length > 60) pool = []
    if (picture && !last) pool = pool.filter(takesPicture)
    else pool = pool.filter((part) => !needsPicture(part))
    pool = pool.filter((part) => !bannedUnlessAsked(part, line))
    // The hero, after the opening: a rebuilt piece of the product when one fits.
    if (i === 1 && !picture && !last) {
      const pieces = findParts(asked, 'product').filter(
        (part) => !needsPicture(part) && !bannedUnlessAsked(part, line)
      )
      if (pieces.length) pool = [...pieces, ...pool]
    }
    // The last scene is an ending whatever it shows: words over a picture close nothing.
    if (last) {
      const endings = findParts(asked, 'ending')
      // The last scene is an ending and nothing else.
      pool = [...endings, ...(partOf('cta-close') ? [partOf('cta-close')!] : [])].filter(
        (part) => part.group === 'ending' && !needsPicture(part)
      )
    }
    const fallback =
      picture && !last
        ? ['punch-in', 'pull-back', 'tilt-glide', 'one-lit', 'browser-tabs']
        : last
          ? ['cta-close', 'logo-sting']
          : i === 0
            ? ['headline-slam', 'blur-in', 'word-rise']
            : i === 1
              ? ['ui-piece', 'card-fills', 'switch-over', 'word-rise']
              : ['word-rise', 'checklist', 'headline-slam', 'one-lit']
    const free = [...pool, ...fallback.map((id) => partOf(id)).filter((p): p is VideoPart => !!p)]
      .filter((part) => !bannedUnlessAsked(part, line))
      .filter((part, n, all) => !used.has(part.id) && all.indexOf(part) === n)
    const before = planned[planned.length - 1]
    // Two scenes of only words in a row read as slides: another kind when one fits as well.
    const shows = (part: VideoPart): boolean =>
      !onlyWords(part) &&
      part.group !== 'overlay' &&
      !used.has(part.id) &&
      (picture && !last ? takesPicture(part) : !needsPicture(part))
    // An ending that needs only the name and the address is written whole: nothing to fill in.
    const name = (brand.name ?? '').trim()
    const closing =
      last && name && name.length <= 14 ? (partOf('ring-to-name') ?? undefined) : undefined
    // Not the family of the scene before, and no family in more than a third of the scenes,
    // when another part fits as well.
    const count = (family: string): number => planned.filter((p) => familyOf(p) === family).length
    const fresh = (part: VideoPart): boolean =>
      (!before || familyOfPart(part.id) !== familyOf(before)) &&
      count(familyOfPart(part.id)) < familyLimit(lines.length)
    const best =
      closing ??
      (before && onlyWords(before.part) && !last
        ? (free.find((part) => !onlyWords(part) && fresh(part)) ??
          free.find((part) => !onlyWords(part)) ??
          VIDEO_PARTS.find(
            (part) =>
              shows(part) &&
              part.group !== 'ending' &&
              part.group !== 'opening' &&
              !bannedUnlessAsked(part, line)
          ))
        : undefined) ??
      (last ? undefined : free.find(fresh)) ??
      free[0] ??
      partOf('word-rise')!
    used.add(best.id)
    const fill = blankFill(best, last ? undefined : (picture ?? undefined))
    if (closing) {
      fill.name = name
      const host = (brand.website ?? '').replace(/^https?:\/\//i, '').replace(/\/+$/, '')
      if (host && host.length <= 40) fill.text = host
    }
    planned.push({
      part: best,
      others: free.filter((part) => part !== best).slice(0, 2),
      picture: last ? null : picture,
      shows: line.shows,
      scene: {
        part: best.id,
        fill,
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
      `${i + 1}. ${JSON.stringify(sceneOf(p))}${!p.plain && p.others.length ? ` (or: ${p.others.map((o) => o.id).join(', ')})` : ''}`
  )
}

/** The entrances that suit a family of parts, best first: a capture pushes in, words rise, figures are simply there and count. */
const ENTERS: Record<string, Entrance[]> = {
  camera: ['push', 'scale', 'right', 'left'],
  move: ['push', 'scale', 'right', 'left'],
  mark: ['scale', 'push', 'left', 'right'],
  cursor: ['right', 'scale', 'push', 'left'],
  device: ['rise', 'scale', 'left', 'right'],
  photo: ['push', 'scale', 'left'],
  split: ['left', 'right', 'rise'],
  app: ['push', 'scale', 'right', 'left'],
  words: ['rise', 'drop', 'left', 'cut'],
  numbers: ['cut', 'scale', 'rise'],
  proof: ['right', 'rise', 'scale', 'left'],
  steps: ['left', 'rise', 'right', 'scale'],
  product: ['scale', 'rise', 'push', 'right'],
  code: ['rise', 'left', 'scale'],
  // An opening has its own way in; an ending settles.
  opening: ['cut'],
  ending: ['rise', 'scale', 'drop']
}
/** How a scene gives way to the next, by what the next one is: into a capture the camera moves, into words it cuts. */
const LEAVES: Record<string, TransitionStyle[]> = {
  capture: ['zoom', 'push', 'slide', 'fade'],
  words: ['cut', 'slide', 'wipe', 'fade'],
  other: ['push', 'fade', 'wipe', 'slide', 'zoom']
}
const CAPTURES = new Set(['camera', 'move', 'mark', 'cursor', 'device', 'photo', 'split', 'app'])

/**
 * How each scene of a plan arrives and leaves (decisions §117.1): chosen here, so no
 * entrance and no change of scene comes twice in a row, each suits what it carries, and
 * the least used is taken first. A picture scene with a camera has its own way in (the
 * camera), counted as a push; the last scene leaves nothing behind it.
 */
export function chooseMotion(planned: PlannedScene[]): void {
  const entered = new Map<string, number>()
  const left = new Map<string, number>()
  let lastEnter: Entrance | null = null
  let lastLeave: TransitionStyle | null = null
  const pick = <T extends string>(from: T[], last: T | null, used: Map<string, number>): T => {
    const free = from.filter((one) => one !== last)
    const pool = free.length ? free : from
    // The least used so far; among those, the one that suits best (first in its list).
    const best = [...pool].sort(
      (a, b) => (used.get(a) ?? 0) - (used.get(b) ?? 0) || pool.indexOf(a) - pool.indexOf(b)
    )[0]
    used.set(best, (used.get(best) ?? 0) + 1)
    return best
  }
  planned.forEach((one, i) => {
    const family = familyOf(one)
    if (one.plain) lastEnter = 'push'
    else if (one.part.group === 'overlay') lastEnter = null
    else {
      // The first scene is the video's first frame: it is there at once, as its part draws it.
      const enter =
        i === 0 ? 'cut' : pick(ENTERS[family] ?? ['rise', 'scale', 'left'], lastEnter, entered)
      one.scene.enter = enter
      lastEnter = enter
    }
    const next = planned[i + 1]
    if (!next) return
    const to = familyOf(next)
    const leave = pick(
      LEAVES[CAPTURES.has(to) ? 'capture' : to === 'words' ? 'words' : 'other'],
      lastLeave,
      left
    )
    if (one.plain) one.plain.leave = leave
    else one.scene.leave = leave
    lastLeave = leave
  })
}
