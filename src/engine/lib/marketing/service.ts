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
import { basename, extname } from 'node:path'

import { getMeta, setMeta, type Db } from '../db'
import type { MemoryStore } from '../../memory'
import { readWav, resample } from '../speech'
import {
  MarketingError,
  cleanMarketingBrand,
  describeBrand,
  hasBrand,
  readSite,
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
import {
  AUDIO_RATE,
  VIDEO_FORMATS,
  checkVideo,
  mixVoice,
  renderVideo,
  sceneLook,
  timeline,
  type RenderDeps,
  type RenderedVideo,
  type VideoLook,
  type VideoSpec
} from './video'
import { checkProject, createVideoStore, type VideoProject, type VideoStore } from './videos'
import { checkScenePage, type SceneCheck } from './scene-check'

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

export interface MadeVideo extends RenderedVideo {
  /** How many scenes were read aloud. */
  voiced: number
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
  /**
   * Make a video. `load` reads a picture by the path the scene gave: the
   * caller decides what may be read (a tool reads through its file access).
   */
  video(
    spec: VideoSpec,
    load: (path: string) => Promise<Buffer>,
    deps?: { signal?: AbortSignal }
  ): Promise<MadeVideo>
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
  /** Saved videos and their versions, for the timeline editor (15.15). */
  videos: VideoStore
  /** A video the editor or an agent sends, checked against the brand kit's look. */
  checkProject(input: unknown): VideoProject
  /**
   * A line read aloud by the system voice, for the editor's preview: how long
   * it is, and its samples (16-bit mono at 48 kHz, base64). Null where the
   * laptop has no voice. Kept in memory, so the same words aren't read twice.
   */
  voice(text: string): Promise<{ seconds: number; pcm: string } | null>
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
  speech?: { synthesize(text: string): Promise<Buffer> } | null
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
  async function speak(text: string): Promise<Float32Array> {
    const known = spoken.get(text)
    if (known) return known
    const speech = deps.speech
    if (!speech) throw new MarketingError('There is no voice on this laptop for a voiceover.')
    const wav = readWav(await speech.synthesize(text))
    const samples = resample(wav.samples, wav.rate, AUDIO_RATE)
    spoken.set(text, samples)
    if (spoken.size > 80) spoken.delete(spoken.keys().next().value!)
    return samples
  }
  /** The brand kit as a video's look. */
  function brandLook(): Partial<VideoLook> {
    const brand = getBrand()
    return brand
      ? {
          primary: brand.primary,
          accent: brand.accent,
          font: brand.headingFont,
          name: brand.name,
          logo: brand.logo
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

    async video(spec, load, options = {}) {
      const images = new Map<string, string>()
      const clips = new Map<string, string>()
      let clipBytes = 0
      for (const scene of spec.scenes) {
        if (scene.kind === 'image' && !images.has(scene.image))
          images.set(scene.image, await dataUrl(scene.image, load))
        if (scene.kind === 'page')
          for (const path of scene.images)
            if (!images.has(path)) images.set(path, await dataUrl(path, load))
        if (scene.kind === 'clip' && !clips.has(scene.video)) {
          const bytes = await load(scene.video)
          clipBytes += bytes.length
          if (bytes.length > MAX_CLIP_BYTES || clipBytes > MAX_CLIPS_BYTES)
            throw new MarketingError(
              `"${scene.video}" is too large for a video here (40 MB a clip, 120 MB in all).`
            )
          const type = /\.webm$/i.test(scene.video) ? 'video/webm' : 'video/mp4'
          clips.set(scene.video, `data:${type};base64,${bytes.toString('base64')}`)
        }
      }
      // A logo that can't be read is left out; a scene's own picture must be there.
      const logo = spec.look.logo ? await dataUrl(spec.look.logo, load).catch(() => '') : ''

      const voices: (Float32Array | null)[] = spec.scenes.map(() => null)
      if (spec.voiceover && spec.scenes.some((s) => s.say)) {
        for (const [i, scene] of spec.scenes.entries()) {
          if (!scene.say) continue
          if (options.signal?.aborted) throw new MarketingError('The video was stopped.')
          voices[i] = await speak(scene.say)
        }
      }
      const timed = timeline(
        spec,
        voices.map((v) => (v ? v.length / AUDIO_RATE : null))
      )
      const voiced = voices.filter(Boolean).length
      const video = await renderVideo(
        spec,
        { images, clips, logo, voice: voiced ? mixVoice(timed, voices) : null, timed },
        { signal: options.signal, launch: deps.launch }
      )
      return { ...video, voiced }
    },

    async checkScene(input, load, options = {}) {
      const value = (input ?? {}) as Record<string, unknown>
      const spec = checkVideo(
        { format: value.format, scenes: [{ ...value, kind: 'page' }] },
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

    videos,
    checkProject: (input) => checkProject(input, brandLook()),

    async voice(text) {
      const clean = text.replace(/\s+/g, ' ').trim().slice(0, 600)
      if (!clean || !deps.speech) return null
      const samples = await speak(clean)
      const out = Buffer.alloc(samples.length * 2)
      for (let i = 0; i < samples.length; i++)
        out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2)
      return { seconds: samples.length / AUDIO_RATE, pcm: out.toString('base64') }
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
    }
  }
  return service
}
