/**
 * The shape of a video the user likes (decisions §117.8): where its cuts
 * fall, how long each shot is, how much moves, how light it is, its main
 * colours, what kind of picture each shot is, and what its sound does. Read
 * by the laptop's own browser from a file in the allowed folders, with no
 * model and no FFmpeg (§62); nothing is fetched. Only numbers leave the page:
 * no frame, word or sound of the original is kept or handed on.
 */
import type { Browser } from 'playwright-core'

import { MarketingError, launchLocalBrowser } from './brand'
import { OWN_ORIGIN } from './scene-host'
import { planScenes, type PlanLine } from './scene-plan'
import { findBeat } from '../../../shared/music'
import { AUDIO_RATE, MAX_SCENES } from '../../../shared/video'

/** The most of a video that is looked at, in seconds, and the largest file. */
export const MAX_LIKE_SECONDS = 180
export const MAX_LIKE_BYTES = 100_000_000
/** One look every tenth of a second: a cut is found to within that. */
export const LIKE_STEP = 0.1
/** The small picture a look is compared by. */
export const THUMB = { width: 24, height: 14 }
const THUMB_BYTES = THUMB.width * THUMB.height * 3

export type ShotKind = 'words' | 'screen' | 'footage' | 'unsure'
export type ShotMoves = 'still' | 'some' | 'a lot'
export type ShotLight = 'dark' | 'mid' | 'light'

/** One look at the video: a small picture and two measures of a larger one. */
export interface LikeSample {
  /** `THUMB.width × THUMB.height` pixels, red green blue. */
  thumb: Uint8Array
  /** The share of the picture that is perfectly even (0 to 1): a ground, an interface. */
  flat: number
  /** The share that is a sharp edge (0 to 1): letters, lines. */
  edge: number
  /** Where the edges sit, 0 to 1 across and down; 0.5 when there are none. */
  x: number
  y: number
}

export interface LikeShot {
  start: number
  end: number
  moves: ShotMoves
  light: ShotLight
  /** Two or three main colours, as #rrggbb, the most first. */
  colours: string[]
  kind: ShotKind
  /** Where the words or the detail sit, when the shot is words or a screen. */
  where: string
}

export interface LikeSound {
  /** Whether anything can be heard. */
  heard: boolean
  /** Beats a minute, when a steady beat was found: music. */
  bpm: number | null
  /** Speech is likely: the sound stops and starts as talk does. */
  speech: 'likely' | 'unsure' | 'no'
}

export interface VideoShape {
  /** How long the video is, and how much of it was looked at. */
  seconds: number
  looked: number
  width: number
  height: number
  shots: LikeShot[]
  sound: LikeSound | null
}

/** What the page hands back about a file. */
export interface LikeRead {
  seconds: number
  width: number
  height: number
  samples: LikeSample[]
  /** One channel at `AUDIO_RATE`, or null when there is no sound that can be read. */
  sound: Float32Array | null
}

/** How different two small pictures are, 0 (the same) to 1. */
export function thumbDiff(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length)
  if (!n) return 0
  let sum = 0
  for (let i = 0; i < n; i++) sum += Math.abs(a[i] - b[i])
  return sum / (n * 255)
}

const median = (values: number[]): number => {
  if (!values.length) return 0
  const sorted = [...values].sort((x, y) => x - y)
  return sorted[Math.floor(sorted.length / 2)]
}

/**
 * Where the cuts are, as the numbers of the first look after each. A cut is a
 * jump between two looks that stands far above the movement around it; a
 * dissolve is the same jump spread over three. Two cuts are at least half a
 * second apart: of two closer than that the larger is kept.
 */
export function findCuts(thumbs: Uint8Array[], step = LIKE_STEP): number[] {
  const n = thumbs.length
  if (n < 4) return []
  const d = new Array<number>(n).fill(0)
  for (let i = 1; i < n; i++) d[i] = thumbDiff(thumbs[i], thumbs[i - 1])
  // The change over three looks around the boundary before look i: what a dissolve shows.
  const score = d.map((one, i) =>
    i >= 2 && i + 1 < n ? Math.max(one, 0.7 * thumbDiff(thumbs[i + 1], thumbs[i - 2])) : one
  )
  const around = Math.round(1.5 / step)
  const apart = Math.max(1, Math.round(0.5 / step))
  const found: { at: number; score: number }[] = []
  for (let i = 1; i < n; i++) {
    const near: number[] = []
    for (let k = Math.max(1, i - around); k < Math.min(n, i + around + 1); k++)
      if (Math.abs(k - i) > 2) near.push(d[k])
    const usual = median(near)
    // Far above what moves around it, and enough of the picture to be a new one.
    if (!(score[i] >= 0.12 || (score[i] >= 0.02 && score[i] >= usual * 5 + 0.012))) continue
    found.push({ at: i, score: score[i] })
  }
  const kept: { at: number; score: number }[] = []
  for (const one of found) {
    const last = kept[kept.length - 1]
    if (last && one.at - last.at < apart) {
      if (one.score > last.score) kept[kept.length - 1] = one
    } else kept.push(one)
  }
  // No shot shorter than three looks at either end of the video.
  return kept.map((k) => k.at).filter((at) => at >= 3 && at <= n - 3)
}

const hex = (r: number, g: number, b: number): string =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** The two or three colours most of some small pictures are, the most first. */
export function mainColours(thumbs: Uint8Array[]): { colours: string[]; top: number } {
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>()
  let total = 0
  for (const thumb of thumbs)
    for (let i = 0; i + 2 < thumb.length; i += 3) {
      const key = ((thumb[i] >> 6) << 4) | ((thumb[i + 1] >> 6) << 2) | (thumb[i + 2] >> 6)
      const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
      bin.n++
      bin.r += thumb[i]
      bin.g += thumb[i + 1]
      bin.b += thumb[i + 2]
      bins.set(key, bin)
      total++
    }
  const sorted = [...bins.values()].sort((a, b) => b.n - a.n)
  const main = sorted.filter((bin, i) => i < 3 && (i === 0 || bin.n / total >= 0.025))
  return {
    colours: main.map((bin) => hex(bin.r / bin.n, bin.g / bin.n, bin.b / bin.n)),
    top: total ? sorted[0].n / total : 0
  }
}

const mean = (values: number[]): number =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0

/** What kind of picture a shot is, from simple measures; "unsure" rather than a guess. */
export function shotKind(flat: number, edge: number, top: number): ShotKind {
  if (flat >= 0.85 && top >= 0.5 && edge >= 0.002) return 'words'
  if (flat >= 0.45 && flat < 0.85 && edge >= 0.02) return 'screen'
  if (flat < 0.25) return 'footage'
  return 'unsure'
}

function place(x: number, y: number): string {
  const across = x < 0.4 ? 'left' : x > 0.6 ? 'right' : 'centre'
  const down = y < 0.4 ? 'top' : y > 0.6 ? 'bottom' : 'middle'
  return across === 'centre' && down === 'middle' ? 'centre' : `${down} ${across}`
}

/** The shots of a video from its looks: one between each two cuts. */
export function shotsOf(samples: LikeSample[], looked: number, step = LIKE_STEP): LikeShot[] {
  if (!samples.length) return []
  const cuts = findCuts(
    samples.map((s) => s.thumb),
    step
  )
  const edges = [0, ...cuts, samples.length]
  const shots: LikeShot[] = []
  for (let c = 0; c + 1 < edges.length; c++) {
    const from = edges[c]
    const to = edges[c + 1]
    const own = samples.slice(from, to)
    // What moves inside it, away from the cut at either end.
    const inner = own.length > 4 ? own.slice(1, -1) : own
    const moved: number[] = []
    for (let i = 1; i < inner.length; i++) moved.push(thumbDiff(inner[i].thumb, inner[i - 1].thumb))
    const move = mean(moved)
    // How it looks once what arrives has landed: the later half.
    const settled = own.slice(Math.floor(own.length / 2))
    let luma = 0
    let count = 0
    for (const s of settled)
      for (let i = 0; i + 2 < s.thumb.length; i += 3) {
        luma += 0.2126 * s.thumb[i] + 0.7152 * s.thumb[i + 1] + 0.0722 * s.thumb[i + 2]
        count++
      }
    const light = count ? luma / count / 255 : 0
    const { colours, top } = mainColours(settled.map((s) => s.thumb))
    const kind = shotKind(mean(settled.map((s) => s.flat)), mean(settled.map((s) => s.edge)), top)
    shots.push({
      // A look is taken in the middle of its tenth: the cut is at the tenth's start.
      start: Number((from * step).toFixed(1)),
      end: Number(Math.min(looked, to * step).toFixed(1)),
      moves: move < 0.004 ? 'still' : move < 0.02 ? 'some' : 'a lot',
      light: light < 0.3 ? 'dark' : light > 0.65 ? 'light' : 'mid',
      colours,
      kind,
      where:
        kind === 'words' || kind === 'screen'
          ? place(mean(settled.map((s) => s.x)), mean(settled.map((s) => s.y)))
          : ''
    })
  }
  return shots
}

/** What a video's sound does: a beat is music; sound that stops and starts with no beat is likely talk. */
export function soundOf(samples: Float32Array | null, rate = AUDIO_RATE): LikeSound | null {
  if (!samples || samples.length < rate) return null
  let peak = 0
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]))
  if (peak < 0.003) return { heard: false, bpm: null, speech: 'no' }
  const beat = findBeat(samples, rate)
  // Loudness every twentieth of a second: talk has many near-silent ones between words.
  const hop = Math.round(rate / 20)
  const levels: number[] = []
  for (let at = 0; at + hop <= samples.length; at += hop) {
    let sum = 0
    for (let i = at; i < at + hop; i++) sum += samples[i] * samples[i]
    levels.push(Math.sqrt(sum / hop))
  }
  const sorted = [...levels].sort((a, b) => a - b)
  const loud = sorted[Math.floor(sorted.length * 0.9)] || 0
  const quiet = levels.filter((level) => level < loud * 0.1).length / levels.length
  return {
    heard: true,
    bpm: beat ? Math.round(beat.bpm) : null,
    speech: !beat && quiet >= 0.1 && quiet <= 0.6 ? 'likely' : 'unsure'
  }
}

/** A video's shape from what the page read. */
export function shapeOf(read: LikeRead): VideoShape {
  const looked = Number(Math.min(read.seconds, read.samples.length * LIKE_STEP).toFixed(1))
  return {
    seconds: Number(read.seconds.toFixed(1)),
    looked,
    width: read.width,
    height: read.height,
    shots: shotsOf(read.samples, looked),
    sound: soundOf(read.sound)
  }
}

/** The shape of ours nearest a frame's own. */
export function formatLike(width: number, height: number): 'landscape' | 'square' | 'vertical' {
  const ratio = width / Math.max(1, height)
  return ratio > 1.2 ? 'landscape' : ratio < 0.8 ? 'vertical' : 'square'
}

/** Shots joined, the shortest into its shorter neighbour, until there are no more than a video takes. */
export function joinShots(shots: LikeShot[], most = MAX_SCENES): LikeShot[] {
  const out = shots.map((s) => ({ ...s }))
  while (out.length > most) {
    let short = 0
    for (let i = 1; i < out.length; i++)
      if (out[i].end - out[i].start < out[short].end - out[short].start) short = i
    const before = short > 0 ? out[short - 1] : null
    const after = short + 1 < out.length ? out[short + 1] : null
    const into =
      before && (!after || before.end - before.start <= after.end - after.start) ? before : after!
    // The longer of the two says what the joined shot is.
    const keep = into.end - into.start >= out[short].end - out[short].start ? into : out[short]
    Object.assign(into, {
      ...keep,
      start: Math.min(into.start, out[short].start),
      end: Math.max(into.end, out[short].end)
    })
    out.splice(short, 1)
  }
  return out
}

/** What a scene of ours would show in a shot's place: the words a part is found by. */
function showsFor(shot: LikeShot, first: boolean, last: boolean): string {
  if (last) return 'the logo and where to go'
  if (shot.kind === 'screen') return 'a screenshot of the app, <its path>'
  if (shot.kind === 'footage') return 'a photo full frame, <its path>'
  if (shot.kind === 'words')
    return first
      ? 'the headline in big words'
      : shot.moves === 'still'
        ? 'one line of words'
        : 'key words arriving one by one'
  return first ? 'the headline in big words' : 'the product, <a screenshot’s path, or a number>'
}

export interface LikeLine {
  say: string
  shows: string
  seconds: number
  /** One of our parts that fits; video_script names the one it uses. */
  part: string
}

/**
 * A script in that shape: one line a shot, as long as the shot, with a part of
 * ours suggested for each. The words are the user's own, so each "say" is a
 * `<…>` giving only how many words fit.
 */
export function planLike(shape: VideoShape): { lines: LikeLine[]; joined: number } {
  const shots = joinShots(shape.shots)
  const lines: (PlanLine & { seconds: number })[] = shots.map((shot, i) => {
    const seconds = Math.max(1, Number((shot.end - shot.start).toFixed(1)))
    // A voice reads about two and a half words a second.
    const words = Math.max(2, Math.round(seconds * 2.4))
    return {
      say: `<your own words, about ${words}>`,
      shows: showsFor(shot, i === 0, i === shots.length - 1 && shots.length > 1),
      seconds
    }
  })
  // The picture a line will name isn't known yet: the part is found by the words alone.
  const planned = planScenes(
    lines.map((l) => ({ ...l, shows: l.shows.replace(/,? <[^>]*>/g, '') }))
  )
  return {
    lines: lines.map((line, i) => ({ ...line, part: planned[i].part.id })),
    joined: shape.shots.length - shots.length
  }
}

/** Said with every shape: what is taken and what never is. */
export const SHAPE_ONLY =
  'Only the shape is taken: the cuts, the lengths, the pace and how light it is. No frame, word, logo, voice or music of that video goes into the user’s video, and its colours are not copied: the user’s own brand is used. Tell the user this in one line.'

const clock = (seconds: number): string => seconds.toFixed(1)

/** The shape as an agent reads it: short, one line a shot, then the script to write. */
export function describeLike(name: string, shape: VideoShape): string {
  const { shots } = shape
  const lengths = shots.map((s) => s.end - s.start)
  const half = shape.looked / 2
  const early = shots.filter((s) => s.start < half).length
  const late = shots.length - early
  const pace =
    shots.length < 4
      ? ''
      : late >= early * 1.5
        ? ', quicker toward the end'
        : early >= late * 1.5
          ? ', slower toward the end'
          : ', an even pace'
  const sound = shape.sound
  const { lines, joined } = planLike(shape)
  return [
    `${name}: ${clock(shape.seconds)} s, ${shape.width}×${shape.height} (ours: "${formatLike(shape.width, shape.height)}"), ${shots.length} shot${shots.length === 1 ? '' : 's'}, ${clock(mean(lengths))} s each on average (${clock(Math.min(...lengths))} to ${clock(Math.max(...lengths))})${pace}.${shape.looked + 0.05 < shape.seconds ? ` Only its first ${Math.round(shape.looked)} s were looked at.` : ''}`,
    `Sound: ${
      !sound
        ? 'none that could be read'
        : !sound.heard
          ? 'silent'
          : [
              sound.bpm ? `music, about ${sound.bpm} beats a minute` : 'no steady beat found',
              sound.speech === 'likely' ? 'speech likely' : 'speech unsure'
            ].join('; ')
    }.`,
    'Shots (start to end in seconds; kind, light, main colours, movement):',
    ...shots.map(
      (s, i) =>
        `${i + 1}. ${clock(s.start)}–${clock(s.end)} ${s.kind === 'words' ? 'words or shapes on a plain ground' : s.kind === 'screen' ? 'a screen or interface' : s.kind === 'footage' ? 'a photo or footage' : 'unsure what'}${s.where ? ` (${s.where})` : ''}, ${s.light}, ${s.colours.join(' ')}, ${s.moves === 'still' ? 'still' : s.moves === 'some' ? 'some movement' : 'a lot of movement'}`
    ),
    '',
    `A script in this shape, for video_script’s "lines"${joined ? ` (the ${joined} shortest shots joined to their neighbours: a video has ${MAX_SCENES} scenes at most)` : ''}. Write your own words where it shows <…>, about as many as it says so each scene lasts as long as its shot; name a real picture by its path in "shows". video_script hands back each line as a scene with its part:`,
    ...lines.map(
      (l, i) =>
        `${i + 1}. ${JSON.stringify({ say: l.say, shows: l.shows })} ${clock(l.seconds)} s, part ${l.part}`
    ),
    '',
    SHAPE_ONLY
  ].join('\n')
}

const LIKE_URL = `${OWN_ORIGIN}/titan117-like`
const LIKE_FILE = `${OWN_ORIGIN}/titan117-like-file`

/** What the laptop's browser can open as a video, by the file's ending. */
export const LIKE_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/mp4',
  webm: 'video/webm'
}

/**
 * Open a video with the laptop's browser and look at it every tenth of a
 * second. The page is ours and reaches nothing: the file is the only other
 * thing it is given. Only measures and pictures of 24 by 14 pixels come out of it.
 */
export async function readLike(
  bytes: Buffer,
  type: string,
  deps: { launch?: () => Promise<Browser>; signal?: AbortSignal } = {}
): Promise<LikeRead> {
  const browser = await (deps.launch ?? launchLocalBrowser)()
  const stop = (): void => void browser.close().catch(() => undefined)
  deps.signal?.addEventListener('abort', stop, { once: true })
  try {
    const context = await browser.newContext()
    await context.route('**/*', (route) => {
      const url = route.request().url()
      if (url === LIKE_URL)
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><html><head><meta charset="utf-8"><title>Titan117 video shape</title></head><body></body></html>'
        })
      if (url === LIKE_FILE) return route.fulfill({ contentType: type, body: bytes })
      return route.abort('blockedbyclient')
    })
    const page = await context.newPage()
    await page.goto(LIKE_URL)
    const read = await page.evaluate(
      async ({ file, type, step, most, thumb, rate }) => {
        const raw = await (await fetch(file)).arrayBuffer()
        const video = document.createElement('video')
        video.muted = true
        video.preload = 'auto'
        const opened = await new Promise<boolean>((resolve) => {
          video.onloadeddata = () => resolve(true)
          video.onerror = () => resolve(false)
          setTimeout(() => resolve(false), 15000)
          video.src = URL.createObjectURL(new Blob([raw], { type }))
        })
        if (!opened || !video.videoWidth || !Number.isFinite(video.duration))
          return { ok: false as const }
        const seconds = video.duration
        const count = Math.max(1, Math.floor(Math.min(seconds, most) / step))
        const small = document.createElement('canvas')
        small.width = thumb.width
        small.height = thumb.height
        const smallPen = small.getContext('2d', { willReadFrequently: true })!
        // The larger look: wide enough to tell an even ground from footage.
        const wide = video.videoWidth >= video.videoHeight
        const big = document.createElement('canvas')
        big.width = wide ? 320 : 180
        big.height = wide ? 180 : 320
        const bigPen = big.getContext('2d', { willReadFrequently: true })!
        const thumbs = new Uint8Array(count * thumb.width * thumb.height * 3)
        const measures: number[] = []
        for (let i = 0; i < count; i++) {
          // The middle of each tenth, so a look never lands on a cut itself.
          const t = Math.min(seconds - 0.01, (i + 0.5) * step)
          await new Promise<void>((resolve) => {
            const done = (): void => {
              video.removeEventListener('seeked', done)
              resolve()
            }
            video.addEventListener('seeked', done)
            setTimeout(done, 3000)
            video.currentTime = t
          })
          smallPen.drawImage(video, 0, 0, small.width, small.height)
          const s = smallPen.getImageData(0, 0, small.width, small.height).data
          const base = i * thumb.width * thumb.height * 3
          for (let p = 0, o = 0; p < s.length; p += 4, o += 3) {
            thumbs[base + o] = s[p]
            thumbs[base + o + 1] = s[p + 1]
            thumbs[base + o + 2] = s[p + 2]
          }
          bigPen.drawImage(video, 0, 0, big.width, big.height)
          const b = bigPen.getImageData(0, 0, big.width, big.height).data
          const w = big.width
          const h = big.height
          const luma = new Float32Array(w * h)
          for (let p = 0, o = 0; p < b.length; p += 4, o++)
            luma[o] = 0.2126 * b[p] + 0.7152 * b[p + 1] + 0.0722 * b[p + 2]
          let flat = 0
          let edge = 0
          let ex = 0
          let ey = 0
          for (let y = 0; y < h - 1; y++)
            for (let x = 0; x < w - 1; x++) {
              const o = y * w + x
              const g = Math.max(Math.abs(luma[o] - luma[o + 1]), Math.abs(luma[o] - luma[o + w]))
              if (g <= 1.5) flat++
              else if (g > 40) {
                edge++
                ex += x
                ey += y
              }
            }
          const all = (w - 1) * (h - 1)
          measures.push(
            flat / all,
            edge / all,
            edge ? ex / edge / w : 0.5,
            edge ? ey / edge / h : 0.5
          )
        }
        const pack = (data: Uint8Array): string => {
          let text = ''
          for (let i = 0; i < data.length; i += 0x8000)
            text += String.fromCharCode(...data.subarray(i, i + 0x8000))
          return btoa(text)
        }
        let pcm = ''
        try {
          const audio = new OfflineAudioContext(1, 1, rate)
          const sound = await audio.decodeAudioData(raw)
          const n = Math.min(sound.length, Math.round(most * rate))
          const ints = new Int16Array(n)
          const mono = new Float32Array(n)
          for (let c = 0; c < sound.numberOfChannels; c++) {
            const channel = sound.getChannelData(c)
            for (let k = 0; k < n; k++) mono[k] += channel[k] / sound.numberOfChannels
          }
          for (let k = 0; k < n; k++)
            ints[k] = Math.max(-32768, Math.min(32767, Math.round(mono[k] * 32767)))
          pcm = pack(new Uint8Array(ints.buffer))
        } catch {
          // No sound in it, or none this browser can open.
        }
        return {
          ok: true as const,
          seconds,
          width: video.videoWidth,
          height: video.videoHeight,
          thumbs: pack(thumbs),
          measures,
          pcm
        }
      },
      {
        file: LIKE_FILE,
        type,
        step: LIKE_STEP,
        most: MAX_LIKE_SECONDS,
        thumb: THUMB,
        rate: AUDIO_RATE
      }
    )
    if (!read.ok)
      throw new MarketingError(
        'The laptop’s browser couldn’t open that video. Ask the user to save it as an MP4 (H.264) or a WebM and give that file.'
      )
    const all = Buffer.from(read.thumbs, 'base64')
    const samples: LikeSample[] = []
    for (let i = 0; (i + 1) * THUMB_BYTES <= all.length; i++)
      samples.push({
        thumb: new Uint8Array(all.subarray(i * THUMB_BYTES, (i + 1) * THUMB_BYTES)),
        flat: read.measures[i * 4],
        edge: read.measures[i * 4 + 1],
        x: read.measures[i * 4 + 2],
        y: read.measures[i * 4 + 3]
      })
    const pcm = Buffer.from(read.pcm, 'base64')
    const sound = new Float32Array(Math.floor(pcm.length / 2))
    for (let i = 0; i < sound.length; i++) sound[i] = pcm.readInt16LE(i * 2) / 32768
    return {
      seconds: read.seconds,
      width: read.width,
      height: read.height,
      samples,
      sound: sound.length ? sound : null
    }
  } catch (error) {
    if (deps.signal?.aborted) throw new MarketingError('Stopped.')
    throw error
  } finally {
    deps.signal?.removeEventListener('abort', stop)
    await browser.close().catch(() => undefined)
  }
}
