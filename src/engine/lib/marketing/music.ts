/**
 * The music under a video, read and ready to mix (decisions §114): one of
 * our own beds, made here, or the user's own sound file from the allowed
 * folders. A WAV is read as it is; MP3, M4A and Ogg are opened by the
 * laptop's own Edge or Chrome, which already knows them, so no decoder is
 * shipped (and no FFmpeg, decisions §62).
 */
import { readFileSync } from 'node:fs'

import type { Browser } from 'playwright-core'

import { MarketingError, launchLocalBrowser } from './brand'
import { findFont, playNotes, readShelf } from './music-font'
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
import {
  MUSIC_MOODS,
  arrange,
  fitTrack,
  moodFor,
  pickShelf,
  shelfCredit
} from '../../../shared/music-moods'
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
  /**
   * The music made again for a video whose length and scene changes are now
   * known (decisions §117.9): a mood lifts at a turn and lands with the last
   * frame, a shelf track is cut or repeated to fit. Without it, `samples` is used.
   */
  fit?: (seconds: number, turns: number[], signal?: AbortSignal) => Promise<Float32Array>
  /** Who made it and under what licence, for a track of the shelf. */
  credit?: string
}

export interface MusicDeps {
  launch?: () => Promise<Browser>
  /** The folders a sound font and the shelf's files are looked for in. */
  musicDirs?: string[]
  /** The caller will ask `fit` for the sound; a mood is then not played twice. */
  later?: boolean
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

/** A sound file's bytes as samples: one channel at `AUDIO_RATE`, levelled, at most what a video can use. */
async function decodeMusic(
  name: string,
  bytes: Buffer,
  most: number,
  launch: () => Promise<Browser>
): Promise<Float32Array> {
  if (bytes.length > MAX_MUSIC_BYTES)
    throw new MarketingError(
      `"${name}" is ${Math.round(bytes.length / 1_000_000)} MB; music for a video is at most ${MAX_MUSIC_BYTES / 1_000_000} MB.`
    )
  let samples: Float32Array
  try {
    if (/\.wav$/i.test(name)) {
      const wav = readWav(bytes)
      samples = resample(wav.samples, wav.rate, AUDIO_RATE)
    } else samples = await decodeInBrowser(bytes, launch, most)
  } catch (error) {
    throw new MarketingError(
      `"${name}" couldn’t be read as music (${(error as Error).message.slice(0, 120)}). A WAV, MP3, M4A or Ogg file works.`
    )
  }
  if (samples.length < AUDIO_RATE)
    throw new MarketingError(`"${name}" is under a second long; that is no music for a video.`)
  return level(samples.subarray(0, Math.round(MAX_MUSIC_SECONDS * AUDIO_RATE)))
}

/** Whole bars of four where there are that many, so a repeat keeps the beat. */
function wholeBars(samples: Float32Array, beat: Beat | null): number {
  const length = samples.length / AUDIO_RATE
  const every = beat ? 60 / beat.bpm : 0
  return every && length > every * 8 ? Math.floor(length / (every * 4)) * every * 4 : length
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
  deps: MusicDeps = {}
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
  const dirs = deps.musicDirs ?? []
  if (music.kind === 'mood') {
    const score = MUSIC_MOODS[music.id]
    const font = findFont(dirs)
    let played = !!font
    const make = async (
      length: number,
      turns: number[],
      signal?: AbortSignal
    ): Promise<Float32Array> => {
      // A little more than the video, so the last chord rings into silence and nothing repeats.
      if (font)
        try {
          return await playNotes(arrange(score, length, turns), length + 0.3, font, signal)
        } catch (error) {
          if (signal?.aborted) throw error
          // A sound font that can't be read is no reason for a video without music.
          played = false
        }
      return makeBed(score.fallback, length + 0.5, AUDIO_RATE, score.bpm)
    }
    const samples = deps.later ? new Float32Array(0) : await make(seconds, [])
    return {
      samples,
      beat: { bpm: score.bpm, first: 0 },
      loop: Math.max(1, samples.length / AUDIO_RATE),
      label: `${score.label} (made by the app${played ? '' : ', its simple sound'})`,
      fit: make
    }
  }
  if (music.kind === 'shelf') {
    const shelf = readShelf(dirs).filter((t) => t.path)
    const track = music.id
      ? shelf.find((t) => t.id === music.id)
      : pickShelf(shelf, moodFor(style), seconds)
    // A track that isn't on this laptop: the mood it would have had, so the video still has music.
    if (!track?.path) {
      const want = readShelf(dirs).find((t) => t.id === music.id)?.moods[0] ?? moodFor(style)
      const instead = await readMusic(want, style, seconds, load, deps)
      return instead
        ? { ...instead, label: `${instead.label}; the track asked for isn’t on this laptop` }
        : null
    }
    const samples = await decodeMusic(
      track.file,
      readFileSync(track.path),
      MAX_MUSIC_SECONDS,
      deps.launch ?? launchLocalBrowser
    )
    const heard = track.bpm ? null : findBeat(samples)
    const beat: Beat | null = track.bpm
      ? { bpm: track.bpm, first: track.first ?? 0 }
      : heard
        ? { bpm: heard.bpm, first: heard.first }
        : null
    return {
      samples,
      beat,
      loop: track.loop ? track.loop[1] : wholeBars(samples, beat),
      label: `${track.title} by ${track.author} (${track.licence})`,
      credit: shelfCredit(track),
      fit: async (length) => fitTrack(samples, length + 0.3, AUDIO_RATE, track.loop)
    }
  }
  const name = music.path.split(/[\\/]/).pop() ?? music.path
  const samples = await decodeMusic(
    name,
    await load(music.path),
    Math.min(MAX_MUSIC_SECONDS, seconds + 1),
    deps.launch ?? launchLocalBrowser
  )
  const beat = findBeat(samples)
  return {
    samples,
    beat: beat ? { bpm: beat.bpm, first: beat.first } : null,
    loop: wholeBars(samples, beat),
    label: name
  }
}
