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
import type { TextBox, TimedScene, VideoSpec } from '../../../shared/video'
import { openPainter, type RenderDeps, type VideoAssets } from './video'
import { VIDEO_PARTS } from './video-parts'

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
    const longest = timed.reduce((a, b) => (b.seconds > a.seconds ? b : a), timed[0])
    found.push({
      code: 'over_length',
      rank: 'must',
      message: `The video is ${total.toFixed(1)} s and the user asked for at most ${input.fit}. Each scene is already cut as close to its last word as it can be.`,
      fix: `Say ${(total - input.fit).toFixed(1)} s less: shorten the line of scene ${timed.indexOf(longest) + 1} (${longest.seconds.toFixed(1)} s, the longest), about 2.5 words a second, and show the changed script with video_script. Keep every scene; a scene can be as short as 1.5 s.`,
      at: 0,
      scene: 0
    })
  }

  // The first frame is the thumbnail and the first thing seen: it can't be empty.
  const first = steps[0]
  if (first && first.ink < 0.004)
    found.push({
      code: 'first_frame_empty',
      rank: 'must',
      message: 'The video opens on an empty frame.',
      fix: 'Have the first scene’s main thing on screen from the first frame (start its move from visible, or put the ground and a shape there), so the hook is a picture at once.',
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
        found.push({
          code: 'blank_span',
          rank: 'must',
          message: `Nothing is on screen from ${secs(from)} to ${secs(blankTo)}.`,
          fix: 'Keep the scene’s main thing on screen until the cut, or bring the next thing in sooner.',
          at: from,
          scene: (steps.find((s) => s.t >= from)?.scene ?? 0) + 1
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
      if (until - stillFrom > DEAD_SECONDS)
        found.push({
          code: 'dead_stretch',
          rank: 'should',
          message: `Nothing changes on screen from ${secs(stillFrom)} to ${secs(until)} (${(until - stillFrom).toFixed(1)} s).`,
          fix: 'Bring something new every 2 to 4 seconds: a second move, a number that counts, the next word; or make the scene shorter.',
          at: stillFrom,
          scene: (steps.find((s) => s.t >= stillFrom)?.scene ?? 0) + 1
        })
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
        fix: 'Make neighbours differ: another ground, the main thing on another side, another kind of move; or make them one scene.',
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
          fix: `Keep the scene’s own words above the bottom ${Math.round((1 - input.captionTop) * 100)}% of the frame while it speaks, where the captions are drawn.`,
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
        message: `Scene ${i + 1} shows the sentence that is being said.`,
        fix: 'Show the two or three words that matter, large; the captions already show the sentence.',
        at: entry.start,
        scene: i + 1
      })
    // A scene that stays long after its voice has finished is waiting for nothing.
    if (entry.voice && entry.seconds - (entry.voice.at + entry.voice.seconds) > 2.5)
      found.push({
        code: 'long_tail',
        rank: 'could',
        message: `Scene ${i + 1} goes on ${(entry.seconds - entry.voice.at - entry.voice.seconds).toFixed(1)} s after its line is said.`,
        fix: 'Cut it about half a second after the last word, or give the time something to show.',
        at: entry.start + entry.voice.at + entry.voice.seconds,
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
    const part = entry.seconds < 4.5 ? 'punch-in' : 'screen-tour'
    const fill =
      part === 'punch-in'
        ? { picture, area: '<left top width height in percent>', label: '<two or three words>' }
        : { picture, areas: ['<left top width height>', '<…>'], labels: ['<two words>', '<…>'] }
    found.push({
      code: 'still_screenshot',
      rank: 'should',
      message: `Scene ${i + 1} is a screenshot that stands still.`,
      fix: `Use a ready part that moves a camera over the same picture; it needs no HTML. Replace the scene with ${JSON.stringify({ part, fill, say: scene.say, seconds: Number(entry.seconds.toFixed(1)) })}, the area being the one thing on the screen the line is about (look at the picture to place it). video_parts with "group":"app" lists the others.`,
      at: entry.start,
      scene: i + 1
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
        fix: `End on a ready part: the one thing to do, large, on a plain ground. Replace the scene with ${JSON.stringify({ part: 'cta-close', fill: { title: '<the last line, short>', button: '<what to do, two words>', where: '<the address, short>' }, say: scene.say, seconds: Number(end.seconds.toFixed(1)) })}. video_parts with "group":"ending" lists the others.`,
        at: end.start,
        scene: timed.length
      })
  }

  // Pace: a promo holds a shot for two to four seconds.
  const longest = timed.reduce((a, b) => (b.seconds > a.seconds ? b : a), timed[0])
  const each = total / Math.max(1, timed.length)
  if (timed.length > 1 && each > SLOW_SCENE) {
    const at = timed.indexOf(longest)
    const said = longest.scene.say.split(/(?<=[.!?])\s+/).filter(Boolean)
    found.push({
      code: 'slow_pace',
      rank: each > 4.5 ? 'should' : 'could',
      message: `${timed.length} scenes in ${total.toFixed(1)} s: ${each.toFixed(1)} s a scene on average; the longest is scene ${at + 1} (${longest.seconds.toFixed(1)} s).`,
      fix: `A promo changes what it shows every 2 to 3 seconds; this length wants about ${Math.max(timed.length + 1, Math.round(total / 2.6))} scenes. Split scene ${at + 1} into two${said.length > 1 ? ` (“${said[0].slice(0, 50)}” and “${said.slice(1).join(' ').slice(0, 50)}”)` : ', each saying half of its line'}, each with its own picture or part, and show the changed script with video_script.`,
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
        fix: 'Check that scene with video_check and fix what it finds.',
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
