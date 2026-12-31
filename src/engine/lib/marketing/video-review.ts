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
  VIDEO_FORMATS,
  VOICE_TAIL,
  WIDE_SHARE,
  footageOf,
  type TextBox,
  type TimedScene,
  type VideoSpec
} from '../../../shared/video'
import { openPainter, type RenderDeps, type VideoAssets } from './video'
import { VIDEO_PARTS, findParts, partOf, partsNamedBy } from './video-parts'
import { blankFill, familyOfPart, onlyWords, rankAreas } from './scene-plan'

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
  /** Pictures at hand that could take a scene of only words; the build picks the one the line talks about. */
  pictures?: string[]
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
  /**
   * Around everything drawn above the captions: left, top, right, bottom, each 0 to 1;
   * null for an empty frame. Absent where it wasn't measured.
   */
  box?: [number, number, number, number] | null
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

/**
 * Under this share of the frame at its fullest, a scene the agent designed is mostly empty
 * ground: about a third, measured as the box around everything drawn above the captions.
 */
export const THIN_SHARE = 0.3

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

export { blankFill }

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
  // A part that shows something where the words themselves name one: two scenes of only
  // words in a row read as slides, and a part that was only guessed at shows the wrong thing.
  const part =
    partsNamedBy(halves[1])
      .slice(0, 8)
      .find(
        (p) =>
          !onlyWords(p) &&
          p.group !== 'ending' &&
          p.group !== 'opening' &&
          !p.slots.some((s) => s.picture && !s.optional)
      ) ??
    findParts(halves[1], 'words')[0] ??
    partOf('word-rise') ??
    partOf('headline-slam')!
  return `Put two scenes in place of scene ${scene}. First: scene ${scene} as it is, with "say": ${JSON.stringify(halves[0])} and no "seconds". Second, new: ${JSON.stringify({ part: part.id, fill: blankFill(part), say: halves[1] })}. Every word is still said in the same order, so the approved script holds: call promo_video again, not video_script. ${PLACEHOLDER_RULE}`
}

/** The picture a scene shows: a picture scene's own, or the first of a ready part's. */
export function pictureOfScene(scene: TimedScene['scene']): string | null {
  if (scene.kind === 'image') return scene.image
  if (scene.kind === 'page' && scene.cue) return scene.images[0] ?? null
  return null
}

/**
 * The split of a scene that shows a screenshot, once its areas were read: the second
 * half stays on the same picture, its camera on what those words name. Written whole,
 * with nothing to fill in. Null when the picture says none of the second half's words.
 */
export function splitOnPicture(
  scene: number,
  say: string,
  picture: string,
  areas: NamedArea[]
): string | null {
  const halves = splitSay(say)
  if (!halves) return null
  const said = sceneWords(halves[1])
  const hit = rankAreas(halves[1], areas)
    .filter((r) => r.score > 0)
    .slice(0, 2)
  if (!hit.length) return null
  const three = (n: number): number => Math.round(n * 1000) / 1000
  const second = {
    kind: 'image',
    image: picture,
    fill: true,
    focus: hit
      .map(({ area }) => {
        const word = sceneWords(area.name).find((w) => said.includes(w))
        return { area, word, at: word ? said.indexOf(word) : 99 }
      })
      .sort((a, b) => a.at - b.at)
      .map(({ area, word }) => ({
        x: three((area.area[0] + area.area[2] / 2) / 100),
        y: three((area.area[1] + area.area[3] / 2) / 100),
        zoom: three(Math.max(1, Math.min(1.33, 100 / (area.area[2] + 10)))),
        ...(word ? { when: word } : {})
      })),
    say: halves[1]
  }
  return `Put two scenes in place of scene ${scene}. First: scene ${scene} as it is, with "say": ${JSON.stringify(halves[0])} and no "seconds". Second, new, as it is: ${JSON.stringify(second)}. Every word is still said in the same order, so the approved script holds: call promo_video again, not video_script.`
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
        const scene = timed[still - 1]?.scene
        // The ending holds still while its line is said: a name and where to go, nothing to cut to.
        const ending =
          still === timed.length &&
          timed.length > 1 &&
          (scene?.kind === 'outro' ||
            (scene?.kind === 'page' && partOf(scene.cue?.part ?? '')?.group === 'ending'))
        if (!ending)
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
    const saidSet = new Set(said)
    // The same sentence, or most of it: four words or more, nearly all of them spoken, covering most of the line.
    const again = (text: string): boolean => {
      const on = words(text)
      if (on.length < 4) return false
      const both = on.filter((word) => saidSet.has(word)).length
      return both / on.length >= 0.8 && on.length >= said.length * 0.6
    }
    if (said.length >= 4 && shown.some(again))
      found.push({
        code: 'says_it_twice',
        rank: 'must',
        message: `Scene ${i + 1} shows the sentence that is being said, or most of it; the captions already show it.`,
        fix: `In scene ${i + 1} put at most three words on screen, the ones that matter, in place of “${(shown.find(again) ?? scene.say).slice(0, 50)}”: a name, a number, the benefit. Keep "say" as it is.`,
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

  // A scene whose content sits in a corner of an empty frame reads as a slide.
  const thin: { scene: number; share: number }[] = []
  timed.forEach((entry, i) => {
    // Only a scene the agent wrote itself: a ready part's layout is ours, and was checked.
    if (entry.scene.kind !== 'page' || entry.scene.cue) return
    // Over footage a scene is small on purpose: the clip fills the frame.
    if (entry.scene.under) return
    if (timed.length > 1 && i === timed.length - 1) return
    const boxes = moments
      .map((moment, n) => ({ moment, box: measured[n]?.box }))
      .filter((m) => m.moment.scene === i && m.moment.use === 'beat' && m.box !== undefined)
    if (!boxes.length) return
    const share = Math.max(
      ...boxes.map(({ box }) => (box ? (box[2] - box[0]) * (box[3] - box[1]) : 0))
    )
    if (share < THIN_SHARE) thin.push({ scene: i, share })
  })
  for (const { scene: i, share } of thin.sort((a, b) => a.share - b.share).slice(0, 2)) {
    const scene = timed[i].scene
    const other = findParts(scene.say)
      .filter((part) => !onlyWords(part) && !part.slots.some((s) => s.picture && !s.optional))
      .find((part) => !(scene.kind === 'page' && scene.cue?.part === part.id))
    found.push({
      code: 'thin_scene',
      rank: 'should',
      message: `Scene ${i + 1} fills ${Math.round(share * 100)}% of the frame at its fullest; the rest is empty ground.`,
      fix: `In scene ${i + 1}’s html make the main thing at least 40% of the frame (its words at font-size 11vw or more in a wide frame, or a card, a chart or a picture beside them)${other ? `, or put this ready part in its place: ${JSON.stringify({ part: other.id, fill: blankFill(other), say: scene.say })}. ${PLACEHOLDER_RULE}` : '.'}`,
      at: timed[i].start,
      scene: i + 1
    })
  }

  // Pace: a promo holds a shot for two to four seconds.
  // A camera that stops on three things, or a part that visits three areas, changes what is
  // shown three times: those count as the cuts they stand in for, and such a scene is not the
  // one to split (the plans handed back on 30 Dec 2026 were all sent back for pace, §117.1).
  const beats = (scene: TimedScene['scene']): number =>
    scene.kind === 'image'
      ? Math.max(1, scene.focus?.length ?? 1)
      : scene.kind === 'page'
        ? Math.max(1, scene.cue?.n ?? 1)
        : 1
  const hold = (entry: (typeof timed)[number]): number => entry.seconds / beats(entry.scene)
  const longest = timed.reduce((a, b) => (hold(b) > hold(a) ? b : a), timed[0])
  const each =
    total /
    Math.max(
      1,
      timed.reduce((sum, entry) => sum + beats(entry.scene), 0)
    )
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

/** A scene that is only words on a ground: a layout of text, or a part from the group "words". */
export function sceneIsWords(scene: TimedScene['scene']): boolean {
  if (scene.kind === 'title' || scene.kind === 'quote' || scene.kind === 'points') return true
  if (scene.kind !== 'page' || scene.images.length || !scene.cue || scene.under) return false
  const part = partOf(scene.cue.part)
  return !!part && onlyWords(part)
}

/** A ready part that shows one whole screenshot and needs no area of it. */
const WHOLE_SCREEN =
  partOf('laptop-frame') ??
  VIDEO_PARTS.find(
    (part) =>
      part.group === 'app' &&
      part.slots.filter((s) => s.picture && !s.optional).length === 1 &&
      !part.slots.some((s) => (s.area || s.list) && !s.optional)
  )

/**
 * A video that is mostly words on a ground is a slideshow (decisions §117.1):
 * more than a third of its scenes, or two in a row. With a picture at hand it
 * must be fixed, and the fix is a ready part over that picture; without one it
 * should be, with a part that is not only words. The last scene is not counted:
 * a call to action is words.
 */
export function wordsFindings(
  scenes: TimedScene['scene'][],
  /** Pictures the video could show: screenshots and photos already saved, by their paths. */
  pictures: string[]
): ReviewFinding[] {
  const body = scenes.length > 1 ? scenes.slice(0, -1) : scenes
  const plain = body.map(sceneIsWords)
  const count = plain.filter(Boolean).length
  const pairs = plain.flatMap((is, i) => (is && plain[i - 1] ? [i] : []))
  if (count < 2 || (count <= scenes.length / 3 && !pairs.length)) return []
  // The second of two in a row first, then every other one of the rest; two at most in one go.
  const rest = plain
    .flatMap((is, i) => (is && !pairs.includes(i) ? [i] : []))
    .filter((_, n) => n % 2)
  const targets = [...pairs, ...rest].slice(0, 2).sort((a, b) => a - b)
  const shown = new Set(
    scenes.flatMap((scene) =>
      scene.kind === 'image' ? [scene.image] : scene.kind === 'page' ? scene.images : []
    )
  )
  const free = [...new Set(pictures)].filter((path) => !shown.has(path))
  const hand = free.length ? free : [...new Set(pictures)]
  return targets.map((i, n): ReviewFinding => {
    const scene = scenes[i]
    const why = `Scene ${i + 1} is only words on a ground${pairs.includes(i) ? `, right after scene ${i}, which is too` : ''}: ${count} of the ${scenes.length} scenes are, and the video reads as slides.`
    if (hand.length && WHOLE_SCREEN) {
      const picture = hand[n % hand.length]
      // One of the site's own photos is shown as a photo; anything else is a screen.
      const part = (/\/photos\//.test(picture) && partOf('photo-band')) || WHOLE_SCREEN
      return {
        code: 'mostly_words',
        rank: 'must',
        message: why,
        fix: `Replace scene ${i + 1} with this, which shows a picture you already have: ${JSON.stringify({ part: part.id, fill: blankFill(part, picture), say: scene.say })}. Keep "say" as it is. ${PLACEHOLDER_RULE}`,
        at: 0,
        scene: i + 1,
        pictures: [picture, ...hand.filter((path) => path !== picture)].slice(0, 3)
      }
    }
    const other = partsNamedBy(scene.say)
      .filter((part) => !onlyWords(part) && !part.slots.some((s) => s.picture && !s.optional))
      .find((part) => !(scene.kind === 'page' && scene.cue?.part === part.id))
    return {
      code: 'mostly_words',
      rank: 'should',
      message: why,
      // With no part the line itself names, the honest fix is the real page, not a guess.
      fix: other
        ? `Replace scene ${i + 1} with a part that shows something, with the same "say": ${JSON.stringify({ part: other.id, fill: blankFill(other), say: scene.say })}. ${PLACEHOLDER_RULE} Better still, capture a page of the site with page_capture and show it with a part from the group "app".`
        : `Show the page that says it: capture it with page_capture ("part": the heading over those words), then replace scene ${i + 1} with {"part":"punch-in","fill":{"picture": the saved path,"area": from picture_areas,"label": two or three of its words},"say":${JSON.stringify(scene.say)}}. If the site has no such page, leave the scene as it is and call promo_video again.`,
      at: 0,
      scene: i + 1
    }
  })
}

/** How a scene is laid out, for telling the same layout scene after scene. */
export function layoutOf(scene: TimedScene['scene']): string {
  if (scene.kind === 'page')
    return scene.cue ? familyOfPart(scene.cue.part) : `page:${scene.heading}`
  if (scene.kind === 'image') return scene.fill ? 'camera' : `picture:${scene.frame}`
  return scene.kind
}

/**
 * The same layout scene after scene (the videos of 30 Dec 2026 were one card, three times):
 * three in a row of one family, or two in a row that show the same picture the same way.
 * The fix is another part for the scene, written out to copy.
 */
export function layoutFindings(scenes: TimedScene['scene'][]): ReviewFinding[] {
  const found: ReviewFinding[] = []
  const layouts = scenes.map(layoutOf)
  let run = 1
  for (let i = 1; i < scenes.length; i++) {
    run = layouts[i] === layouts[i - 1] ? run + 1 : 1
    const scene = scenes[i]
    const picture = pictureOfScene(scene)
    const same = run >= 2 && !!picture && picture === pictureOfScene(scenes[i - 1])
    if (run < 3 && !same) continue
    // One finding a run: the scene in its middle is the one to change.
    if (found.some((f) => f.scene === i || f.scene === i + 1)) continue
    const others = (
      picture && !/\/photos\//.test(picture)
        ? ['one-lit', 'step-closer', 'freeze-mark', 'punch-in']
        : ['checklist', 'steps-in-turn', 'quote-wall', 'word-rise']
    )
      .map((id) => partOf(id))
      .filter((part): part is NonNullable<typeof part> => !!part)
      .filter((part) => familyOfPart(part.id) !== layouts[i])
    const part = others[0]
    found.push({
      code: 'same_layout',
      rank: 'should',
      message: same
        ? `Scenes ${i} and ${i + 1} show the same picture the same way: it reads as one scene that stands still.`
        : `Scenes ${i + 2 - run} to ${i + 1} are laid out the same way, ${run} in a row.`,
      fix: part
        ? `Put this in place of scene ${i + 1}, another way to show it: ${JSON.stringify({ part: part.id, fill: blankFill(part, picture ?? undefined), say: scene.say })}. Keep "say" as it is.${picture ? ' picture_areas gives the "area" by the words it shows.' : ''} ${PLACEHOLDER_RULE}`
        : `Make scene ${i + 1} another part than the scenes around it: video_parts with {"find": ${JSON.stringify(scene.say.slice(0, 60))}}.`,
      at: 0,
      scene: i + 1,
      ...(picture ? { picture } : {})
    })
  }
  return found
}

/** The least a screen capture is drawn at, of its own size, for its words to be read. */
export const CAPTURE_READ_SCALE = 0.6

/**
 * A picture scene whose screen capture is drawn so small that its words can't be read
 * (a desktop page as a band in an upright video, 30 Dec 2026). `sizeOf` gives a picture's
 * size in points; the sums are the renderer's own (`drawFrame` in shared/video.ts).
 */
export function smallCaptureFindings(
  scenes: TimedScene['scene'][],
  format: VideoSpec['format'],
  sizeOf: (path: string) => { width: number; height: number } | undefined
): ReviewFinding[] {
  const frame = VIDEO_FORMATS[format]
  const tall = frame.height > frame.width
  const inner = frame.width * 0.88
  const found: ReviewFinding[] = []
  scenes.forEach((scene, i) => {
    if (scene.kind !== 'image') return
    const size = sizeOf(scene.image)
    // A photo is not read; a narrow picture is a phone's and is drawn large.
    if (!size || size.width < 900 || /\/photos\//.test(scene.image)) return
    const wide = size.width / size.height > 1.25
    const band = tall && wide
    const whole = size.height * (frame.width / size.width) <= frame.height
    const base = band
      ? inner / (WIDE_SHARE * size.width)
      : whole || !scene.fill
        ? inner / size.width
        : frame.width / size.width
    const zoom = Math.max(1, ...(scene.focus ?? []).map((stop) => stop.zoom || 1))
    const most = band ? 1 : Math.max(1, 1 / 0.75)
    const scale = base * Math.min(zoom, most)
    if (scale >= CAPTURE_READ_SCALE) return
    const letters = Math.round(32 * scale)
    found.push({
      code: 'capture_words_small',
      rank: 'should',
      message: `Scene ${i + 1} (${format}) draws the screen capture at ${Math.round(scale * 100)}% of its size: its words are about ${letters} px high and can’t be read.`,
      fix: tall
        ? `Capture the part the line is about with page_capture {"url","part"}: a part is saved cut to its content with a phone-size twin, which an upright video shows by itself. Then name that picture in scene ${i + 1}.`
        : `Show less of it, bigger: capture the part the line is about with page_capture {"url","part"} and name that picture in scene ${i + 1}, or put {"part":"punch-in","fill":{"picture":${JSON.stringify(scene.image)},"area":"<from picture_areas>","label":"<two or three words>"},"say":${JSON.stringify(scene.say)}} in its place.`,
      at: 0,
      scene: i + 1,
      picture: scene.image
    })
  })
  return found
}

/**
 * The fix of a scene of only words, once the pictures at hand were read: the
 * picture whose own words the line says, with the camera on them; null when no
 * picture says any of the line's words.
 */
export function wordsFixFrom(
  scene: number,
  say: string,
  seconds: number,
  read: { picture: string; areas: NamedArea[] }[]
): string | null {
  const best = read
    .map((entry) => ({ ...entry, score: rankAreas(say, entry.areas)[0]?.score ?? 0 }))
    .sort((a, b) => b.score - a.score)[0]
  if (!best || best.score < 1) return null
  return stillFix(scene, best.picture, say, seconds, best.areas)
}

/**
 * What is wrong with the footage a video plays (decisions §117.4): a piece that
 * runs past its clip's end, a clip's sound kept under a spoken line, and sound
 * asked of a clip that has none.
 */
export function footageFindings(
  timed: Pick<TimedScene, 'start' | 'seconds' | 'scene' | 'voice'>[],
  /** How long each clip is and whether it has sound; a clip that couldn't be read is left out. */
  clips: Map<string, { seconds: number; sound: boolean }>
): ReviewFinding[] {
  const found: ReviewFinding[] = []
  timed.forEach((entry, i) => {
    const footage = footageOf(entry.scene)
    if (!footage) return
    const n = i + 1
    const name = footage.video.split(/[\\/]/).pop() ?? footage.video
    const where = entry.scene.kind === 'clip' ? '' : ' (the clip under it)'
    const info = clips.get(footage.video)
    const length = info?.seconds ?? 0
    if (length > 0 && footage.from + entry.seconds > length + 0.25) {
      const from = Math.max(0, Math.floor((length - entry.seconds) * 10) / 10)
      const fits = entry.seconds <= length
      const left = Math.floor((length - footage.from) * 10) / 10
      found.push({
        code: 'clip_past_end',
        rank: 'must',
        message: `Scene ${n}${where} plays “${name}” from ${footage.from} s for ${entry.seconds.toFixed(1)} s, but the clip is ${length.toFixed(1)} s long: it starts again from its beginning, with no sound.`,
        fix: fits
          ? `Set "from": ${from} on scene ${n}${!entry.voice && left >= MIN_SCENE ? `, or keep "from" and set "seconds": ${left}` : ''}.`
          : `Set "from": 0 on scene ${n} and ${entry.voice ? `say fewer words there (about ${Math.max(2, Math.ceil((entry.seconds - length) * 2.5))} fewer), or split its line over two scenes` : `"seconds": ${Math.max(MIN_SCENE, Math.floor(length * 10) / 10)}`}.`,
        at: entry.start,
        scene: n
      })
    }
    if (footage.sound === 'keep' && entry.voice)
      found.push({
        code: 'two_voices',
        rank: 'must',
        message: `Scene ${n} keeps the sound of “${name}” and has a spoken line too: two voices at once.`,
        fix: `Set "sound": "quiet" on scene ${n} to hear the voiceover over the clip, or set "say": "" there to hear the clip alone. One of the two.`,
        at: entry.start,
        scene: n
      })
    // A scene the agent wrote that paints the whole frame hides the clip it lies over.
    const page = entry.scene.kind === 'page' && !entry.scene.cue ? entry.scene.html : ''
    if (
      page &&
      !/data-ground|class\s*=\s*["'][^"']*\bstage\b/.test(page) &&
      /background(-color)?\s*:\s*(?!\s*(transparent|none))/.test(page) &&
      /inset\s*:\s*0|100v[wh]|width\s*:\s*100%/.test(page)
    )
      found.push({
        code: 'clip_hidden',
        rank: 'should',
        message: `Scene ${n} lies over “${name}” but seems to paint the whole frame, which hides the clip.`,
        fix: `In scene ${n}’s html add the attribute data-ground to the element that fills the frame (its background is then left out), or take its background away. Only the things to show keep a background.`,
        at: entry.start,
        scene: n
      })
    if (footage.sound !== 'off' && info && !info.sound)
      found.push({
        code: 'clip_no_sound',
        rank: 'should',
        message: `Scene ${n} asks for the sound of “${name}”, and that clip has none that can be read.`,
        fix: `Take "sound" off scene ${n}${entry.scene.say ? '' : ' and give it a "say" line, so the scene is not silent'}.`,
        at: entry.start,
        scene: n
      })
  })
  return found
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
    // Around everything drawn above the captions and the progress line (the bottom fifth and a bit).
    let x0 = gw
    let y0 = gh
    let x1 = -1
    let y1 = -1
    const low = Math.floor(gh * 0.78)
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const v = values[y * gw + x]
        if (
          (x + 1 < gw && Math.abs(v - values[y * gw + x + 1]) > 12) ||
          (y + 1 < gh && Math.abs(v - values[(y + 1) * gw + x]) > 12)
        ) {
          edges++
          if (y < low) {
            if (x < x0) x0 = x
            if (x > x1) x1 = x
            if (y < y0) y0 = y
            if (y > y1) y1 = y
          }
        }
      }
    const box: [number, number, number, number] | null =
      x1 < 0 ? null : [x0 / gw, y0 / gh, (x1 + 1) / gw, (y1 + 1) / gh]
    measured.push({ ink: edges / values.length, grey: values, box })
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
    const order: ReviewRank[] = ['must', 'should', 'could']
    findings.push(...footageFindings(timed, assets.clipInfo ?? new Map()))
    findings.sort((a, b) => order.indexOf(a.rank) - order.indexOf(b.rank))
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
/** The contact sheets as pictures a model can look at (decisions §118). */
export function sheetPictures(
  sheets: ReviewSheet[]
): { mime: 'image/jpeg'; width: number; height: number; data: Buffer }[] {
  return sheets.map((sheet) => ({
    mime: 'image/jpeg' as const,
    width: sheet.width,
    height: sheet.height,
    data: sheet.jpeg
  }))
}

/** What the approval card says a design pass may cost (decisions §118). */
export const DESIGN_PASS_COST =
  'A design pass uses this task’s model on the contact sheets and may rewrite scene HTML. Luna stays the cheap draft. A stronger model costs more than a few cents; the approval shows that this call asks first.'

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

// Every finding's message names its own scene. A fix written out once is not written again:
// what a model reads at every later step is kept short (decisions §117.1).
const listed = (list: ReviewFinding[], said = new Set<string>()): string[] =>
  list.map((f) => {
    // The same change may stand at the end of a longer one ("this length wants … Put two scenes …").
    const again = [...said].some((before) => before.endsWith(f.fix))
    said.add(f.fix)
    return `- ${f.message} ${again ? `Do this: the same change as written above for scene ${f.scene}.` : `Do this: ${f.fix}`}`
  })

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
  const written = new Set<string>()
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
        ...listed(must, written),
        ...(should.length && !sent.should
          ? ['Fix these in the same go:', ...listed(should, written)]
          : []),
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
