/**
 * The promo video engine (features 5.1, 15.9; decisions §62): a video is a
 * short list of scenes as plain data (a title, points, a screenshot, a quote,
 * an outro), drawn frame by frame on a canvas in the laptop's own Edge or
 * Chrome and encoded there with the browser's own H.264 and AAC encoders
 * (WebCodecs). Our MP4 writer puts the file together.
 *
 * Nothing is downloaded and nothing leaves the laptop: the page that draws
 * is our own, opened in a fresh profile with every network request refused.
 * No FFmpeg, Revideo or Motion Canvas is shipped (their renderers bring an
 * FFmpeg build with GPL parts; decisions §62). The voiceover is the
 * operating system's own voice (decisions §43.10).
 */
import type { Browser, Page } from 'playwright-core'

import { MarketingError, launchLocalBrowser } from './brand'
import { zipSync, type Zippable } from 'fflate'

import { gifEncoder, type GifEncoder } from './gif'
import { writeMp4, type Mp4Sample } from './mp4'
import { fillPartScene, partClicks, partOf } from './video-parts'
import { musicOf, type Beat, type SoundCue } from '../../../shared/music'
import {
  OWN_ORIGIN,
  openStage,
  type SceneLook,
  type SceneStage,
  type StageScene
} from './scene-host'
import {
  AUDIO_RATE,
  CLIP_LEVEL,
  CLIP_SOUNDS,
  DEFAULT_SECONDS,
  footageCarriesOn,
  footageOf,
  GIF_LIMITS,
  VIDEO_SIZES,
  fpsOf,
  sizeOf,
  MAX_PAGES_HTML,
  MAX_PAGE_HTML,
  MAX_PAGE_IMAGES,
  MAX_SCENE,
  MAX_SCENES,
  MAX_SECONDS,
  MIN_SCENE,
  SCENE_KINDS,
  VIDEO_FORMATS,
  buildJob,
  cleanEdits,
  CAPTION_STYLE_LIST,
  TRANSITION_LIST,
  VOICE_IDS,
  cleanFocus,
  lookColours,
  styleOf,
  textColourOf,
  transitionOf,
  entranceOf,
  typePairOf,
  styleVars,
  timeScenes,
  videoPainter,
  type PageJob,
  type PageShot,
  type ClipSound,
  type Scene,
  type TimedScene,
  type CaptionStyle,
  type TransitionStyle,
  type VideoFormat,
  type VideoLook,
  type VideoPainter,
  type WordTime,
  type VideoSpec
} from '../../../shared/video'

export {
  AUDIO_RATE,
  FPS,
  MAX_SCENES,
  MAX_SECONDS,
  VIDEO_FORMATS,
  captionsFor,
  mix,
  textOn
} from '../../../shared/video'
export type { Scene, TimedScene, VideoFormat, VideoLook, VideoSpec } from '../../../shared/video'

const HEX = /^#[0-9a-fA-F]{6}$/
const IMAGE_FILE = /\.(png|jpe?g|webp)$/i
/** What Edge and Chrome can play: MP4 (H.264) and WebM. */
export const CLIP_FILE = /\.(mp4|m4v|webm)$/i
const LOGO_FILE = /\.(png|jpe?g|webp|svg)$/i

/**
 * What is wrong with a designed scene's HTML before it is ever opened, or
 * null. A scene can load nothing, so an address in it is a mistake the agent
 * should hear about at once (the page's own policy refuses it anyway).
 */
export function pageHtmlProblem(html: string): string | null {
  if (!html.trim()) return 'a designed scene needs its "html".'
  if (html.length > MAX_PAGE_HTML)
    return `its html is ${Math.round(html.length / 1000)} KB; a designed scene is at most ${MAX_PAGE_HTML / 1000} KB. Pictures go in "images", not in the html.`
  const loads =
    /\b(?:src|href|action|poster|data)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]+/i.exec(html) ??
    /url\(\s*["']?\s*(?:https?:)?\/\/[^\s"')]+/i.exec(html) ??
    /@import\b[^;]{0,80}/i.exec(html)
  if (loads)
    return `it loads from the network (${loads[0].slice(0, 80)}). A designed scene can load nothing: no fonts, scripts, styles or pictures from an address. Put pictures in "images" and use {{image:0}}.`
  if (/<\s*(?:iframe|frame|object|embed|portal)\b/i.test(html))
    return 'it has a frame or an embedded object; a designed scene is one page.'
  return null
}

function line(value: unknown, max: number): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).replace(/\s+/g, ' ').trim().slice(0, max)
    : ''
}

/** Check a video an agent described; returns it cleaned, or throws saying what's wrong. */
export function checkVideo(input: unknown, brand: Partial<VideoLook> = {}): VideoSpec {
  const value = (input ?? {}) as Record<string, unknown>
  const format = (value.format ?? 'landscape') as VideoFormat
  if (!(format in VIDEO_FORMATS))
    throw new MarketingError(
      `A video's format is one of: ${Object.keys(VIDEO_FORMATS).join(', ')}.`
    )
  const raw = Array.isArray(value.scenes) ? value.scenes : []
  if (!raw.length || raw.length > MAX_SCENES)
    throw new MarketingError(`A video has 1 to ${MAX_SCENES} scenes.`)
  // Every scene is looked at before the video is refused, so all that is wrong is said in
  // one answer (the paid run of 30 Dec 2026 lost three builds to three fields, §117.1).
  const wrong: string[] = []
  const one = (item: unknown, i: number): Scene => {
    const s = { ...((item ?? {}) as Record<string, unknown>) }
    const fail = (why: string): never => {
      throw new MarketingError(`Scene ${i + 1}: ${why}`)
    }
    // A ready part by its name (decisions §112.4): the engine writes the page from a few words.
    if (typeof s.part === 'string' && s.part.trim() && typeof s.html !== 'string') {
      let made: ReturnType<typeof fillPartScene>
      try {
        made = fillPartScene(s.part, s.fill, s.enter)
      } catch (error) {
        if (!(error instanceof MarketingError)) throw error
        // A part's own faults name the scene too, each on its line.
        throw new MarketingError(
          raw.length > 1
            ? error.message
                .split('\n')
                .map((line) => `Scene ${i + 1}: ${line}`)
                .join('\n')
            : error.message
        )
      }
      s.html = made.html
      // A part that shows pictures names them itself, from its fill.
      if (made.images.length) s.images = made.images
      s.kind = 'page'
      if (!line(s.heading, 80)) s.heading = partOf(s.part)?.name ?? ''
      if (!(typeof s.seconds === 'number' && s.seconds > 0)) s.seconds = partOf(s.part)?.seconds
      const areas = (s.fill as Record<string, unknown> | null)?.areas
      s.cue = { part: partOf(s.part)!.id, n: Array.isArray(areas) ? areas.length : 1 }
    }
    if (!SCENE_KINDS.includes(s.kind as Scene['kind']))
      fail(`its kind is one of ${SCENE_KINDS.join(', ')}.`)
    const kind = s.kind as Scene['kind']
    const num = (v: unknown): number | null =>
      typeof v === 'number' && Number.isFinite(v) ? v : null
    const clipFrom = Math.min(3600, Math.max(0, num(s.from) ?? 0))
    // A piece of a clip, from one second to another: the scene lasts that long.
    if (kind === 'clip' && num(s.to) !== null) {
      if (num(s.to)! <= clipFrom)
        fail(
          `its "to" (${num(s.to)}) must be after its "from" (${clipFrom}): they are seconds into the clip.`
        )
      s.seconds = num(s.to)! - clipFrom
    }
    const sound = CLIP_SOUNDS.includes(s.sound as ClipSound) ? (s.sound as ClipSound) : 'off'
    if (s.sound !== undefined && s.sound !== null && !CLIP_SOUNDS.includes(s.sound as ClipSound))
      fail(`its "sound" is one of ${CLIP_SOUNDS.join(', ')}.`)
    const asked = typeof s.seconds === 'number' && Number.isFinite(s.seconds) ? s.seconds : 0
    const seconds = Math.min(MAX_SCENE, Math.max(MIN_SCENE, asked || DEFAULT_SECONDS[kind]))
    const say = line(s.say, 600)
    switch (kind) {
      case 'title': {
        const heading = line(s.heading, 90)
        if (!heading) fail('a title needs a heading.')
        return { kind, heading, text: line(s.text, 200), seconds, say }
      }
      case 'points': {
        const points = (Array.isArray(s.points) ? s.points : [])
          .map((p) => line(p, 110))
          .filter(Boolean)
          .slice(0, 5)
        if (!points.length) fail('give one to five points.')
        return { kind, heading: line(s.heading, 80), points, seconds, say }
      }
      case 'image': {
        const image = line(s.image, 500)
        if (!IMAGE_FILE.test(image))
          fail('give a PNG, JPEG or WebP picture in the allowed folders.')
        const twin =
          s.upright && typeof s.upright === 'object' ? (s.upright as Record<string, unknown>) : null
        const twinImage = twin ? line(twin.image, 500) : ''
        const frame = ['browser', 'phone', 'none'].includes(String(s.frame))
          ? (s.frame as 'browser' | 'phone' | 'none')
          : 'browser'
        return {
          kind,
          image,
          heading: line(s.heading, 80),
          text: line(s.text, 160),
          frame: s.fill === true ? 'none' : frame,
          ...(s.fill === true ? { fill: true } : {}),
          ...(cleanFocus(s.focus).length ? { focus: cleanFocus(s.focus) } : {}),
          ...(twinImage && IMAGE_FILE.test(twinImage)
            ? {
                upright: {
                  image: twinImage,
                  ...(cleanFocus(twin!.focus).length ? { focus: cleanFocus(twin!.focus) } : {})
                }
              }
            : {}),
          seconds,
          say
        }
      }
      case 'clip': {
        const video = line(s.video, 500)
        if (!CLIP_FILE.test(video)) fail('give an MP4 or WebM video in the allowed folders.')
        return {
          kind,
          video,
          from: clipFrom,
          ...(sound !== 'off' ? { sound } : {}),
          heading: line(s.heading, 80),
          text: line(s.text, 160),
          seconds,
          say
        }
      }
      case 'page': {
        const html = typeof s.html === 'string' ? s.html : ''
        const problem = pageHtmlProblem(html)
        if (problem) fail(problem)
        const given = Array.isArray(s.images) ? s.images : []
        if (given.length > MAX_PAGE_IMAGES)
          fail(`a designed scene has at most ${MAX_PAGE_IMAGES} pictures.`)
        const images = given.map((p) => line(p, 500))
        if (images.some((p) => !IMAGE_FILE.test(p)))
          fail('its "images" are PNG, JPEG or WebP pictures in the allowed folders.')
        const edits = cleanEdits(s.edits)
        // A clip under it, as the agent writes it ("under", "from", "sound") or as it is kept.
        const kept =
          s.under && typeof s.under === 'object' ? (s.under as Record<string, unknown>) : null
        const under = line(kept ? kept.video : s.under, 500)
        if (under && !CLIP_FILE.test(under))
          fail('its "under" is an MP4 or WebM video in the allowed folders.')
        const underSound = kept
          ? CLIP_SOUNDS.includes(kept.sound as ClipSound)
            ? (kept.sound as ClipSound)
            : 'off'
          : sound
        const cue = s.cue as { part?: unknown; n?: unknown } | undefined
        // The page an upright video draws in its place, kept only when it is a page that would pass.
        const twin =
          s.upright && typeof s.upright === 'object' ? (s.upright as Record<string, unknown>) : null
        const twinImages = (twin && Array.isArray(twin.images) ? twin.images : []).map((p) =>
          line(p, 500)
        )
        const upright =
          twin &&
          typeof twin.html === 'string' &&
          !pageHtmlProblem(twin.html) &&
          twinImages.length <= MAX_PAGE_IMAGES &&
          twinImages.every((p) => IMAGE_FILE.test(p))
            ? { html: twin.html, images: twinImages }
            : null
        return {
          kind,
          html,
          images,
          ...(upright ? { upright } : {}),
          heading: line(s.heading, 80),
          seconds,
          say,
          ...(under
            ? {
                under: {
                  video: under,
                  from: kept ? Math.min(3600, Math.max(0, num(kept.from) ?? 0)) : clipFrom,
                  ...(underSound !== 'off' ? { sound: underSound } : {})
                }
              }
            : {}),
          ...(cue && partOf(cue.part) && Number(cue.n) >= 1 && Number(cue.n) <= 8
            ? { cue: { part: partOf(cue.part)!.id, n: Math.round(Number(cue.n)) } }
            : {}),
          ...(edits.length ? { edits } : {})
        }
      }
      case 'quote': {
        const text = line(s.text, 260)
        if (!text) fail('a quote needs its text.')
        return { kind, text, by: line(s.by, 80), seconds, say }
      }
      default: {
        const heading = line(s.heading, 90)
        if (!heading) fail('an outro needs a heading (the call to action).')
        return {
          kind: 'outro',
          heading,
          text: line(s.text, 160),
          url: line(s.url, 120),
          seconds,
          say
        }
      }
    }
  }
  const scenes: Scene[] = []
  raw.forEach((item, i) => {
    try {
      const made = one(item, i)
      // Its own way of giving way to the next scene, when it names one we draw.
      const leave = (item as { leave?: unknown } | null)?.leave
      // What the user chose by hand in the editor, kept as what stood there before.
      const was = (item as { set?: { leave?: unknown; enter?: unknown } } | null)?.set
      const set = {
        ...(was && (was.leave === 'video' || TRANSITION_LIST.includes(was.leave as TransitionStyle))
          ? { leave: was.leave as TransitionStyle | 'video' }
          : {}),
        ...(was && entranceOf(was.enter) ? { enter: entranceOf(was.enter)! } : {})
      }
      scenes.push({
        ...made,
        ...(TRANSITION_LIST.includes(leave as TransitionStyle) && i < raw.length - 1
          ? { leave: leave as TransitionStyle }
          : {}),
        ...(Object.keys(set).length ? { set } : {})
      })
    } catch (error) {
      if (!(error instanceof MarketingError)) throw error
      wrong.push(error.message)
    }
  })
  if (wrong.length) {
    const lines = wrong.join('\n').split('\n')
    throw new MarketingError(
      lines.length > 1
        ? `${lines.length} things to change, all in one go:\n${lines.map((l) => `- ${l}`).join('\n')}`
        : lines[0]
    )
  }
  const look = (value.look ?? {}) as Record<string, unknown>
  const colour = (given: unknown, fallback: string | undefined, last: string): string =>
    typeof given === 'string' && HEX.test(given)
      ? given.toLowerCase()
      : fallback && HEX.test(fallback)
        ? fallback.toLowerCase()
        : last
  const logo = line(look.logo ?? brand.logo, 500)
  const music = musicOf(look.music ?? value.music, styleOf(look.style ?? brand.style))
  const spec: VideoSpec = {
    title: line(value.title, 80) || 'Promo video',
    format,
    scenes,
    voiceover: value.voiceover === true,
    captions: value.captions !== false,
    look: {
      style: styleOf(look.style ?? brand.style),
      // Only when chosen: otherwise the transition and the captions follow the look.
      ...(TRANSITION_LIST.includes((look.transition ?? brand.transition) as TransitionStyle)
        ? { transition: (look.transition ?? brand.transition) as TransitionStyle }
        : {}),
      ...(CAPTION_STYLE_LIST.includes((look.captions ?? brand.captions) as CaptionStyle)
        ? { captions: (look.captions ?? brand.captions) as CaptionStyle }
        : {}),
      primary: colour(look.primary, brand.primary, '#ff6347'),
      accent: colour(look.accent, brand.accent, '#1f2937'),
      font: line(look.font ?? brand.font, 60).replace(/[^A-Za-z0-9 _-]/g, ''),
      name: line(look.name ?? brand.name, 60),
      logo: LOGO_FILE.test(logo) ? logo : '',
      // Only when chosen: otherwise the voice follows the look (decisions §112.3).
      ...(VOICE_IDS.includes(String(look.voice ?? brand.voice))
        ? { voice: String(look.voice ?? brand.voice) }
        : {}),
      ...((look.effects ?? value.effects) === true ? { effects: true } : {}),
      ...(typePairOf(look.type ?? brand.type) !== 'plain'
        ? { type: typePairOf(look.type ?? brand.type) }
        : {}),
      ...(textColourOf(look.ink ?? brand.ink) !== 'white'
        ? { ink: textColourOf(look.ink ?? brand.ink) }
        : {}),
      ...(Number(look.fit ?? value.fit) >= 5 && Number(look.fit ?? value.fit) <= MAX_SECONDS
        ? { fit: Number(look.fit ?? value.fit) }
        : {}),
      // Only when chosen: 30 frames a second and 1080p otherwise (decisions §117.3).
      ...(fpsOf({ fps: look.fps ?? value.fps }) === 60 ? { fps: 60 as const } : {}),
      ...(sizeOf({ size: look.size ?? value.size }) === '4k' ? { size: '4k' as const } : {}),
      // Music only when asked for: a bed's name, "auto" for the look's own bed, or a sound file (decisions §114).
      ...(music.kind === 'bed'
        ? { music: music.id }
        : music.kind === 'file'
          ? { music: music.path }
          : {})
    }
  }
  const pages = spec.scenes.reduce((sum, s) => sum + (s.kind === 'page' ? s.html.length : 0), 0)
  if (pages > MAX_PAGES_HTML)
    throw new MarketingError(
      `The designed scenes hold ${Math.round(pages / 1000)} KB of html together; a video holds at most ${MAX_PAGES_HTML / 1000} KB.`
    )
  const total = spec.scenes.reduce((sum, s) => sum + s.seconds, 0)
  if (total > MAX_SECONDS)
    throw new MarketingError(
      `That is ${Math.round(total)} seconds; a video is at most ${MAX_SECONDS}.`
    )
  return spec
}

/**
 * When each scene starts. A scene lasts as long as asked, or longer when its
 * voiceover needs the time.
 */
export function timeline(
  spec: VideoSpec,
  voiceSeconds: (number | null)[],
  voiceWords: (WordTime[] | null)[] = [],
  /** The music's beat, when the video has music: cuts fall on it. */
  beat: Beat | null = null
): TimedScene[] {
  const timed = timeScenes(spec.scenes, voiceSeconds, voiceWords, beat, spec.look.fit)
  const last = timed[timed.length - 1]
  const at = last ? last.start + last.seconds : 0
  if (at > MAX_SECONDS + 60)
    throw new MarketingError(
      `With its voiceover the video would be ${Math.round(at)} seconds. Shorten what is said.`
    )
  return timed
}

/**
 * The small sounds of a video (decisions §115): a whoosh where a scene changes
 * with a move, and a click where a part's cursor clicks.
 */
export function soundCues(spec: VideoSpec, timed: TimedScene[]): SoundCue[] {
  if (!spec.look.effects) return []
  const cues: SoundCue[] = []
  timed.forEach(({ scene, start, seconds }, i) => {
    // A fade makes no sound of its own; every other change of scene is a move of air. A
    // scene that leaves its own way sounds that way, not the video's (decisions §117.1).
    const soft = i > 0 && (timed[i - 1].scene.leave ?? transitionOf(spec.look)) === 'fade'
    if (i > 0 && !soft && !footageCarriesOn(timed[i - 1], timed[i]))
      cues.push({ at: start, kind: 'whoosh' })
    if (scene.kind === 'page' && scene.cue)
      for (const at of partClicks(scene.cue.part, scene.cue.n, seconds))
        cues.push({ at: start + at, kind: 'click' })
  })
  return cues
}

/** One sound track for the whole video: each scene's voice where its scene starts. */
export function mixVoice(
  timed: TimedScene[],
  voices: (Float32Array | null)[],
  rate = AUDIO_RATE
): Float32Array {
  const end = timed.length ? timed[timed.length - 1].start + timed[timed.length - 1].seconds : 0
  const track = new Float32Array(Math.ceil(end * rate))
  timed.forEach((t, i) => {
    const voice = voices[i]
    if (!voice || !t.voice) return
    const offset = Math.round(t.voice.at * rate)
    track.set(voice.subarray(0, Math.max(0, track.length - offset)), offset)
  })
  return track
}

/**
 * The sound of the clips themselves (decisions §117.4), where their scenes are:
 * `loud` holds the clips whose sound is kept, which the music dips under as it
 * does under a voice; `quiet` holds those that stay under the voice. Each piece
 * comes in and goes out over a few hundredths of a second, so no cut clicks. A
 * clip that ends before its scene does is silent from there.
 */
export function mixClipSound(
  timed: TimedScene[],
  /** Each clip's own sound, one channel at `rate`; a clip with none is left out. */
  sounds: Map<string, Float32Array>,
  rate = AUDIO_RATE
): { loud: Float32Array | null; quiet: Float32Array | null } {
  const end = timed.length ? timed[timed.length - 1].start + timed[timed.length - 1].seconds : 0
  const length = Math.ceil(end * rate)
  let loud: Float32Array | null = null
  let quiet: Float32Array | null = null
  const edge = Math.round(0.03 * rate)
  for (const [index, { scene, start, seconds }] of timed.entries()) {
    const footage = footageOf(scene)
    const sound = footage && footage.sound !== 'off' ? sounds.get(footage.video) : undefined
    if (!footage || !sound) continue
    const from = Math.round(footage.from * rate)
    const n = Math.min(Math.round(seconds * rate), sound.length - from)
    if (n <= 0) continue
    const at = Math.round(start * rate)
    const level = CLIP_LEVEL[footage.sound]
    const track =
      footage.sound === 'keep'
        ? (loud ??= new Float32Array(length))
        : (quiet ??= new Float32Array(length))
    // Where the same footage carries on over the cut, in the same way, its sound does too.
    const same = (other: TimedScene | undefined): boolean =>
      !!other && footageOf(other.scene)?.sound === footage.sound
    const joinIn = footageCarriesOn(timed[index - 1], timed[index]) && same(timed[index - 1])
    const joinOut = footageCarriesOn(timed[index], timed[index + 1]) && same(timed[index + 1])
    for (let i = 0; i < n && at + i < length; i++)
      track[at + i] +=
        sound[from + i] *
        level *
        Math.min(
          1,
          joinIn ? 1 : i / edge,
          joinOut && n === Math.round(seconds * rate) ? 1 : (n - 1 - i) / edge
        )
  }
  return { loud, quiet }
}

/** Two tracks as one, kept within full; either may be missing. */
export function addTracks(a: Float32Array | null, b: Float32Array | null): Float32Array | null {
  if (!a || !b) return a ?? b
  const out = new Float32Array(Math.max(a.length, b.length))
  out.set(a)
  for (let i = 0; i < b.length; i++) out[i] = Math.max(-1, Math.min(1, out[i] + b[i]))
  return out
}

// ---------------------------------------------------------------- the page

interface PageOut {
  kind: 'video' | 'audio'
  samples: { d: string; k: boolean }[]
}

interface PageResult {
  error: string | null
  frames: number
  videoDescription: string
  audioDescription: string
  audioChannels: number
}

/**
 * Runs in the page: draws every frame and encodes it. Self-contained (it is
 * sent to the browser as text), and it talks to no one but `__titanOut`.
 */
async function renderInPage(job: PageJob): Promise<PageResult> {
  const out = (window as unknown as { __titanOut(batch: PageOut): Promise<void> }).__titanOut
  const result: PageResult = {
    error: null,
    frames: 0,
    videoDescription: '',
    audioDescription: '',
    audioChannels: 2
  }
  const toBase64 = (bytes: Uint8Array): string => {
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(binary)
  }
  const bytesOf = (source: AllowSharedBufferSource): Uint8Array =>
    ArrayBuffer.isView(source)
      ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
      : new Uint8Array(source)
  const fromBase64 = (text: string): Uint8Array => {
    const binary = atob(text)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  }
  try {
    const W = job.width
    const H = job.height
    const canvas = document.createElement('canvas')
    // The drawing itself is shared with the editor's preview (src/shared/video.ts).
    // A designed scene's picture comes from its own page, through the engine.
    const shot: PageShot = async (index, t) => {
      const data = await (
        window as unknown as { __titanShot(index: number, t: number): Promise<string> }
      ).__titanShot(index, t)
      if (!data) return null
      const bytes = fromBase64(data)
      return createImageBitmap(
        new Blob([bytes.buffer as ArrayBuffer], {
          type: data.startsWith('iVBOR') ? 'image/png' : 'image/jpeg'
        })
      )
    }
    const painter = await (
      window as unknown as {
        __titanPainter(
          job: PageJob,
          canvas: HTMLCanvasElement,
          shot: PageShot
        ): Promise<VideoPainter>
      }
    ).__titanPainter(job, canvas, shot)

    // ------------------------------------------------------------ encoding
    const pending: PageOut = { kind: 'video', samples: [] }
    let pendingBytes = 0
    let failure: string | null = null
    let lastStamp = -1
    const send = async (batch: PageOut): Promise<void> => {
      if (!batch.samples.length) return
      const samples = batch.samples
      batch.samples = []
      await out({ kind: batch.kind, samples })
    }

    const config: VideoEncoderConfig = {
      codec: job.codec ?? 'avc1.640028',
      width: W,
      height: H,
      bitrate: job.bitrate,
      framerate: job.fps,
      latencyMode: 'quality',
      avc: { format: 'avc' },
      hardwareAcceleration: 'prefer-software'
    }
    if (!(await VideoEncoder.isConfigSupported(config)).supported) {
      config.hardwareAcceleration = 'no-preference'
      if (!(await VideoEncoder.isConfigSupported(config)).supported)
        throw new Error('This browser can’t encode H.264 video.')
    }
    const encoder = new VideoEncoder({
      output(chunk, meta) {
        // Frames must come out in the order they are shown (no B-frames).
        if (chunk.timestamp <= lastStamp) failure = 'The encoder reordered frames.'
        lastStamp = chunk.timestamp
        const description = meta?.decoderConfig?.description
        if (description && !result.videoDescription)
          result.videoDescription = toBase64(bytesOf(description))
        const bytes = new Uint8Array(chunk.byteLength)
        chunk.copyTo(bytes)
        pending.samples.push({ d: toBase64(bytes), k: chunk.type === 'key' })
        pendingBytes += bytes.length
      },
      error(error) {
        failure = error.message
      }
    })
    encoder.configure(config)

    const total = Math.round(job.seconds * job.fps)
    let sceneIndex = 0
    for (let f = 0; f < total; f++) {
      if (failure) throw new Error(failure)
      const now = f / job.fps
      while (
        sceneIndex < job.scenes.length - 1 &&
        now >= job.scenes[sceneIndex].start + job.scenes[sceneIndex].seconds - 1e-6
      )
        sceneIndex++
      const scene = job.scenes[sceneIndex]
      await painter.seek(sceneIndex, now - scene.start)
      painter.draw(sceneIndex, now - scene.start)
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((f * 1e6) / job.fps),
        duration: Math.round(1e6 / job.fps)
      })
      encoder.encode(frame, { keyFrame: f % (job.fps * 2) === 0 })
      frame.close()
      if (encoder.encodeQueueSize > 6)
        await new Promise<void>((resolve) =>
          encoder.addEventListener('dequeue', () => resolve(), { once: true })
        )
      if (pendingBytes > 1_500_000) {
        pendingBytes = 0
        await send(pending)
      }
    }
    await encoder.flush()
    encoder.close()
    if (failure) throw new Error(failure)
    await send(pending)
    result.frames = total

    if (job.audio) {
      const raw = fromBase64(job.audio)
      const pcm = new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 2))
      const audioOut: PageOut = { kind: 'audio', samples: [] }
      let audioFailure: string | null = null
      const audio = new AudioEncoder({
        output(chunk, meta) {
          const description = meta?.decoderConfig?.description
          if (description && !result.audioDescription)
            result.audioDescription = toBase64(bytesOf(description))
          const bytes = new Uint8Array(chunk.byteLength)
          chunk.copyTo(bytes)
          audioOut.samples.push({ d: toBase64(bytes), k: true })
        },
        error(error) {
          audioFailure = error.message
        }
      })
      const audioConfig: AudioEncoderConfig = {
        codec: 'mp4a.40.2',
        sampleRate: job.audioRate,
        numberOfChannels: 2,
        bitrate: 128_000
      }
      if (!(await AudioEncoder.isConfigSupported(audioConfig)).supported)
        throw new Error('This browser can’t encode AAC sound.')
      audio.configure(audioConfig)
      const BLOCK = 1024 * 16
      for (let at = 0; at < pcm.length; at += BLOCK) {
        const n = Math.min(BLOCK, pcm.length - at)
        // The voice is one channel; it goes to both sides.
        const data = new Float32Array(n * 2)
        for (let i = 0; i < n; i++) data[i] = data[n + i] = pcm[at + i] / 32768
        const block = new AudioData({
          format: 'f32-planar',
          sampleRate: job.audioRate,
          numberOfFrames: n,
          numberOfChannels: 2,
          timestamp: Math.round((at * 1e6) / job.audioRate),
          data
        })
        audio.encode(block)
        block.close()
        if (audio.encodeQueueSize > 8)
          await new Promise<void>((resolve) =>
            audio.addEventListener('dequeue', () => resolve(), { once: true })
          )
      }
      await audio.flush()
      audio.close()
      if (audioFailure) throw new Error(audioFailure)
      await send(audioOut)
    }
  } catch (error) {
    result.error = String((error as Error)?.message ?? error).slice(0, 300)
  }
  return result
}

// ---------------------------------------------------------------- rendering

export interface VideoAssets {
  /** Each picture a scene names, as a data URL; a missing one throws before this. */
  images: Map<string, string>
  /** Each clip a scene names, as a data URL. */
  clips?: Map<string, string>
  /** How long each clip is in seconds, and whether it has sound: what a review checks. */
  clipInfo?: Map<string, { seconds: number; sound: boolean }>
  /** The logo as a data URL, or empty. */
  logo: string
  /** The whole sound track at `AUDIO_RATE` (the voice, with any music under it), or null for a silent video. */
  voice: Float32Array | null
  timed: TimedScene[]
}

export interface RenderedVideo {
  mp4: Buffer
  seconds: number
  width: number
  height: number
  fps: number
  sound: boolean
  /** Why it isn't the size or the frames a second that were asked for, when it isn't; else empty. */
  fell: string
}

/**
 * The H.264 profile and level a picture needs (High profile): level 4.0 holds
 * 1080p at 30 frames a second, 4.2 at 60; 4K needs 5.1, and 5.2 at 60.
 */
export function h264Codec(width: number, height: number, fps: number): string {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  const level = blocks > 8192 ? (fps > 30 ? 0x34 : 0x33) : fps > 30 ? 0x2a : 0x28
  return `avc1.6400${level.toString(16)}`
}

/** Runs in the drawing page: whether this browser can encode such a video. Self-contained. */
async function canEncode(job: {
  codec: string
  width: number
  height: number
  bitrate: number
  fps: number
}): Promise<boolean> {
  for (const hardwareAcceleration of ['prefer-software', 'no-preference'] as const) {
    try {
      const answer = await VideoEncoder.isConfigSupported({
        codec: job.codec,
        width: job.width,
        height: job.height,
        bitrate: job.bitrate,
        framerate: job.fps,
        latencyMode: 'quality',
        avc: { format: 'avc' },
        hardwareAcceleration
      })
      if (answer.supported) return true
    } catch {
      // Asked in a way this browser doesn't know: the same as no.
    }
  }
  return false
}

export interface RenderDeps {
  signal?: AbortSignal
  /** Tests pass a fake; the default launches the laptop's Edge or Chrome. */
  launch?: () => Promise<Browser>
}

const PAGE_URL = `${OWN_ORIGIN}/titan117-video`
const PAGE_HTML =
  '<!doctype html><html><head><meta charset="utf-8"><title>Titan117 video</title></head><body></body></html>'

function pcm16(samples: Float32Array): string {
  const out = Buffer.alloc(samples.length * 2)
  for (let i = 0; i < samples.length; i++)
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2)
  return out.toString('base64')
}

/** What the page is asked to draw: the timed scenes with their pictures and captions. */
export function pageJob(spec: VideoSpec, assets: VideoAssets): PageJob {
  const job = buildJob(spec, assets.timed, {
    images: assets.images,
    clips: assets.clips,
    logo: assets.logo,
    audio: assets.voice ? pcm16(assets.voice) : ''
  })
  job.codec = h264Codec(job.width, job.height, job.fps)
  return job
}

/** How many times its own size a video's designed scenes are drawn: 2 for 4K. */
const densityOf = (spec: VideoSpec): number => VIDEO_SIZES[sizeOf(spec.look)].times

/** The brand's look as a designed scene's page gets it. */
export function sceneLook(look: VideoLook, logo: string): SceneLook {
  return {
    ...lookColours(look),
    vars: styleVars(look.style, look),
    font: look.font,
    name: look.name,
    logo
  }
}

/** A video's designed scenes, by their place in it, with their pictures as data. */
export function stageScenes(
  timed: TimedScene[],
  images: Map<string, string>
): Map<number, StageScene> {
  const scenes = new Map<number, StageScene>()
  timed.forEach(({ scene, seconds, beats }, i) => {
    if (scene.kind === 'page')
      scenes.set(i, {
        html: scene.html,
        seconds,
        images: scene.images.map((path) => images.get(path) ?? ''),
        edits: scene.edits,
        // Over footage, the scene is drawn with no ground of its own.
        ...(scene.under ? { clear: true } : {}),
        ...(beats ? { beats } : {})
      })
  })
  return scenes
}

/** Draw and encode the video in the laptop's browser, and put the MP4 together. */
/** A page that can draw any frame of a video: what a review looks at (decisions §112.6). */
export interface PainterPage {
  page: Page
  job: PageJob
  stage: SceneStage | null
  /** What a designed scene's page failed on while it was being drawn, if anything. */
  failure(): string | null
  close(): Promise<void>
}

/**
 * Open the drawing page with the painter ready as `window.__titanPaint(index, t)`,
 * which draws that moment on `window.__titanCanvas`. Nothing is encoded.
 */
export async function openPainter(
  spec: VideoSpec,
  assets: VideoAssets,
  deps: RenderDeps = {}
): Promise<PainterPage> {
  // Looked at, not kept: always at 1080p, whatever size the video will be made in.
  spec = { ...spec, look: { ...spec.look, size: 'hd' } }
  const job = pageJob(spec, assets)
  // A review needs no sound: the samples would only be carried to the page and back.
  job.audio = ''
  const browser = await (deps.launch ?? launchLocalBrowser)()
  const close = (): Promise<void> => browser.close().catch(() => undefined)
  try {
    const designed = stageScenes(assets.timed, assets.images)
    const density = densityOf(spec)
    const stage = designed.size
      ? await openStage(browser, designed, {
          width: job.width / density,
          height: job.height / density,
          density,
          fps: job.fps,
          look: sceneLook(spec.look, assets.logo)
        })
      : null
    const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
    await context.route('**/*', (route) =>
      route.request().url() === PAGE_URL
        ? route.fulfill({ contentType: 'text/html', body: PAGE_HTML })
        : route.abort('blockedbyclient')
    )
    const page = await context.newPage()
    let failure: string | null = null
    await page.exposeFunction('__titanShot', async (index: number, t: number) => {
      if (!stage) return ''
      try {
        return await stage.shot(index, t)
      } catch (error) {
        failure ??= (error as Error).message
        throw error
      }
    })
    await page.goto(PAGE_URL)
    await page.evaluate(`window.__titanPainter = ${videoPainter.toString()}`)
    await page.evaluate(async (pageJob) => {
      const w = window as unknown as {
        __titanShot(index: number, t: number): Promise<string>
        __titanPainter(
          job: PageJob,
          canvas: HTMLCanvasElement,
          shot: PageShot
        ): Promise<VideoPainter>
        __titanCanvas: HTMLCanvasElement
        __titanPaint(index: number, t: number): Promise<void>
      }
      const canvas = document.createElement('canvas')
      const shot: PageShot = async (index, t) => {
        const data = await w.__titanShot(index, t)
        if (!data) return null
        const binary = atob(data)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
        return createImageBitmap(
          new Blob([bytes], { type: data.startsWith('iVBOR') ? 'image/png' : 'image/jpeg' })
        )
      }
      const painter = await w.__titanPainter(pageJob, canvas, shot)
      w.__titanCanvas = canvas
      w.__titanPaint = async (index, t) => {
        await painter.seek(index, t)
        painter.draw(index, t)
      }
    }, job)
    return { page, job, stage, failure: () => failure, close }
  } catch (error) {
    await close()
    throw error
  }
}

export async function renderVideo(
  asked: VideoSpec,
  assets: VideoAssets,
  deps: RenderDeps = {}
): Promise<RenderedVideo> {
  let spec = asked
  let job = pageJob(spec, assets)
  let fell = ''
  const browser = await (deps.launch ?? launchLocalBrowser)()
  const video: Mp4Sample[] = []
  const audio: Mp4Sample[] = []
  const stop = (): void => void browser.close().catch(() => undefined)
  deps.signal?.addEventListener('abort', stop, { once: true })
  let stage: SceneStage | null = null
  try {
    const context = await browser.newContext({ viewport: { width: 800, height: 600 } })
    // Our own page and nothing else: every request to the network is refused.
    await context.route('**/*', (route) =>
      route.request().url() === PAGE_URL
        ? route.fulfill({ contentType: 'text/html', body: PAGE_HTML })
        : route.abort('blockedbyclient')
    )
    const page = await context.newPage()
    await page.goto(PAGE_URL)
    // 4K and 60 frames a second only where this browser can encode them (decisions §117.3):
    // otherwise the video is made at 1080p, then at 30 frames a second, and says so.
    const able = (j: PageJob): Promise<boolean> =>
      page.evaluate(canEncode, {
        codec: j.codec ?? h264Codec(j.width, j.height, j.fps),
        width: j.width,
        height: j.height,
        bitrate: j.bitrate,
        fps: j.fps
      })
    if (sizeOf(spec.look) === '4k' && !(await able(job))) {
      spec = { ...spec, look: { ...spec.look, size: 'hd' } }
      job = pageJob(spec, assets)
      fell = 'This laptop’s browser can’t encode 4K video, so it was made at 1080p.'
    }
    if (fpsOf(spec.look) === 60 && !(await able(job))) {
      spec = { ...spec, look: { ...spec.look, fps: 30 } }
      job = pageJob(spec, assets)
      fell = `${fell ? `${fell} ` : ''}It can’t encode 60 frames a second at this size, so it was made at 30.`
    }
    const designed = stageScenes(assets.timed, assets.images)
    if (designed.size) {
      const density = densityOf(spec)
      stage = await openStage(browser, designed, {
        width: job.width / density,
        height: job.height / density,
        density,
        fps: job.fps,
        look: sceneLook(spec.look, assets.logo)
      })
    }
    await page.exposeFunction('__titanOut', (batch: PageOut) => {
      const target = batch.kind === 'audio' ? audio : video
      for (const sample of batch.samples)
        target.push({ data: Buffer.from(sample.d, 'base64'), key: sample.k })
    })
    let pageFailure: string | null = null
    await page.exposeFunction('__titanShot', async (index: number, t: number) => {
      if (!stage) return ''
      try {
        return await stage.shot(index, t)
      } catch (error) {
        pageFailure ??= (error as Error).message
        throw error
      }
    })
    // The painter goes in as text, the same way `renderInPage` does.
    await page.evaluate(`window.__titanPainter = ${videoPainter.toString()}`)
    const result = await page.evaluate(renderInPage, job)
    if (deps.signal?.aborted) throw new MarketingError('The video was stopped.')
    if (pageFailure) throw new MarketingError(`The video couldn’t be made. ${pageFailure}`)
    if (result.error) throw new MarketingError(`The video couldn’t be made: ${result.error}`)
    const mp4 = writeMp4(
      {
        width: job.width,
        height: job.height,
        fps: job.fps,
        description: Buffer.from(result.videoDescription, 'base64'),
        samples: video
      },
      audio.length && result.audioDescription
        ? {
            sampleRate: job.audioRate,
            channels: result.audioChannels,
            description: Buffer.from(result.audioDescription, 'base64'),
            samples: audio
          }
        : null
    )
    return {
      mp4,
      seconds: job.seconds,
      width: job.width,
      height: job.height,
      fps: job.fps,
      sound: audio.length > 0,
      fell
    }
  } catch (error) {
    if (deps.signal?.aborted) throw new MarketingError('The video was stopped.')
    throw error
  } finally {
    deps.signal?.removeEventListener('abort', stop)
    await browser.close().catch(() => undefined)
  }
}

// ---------------------------------------------------------------- a GIF

export interface RenderedGif {
  gif: Buffer
  width: number
  height: number
  seconds: number
  frames: number
  /** The video is longer than a GIF may be: only its start is in it. */
  cut: boolean
}

/** Runs in the painter's page: draws the video small, frame by frame, into our GIF writer. Self-contained. */
async function gifInPage(plan: {
  width: number
  height: number
  fps: number
  seconds: number
  scenes: { start: number; seconds: number }[]
}): Promise<{ frames: number; error: string | null }> {
  const w = window as unknown as {
    __titanCanvas: HTMLCanvasElement
    __titanPaint(index: number, t: number): Promise<void>
    __titanGif(width: number, height: number, fps: number): GifEncoder
    __titanBytes(data: string): Promise<void>
  }
  try {
    const small = document.createElement('canvas')
    small.width = plan.width
    small.height = plan.height
    const ctx = small.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    const encoder = w.__titanGif(plan.width, plan.height, plan.fps)
    const total = Math.max(1, Math.round(plan.seconds * plan.fps))
    const frame = async (f: number): Promise<Uint8ClampedArray> => {
      const now = f / plan.fps
      let index = 0
      while (
        index < plan.scenes.length - 1 &&
        now >= plan.scenes[index].start + plan.scenes[index].seconds - 1e-6
      )
        index++
      await w.__titanPaint(index, now - plan.scenes[index].start)
      ctx.drawImage(w.__titanCanvas, 0, 0, plan.width, plan.height)
      return ctx.getImageData(0, 0, plan.width, plan.height).data
    }
    // The palette is found from a frame in every five, and the middle of each scene.
    for (let f = 0; f < total; f += 5) encoder.sample(await frame(f))
    for (const scene of plan.scenes) {
      const mid = Math.round((scene.start + scene.seconds / 2) * plan.fps)
      if (mid < total) encoder.sample(await frame(mid))
    }
    const send = async (): Promise<void> => {
      for (const part of encoder.take()) {
        let binary = ''
        for (let i = 0; i < part.length; i += 0x8000)
          binary += String.fromCharCode(...part.subarray(i, i + 0x8000))
        await w.__titanBytes(btoa(binary))
      }
    }
    for (let f = 0; f < total; f++) {
      encoder.add(await frame(f))
      if (f % 10 === 9) await send()
    }
    encoder.finish()
    await send()
    return { frames: encoder.frames(), error: null }
  } catch (error) {
    return { frames: 0, error: String((error as Error)?.message ?? error).slice(0, 300) }
  }
}

/**
 * The video as a GIF (decisions §117.3): no sound, 15 frames a second, 720
 * pixels wide at most, its first 30 seconds. Drawn by the same painter.
 */
export async function renderGif(
  asked: VideoSpec,
  assets: VideoAssets,
  deps: RenderDeps = {}
): Promise<RenderedGif> {
  // A GIF is small: it is drawn from the 1080p picture whatever the video's own size.
  const spec: VideoSpec = { ...asked, look: { ...asked.look, size: 'hd', fps: 30 } }
  const painter = await openPainter(spec, assets, deps)
  const stop = (): void => void painter.close()
  deps.signal?.addEventListener('abort', stop, { once: true })
  try {
    const { job, page } = painter
    const k = Math.min(1, GIF_LIMITS.width / job.width)
    // Even numbers, so nothing is half a pixel.
    const width = Math.max(2, Math.round((job.width * k) / 2) * 2)
    const height = Math.max(2, Math.round((job.height * k) / 2) * 2)
    const seconds = Math.min(job.seconds, GIF_LIMITS.seconds)
    const parts: Buffer[] = []
    await page.exposeFunction('__titanBytes', (data: string) => {
      parts.push(Buffer.from(data, 'base64'))
    })
    await page.evaluate(`window.__titanGif = ${gifEncoder.toString()}`)
    const result = await page.evaluate(gifInPage, {
      width,
      height,
      fps: GIF_LIMITS.fps,
      seconds,
      scenes: job.scenes.map((s) => ({ start: s.start, seconds: s.seconds }))
    })
    if (deps.signal?.aborted) throw new MarketingError('The video was stopped.')
    const failure = painter.failure()
    if (failure) throw new MarketingError(`The GIF couldn’t be made. ${failure}`)
    if (result.error) throw new MarketingError(`The GIF couldn’t be made: ${result.error}`)
    return {
      gif: Buffer.concat(parts),
      width,
      height,
      seconds,
      frames: result.frames,
      cut: job.seconds > GIF_LIMITS.seconds + 0.05
    }
  } catch (error) {
    if (deps.signal?.aborted) throw new MarketingError('The video was stopped.')
    throw error
  } finally {
    deps.signal?.removeEventListener('abort', stop)
    await painter.close()
  }
}

// ---------------------------------------------------------------- a transparent sequence

/** The most a sequence holds: half a minute of designed scenes at 30 frames a second. */
export const OVERLAY_LIMITS = { seconds: 30, fps: 30, bytes: 400_000_000 }

export interface RenderedOverlay {
  zip: Buffer
  width: number
  height: number
  fps: number
  frames: number
  /** The designed scenes in it, by their number in the video (from 1), and how many were left out for length. */
  scenes: number[]
  dropped: number
  /** How many scenes of the video are not designed scenes, and so are not in it. */
  others: number
}

/**
 * A video's designed scenes with no ground (decisions §117.3): numbered PNG
 * files that keep what is see-through, in one ZIP, for laying over footage in
 * another editor. Layout scenes, clips, captions and the progress line are
 * drawn on our canvas, not by a page, and are left out.
 */
export async function renderOverlay(
  spec: VideoSpec,
  assets: VideoAssets,
  deps: RenderDeps = {}
): Promise<RenderedOverlay> {
  const designed = stageScenes(assets.timed, assets.images)
  if (!designed.size)
    throw new MarketingError(
      'This video has no designed scene, so there is nothing to make see-through. Only designed scenes ("kind":"page" or a ready part) can be saved without their ground.'
    )
  const size = VIDEO_FORMATS[spec.format]
  const fps = OVERLAY_LIMITS.fps
  const browser = await (deps.launch ?? launchLocalBrowser)()
  const stop = (): void => void browser.close().catch(() => undefined)
  deps.signal?.addEventListener('abort', stop, { once: true })
  try {
    const stage = await openStage(browser, designed, {
      width: size.width,
      height: size.height,
      fps,
      look: sceneLook(spec.look, assets.logo),
      clear: true
    })
    const files: Zippable = {}
    const kept: number[] = []
    const notes: string[] = []
    let frames = 0
    let bytes = 0
    let left = Math.round(OVERLAY_LIMITS.seconds * fps)
    let dropped = 0
    for (const [index, scene] of designed) {
      const count = Math.round(scene.seconds * fps)
      if (count > left) {
        dropped++
        continue
      }
      left -= count
      const name = `scene-${String(index + 1).padStart(2, '0')}`
      for (let f = 0; f < count; f++) {
        if (deps.signal?.aborted) throw new MarketingError('The video was stopped.')
        const png = Buffer.from(await stage.shot(index, f / fps, 1, true), 'base64')
        // A PNG is packed already: stored as it is.
        files[`${name}/${name}-${String(f + 1).padStart(4, '0')}.png`] = [png, { level: 0 }]
        frames++
        bytes += png.length
        if (bytes > OVERLAY_LIMITS.bytes)
          throw new MarketingError(
            `The pictures with no ground come to more than ${OVERLAY_LIMITS.bytes / 1_000_000} MB. Scenes that fill the frame make large pictures: save fewer or shorter designed scenes this way.`
          )
      }
      const problem = stage.problems(index)[0]
      if (problem) throw new MarketingError(`Scene ${index + 1} couldn’t be drawn. ${problem}`)
      kept.push(index + 1)
      const at = assets.timed[index]?.start ?? 0
      notes.push(
        `${name}: ${count} pictures, ${scene.seconds.toFixed(2)} s; in the video it starts at ${at.toFixed(2)} s.`
      )
    }
    if (!frames)
      throw new MarketingError(
        `Each designed scene is longer than the ${OVERLAY_LIMITS.seconds} seconds a sequence holds.`
      )
    files['read-me.txt'] = Buffer.from(
      [
        `${spec.title}: its designed scenes with no ground.`,
        `PNG pictures with transparency, ${size.width} x ${size.height}, ${fps} pictures a second.`,
        'Each folder is one scene; its pictures are numbered in order. Lay a folder over your footage as an image sequence at that rate.',
        'Not in here: scenes that are not designed scenes, clips, captions, the progress line and the sound.',
        '',
        ...notes,
        ''
      ].join('\r\n'),
      'utf8'
    )
    return {
      zip: Buffer.from(zipSync(files)),
      width: size.width,
      height: size.height,
      fps,
      frames,
      scenes: kept,
      dropped,
      others: assets.timed.length - designed.size
    }
  } catch (error) {
    if (deps.signal?.aborted) throw new MarketingError('The video was stopped.')
    throw error
  } finally {
    deps.signal?.removeEventListener('abort', stop)
    await browser.close().catch(() => undefined)
  }
}

/** Runs in a page of our own: whether this browser's VP9 encoder keeps transparency. Self-contained. */
export async function vp9KeepsAlpha(): Promise<boolean> {
  try {
    const answer = await VideoEncoder.isConfigSupported({
      codec: 'vp09.00.10.08',
      width: 1280,
      height: 720,
      alpha: 'keep'
    })
    return answer.supported === true
  } catch {
    return false
  }
}
