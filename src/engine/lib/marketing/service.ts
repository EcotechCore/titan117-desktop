/**
 * Marketing (phase 14; decisions §62): the brand kit, the content calendar
 * with its "Time to post" reminders, and the promo video. Everything is on
 * the laptop; nothing here posts, sends or publishes anywhere.
 *
 * Reminders run while the app is open, like schedules (8.1): every 30
 * seconds it looks for ready posts whose time has come, and each is
 * announced once. One that came due while the laptop was off is announced
 * when the app opens again, unless its day passed long ago.
 */
import { wordTimes } from './captions'
import type { SpeechMark } from '../speech'
import {
  LAPTOP_VOICE,
  voiceFor,
  voiceLabel,
  voiceOf,
  type LookStyle,
  type WordTime
} from '../../../shared/video'
import {
  cleanScript,
  overLimit,
  pruneScripts,
  sayingSeconds,
  scriptId,
  SCRIPT_HOURS,
  type VideoScript
} from './script'
import { tmpdir } from 'node:os'
import { basename, extname, join } from 'node:path'

import { createShowProfiles, openShowWindow, showApp, type ShowDeps } from './app-show'

import { getMeta, setMeta, type Db } from '../db'
import type { MemoryStore } from '../../memory'
import { readWav, resample } from '../speech'
import type { CloudVoice } from './cloud-voice'
import {
  MarketingError,
  cleanMarketingBrand,
  describeBrand,
  hasBrand,
  readSite,
  capturePart,
  walkPage,
  type PageWalk,
  type WalkStep,
  type PartShot,
  type MarketingBrand,
  type SiteBrand,
  type SiteReadDeps
} from './brand'
import {
  createPostStore,
  fullText,
  PLATFORM_INFO,
  trackedLink,
  type Post,
  type PostStore
} from './posts'
import { createMailer, type Mailer } from './mailer'
import type { MailProviderId, Sequence } from './mail'
import { createHash } from 'node:crypto'
import { readClips, readMusic, type ClipRead } from './music'
import { findFont, readShelf } from './music-font'
import type { ShelfTrack } from '../../../shared/music-moods'
import { readLike, shapeOf, type VideoShape } from './video-like'
import { mixMusic, mixSounds, type Beat } from '../../../shared/music'
import {
  AUDIO_RATE,
  MAX_SECONDS,
  VIDEO_FORMATS,
  checkVideo,
  addTracks,
  mixClipSound,
  mixVoice,
  soundCues,
  renderGif,
  renderOverlay,
  renderVideo,
  type RenderedGif,
  type RenderedOverlay,
  type VideoAssets,
  sceneLook,
  timeline,
  type RenderDeps,
  type RenderedVideo,
  type VideoLook,
  type VideoSpec
} from './video'
import { checkProject, createVideoStore, type VideoProject, type VideoStore } from './videos'
import { checkScenePage, describeCheck, type SceneCheck } from './scene-check'
import { NOT_SENT_BACK, reviewVideo, type SentBack, type VideoReview } from './video-review'
import {
  createScenePreview,
  fixId,
  fixRequest,
  pointedText,
  previewKey,
  pruneFixes,
  type SceneFrame,
  type VideoFix
} from './scene-fix'
import { FPS, captionFiles, footageOf, type Scene, type VideoFormat } from '../../../shared/video'

export const REMIND_TICK_MS = 30_000
/** How the brand kit's memory is told apart from the user's own. */
export const BRAND_MEMORY_SOURCE = 'the brand kit'
const MAX_IMAGE_BYTES = 20_000_000
const MAX_CLIP_BYTES = 40_000_000
const MAX_CLIPS_BYTES = 120_000_000
const IMAGE_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
}

/** What a voice says when the user asks to hear it. */
export const VOICE_SAMPLE = 'This is how your video will sound. Short, clear, and ready to post.'

export interface MadeVideo extends RenderedVideo {
  /** What is said as caption files, the same groups as on screen; null when nothing is said or captions are off. */
  captions: { vtt: string; srt: string; lines: number } | null
  /** How many scenes were read aloud. */
  voiced: number
  /** Who read them, as the user reads it; empty for a silent video. */
  voice: string
  /** Why the chosen voice wasn't used, when it wasn't; else empty. */
  voiceNote: string
}

export interface MarketingService {
  brand: {
    get(): MarketingBrand | null
    /** Checked and saved; what isn't given keeps its last value. */
    save(input: unknown): MarketingBrand
  }
  posts: PostStore
  /** Newsletters and sequences through the user's own email provider (15.5, 15.6). */
  mail: Mailer
  /** A published site's visits (15.10), read with the user's own Cloudflare token. */
  visits(site: string, days: number): Promise<import('../apps/cloudflare').SiteVisits>
  readSite(
    urls: string[],
    options: { screenshots?: boolean },
    deps: SiteReadDeps
  ): Promise<SiteBrand>
  /** A picture of a named part of a page, or of the whole page (decisions §111.10). */
  capturePart(
    url: string,
    options: { part?: string; size?: 'desktop' | 'phone' },
    deps: SiteReadDeps
  ): Promise<PartShot>
  /** Click through a page and keep a picture of each state (decisions §115.7). */
  walkPage(url: string, steps: WalkStep[], deps: SiteReadDeps): Promise<PageWalk>
  /**
   * The shape of a video the user likes (decisions §117.8): its cuts, lengths, movement,
   * light and sound, read in the laptop's browser. No model, nothing fetched, nothing kept.
   */
  like(bytes: Buffer, type: string, deps?: { signal?: AbortSignal }): Promise<VideoShape>
  /**
   * An app behind a sign-in (decisions §117.6): a window the user signs in to themself,
   * then walked by the agent (`steps`, reads only) or shown by the user's own clicks.
   */
  showApp(
    taskId: string,
    url: string,
    steps: WalkStep[] | null,
    deps: Pick<ShowDeps, 'net' | 'signal' | 'signedIn' | 'shown'>
  ): Promise<PageWalk>
  /** The task ended: its window is closed and its profile deleted. */
  endShow(taskId: string): Promise<void>
  /**
   * Make a video. `load` reads a picture by the path the scene gave: the
   * caller decides what may be read (a tool reads through its file access).
   */
  video(
    spec: VideoSpec,
    load: (path: string) => Promise<Buffer>,
    deps?: { signal?: AbortSignal }
  ): Promise<MadeVideo>
  /** The video as a small silent GIF (decisions §117.3). Free: drawn on this laptop, no natural voice paid for. */
  gif(
    spec: VideoSpec,
    load: (path: string) => Promise<Buffer>,
    deps?: { signal?: AbortSignal }
  ): Promise<RenderedGif>
  /** Its designed scenes with no ground, as PNG pictures in a ZIP (decisions §117.3). Free, as above. */
  overlay(
    spec: VideoSpec,
    load: (path: string) => Promise<Buffer>,
    deps?: { signal?: AbortSignal }
  ): Promise<RenderedOverlay>
  /**
   * Look at a whole video before it is made (decisions §112.6): its beats, its
   * cuts, its phone size and what to fix. Free: nothing is encoded, no model
   * is called, and no natural voice is paid for.
   */
  review(
    spec: VideoSpec,
    load: (path: string) => Promise<Buffer>,
    deps?: { signal?: AbortSignal }
  ): Promise<VideoReview>
  /**
   * Check one designed scene (decisions §111.5): drawn at several moments in
   * the boxed browser, with what is wrong and the frames to look at. `load`
   * reads its pictures, as for `video`.
   */
  checkScene(
    input: unknown,
    load: (path: string) => Promise<Buffer>,
    deps?: { signal?: AbortSignal }
  ): Promise<SceneCheck>
  /**
   * One frame of a designed scene for the editor's preview (decisions §111.6),
   * from a page kept open while the editor is looking at it.
   */
  sceneFrame(input: unknown, load: (path: string) => Promise<Buffer>): Promise<SceneFrame>
  /** The Video maker's script, approved once by the user (decisions §111.4). */
  scripts: {
    /** Keep a script the user just approved in a chat, with how long each line takes to say. */
    approve(input: unknown, task: string, folder: string): Promise<VideoScript>
    /** An approved script that is still good in that chat, or null. */
    get(id: string, task: string): VideoScript | null
    /** A video was built from it. */
    built(id: string): void
    /** Keep every line of an approved script as a scene, as it was handed back. */
    plan(id: string, scenes: Record<string, unknown>[]): void
    /** The newest script approved in a chat that has its scenes and no video yet, or null. */
    waiting(task: string): VideoScript | null
  }
  /** How often a video's own build sent it back (decisions §117.2); `key` names the video in its chat. */
  sentBack: {
    get(key: string): SentBack
    note(key: string, rank: 'must' | 'should', last: string): void
    clear(key: string): void
  }
  /** "Fix this scene": the user points, an agent proposes, the user keeps it or not. */
  fixes: {
    /** Record what the user pointed at; returns it with the words to give the Video maker. */
    open(
      input: unknown,
      load: (path: string) => Promise<Buffer>
    ): Promise<{ fix: VideoFix; request: string }>
    /** A video's fixes that are being worked on or wait for the user, newest first. */
    list(video: string): VideoFix[]
    /** The user keeps or drops a proposal, or the chat working on it is noted. */
    set(id: string, patch: { status?: unknown; task?: unknown }): VideoFix
    /** An agent hands back the one scene, changed. Checked like any scene; it changes nothing yet. */
    propose(
      id: string,
      scene: unknown,
      note: unknown,
      load: (path: string) => Promise<Buffer>,
      deps?: { signal?: AbortSignal }
    ): Promise<VideoFix>
  }
  /** Saved videos and their versions, for the timeline editor (15.15). */
  videos: VideoStore
  /** A video the editor or an agent sends, checked against the brand kit's look. */
  checkProject(input: unknown): VideoProject
  /**
   * A line read aloud by the system voice, for the editor's preview: how long
   * it is, and its samples (16-bit mono at 48 kHz, base64). Null where the
   * laptop has no voice. Kept in memory, so the same words aren't read twice.
   */
  voice(text: string): Promise<{ seconds: number; pcm: string; words: WordTime[] } | null>
  /**
   * One short line read by a voice, for the editor's "Hear it" (the user's own click; a natural
   * voice costs a fraction of a cent, once: it is kept in memory). `voice` is who really read it.
   */
  voiceSample(voice: string): Promise<{ seconds: number; pcm: string; voice: string; note: string }>
  /** Who would read a video with this look now, and whether a natural voice can be asked for. */
  voiceNow(look: { voice?: string; style?: LookStyle }): { voice: string; natural: boolean }
  /**
   * A video's music for the editor's preview (decisions §114): its samples
   * (16-bit mono at 48 kHz, base64), its beat if it has one, and what it is.
   * Null when the look asks for none. Free: made or read on this laptop.
   */
  music(
    look: { music?: string; style?: LookStyle },
    seconds: number,
    load: (path: string) => Promise<Buffer>
  ): Promise<{
    pcm: string
    beat: Beat | null
    loop: number
    label: string
    credit?: string
  } | null>
  /**
   * What music this laptop has beyond the beds (decisions §117.9): whether a
   * sound font is there for the moods, and the shelf's tracks, each with where
   * it is from and whether its file is here.
   */
  musicShelf(): { font: boolean; tracks: (ShelfTrack & { here: boolean })[] }
  start(): void
  stop(): void
  /** Look for posts that are due now (also called when the app unlocks). */
  tick(): void
  /**
   * Ready posts whose time has come, for the phone's share sheet (decisions
   * §64.13, §62.5): the full text with tags and the tracked link, and the
   * pictures small enough to send sealed. Larger media stay on the laptop.
   */
  shareable(read: (path: string) => Promise<Buffer | null>): Promise<ShareablePost[]>
}

export interface ShareablePost {
  id: string
  platform: string
  text: string
  files: { name: string; type: string; data: string }[]
  /** Media too large to send, by file name. */
  left: string[]
}

/** Sealed messages are at most 700 KB (decisions §64.16); pictures share 450 KB of it. */
const SHARE_PICTURES_BYTES = 450 * 1024
const PICTURE_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

export function createMarketing(deps: {
  db: Db
  /** The system voice, for voiceovers; null where there is none. */
  speech?: {
    synthesize(text: string): Promise<Buffer>
    /** With when each word starts, where the voice says so (decisions §111.8). */
    synthesizeTimed?(text: string): Promise<{ wav: Buffer; marks: SpeechMark[] }>
  } | null
  /** A natural voice from the cloud (decisions §112.3); without it the laptop's voice reads. */
  cloudVoice?: CloudVoice | null
  /** Shared memory: the kit is kept there too, so every agent knows the company (15.1). */
  memory?: MemoryStore
  /** Why nothing may run now (the app is locked), or null. */
  locked?: () => string | null
  onChange?: () => void
  /** Posts whose time has come: the window and a notification say so. */
  onRemind?: (posts: Post[]) => void
  onError?: (error: unknown, context: Record<string, unknown>) => void
  now?: () => number
  launch?: RenderDeps['launch']
  /** Where the profiles of windows that show a signed-in app are kept (decisions §117.6). */
  showProfiles?: string
  /** Where a sound font and the shelf's tracks are looked for (decisions §117.9); none: the beds only. */
  musicDirs?: string[]
  /** Opens the window the user signs in to. Tests open one nobody sees. */
  openShowWindow?: ShowDeps['open']
  /** The user's own email provider keys; without them nothing can be sent. */
  mailKeys?: () => Partial<Record<MailProviderId, string>>
  /** The network for the email provider's API; none means sending is refused. */
  mailFetch?: typeof fetch
  resolveTxt?: (name: string) => Promise<string[][]>
  onSequence?: (sequence: Sequence, note: string, failed: boolean) => void
  mailPollMs?: number
  /** A published site's visits, from the user's own Cloudflare account (15.10). */
  visits?: (site: string, days: number) => Promise<import('../apps/cloudflare').SiteVisits>
}): MarketingService {
  const { db } = deps
  const changed = deps.onChange ?? (() => undefined)
  const posts = createPostStore({ db, onChange: changed, now: deps.now })
  const videos = createVideoStore({ db, onChange: changed, now: deps.now })
  /** What the system voice has read lately, by its words (the editor asks again on every change). */
  const spoken = new Map<string, Float32Array>()
  /** When each word of a line read lately is said, for captions that follow the voice. */
  const spokenWords = new Map<string, WordTime[]>()
  /** The line as it is kept: by who reads it and its words. */
  const lineKey = (text: string, voice: string): string => `${voice}\n${text}`
  /** Notes for the user about the voice: why a natural one wasn't used last time. */
  let voiceNote = ''
  /**
   * Who reads a video: the voice it names, else the brand's, else the look's
   * natural voice when the cloud can be asked, else the laptop's.
   */
  function voiceId(look: { voice?: string; style?: LookStyle } | undefined): string {
    const asked = look?.voice || getBrand()?.videoVoice || ''
    if (asked === LAPTOP_VOICE) return LAPTOP_VOICE
    if (!deps.cloudVoice?.ready()) return LAPTOP_VOICE
    return voiceOf(asked)?.id ?? voiceFor(look?.style)
  }
  function keep(key: string, text: string, samples: Float32Array, marks: SpeechMark[]): void {
    spoken.set(key, samples)
    spokenWords.set(key, wordTimes(text.trim(), samples, AUDIO_RATE, marks).words)
    if (spoken.size > 160) {
      const oldest = spoken.keys().next().value!
      spoken.delete(oldest)
      spokenWords.delete(oldest)
    }
  }
  /** The line read aloud, and who read it (the laptop's voice when the natural one can't). */
  async function speak(
    text: string,
    voice: string = LAPTOP_VOICE,
    signal?: AbortSignal,
    /** Never pay: a natural voice is used only where it has already read this line. */
    free = false
  ): Promise<{ samples: Float32Array; voice: string }> {
    const choice = voiceOf(voice)
    if (choice && deps.cloudVoice) {
      const key = lineKey(text, choice.id)
      const known = spoken.get(key)
      if (known) return { samples: known, voice: choice.id }
    }
    if (choice && deps.cloudVoice && !free) {
      const key = lineKey(text, choice.id)
      try {
        const read = await deps.cloudVoice.read(text, choice, signal)
        const samples = resample(read.samples, read.rate, AUDIO_RATE)
        keep(key, text, samples, read.marks)
        voiceNote = ''
        return { samples, voice: choice.id }
      } catch (error) {
        if (signal?.aborted) throw error
        // The video is still made: the laptop's voice reads, and the user is told why.
        voiceNote = `${choice.name}’s voice couldn’t be used (${(error as Error).message.replace(/\.$/, '')}), so this laptop’s voice read it.`
        deps.onError?.(error, { where: 'cloud voice' })
      }
    }
    const key = lineKey(text, LAPTOP_VOICE)
    const known = spoken.get(key)
    if (known) return { samples: known, voice: LAPTOP_VOICE }
    const speech = deps.speech
    if (!speech) throw new MarketingError('There is no voice on this laptop for a voiceover.')
    const read = speech.synthesizeTimed
      ? await speech.synthesizeTimed(text)
      : { wav: await speech.synthesize(text), marks: [] }
    const wav = readWav(read.wav)
    const samples = resample(wav.samples, wav.rate, AUDIO_RATE)
    keep(key, text, samples, read.marks)
    return { samples, voice: LAPTOP_VOICE }
  }
  /** The brand kit as a video's look. */
  function brandLook(): Partial<VideoLook> {
    const brand = getBrand()
    return brand
      ? {
          style: brand.videoLook,
          primary: brand.primary,
          accent: brand.accent,
          font: brand.headingFont,
          name: brand.name,
          logo: brand.logo,
          ...(brand.videoVoice ? { voice: brand.videoVoice } : {})
        }
      : {}
  }
  let timer: ReturnType<typeof setInterval> | null = null
  const mail = createMailer({
    db,
    brand: () => getBrand(),
    keys: deps.mailKeys ?? (() => ({})),
    fetch:
      deps.mailFetch ??
      (async () => {
        throw new MarketingError('Sending email isn’t available here.')
      }),
    resolveTxt:
      deps.resolveTxt ??
      (async () => {
        throw Object.assign(new Error('no DNS'), { code: 'ESERVFAIL' })
      }),
    locked: deps.locked,
    onChange: changed,
    onSequence: deps.onSequence,
    onError: deps.onError,
    now: deps.now,
    pollMs: deps.mailPollMs
  })

  function getBrand(): MarketingBrand | null {
    const saved = getMeta<unknown>(db, 'brandKit', null)
    return saved ? cleanMarketingBrand(saved) : null
  }

  /** The kit as one shared memory, replaced on every save. */
  function remember(brand: MarketingBrand): void {
    const memory = deps.memory
    if (!memory) return
    try {
      const existing = memory
        .list({ scopes: ['shared'], limit: 500 })
        .find((m) => m.source === BRAND_MEMORY_SOURCE)
      if (!hasBrand(brand)) {
        if (existing) memory.remove(existing.id)
        return
      }
      const text = `Our company's brand kit.\n${describeBrand(brand)}`.slice(0, 1900)
      if (existing) memory.update(existing.id, { text })
      else memory.add({ scope: 'shared', kind: 'profile', text, source: BRAND_MEMORY_SOURCE })
    } catch (error) {
      deps.onError?.(error, { what: 'brand memory' })
    }
  }

  async function dataUrl(path: string, load: (path: string) => Promise<Buffer>): Promise<string> {
    const type = IMAGE_TYPES[extname(path).toLowerCase()]
    if (!type) throw new MarketingError(`"${path}" isn't a picture this video can show.`)
    const bytes = await load(path)
    if (bytes.length > MAX_IMAGE_BYTES)
      throw new MarketingError(`"${path}" is too large for a video (20 MB at most).`)
    return `data:${type};base64,${bytes.toString('base64')}`
  }

  /** Clips already opened, by what is in them: a review and the build that follows read each once. */
  const clipReads = new Map<string, ClipRead>()
  async function readClipsOnce(
    files: { bytes: Buffer; type: string; sound: boolean }[]
  ): Promise<(ClipRead | null)[]> {
    const keys = files.map(
      (f) => `${createHash('sha1').update(f.bytes).digest('hex')}|${f.sound ? 1 : 0}`
    )
    const missing = files.filter((_, i) => !clipReads.has(keys[i]))
    if (missing.length) {
      try {
        const read = await readClips(missing, deps.launch)
        let n = 0
        files.forEach((_, i) => {
          if (!clipReads.has(keys[i])) clipReads.set(keys[i], read[n++])
        })
        for (const key of [...clipReads.keys()].slice(0, Math.max(0, clipReads.size - 8)))
          clipReads.delete(key)
      } catch (error) {
        // The video is still made, without the clips' own sound; a review says so.
        deps.onError?.(error, { what: 'clip sound' })
      }
    }
    return keys.map((key) => clipReads.get(key) ?? null)
  }

  /** Everything a video needs before a frame is drawn: its pictures, its voice and when each scene is. */
  async function prepare(
    spec: VideoSpec,
    load: (path: string) => Promise<Buffer>,
    options: { signal?: AbortSignal; free?: boolean } = {}
  ): Promise<{
    assets: VideoAssets
    voices: (Float32Array | null)[]
    readBy: string[]
    reader: string
  }> {
    const images = new Map<string, string>()
    const clips = new Map<string, string>()
    const clipFiles = new Map<string, { bytes: Buffer; type: string; sound: boolean }>()
    let clipBytes = 0
    for (const scene of spec.scenes) {
      if (scene.kind === 'image' && !images.has(scene.image))
        images.set(scene.image, await dataUrl(scene.image, load))
      if (scene.kind === 'page')
        for (const path of scene.images)
          if (!images.has(path)) images.set(path, await dataUrl(path, load))
      // A clip scene's footage, or the clip under a designed scene (decisions §117.4).
      const footage = footageOf(scene)
      if (footage && !clips.has(footage.video)) {
        const bytes = await load(footage.video)
        clipBytes += bytes.length
        if (bytes.length > MAX_CLIP_BYTES || clipBytes > MAX_CLIPS_BYTES)
          throw new MarketingError(
            `"${footage.video}" is too large for a video here (40 MB a clip, 120 MB in all).`
          )
        const type = /\.webm$/i.test(footage.video) ? 'video/webm' : 'video/mp4'
        clips.set(footage.video, `data:${type};base64,${bytes.toString('base64')}`)
        clipFiles.set(footage.video, { bytes, type, sound: false })
      }
      if (footage && footage.sound !== 'off') clipFiles.get(footage.video)!.sound = true
    }
    // How long each clip is and, where a scene keeps it, its own sound.
    const clipInfo = new Map<string, { seconds: number; sound: boolean }>()
    const clipSounds = new Map<string, Float32Array>()
    if (clipFiles.size) {
      const files = [...clipFiles]
      const read = await readClipsOnce(files.map(([, file]) => file))
      files.forEach(([path], i) => {
        const one = read[i]
        if (!one) return
        clipInfo.set(path, { seconds: one.seconds, sound: !!one.sound })
        if (one.sound) clipSounds.set(path, one.sound)
      })
    }
    // A logo that can't be read is left out; a scene's own picture must be there.
    const logo = spec.look.logo ? await dataUrl(spec.look.logo, load).catch(() => '') : ''

    const voices: (Float32Array | null)[] = spec.scenes.map(() => null)
    const readBy: string[] = spec.scenes.map(() => LAPTOP_VOICE)
    const reader = voiceId(spec.look)
    if (spec.voiceover && spec.scenes.some((s) => s.say)) {
      for (const [i, scene] of spec.scenes.entries()) {
        if (!scene.say) continue
        if (options.signal?.aborted) throw new MarketingError('The video was stopped.')
        // A review on a laptop with no voice still runs: the scene keeps the length it was given.
        const read = options.free
          ? await speak(scene.say, reader, options.signal, true).catch(() => null)
          : await speak(scene.say, reader, options.signal)
        if (!read) continue
        voices[i] = read.samples
        readBy[i] = read.voice
      }
    }
    const spoken = voices.map((v) => (v ? v.length / AUDIO_RATE : null))
    const words = spec.scenes.map((scene, i) =>
      voices[i] ? (spokenWords.get(lineKey(scene.say, readBy[i])) ?? null) : null
    )
    // The music (decisions §114): its beat is known before the scenes are timed, so every
    // cut can fall on it; a few seconds more than the scenes ask for covers the cuts moving.
    const rough = timeline(spec, spoken, words)
    const roughEnd = rough.length
      ? rough[rough.length - 1].start + rough[rough.length - 1].seconds
      : 0
    const music = await readMusic(spec.look.music, spec.look.style, roughEnd + 6, load, {
      launch: deps.launch,
      musicDirs: deps.musicDirs,
      later: true
    })
    const timed = music?.beat ? timeline(spec, spoken, words, music.beat) : rough
    const end = timed.length ? timed[timed.length - 1].start + timed[timed.length - 1].seconds : 0
    // A mood or a shelf track is made for this video's length and its scene changes (decisions §117.9).
    const musicSamples = music
      ? music.fit
        ? await music.fit(
            end,
            timed.slice(1).map((t) => t.start)
          )
        : music.samples
      : null
    const voiced = voices.some(Boolean)
    // A clip whose sound is kept is heard as a voice is: the music dips under it.
    const clipSound = mixClipSound(timed, clipSounds)
    const voice = addTracks(voiced ? mixVoice(timed, voices) : null, clipSound.loud)
    const withMusic =
      music && musicSamples
        ? mixMusic(voice, musicSamples, end, AUDIO_RATE, music.fit ? undefined : music.loop)
        : voice
    const mixed = addTracks(withMusic, clipSound.quiet)
    // The small sounds go over the music and under the voice (decisions §115).
    const cues = soundCues(spec, timed)
    const sounded = cues.length
      ? mixSounds(mixed ?? new Float32Array(Math.ceil(end * AUDIO_RATE)), cues)
      : mixed
    return {
      assets: {
        images,
        clips,
        clipInfo,
        logo,
        voice: sounded,
        timed
      },
      voices,
      readBy,
      reader
    }
  }

  const preview = createScenePreview({ launch: deps.launch })
  // No task runs as the engine starts: a profile still there is a dead task's, and goes.
  const showProfiles = createShowProfiles(
    deps.showProfiles ?? join(tmpdir(), `titan117-show-${process.pid}`)
  )
  showProfiles.wipe()
  const now = deps.now ?? Date.now
  const readScripts = (): VideoScript[] =>
    pruneScripts(getMeta<VideoScript[]>(db, 'videoScripts', []), now())
  /** Videos their own build sent back, for as long as a script's approval lasts (decisions §117.2). */
  const MAX_SENT_BACK = 40
  const readSentBack = (): (SentBack & { key: string; at: number })[] =>
    getMeta<(SentBack & { key: string; at: number })[]>(db, 'videoSentBack', []).filter(
      (s) => now() - s.at <= SCRIPT_HOURS * 3_600_000
    )
  const readFixes = (): VideoFix[] => pruneFixes(getMeta<VideoFix[]>(db, 'videoFixes', []), now())
  const writeFixes = (fixes: VideoFix[]): void => {
    setMeta(db, 'videoFixes', pruneFixes(fixes, now()))
    changed()
  }
  const words = (value: unknown, max: number): string =>
    typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

  const service: MarketingService = {
    brand: {
      get: getBrand,
      save(input) {
        const before = getBrand()
        const next = cleanMarketingBrand({
          ...(before ?? {}),
          ...((input ?? {}) as object),
          updatedAt: (deps.now ?? Date.now)()
        })
        setMeta(db, 'brandKit', next)
        remember(next)
        changed()
        return next
      }
    },

    posts,
    mail,

    visits(site, days) {
      if (!deps.visits) throw new MarketingError('Reading visits isn’t available here.')
      return deps.visits(site, days)
    },

    readSite: (urls, options, readDeps) =>
      readSite(urls, options, { ...readDeps, launch: readDeps.launch ?? deps.launch }),
    capturePart: (url, options, readDeps) =>
      capturePart(url, options, { ...readDeps, launch: readDeps.launch ?? deps.launch }),
    walkPage: (url, steps, readDeps) =>
      walkPage(url, steps, { ...readDeps, launch: readDeps.launch ?? deps.launch }),
    like: async (bytes, type, likeDeps = {}) =>
      shapeOf(await readLike(bytes, type, { signal: likeDeps.signal, launch: deps.launch })),
    showApp: (taskId, url, steps, showDeps) =>
      showApp(url, steps, {
        ...showDeps,
        profile: showProfiles.dir(taskId),
        open: async (profile) => {
          const context = await (deps.openShowWindow ?? openShowWindow)(profile)
          showProfiles.opened(taskId, context)
          return context
        }
      }),
    endShow: (taskId) => showProfiles.end(taskId),

    async video(spec, load, options = {}) {
      const { assets, voices, readBy, reader } = await prepare(spec, load, options)
      const voiced = voices.filter(Boolean).length
      const video = await renderVideo(spec, assets, {
        signal: options.signal,
        launch: deps.launch
      })
      const readers = [...new Set(readBy.filter((_, i) => voices[i]))]
      return {
        ...video,
        captions: voiced ? captionFiles(spec, assets.timed) : null,
        voiced,
        voice: readers.map(voiceLabel).join(' and '),
        voiceNote:
          voiced && reader !== LAPTOP_VOICE && readers.includes(LAPTOP_VOICE) ? voiceNote : ''
      }
    },

    async gif(spec, load, options = {}) {
      // The picture only: lines are timed as the video's are, with voices already read or the laptop's.
      const { assets } = await prepare(spec, load, { ...options, free: true })
      return renderGif(spec, assets, { signal: options.signal, launch: deps.launch })
    },

    async overlay(spec, load, options = {}) {
      const { assets } = await prepare(spec, load, { ...options, free: true })
      return renderOverlay(spec, assets, { signal: options.signal, launch: deps.launch })
    },

    async review(spec, load, options = {}) {
      // Free: a line the natural voice hasn't read yet is timed with the laptop's voice.
      const { assets } = await prepare(spec, load, { ...options, free: true })
      return reviewVideo(spec, assets, { signal: options.signal, launch: deps.launch })
    },

    async checkScene(input, load, options = {}) {
      const value = (input ?? {}) as Record<string, unknown>
      const spec = checkVideo(
        { format: value.format, look: value.look, scenes: [{ ...value, kind: 'page' }] },
        brandLook()
      )
      const scene = spec.scenes[0]
      if (scene.kind !== 'page') throw new MarketingError('Give a designed scene to check.')
      const images: string[] = []
      for (const path of scene.images) images.push(await dataUrl(path, load))
      const logo = spec.look.logo ? await dataUrl(spec.look.logo, load).catch(() => '') : ''
      const size = VIDEO_FORMATS[spec.format]
      return checkScenePage(
        { html: scene.html, seconds: scene.seconds, images },
        { width: size.width, height: size.height, look: sceneLook(spec.look, logo) },
        { signal: options.signal, launch: deps.launch }
      )
    },

    async sceneFrame(input, load) {
      const value = (input ?? {}) as Record<string, unknown>
      const spec = checkVideo(
        {
          format: value.format,
          look: value.look,
          scenes: [{ ...((value.scene ?? {}) as object), kind: 'page' }]
        },
        brandLook()
      )
      const scene = spec.scenes[0]
      if (scene.kind !== 'page') throw new MarketingError('Give a designed scene to draw.')
      const size = VIDEO_FORMATS[spec.format]
      // A scene with a voice lasts as long as the voice needs; the editor says how long.
      const asked = Number(value.seconds)
      const seconds = Number.isFinite(asked) && asked > 0 ? Math.min(asked, 90) : scene.seconds
      const t = Math.min(Math.max(0, Number(value.t) || 0), Math.max(0, seconds - 1 / FPS))
      const scale = Math.min(1, Math.max(0.2, Number(value.scale) || 0.5))
      return preview.frame({
        key: previewKey([scene.html, scene.images, seconds, spec.format, spec.look, !!scene.under]),
        async scene() {
          const images: string[] = []
          for (const path of scene.images) images.push(await dataUrl(path, load))
          // Over a clip, the editor lays the scene over the footage itself: no ground.
          return { html: scene.html, seconds, images, ...(scene.under ? { clear: true } : {}) }
        },
        width: size.width,
        height: size.height,
        look: async () =>
          sceneLook(
            spec.look,
            spec.look.logo ? await dataUrl(spec.look.logo, load).catch(() => '') : ''
          ),
        edits: scene.edits ?? [],
        t: Math.round(t * FPS) / FPS,
        scale,
        text: value.text === true
      })
    },

    scripts: {
      async approve(input, task, folder) {
        const draft = cleanScript(input, getBrand()?.videoLook)
        // The voice step: each line is read once, so every scene is as long as its words.
        const reader = voiceId({ voice: draft.voice, style: draft.style })
        let measured = draft.voiceover && (!!deps.speech || reader !== LAPTOP_VOICE)
        const seconds: number[] = []
        const spoken: number[] = []
        for (const line of draft.lines) {
          let took: number | null = null
          if (measured)
            try {
              took = (await speak(line.say, reader)).samples.length / AUDIO_RATE
            } catch {
              // A voice that fails once is not asked again; the words are counted instead.
              measured = false
            }
          spoken.push(took ?? sayingSeconds(line.say))
          seconds.push(Math.max(2, Math.round((took ?? sayingSeconds(line.say)) * 10) / 10))
        }
        // A length the user gave is kept: a script that says too much goes back before it is kept.
        const over = overLimit(
          draft.limit,
          measured ? spoken : draft.lines.map((l) => sayingSeconds(l.say))
        )
        if (over) throw new MarketingError(over)
        const script: VideoScript = {
          ...draft,
          voice: reader,
          id: scriptId(),
          task,
          folder,
          seconds: measured ? seconds : draft.lines.map((l) => Math.max(2, sayingSeconds(l.say))),
          measured,
          approvedAt: now(),
          builds: 0
        }
        setMeta(db, 'videoScripts', pruneScripts([script, ...readScripts()], now()))
        return script
      },
      get(id, task) {
        return readScripts().find((s) => s.id === id && s.task === task) ?? null
      },
      plan(id, scenes) {
        setMeta(
          db,
          'videoScripts',
          readScripts().map((s) => (s.id === id ? { ...s, plan: scenes } : s))
        )
      },
      waiting(task) {
        return (
          pruneScripts(readScripts(), now()).find(
            (s) => s.task === task && s.builds === 0 && !!s.plan?.length
          ) ?? null
        )
      },
      built(id) {
        setMeta(
          db,
          'videoScripts',
          readScripts().map((s) => (s.id === id ? { ...s, builds: s.builds + 1 } : s))
        )
      }
    },

    sentBack: {
      get(key) {
        const found = readSentBack().find((s) => s.key === key)
        return found
          ? { must: found.must, should: found.should, last: found.last }
          : { ...NOT_SENT_BACK }
      },
      note(key, rank, last) {
        const before = service.sentBack.get(key)
        const next = {
          key,
          must: before.must + (rank === 'must' ? 1 : 0),
          // What should be fixed is said with the first send-back, whichever kind it is.
          should: true,
          last,
          at: now()
        }
        setMeta(
          db,
          'videoSentBack',
          [next, ...readSentBack().filter((s) => s.key !== key)].slice(0, MAX_SENT_BACK)
        )
      },
      clear(key) {
        setMeta(
          db,
          'videoSentBack',
          readSentBack().filter((s) => s.key !== key)
        )
      }
    },

    fixes: {
      async open(input, load) {
        const value = (input ?? {}) as Record<string, unknown>
        const saved = videos.get(String(value.id ?? ''))
        if (!saved) throw new MarketingError('That video isn’t saved here any more.')
        const project = checkProject(value.project, brandLook())
        const index = Number(value.scene)
        const before = Number.isInteger(index) ? project.scenes[index] : undefined
        if (!before) throw new MarketingError('Choose the scene to fix.')
        const said = words(value.words, 1000)
        if (!said) throw new MarketingError('Say what should change in this scene.')
        const within = (v: unknown, max: number): number =>
          Math.min(max, Math.max(0, Number(v) || 0))
        const at = within(value.at, before.seconds)
        const stretch = Array.isArray(value.range)
          ? [within(value.range[0], 90), within(value.range[1], 90)].sort((a, b) => a - b)
          : null
        const part = Array.isArray(value.box) ? value.box.map((v) => within(v, 1)) : null
        const format = (
          typeof value.format === 'string' && value.format in VIDEO_FORMATS
            ? value.format
            : project.formats[0]
        ) as VideoFormat
        const fix: VideoFix = {
          id: fixId(),
          video: saved.id,
          title: project.title,
          scene: index,
          before,
          at,
          range: stretch && stretch[1] - stretch[0] >= 0.1 ? [stretch[0], stretch[1]] : null,
          box:
            part && part.length === 4 && part[2] > 0.01 && part[3] > 0.01
              ? [part[0], part[1], Math.min(part[2], 1 - part[0]), Math.min(part[3], 1 - part[1])]
              : null,
          code: (() => {
            const raw = value.code
            if (!raw || typeof raw !== 'object' || before.kind !== 'page') return null
            const start = Math.max(
              0,
              Math.min(before.html.length, Number((raw as { start?: unknown }).start) || 0)
            )
            const end = Math.max(
              start,
              Math.min(before.html.length, Number((raw as { end?: unknown }).end) || 0)
            )
            if (end - start < 1) return null
            return { start, end, text: before.html.slice(start, end) }
          })(),
          element: (() => {
            const raw = value.element
            if (!raw || typeof raw !== 'object') return null
            const tag = String((raw as { tag?: unknown }).tag ?? '')
              .replace(/[^a-z0-9-]/gi, '')
              .slice(0, 20)
            const wordsOf = String((raw as { words?: unknown }).words ?? '')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 120)
            return tag && wordsOf ? { tag, words: wordsOf } : null
          })(),
          words: said,
          formats: project.formats,
          look: project.look,
          status: 'working',
          proposal: null,
          note: '',
          task: '',
          createdAt: now()
        }
        // What a designed scene shows where the user pointed; a scene that can't be drawn says nothing.
        const pointed =
          before.kind === 'page'
            ? await service
                .sceneFrame(
                  { scene: before, format, look: project.look, t: at, text: true, scale: 0.2 },
                  load
                )
                .then(
                  (frame) => pointedText(frame.boxes ?? [], fix.box, VIDEO_FORMATS[format]),
                  () => []
                )
            : []
        writeFixes([fix, ...readFixes()])
        return { fix, request: fixRequest(fix, project, pointed) }
      },
      list: (video) =>
        readFixes().filter(
          (f) => f.video === video && (f.status === 'working' || f.status === 'proposed')
        ),
      set(id, patch) {
        const fixes = readFixes()
        const fix = fixes.find((f) => f.id === id)
        if (!fix) throw new MarketingError('That fix isn’t kept any more.')
        if (patch.status === 'kept' || patch.status === 'dropped') fix.status = patch.status
        if (typeof patch.task === 'string') fix.task = patch.task.slice(0, 80)
        writeFixes(fixes)
        return fix
      },
      async propose(id, input, note, load, options = {}) {
        const open = readFixes().find((f) => f.id === id)
        if (!open || open.status === 'kept' || open.status === 'dropped')
          throw new MarketingError(
            `There is no open fix "${String(id).slice(0, 40)}": the user kept, dropped or never asked for it.`
          )
        let scene: Scene | null = null
        for (const format of open.formats)
          scene = checkVideo({ format, look: open.look, scenes: [input] }, brandLook()).scenes[0]
        if (!scene) throw new MarketingError('Give the changed scene.')
        if (scene.kind === 'page') {
          // The user's hand edits stay with the scene whatever the agent sent.
          const kept = open.before.kind === 'page' ? open.before.edits : undefined
          scene = { ...scene, edits: kept }
          if (!kept) delete scene.edits
          const failed: string[] = []
          for (const format of open.formats) {
            const check = await service.checkScene(
              {
                html: scene.html,
                images: scene.images,
                seconds: scene.seconds,
                format,
                look: open.look
              },
              load,
              options
            )
            if (!check.ok) failed.push(describeCheck(check, `The scene (${format})`))
          }
          if (failed.length)
            throw new MarketingError(
              `The scene wasn’t handed over: it didn’t pass the check. Fix it and call video_fix_propose again.\n${failed.join('\n')}`.slice(
                0,
                6000
              )
            )
        }
        // The same capture as before, and no twin found for it now: the one it had is kept.
        if (
          scene.kind === 'image' &&
          !scene.upright &&
          open.before.kind === 'image' &&
          open.before.upright &&
          open.before.image === scene.image
        )
          scene = { ...scene, upright: open.before.upright }
        // What the user chose for the scene by hand stays theirs.
        if (open.before.set && !scene.set) scene = { ...scene, set: open.before.set }
        // Read again: the check took a while, and the user may have dropped it meanwhile.
        const fixes = readFixes()
        const fix = fixes.find((f) => f.id === id)
        if (!fix || fix.status === 'kept' || fix.status === 'dropped')
          throw new MarketingError('The user closed this fix while it was being checked.')
        fix.status = 'proposed'
        fix.proposal = scene
        fix.note = words(note, 300)
        writeFixes(fixes)
        return fix
      }
    },

    videos,
    checkProject: (input) => checkProject(input, brandLook()),

    async voiceSample(voice) {
      const read = await speak(VOICE_SAMPLE, voiceOf(voice)?.id ?? LAPTOP_VOICE)
      const out = Buffer.alloc(read.samples.length * 2)
      for (let i = 0; i < read.samples.length; i++)
        out.writeInt16LE(
          Math.max(-32768, Math.min(32767, Math.round(read.samples[i] * 32767))),
          i * 2
        )
      return {
        seconds: read.samples.length / AUDIO_RATE,
        pcm: out.toString('base64'),
        voice: read.voice,
        note: read.voice === voice ? '' : voiceNote
      }
    },
    voiceNow(look) {
      return { voice: voiceId(look), natural: !!deps.cloudVoice?.ready() }
    },

    async music(look, seconds, load) {
      const length = Math.max(2, Math.min(MAX_SECONDS + 60, Number(seconds) || 0))
      const music = await readMusic(look?.music, look?.style, length, load, {
        launch: deps.launch,
        musicDirs: deps.musicDirs
      })
      if (!music) return null
      const samples = music.samples.subarray(0, Math.round((length + 1) * AUDIO_RATE))
      const out = Buffer.alloc(samples.length * 2)
      for (let i = 0; i < samples.length; i++)
        out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2)
      return {
        pcm: out.toString('base64'),
        beat: music.beat,
        loop: music.loop,
        label: music.label,
        ...(music.credit ? { credit: music.credit } : {})
      }
    },

    musicShelf() {
      const dirs = deps.musicDirs ?? []
      return {
        font: !!findFont(dirs),
        tracks: readShelf(dirs).map(({ path, ...track }) => ({ ...track, here: !!path }))
      }
    },

    async voice(text) {
      const clean = text.replace(/\s+/g, ' ').trim().slice(0, 600)
      if (!clean || !deps.speech) return null
      // The editor asks on every change, so it is the laptop's free voice here; the natural one reads when the video is made.
      const { samples } = await speak(clean)
      const out = Buffer.alloc(samples.length * 2)
      for (let i = 0; i < samples.length; i++)
        out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2)
      return {
        seconds: samples.length / AUDIO_RATE,
        pcm: out.toString('base64'),
        words: spokenWords.get(lineKey(clean, LAPTOP_VOICE)) ?? []
      }
    },

    async shareable(read) {
      const out: ShareablePost[] = []
      for (const post of posts.due().slice(0, 5)) {
        const link = post.link ? trackedLink(post) : ''
        const text = [fullText(post), link && !post.text.includes(post.link) ? link : '']
          .filter(Boolean)
          .join('\n\n')
        const files: ShareablePost['files'] = []
        const left: string[] = []
        let budget = SHARE_PICTURES_BYTES
        for (const path of post.media) {
          const name = basename(path)
          const type = PICTURE_TYPES[extname(path).toLowerCase()]
          const bytes = type ? await read(path).catch(() => null) : null
          if (!type || !bytes || bytes.length > budget) {
            left.push(name)
            continue
          }
          budget -= bytes.length
          files.push({ name, type, data: bytes.toString('base64') })
        }
        out.push({ id: post.id, platform: PLATFORM_INFO[post.platform].label, text, files, left })
      }
      return out
    },

    tick() {
      if (deps.locked?.()) return
      try {
        const due = posts.takeDue()
        if (due.length) deps.onRemind?.(due)
      } catch (error) {
        deps.onError?.(error, { what: 'post reminders' })
      }
      // Sequences mail new subscribers by themselves, at most once an hour.
      void mail.runSequences()
    },

    start() {
      if (timer) return
      timer = setInterval(() => service.tick(), REMIND_TICK_MS)
      timer.unref?.()
      queueMicrotask(() => service.tick())
    },

    stop() {
      if (timer) clearInterval(timer)
      timer = null
      void preview.close()
    }
  }
  return service
}
