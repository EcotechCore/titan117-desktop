/**
 * The music under a video, read and ready to mix (decisions §114): one of
 * our own beds, made here, or the user's own sound file from the allowed
 * folders. A WAV is read as it is; MP3, M4A and Ogg are opened by the
 * laptop's own Edge or Chrome, which already knows them, so no decoder is
 * shipped (and no FFmpeg, decisions §62).
 */
import type { Browser } from 'playwright-core'

import { MarketingError, launchLocalBrowser } from './brand'
import { OWN_ORIGIN } from './scene-host'
import { readWav, resample } from '../speech'
import {
  MAX_MUSIC_SECONDS,
  MUSIC_BEDS,
  findBeat,
  makeBed,
  musicOf,
  type Beat
} from '../../../shared/music'
import { AUDIO_RATE, type LookStyle } from '../../../shared/video'

/** A sound file is at most this large: a few minutes of MP3, or of a plain WAV. */
export const MAX_MUSIC_BYTES = 60_000_000

export interface VideoMusic {
  /** One channel at `AUDIO_RATE`. */
  samples: Float32Array
  /** Its beat, or null when none could be heard: the cuts then stay where they are. */
  beat: Beat | null
  /** Where a repeat starts again, in seconds: a whole number of beats, so the beat goes on. */
  loop: number
  /** What it is, for the user: a bed's name or the file's. */
  label: string
}

const DECODE_URL = `${OWN_ORIGIN}/titan117-sound`

/** Open a sound file with the laptop's browser: one channel at `AUDIO_RATE`, cut to what a video can use. */
async function decodeInBrowser(
  bytes: Buffer,
  launch: () => Promise<Browser>,
  seconds: number
): Promise<Float32Array> {
  const browser = await launch()
  try {
    const context = await browser.newContext()
    // The page is ours and reaches nothing: the file is handed to it as data.
    await context.route('**/*', (route) =>
      route.request().url() === DECODE_URL
        ? route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><html><head><meta charset="utf-8"><title>Titan117 sound</title></head><body></body></html>'
          })
        : route.abort('blockedbyclient')
    )
    const page = await context.newPage()
    await page.goto(DECODE_URL)
    const pcm = await page.evaluate(
      async ({ data, rate, most }) => {
        const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
        const audio = new OfflineAudioContext(1, 1, rate)
        const sound = await audio.decodeAudioData(raw.buffer)
        const n = Math.min(sound.length, Math.round(most * rate))
        const mono = new Float32Array(n)
        for (let c = 0; c < sound.numberOfChannels; c++) {
          const channel = sound.getChannelData(c)
          for (let i = 0; i < n; i++) mono[i] += channel[i] / sound.numberOfChannels
        }
        const out = new Int16Array(n)
        for (let i = 0; i < n; i++)
          out[i] = Math.max(-32768, Math.min(32767, Math.round(mono[i] * 32767)))
        const bytes = new Uint8Array(out.buffer)
        let text = ''
        for (let i = 0; i < bytes.length; i += 0x8000)
          text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        return btoa(text)
      },
      { data: bytes.toString('base64'), rate: AUDIO_RATE, most: seconds }
    )
    const buffer = Buffer.from(pcm, 'base64')
    const samples = new Float32Array(Math.floor(buffer.length / 2))
    for (let i = 0; i < samples.length; i++) samples[i] = buffer.readInt16LE(i * 2) / 32768
    return samples
  } finally {
    await browser.close().catch(() => undefined)
  }
}

/** The most of a clip's own sound that is read, in seconds. */
export const MAX_CLIP_SOUND_SECONDS = 300

export interface ClipRead {
  /** How long the clip is, in seconds; 0 when the browser couldn't tell. */
  seconds: number
  /** Its own sound, one channel at `AUDIO_RATE`, or null when it has none that can be read. */
  sound: Float32Array | null
}

/**
 * Open video clips with the laptop's browser (decisions §117.4): how long each
 * is and, where asked, its own sound. The same page as for music: ours, and it
 * reaches nothing. One browser for all of them.
 */
export async function readClips(
  clips: { bytes: Buffer; type: string; sound: boolean }[],
  launch: () => Promise<Browser> = launchLocalBrowser
): Promise<ClipRead[]> {
  if (!clips.length) return []
  const browser = await launch()
  try {
    const context = await browser.newContext()
    await context.route('**/*', (route) =>
      route.request().url() === DECODE_URL
        ? route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><html><head><meta charset="utf-8"><title>Titan117 sound</title></head><body></body></html>'
          })
        : route.abort('blockedbyclient')
    )
    const page = await context.newPage()
    await page.goto(DECODE_URL)
    const out: ClipRead[] = []
    for (const clip of clips) {
      const read = await page.evaluate(
        async ({ data, type, rate, most, wanted }) => {
          const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
          // How long it is: asked of a video element that plays it from memory.
          const seconds = await new Promise<number>((resolve) => {
            const video = document.createElement('video')
            video.muted = true
            video.preload = 'metadata'
            const done = (n: number): void => {
              URL.revokeObjectURL(video.src)
              resolve(Number.isFinite(n) ? n : 0)
            }
            video.onloadedmetadata = () => done(video.duration)
            video.onerror = () => done(0)
            setTimeout(() => done(0), 8000)
            video.src = URL.createObjectURL(new Blob([raw], { type }))
          })
          if (!wanted) return { seconds, pcm: '' }
          try {
            const audio = new OfflineAudioContext(1, 1, rate)
            const sound = await audio.decodeAudioData(raw.buffer)
            const n = Math.min(sound.length, Math.round(most * rate))
            const mono = new Float32Array(n)
            for (let c = 0; c < sound.numberOfChannels; c++) {
              const channel = sound.getChannelData(c)
              for (let i = 0; i < n; i++) mono[i] += channel[i] / sound.numberOfChannels
            }
            const ints = new Int16Array(n)
            for (let i = 0; i < n; i++)
              ints[i] = Math.max(-32768, Math.min(32767, Math.round(mono[i] * 32767)))
            const bytes = new Uint8Array(ints.buffer)
            let text = ''
            for (let i = 0; i < bytes.length; i += 0x8000)
              text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
            return { seconds, pcm: btoa(text) }
          } catch {
            // No sound in it, or none this browser can open.
            return { seconds, pcm: '' }
          }
        },
        {
          data: clip.bytes.toString('base64'),
          type: clip.type,
          rate: AUDIO_RATE,
          most: MAX_CLIP_SOUND_SECONDS,
          wanted: clip.sound
        }
      )
      const buffer = Buffer.from(read.pcm, 'base64')
      const samples = new Float32Array(Math.floor(buffer.length / 2))
      let peak = 0
      for (let i = 0; i < samples.length; i++) {
        samples[i] = buffer.readInt16LE(i * 2) / 32768
        peak = Math.max(peak, Math.abs(samples[i]))
      }
      // A track of nothing but silence is no sound to keep.
      out.push({ seconds: read.seconds, sound: peak > 0.003 ? samples : null })
    }
    return out
  } finally {
    await browser.close().catch(() => undefined)
  }
}

/** A file's samples brought to one level: its loudest moment just under full, as our beds are. */
function level(samples: Float32Array): Float32Array {
  let peak = 0
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]))
  if (!(peak > 0.001)) return samples
  const gain = 0.9 / peak
  const out = new Float32Array(samples.length)
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] * gain
  return out
}

/**
 * The music a video asks for, long enough for `seconds` of it; null when it
 * asks for none. A file that can't be read throws, saying which and why.
 */
export async function readMusic(
  choice: unknown,
  style: LookStyle | undefined,
  seconds: number,
  load: (path: string) => Promise<Buffer>,
  deps: { launch?: () => Promise<Browser> } = {}
): Promise<VideoMusic | null> {
  const music = musicOf(choice, style)
  if (music.kind === 'none') return null
  if (music.kind === 'bed') {
    const bed = MUSIC_BEDS[music.id]
    const samples = makeBed(bed.id, seconds + 0.5)
    return {
      samples,
      beat: { bpm: bed.bpm, first: 0 },
      loop: samples.length / AUDIO_RATE,
      label: `${bed.label} (made by the app)`
    }
  }
  const name = music.path.split(/[\\/]/).pop() ?? music.path
  const bytes = await load(music.path)
  if (bytes.length > MAX_MUSIC_BYTES)
    throw new MarketingError(
      `"${name}" is ${Math.round(bytes.length / 1_000_000)} MB; music for a video is at most ${MAX_MUSIC_BYTES / 1_000_000} MB.`
    )
  const most = Math.min(MAX_MUSIC_SECONDS, seconds + 1)
  let samples: Float32Array
  try {
    if (/\.wav$/i.test(music.path)) {
      const wav = readWav(bytes)
      samples = resample(wav.samples, wav.rate, AUDIO_RATE)
    } else samples = await decodeInBrowser(bytes, deps.launch ?? launchLocalBrowser, most)
  } catch (error) {
    throw new MarketingError(
      `"${name}" couldn’t be read as music (${(error as Error).message.slice(0, 120)}). A WAV, MP3, M4A or Ogg file works.`
    )
  }
  if (samples.length < AUDIO_RATE)
    throw new MarketingError(`"${name}" is under a second long; that is no music for a video.`)
  samples = level(samples.subarray(0, Math.round(MAX_MUSIC_SECONDS * AUDIO_RATE)))
  const beat = findBeat(samples)
  const length = samples.length / AUDIO_RATE
  const every = beat ? 60 / beat.bpm : 0
  return {
    samples,
    beat: beat ? { bpm: beat.bpm, first: beat.first } : null,
    // Whole bars of four where there are that many, so a repeat keeps the beat.
    loop: every && length > every * 8 ? Math.floor(length / (every * 4)) * every * 4 : length,
    label: name
  }
}
