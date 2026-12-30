/**
 * The review of a whole video before it is made (decisions §112.6): every
 * scene's beats, the frames around every cut, the video at the size of a
 * phone, and what a hard director would send back, most serious first. Drawn
 * on this laptop for free; nothing is encoded and no AI model is called.
 *
 * The method is HyperFrames' (`check` and `snapshot --review`, Apache 2.0,
 * SOURCES.md); the code is ours. What we add: it runs on the video as it will
 * be made, with its real voice lengths and captions, and it knows where our
 * captions sit.
 */
import {
  MIN_SCENE,
  VOICE_TAIL,
  type TextBox,
  type TimedScene,
  type VideoSpec
} from '../../../shared/video'
import { openPainter, type RenderDeps, type VideoAssets } from './video'
import { VIDEO_PARTS, findParts, partOf } from './video-parts'
import type { VideoPart } from './video-part-kit'

export type ReviewRank = 'must' | 'should' | 'could'

export interface ReviewFinding {
  code: string
  rank: ReviewRank
  message: string
  fix: string
  /** Seconds into the video. */
  at: number
  /** Which scene, counted from 1; 0 for the whole video. */
  scene: number
  /** The screenshot a still scene shows: the build reads its areas to write the fix out (decisions §117.2). */
  picture?: string
}

export interface ReviewSheet {
  name: 'beats' | 'cuts' | 'phone'
  jpeg: Buffer
  width: number
  height: number
}

export interface VideoReview {
  ok: boolean
  seconds: number
  scenes: number
  findings: ReviewFinding[]
  sheets: ReviewSheet[]
}

interface Moment {
  t: number
  scene: number
  /** Why it is drawn: a beat or a cut is shown on a sheet; a step is only measured. */
  use: 'beat' | 'cut' | 'step'
  label: string
}

/** How far apart the measuring moments are, in seconds. */
export const REVIEW_STEP = 0.5
/** A stretch with nothing new on screen is too long past this (HyperFrames' rule). */
export const DEAD_SECONDS = 3
const MAX_BEAT_SCENES = 10
const MAX_CUTS = 8

/** The moments a review draws: three beats a scene, four frames around each cut, and steps for measuring. */
export function reviewMoments(timed: Pick<TimedScene, 'start' | 'seconds'>[]): Moment[] {
  const total = timed.length ? timed[timed.length - 1].start + timed[timed.length - 1].seconds : 0
  const sceneAt = (t: number): number => {
    let index = 0
    while (index < timed.length - 1 && t >= timed[index + 1].start - 1e-6) index++
    return index
  }
  const moments: Moment[] = []
  const stamp = (t: number): string => `${t.toFixed(1)} s`
  timed.slice(0, MAX_BEAT_SCENES).forEach((scene, i) => {
    const inset = Math.min(0.15, scene.seconds / 6)
    for (const [t, name] of [
      [scene.start + inset, 'start'],
      [scene.start + scene.seconds / 2, 'middle'],
      [scene.start + scene.seconds - inset, 'end']
    ] as const)
      moments.push({ t, scene: i, use: 'beat', label: `${i + 1} · ${name} · ${stamp(t)}` })
  })
  timed.slice(1, MAX_CUTS + 1).forEach((scene, i) => {
    for (const offset of [-0.3, -0.07, 0.07, 0.3]) {
      const t = Math.min(total - 0.01, Math.max(0, scene.start + offset))
      moments.push({
        t,
        scene: sceneAt(t),
        use: 'cut',
        label: `${i + 1}→${i + 2} · ${offset < 0 ? '' : '+'}${offset.toFixed(2)} s`
      })
    }
  })
  // From the very first frame: it is the thumbnail and the first thing seen.
  for (let t = 0; t < total - 0.05; t += REVIEW_STEP)
    moments.push({ t, scene: sceneAt(t), use: 'step', label: stamp(t) })
  return moments
}

/** What the page measured at one moment. */
export interface Measured {
  /** How much of the frame is an edge of something: a word, a shape, a picture (0 to 1). */
  ink: number
  /** A small grey copy of the frame, for comparing moments. */
  grey: number[]
}

/** The share of a small frame that changed between two moments (0 to 1). */
export function changed(a: number[], b: number[]): number {
  let differs = 0
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) if (Math.abs(a[i] - b[i]) > 14) differs++
  return n ? differs / n : 0
}

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean)

export interface ReviewInput {
  timed: Pick<TimedScene, 'start' | 'seconds' | 'scene' | 'voice'>[]
  moments: Moment[]
  measured: Measured[]
  /** The text each designed scene shows at its middle, by scene. */
  text: Map<number, TextBox[]>
  /** Where captions are drawn, from this share of the height down; null when there are none. */
  captionTop: number | null
  width: number
  height: number
  /** The longest the video may be, when the user said. */
  fit?: number
}

/** Above this many seconds a scene on average, a promo is slow. */
export const SLOW_SCENE = 3.2

/** The names a scene made from an ending part carries. */
const ENDING_NAMES = new Set(
  VIDEO_PARTS.filter((part) => part.group === 'ending').map((p) => p.name)
)

/**
 * A fix written out to copy leaves `<what goes here>` where only the agent
 * knows the words. One left in a scene is refused, so it is never drawn.
 */
export const PLACEHOLDER = /<[^<>]{2,}>/
export const PLACEHOLDER_RULE =
  'Put real words in place of every <…>; a scene with one left in is refused.'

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
    fill[slot.name] = slot.list ? Array.from({ length: slot.count![0] }, () => one) : one
  }
  return fill
}

/** One line said, cut into two that say the same words in the same order; null when it is too short. */
export function splitSay(say: string): [string, string] | null {
  const all = say.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (all.length < 4) return null
  // The cut nearest the middle that falls after a sentence, else after a comma, else between two words.
  const ends = (mark: RegExp): number[] =>
    all.flatMap((word, i) => (i < all.length - 1 && mark.test(word) ? [i + 1] : []))
  const nearest = (cuts: number[]): number | null =>
    cuts
      .filter((cut) => cut >= 2 && all.length - cut >= 2)
      .sort((a, b) => Math.abs(a - all.length / 2) - Math.abs(b - all.length / 2))[0] ?? null
  const cut = nearest(ends(/[.!?]$/)) ?? nearest(ends(/[,;:—–]$/)) ?? Math.ceil(all.length / 2)
  return [all.slice(0, cut).join(' '), all.slice(cut).join(' ')]
}

const sceneWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter((word) => word.length > 2)

/** An area of a picture, by the words it shows: what `picture_areas` finds. */
export interface NamedArea {
  name: string
  area: [number, number, number, number]
}

/**
 * How to make a still screenshot move: a ready part over the same picture,
 * written out to copy. With the picture's areas the engine picks the ones the
 * line talks about; without them their places are left to fill in.
 */
export function stillFix(
  scene: number,
  picture: string,
  say: string,
  seconds: number,
  areas: NamedArea[] | null = null
): string {
  const said = new Set(sceneWords(say))
  const ranked = (areas ?? [])
    .map((area, order) => ({
      area,
      order,
      score: sceneWords(area.name).filter((word) => said.has(word)).length
    }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((entry) => entry.area)
  const place = (area: NamedArea): string => area.area.map((n) => Math.round(n)).join(' ')
  const label = (area: NamedArea): string =>
    area.name.split(/\s+/).slice(0, 3).join(' ').slice(0, 24)
  const tour = seconds >= 4.5 && ranked.length !== 1
  const fill = tour
    ? ranked.length >= 2
      ? {
          picture,
          areas: ranked.slice(0, 3).map(place),
          labels: ranked.slice(0, 3).map(label)
        }
      : {
          picture,
          areas: ['<left top width height in percent>', '<left top width height in percent>'],
          labels: ['<two words>', '<two words>']
        }
    : ranked.length
      ? { picture, area: place(ranked[0]), label: label(ranked[0]) }
      : { picture, area: '<left top width height in percent>', label: '<two or three words>' }
  const copy = JSON.stringify({
    part: tour ? 'screen-tour' : 'punch-in',
    fill,
    say,
    seconds: Number(seconds.toFixed(1))
  })
  return ranked.length
    ? `Replace scene ${scene} with this, as it is: ${copy}. The areas were read from the picture.`
    : `Replace scene ${scene} with ${copy}. For the numbers call picture_areas with {"picture": ${JSON.stringify(picture)}} and copy the area the line is about. ${PLACEHOLDER_RULE}`
}

/**
 * How to split a scene that holds too long: two scenes that say its words in
 * the same order, the second a ready part, written out to copy. The approved
 * script still holds, since no word changes (decisions §117.2).
 */
export function splitFix(scene: number, entry: Pick<TimedScene, 'scene' | 'seconds'>): string {
  const halves = splitSay(entry.scene.say)
  if (!halves)
    return `Set "seconds": ${Math.max(MIN_SCENE, Math.min(3, Number((entry.seconds / 2).toFixed(1))))} on scene ${scene}, or replace it with a part that keeps moving: call video_parts with {"find": ${JSON.stringify(entry.scene.say.slice(0, 60) || 'words that move')}} and copy the first part it hands back.`
  const part = findParts(halves[1], 'words')[0] ?? partOf('word-rise') ?? partOf('headline-slam')!
  return `Put two scenes in place of scene ${scene}. First: scene ${scene} as it is, with "say": ${JSON.stringify(halves[0])} and no "seconds". Second, new: ${JSON.stringify({ part: part.id, fill: blankFill(part), say: halves[1] })}. Every word is still said in the same order, so the approved script holds: call promo_video again, not video_script. ${PLACEHOLDER_RULE}`
}

/** How to open on a picture: a part that is on screen from its first frame, written out to copy. */
function firstFrameFix(scene: TimedScene['scene']): string {
  const part = partOf('headline-slam')!
  return `Replace scene 1 with ${JSON.stringify({ part: part.id, fill: blankFill(part), say: scene.say })}: it is on screen from the first frame. ${PLACEHOLDER_RULE}${scene.kind === 'page' && !scene.cue ? ' Or, in its html, start the main thing visible (opacity 1 at 0 s) and move something else.' : ''}`
}

/** What is wrong with the video as a whole, most serious first. */
export function reviewFindings(input: ReviewInput): ReviewFinding[] {
  const { timed, moments, measured } = input
  const found: ReviewFinding[] = []
  const total = timed.length ? timed[timed.length - 1].start + timed[timed.length - 1].seconds : 0
  const secs = (t: number): string => `${t.toFixed(1)} s`
  const steps = moments
    .map((moment, i) => ({ ...moment, ...measured[i] }))
    .filter((m) => m.use === 'step')

  // Longer than the user asked for, even with every spoken scene cut close to its last word.
  if (input.fit && total > input.fit + 0.05) {
    const over = total - input.fit
    // Scenes with nothing said can give time back without a word changing.
    const quiet = timed
      .map((entry, i) => ({ i, spare: entry.voice ? 0 : entry.seconds - MIN_SCENE }))
      .filter((entry) => entry.spare > 0.05)
      .sort((a, b) => b.spare - a.spare)
    const give: typeof quiet = []
    let given = 0
    for (const entry of quiet) {
      if (given >= over) break
      give.push(entry)
      given += entry.spare
    }
    const spoken = timed.filter((entry) => entry.voice)
    const longest = (spoken.length ? spoken : timed).reduce((a, b) =>
      b.seconds > a.seconds ? b : a
    )
    const at = timed.indexOf(longest) + 1
    const fewer = Math.max(2, Math.ceil(over * 2.5))
    found.push({
      code: 'over_length',
      rank: 'must',
      message: `The video is ${total.toFixed(1)} s and the user asked for at most ${input.fit}: ${over.toFixed(1)} s too long.`,
      fix:
        given >= over
          ? `Set "seconds": ${MIN_SCENE} on scene${give.length === 1 ? '' : 's'} ${give.map((entry) => entry.i + 1).join(', ')} (nothing is said there). Change nothing else.`
          : `Say about ${fewer} words fewer in scene ${at} (${longest.seconds.toFixed(1)} s, the longest spoken one; it says “${longest.scene.say.slice(0, 70)}”). Words change, so show the script again with video_script, then build. Keep every scene.`,
      at: 0,
      scene: at
    })
  }

  // The first frame is the thumbnail and the first thing seen: it can't be empty.
  const first = steps[0]
  if (first && first.ink < 0.004)
    found.push({
      code: 'first_frame_empty',
      rank: 'must',
      message: 'Scene 1 opens the video on an empty frame.',
      fix: firstFrameFix(timed[0].scene),
      at: 0,
      scene: 1
    })

  // A frame with nothing on it in the middle of the video reads as a fault.
  let blankFrom: number | null = null
  let blankTo = 0
  steps.forEach((step, i) => {
    const blank = step.ink < 0.003 && i > 0
    if (blank) {
      blankFrom ??= step.t
      blankTo = step.t
    }
    if ((!blank || i === steps.length - 1) && blankFrom !== null) {
      // Two measuring moments in a row: a single one can be the middle of a cut.
      if (blankTo - blankFrom >= REVIEW_STEP - 1e-6) {
        const from = blankFrom
        const blankScene = (steps.find((s) => s.t >= from)?.scene ?? 0) + 1
        found.push({
          code: 'blank_span',
          rank: 'must',
          message: `Scene ${blankScene}: nothing is on screen from ${secs(from)} to ${secs(blankTo)}.`,
          fix: `In scene ${blankScene}, ${timed[blankScene - 1]?.scene.kind === 'page' ? 'keep its main thing drawn until the scene ends (take out the move that hides it), or set' : 'set'} "seconds": ${Math.max(MIN_SCENE, Number((from - (timed[blankScene - 1]?.start ?? 0)).toFixed(1)))} so it ends before it goes empty.`,
          at: from,
          scene: blankScene
        })
      }
      blankFrom = null
    }
  })

  // Nothing new for more than three seconds: the eye leaves.
  let stillFrom = steps[0]?.t ?? 0
  for (let i = 1; i <= steps.length; i++) {
    const moved = i < steps.length && changed(steps[i - 1].grey, steps[i].grey) >= 0.004
    if (moved || i === steps.length) {
      const until = steps[i - 1].t
      if (until - stillFrom > DEAD_SECONDS) {
        const from = stillFrom
        const still = (steps.find((s) => s.t >= from)?.scene ?? 0) + 1
        found.push({
          code: 'dead_stretch',
          rank: 'should',
          message: `Scene ${still}: nothing changes on screen from ${secs(from)} to ${secs(until)} (${(until - from).toFixed(1)} s).`,
          fix: splitFix(still, timed[still - 1]),
          at: from,
          scene: still
        })
      }
      if (i < steps.length) stillFrom = steps[i].t
    }
  }

  // Two scenes in a row that look the same read as one long scene.
  const middle = new Map<number, number[]>()
  moments.forEach((moment, i) => {
    if (moment.use === 'beat' && moment.label.includes('middle'))
      middle.set(moment.scene, measured[i].grey)
  })
  for (let i = 1; i < timed.length; i++) {
    const a = middle.get(i - 1)
    const b = middle.get(i)
    if (a && b && changed(a, b) < 0.03)
      found.push({
        code: 'same_twice',
        rank: 'should',
        message: `Scenes ${i} and ${i + 1} look the same.`,
        fix: `Make scene ${i + 1} another part than scene ${i}: call video_parts with {"find": ${JSON.stringify(timed[i].scene.say.slice(0, 60) || 'the next idea')}} and put the first part it hands back in place of scene ${i + 1}, with the same "say".`,
        at: timed[i].start,
        scene: i + 1
      })
  }

  // Our captions sit in a band at the bottom: a designed scene's own words must stay out of it.
  if (input.captionTop !== null)
    for (const [index, boxes] of input.text) {
      const scene = timed[index]
      if (!scene?.voice) continue
      const top = input.captionTop * input.height
      const under = boxes.filter((box) => {
        if (box.decor || box.opacity < 0.6) return false
        const [, y, , h] = box.box
        return h > 0 && (Math.min(y + h, input.height) - Math.max(y, top)) / h > 0.3
      })
      if (under.length)
        found.push({
          code: 'caption_covers_text',
          rank: 'must',
          message: `Scene ${index + 1}: the captions are drawn over “${under[0].text.slice(0, 40)}”${under.length > 1 ? ` and ${under.length - 1} more` : ''}.`,
          fix: `The captions fill the bottom ${Math.round((1 - input.captionTop) * 100)}% of the frame. ${
            scene.scene.kind === 'page' && scene.scene.cue
              ? `Scene ${index + 1} is the part "${scene.scene.cue.part}": give it fewer or shorter lines in its fill, so nothing reaches that low.`
              : `In scene ${index + 1}’s html add body{padding-bottom:${Math.round((1 - input.captionTop) * 100) + 2}vh;box-sizing:border-box} and place nothing with bottom: under ${Math.round((1 - input.captionTop) * 100) + 2}vh.`
          }`,
          at: scene.start,
          scene: index + 1
        })
    }

  timed.forEach((entry, i) => {
    const scene = entry.scene
    // The words on screen are the few that matter, never the spoken sentence again.
    const shown =
      scene.kind === 'page'
        ? (input.text.get(i) ?? []).filter((b) => !b.decor).map((b) => b.text)
        : ['heading' in scene ? scene.heading : '', 'text' in scene ? (scene.text ?? '') : '']
    const said = words(scene.say)
    if (said.length >= 4 && shown.some((text) => words(text).join(' ') === said.join(' ')))
      found.push({
        code: 'says_it_twice',
        rank: 'should',
        message: `Scene ${i + 1} shows the sentence that is being said; the captions already show it.`,
        fix: `In scene ${i + 1} put only the two or three words that matter on screen in place of “${scene.say.slice(0, 50)}”. Keep "say" as it is.`,
        at: entry.start,
        scene: i + 1
      })
    // A scene that stays long after its voice has finished is waiting for nothing.
    if (entry.voice && entry.start + entry.seconds - (entry.voice.at + entry.voice.seconds) > 2.5)
      found.push({
        code: 'long_tail',
        rank: 'could',
        message: `Scene ${i + 1} goes on ${(entry.start + entry.seconds - entry.voice.at - entry.voice.seconds).toFixed(1)} s after its line is said.`,
        fix: `Set "seconds": ${Math.max(MIN_SCENE, Number((entry.voice.at - entry.start + entry.voice.seconds + VOICE_TAIL).toFixed(1)))} on scene ${i + 1}.`,
        at: entry.voice.at + entry.voice.seconds,
        scene: i + 1
      })
  })

  // A screenshot that only stands there is the weakest way to show a product: a part moves over it.
  timed.forEach((entry, i) => {
    const scene = entry.scene
    const picture =
      scene.kind === 'image'
        ? !scene.focus?.length && scene.image
        : scene.kind === 'page' &&
          !/scene\.(timeline|camera|onFrame)|@keyframes|animation\s*:/.test(scene.html) &&
          scene.images?.[0]
    if (!picture) return
    found.push({
      code: 'still_screenshot',
      rank: 'should',
      message: `Scene ${i + 1} is a screenshot that stands still.`,
      fix: stillFix(i + 1, picture, scene.say, entry.seconds),
      at: entry.start,
      scene: i + 1,
      picture
    })
  })

  // The last scene is where the viewer is told what to do: words over a picture are the weakest way.
  const end = timed[timed.length - 1]
  if (timed.length > 1 && end) {
    const scene = end.scene
    const own =
      scene.kind === 'image' ||
      (scene.kind === 'page' && scene.images.length > 0 && !ENDING_NAMES.has(scene.heading))
    if (own)
      found.push({
        code: 'own_ending',
        rank: 'should',
        message: `The last scene (${timed.length}) puts its words over a picture.`,
        fix: `Replace scene ${timed.length} with ${JSON.stringify({ part: 'cta-close', fill: blankFill(partOf('cta-close')!), say: scene.say, seconds: Number(end.seconds.toFixed(1)) })}. ${PLACEHOLDER_RULE}`,
        at: end.start,
        scene: timed.length
      })
  }

  // Pace: a promo holds a shot for two to four seconds.
  const longest = timed.reduce((a, b) => (b.seconds > a.seconds ? b : a), timed[0])
  const each = total / Math.max(1, timed.length)
  if (timed.length > 1 && each > SLOW_SCENE) {
    const at = timed.indexOf(longest)
    found.push({
      code: 'slow_pace',
      rank: each > 4.5 ? 'should' : 'could',
      message: `${timed.length} scenes in ${total.toFixed(1)} s: ${each.toFixed(1)} s a scene on average; the longest is scene ${at + 1} (${longest.seconds.toFixed(1)} s).`,
      fix: `A promo changes what it shows every 2 to 3 seconds; this length wants about ${Math.max(timed.length + 1, Math.round(total / 2.6))} scenes. ${splitFix(at + 1, longest)}`,
      at: longest.start,
      scene: at + 1
    })
  }

  const order: ReviewRank[] = ['must', 'should', 'could']
  return found.sort((a, b) => order.indexOf(a.rank) - order.indexOf(b.rank) || a.at - b.at)
}

interface PageAsk {
  moments: Moment[]
  width: number
  height: number
}
interface PageAnswer {
  measured: Measured[]
  sheets: { name: ReviewSheet['name']; data: string; width: number; height: number }[]
}

/** Runs in the drawing page: draws every moment, measures it and lays the sheets out. Self-contained. */
async function reviewInPage(ask: PageAsk): Promise<PageAnswer> {
  const w = window as unknown as {
    __titanCanvas: HTMLCanvasElement
    __titanPaint(index: number, t: number, start: number): Promise<void>
    __titanStarts: number[]
  }
  const { width: W, height: H } = ask
  const gw = 96
  const gh = Math.max(8, Math.round((H / W) * gw))
  const grey = new OffscreenCanvas(gw, gh)
  const greyCtx = grey.getContext('2d', { willReadFrequently: true })!
  const thumbs: { moment: Moment; picture: ImageBitmap }[] = []
  const measured: Measured[] = []
  for (const moment of ask.moments) {
    await w.__titanPaint(moment.scene, moment.t - w.__titanStarts[moment.scene], 0)
    greyCtx.drawImage(w.__titanCanvas, 0, 0, gw, gh)
    const data = greyCtx.getImageData(0, 0, gw, gh).data
    const values: number[] = []
    for (let i = 0; i < data.length; i += 4)
      values.push(Math.round((data[i] * 2126 + data[i + 1] * 7152 + data[i + 2] * 722) / 10000))
    // Edges, not shades: a soft light on the ground is not a picture, a word or a shape is.
    let edges = 0
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const v = values[y * gw + x]
        if (
          (x + 1 < gw && Math.abs(v - values[y * gw + x + 1]) > 12) ||
          (y + 1 < gh && Math.abs(v - values[(y + 1) * gw + x]) > 12)
        )
          edges++
      }
    measured.push({ ink: edges / values.length, grey: values })
    if (moment.use !== 'step')
      thumbs.push({ moment, picture: await createImageBitmap(w.__titanCanvas) })
  }

  const sheet = (
    name: ReviewSheet['name'],
    items: { label: string; picture: ImageBitmap }[],
    columns: number,
    cellW: number
  ): PageAnswer['sheets'][number] | null => {
    if (!items.length) return null
    const cellH = Math.round((H / W) * cellW)
    const pad = 6
    const bar = 22
    const rows = Math.ceil(items.length / columns)
    const canvas = new OffscreenCanvas(
      columns * (cellW + pad) + pad,
      rows * (cellH + bar + pad) + pad
    )
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    items.forEach((item, i) => {
      const x = pad + (i % columns) * (cellW + pad)
      const y = pad + Math.floor(i / columns) * (cellH + bar + pad)
      ctx.fillStyle = '#101828'
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif'
      ctx.textBaseline = 'middle'
      ctx.fillText(item.label, x + 2, y + bar / 2)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(item.picture, x, y + bar, cellW, cellH)
    })
    return { name, data: '', width: canvas.width, height: canvas.height, canvas } as never
  }
  const beats = thumbs.filter((t) => t.moment.use === 'beat')
  const cuts = thumbs.filter((t) => t.moment.use === 'cut')
  const tall = H > W
  const made = [
    sheet(
      'beats',
      beats.map((t) => ({ label: t.moment.label, picture: t.picture })),
      tall ? 6 : 3,
      tall ? 200 : 400
    ),
    sheet(
      'cuts',
      cuts.map((t) => ({ label: t.moment.label, picture: t.picture })),
      4,
      tall ? 200 : 300
    ),
    // What a phone shows: an upright phone is about 390 points wide, and a wide video is small on it.
    sheet(
      'phone',
      beats
        .filter((t) => t.moment.label.includes('middle'))
        .map((t) => ({ label: `scene ${t.moment.scene + 1}`, picture: t.picture })),
      tall ? 5 : 3,
      tall ? 230 : 390
    )
  ].filter(Boolean) as unknown as (PageAnswer['sheets'][number] & { canvas: OffscreenCanvas })[]
  const sheets: PageAnswer['sheets'] = []
  for (const one of made) {
    const blob = await one.canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 })
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    sheets.push({ name: one.name, data: btoa(binary), width: one.width, height: one.height })
  }
  return { measured, sheets }
}

/** Where our captions start, as a share of the frame's height (see the painter in shared/video.ts). */
export function captionTop(width: number, height: number): number {
  const u = Math.min(width, height) / 100
  const tall = height > width
  // Two lines of the largest caption, with its box, above the bottom margin.
  const box = 2 * 4.6 * u * 1.45 + 2.4 * u
  return (height - (tall ? 16 : 9) * u - box) / height
}

/** Draw the review of a video. Free: this laptop's browser, nothing encoded. */
export async function reviewVideo(
  spec: VideoSpec,
  assets: VideoAssets,
  deps: RenderDeps = {}
): Promise<VideoReview> {
  const timed = assets.timed
  const moments = reviewMoments(timed)
  const painter = await openPainter(spec, assets, deps)
  const stop = (): void => void painter.close()
  deps.signal?.addEventListener('abort', stop, { once: true })
  try {
    await painter.page.evaluate(
      (starts) => void ((window as unknown as { __titanStarts: number[] }).__titanStarts = starts),
      timed.map((scene) => scene.start)
    )
    const answer = await painter.page.evaluate(reviewInPage, {
      moments,
      width: painter.job.width,
      height: painter.job.height
    })
    const text = new Map<number, TextBox[]>()
    if (painter.stage)
      for (const [i, entry] of timed.entries())
        if (entry.scene.kind === 'page')
          text.set(i, await painter.stage.text(i, entry.seconds / 2).catch(() => []))
    const captions = painter.job.scenes.some((scene) => scene.captions.length > 0)
    const findings = reviewFindings({
      timed,
      moments,
      measured: answer.measured,
      text,
      captionTop: captions ? captionTop(painter.job.width, painter.job.height) : null,
      fit: spec.look.fit,
      width: painter.job.width,
      height: painter.job.height
    })
    const failure = painter.failure()
    if (failure)
      findings.unshift({
        code: 'scene_failed',
        rank: 'must',
        message: `A designed scene couldn’t be drawn: ${failure}`,
        fix: 'Call video_check with every {"kind":"page"} scene of this video in "scenes"; it names the one that fails and what to change in it.',
        at: 0,
        scene: 0
      })
    return {
      ok: !findings.some((f) => f.rank === 'must'),
      seconds: painter.job.seconds,
      scenes: timed.length,
      findings,
      sheets: answer.sheets.map((sheet) => ({
        name: sheet.name,
        jpeg: Buffer.from(sheet.data, 'base64'),
        width: sheet.width,
        height: sheet.height
      }))
    }
  } finally {
    deps.signal?.removeEventListener('abort', stop)
    await painter.close()
  }
}

const RANKS: Record<ReviewRank, string> = {
  must: 'Must fix',
  should: 'Should fix',
  could: 'Could be better'
}

/** The review as the agent reads it. */
export function describeReview(review: VideoReview): string {
  const head = `The video as it will be made: ${review.scenes} scene${review.scenes === 1 ? '' : 's'}, ${review.seconds.toFixed(1)} s.`
  if (!review.findings.length)
    return `${head} Nothing was found by measuring. Now look at the frames as a hard director would: the beats, the cuts and the phone size.`
  const lines = (['must', 'should', 'could'] as ReviewRank[]).flatMap((rank) => {
    const list = review.findings.filter((f) => f.rank === rank)
    return list.length
      ? [`${RANKS[rank]}:`, ...list.map((f) => `- ${f.message} Fix: ${f.fix}`)]
      : []
  })
  return [head, ...lines].join('\n')
}

// ------------------------------------------------- a build that reviews itself

/** How often one video was sent back by its own build (decisions §117.2). */
export interface SentBack {
  /** Times it went back for something that must be fixed. */
  must: number
  /** Whether what should be fixed was already said once. */
  should: boolean
  /** The video as it was when it last went back: sent again unchanged, it is made. */
  last: string
}
export const NOT_SENT_BACK: SentBack = { must: 0, should: false, last: '' }
/** A video goes back at most this often for what must be fixed; then it is made. */
export const MAX_SEND_BACKS = 2

export type BuildDecision =
  | { build: false; rank: 'must' | 'should'; output: string; summary: string }
  | { build: true; left: ReviewFinding[]; note: string }

// Every finding's message names its own scene.
const listed = (list: ReviewFinding[]): string[] =>
  list.map((f) => `- ${f.message} Do this: ${f.fix}`)

/**
 * Whether a video is made now or goes back to the agent first. What must be
 * fixed sends it back twice at most, what should be fixed once; a video sent
 * again exactly as it was is made, since asking a third time changes nothing
 * (and the same call three times is a loop that stops the task).
 */
export function decideBuild(
  findings: ReviewFinding[],
  sent: SentBack,
  /** The video as it is now, in a line that changes when anything in it does. */
  now: string
): BuildDecision {
  const must = findings.filter((f) => f.rank === 'must')
  const should = findings.filter((f) => f.rank === 'should')
  const unchanged = sent.last !== '' && sent.last === now
  if (must.length && sent.must < MAX_SEND_BACKS && !unchanged) {
    const round = sent.must + 1
    return {
      build: false,
      rank: 'must',
      summary: `Sent the video back: ${must.length} thing${must.length === 1 ? '' : 's'} to fix first`,
      output: [
        `The video was NOT made. ${must.length} thing${must.length === 1 ? '' : 's'} must be fixed first (time ${round} of ${MAX_SEND_BACKS} it is sent back; after that it is made as it is).`,
        'Must fix:',
        ...listed(must),
        ...(should.length && !sent.should ? ['Fix these in the same go:', ...listed(should)] : []),
        'Then call promo_video again with the changed scenes and everything else the same. Don’t answer the user yet.'
      ].join('\n')
    }
  }
  if (!must.length && should.length && !sent.should && !unchanged)
    return {
      build: false,
      rank: 'should',
      summary: `Sent the video back once: ${should.length} thing${should.length === 1 ? '' : 's'} to make better`,
      output: [
        `The video was NOT made yet. ${should.length} thing${should.length === 1 ? '' : 's'} would make it better; this is said once.`,
        ...listed(should),
        'Fix them and call promo_video again with everything else the same; the next call makes the video. Don’t answer the user yet.'
      ].join('\n')
    }
  const left = [...must, ...should]
  return {
    build: true,
    left,
    note: must.length
      ? `Still wrong in the video; tell the user so in plain words, and that they can fix a scene in the editor:\n${must.map((f) => `- ${f.message}`).join('\n')}`
      : ''
  }
}
