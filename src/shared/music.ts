/**
 * Music under a video, and its beat (decisions §114).
 *
 * Two sources, neither with a licence to worry about: four beds made here by
 * our own code (a drum, a bass, a pad and a plucked line, written as numbers:
 * no recording and no sample of anyone's is in them), and the user's own
 * file. A bed's beat is known exactly; a file's beat is found by `findBeat`.
 *
 * All of it is plain arithmetic on samples, so the engine and the editor's
 * preview make the same sound. The beat finder is our own code; the method
 * (how much the spectrum grows from one moment to the next, then the tempo
 * that best explains those peaks) is the one librosa documents (ISC,
 * SOURCES.md), read as an idea and not copied.
 */
import { AUDIO_RATE, FPS, type LookStyle } from './video'
import { MUSIC_MOODS } from './music-moods'

/** The beat of a track: how long one beat is, and when the first one falls. */
export interface Beat {
  /** Beats a minute. */
  bpm: number
  /** Seconds from the track's start to its first beat. */
  first: number
}

export interface MusicBed {
  id: string
  label: string
  about: string
  bpm: number
}

/** How a bed is played: its chords, and where each instrument hits in a bar of sixteen steps. */
interface BedScore {
  /** One chord a bar, as MIDI notes, low to high. */
  chords: number[][]
  /** Steps (0 to 15) of a bar. */
  kick: number[]
  clap: number[]
  hat: number[]
  bass: number[]
  pluck: number[]
  /** How loud each is, 0 to 1. */
  mix: { kick: number; clap: number; hat: number; bass: number; pad: number; pluck: number }
  /** How long a plucked note rings, in seconds. */
  ring: number
}

export const MUSIC_BEDS: Record<string, MusicBed> = {
  steady: {
    id: 'steady',
    label: 'Steady',
    about: 'An even, light beat with a warm pad. For most products.',
    bpm: 104
  },
  drive: {
    id: 'drive',
    label: 'Drive',
    about: 'Four on the floor and a pushing bass. For launches and offers.',
    bpm: 124
  },
  soft: {
    id: 'soft',
    label: 'Soft',
    about: 'Slow and open, almost no drums. For services and calm brands.',
    bpm: 84
  },
  bright: {
    id: 'bright',
    label: 'Bright',
    about: 'Quick plucked notes and a clap. For lively, playful videos.',
    bpm: 116
  }
}
export const MUSIC_BED_IDS = Object.keys(MUSIC_BEDS)

const SCORES: Record<string, BedScore> = {
  steady: {
    chords: [
      [53, 57, 60, 64],
      [48, 55, 60, 64],
      [55, 59, 62, 67],
      [57, 60, 64, 67]
    ],
    kick: [0, 8, 10],
    clap: [4, 12],
    hat: [2, 6, 10, 14],
    bass: [0, 6, 8, 14],
    pluck: [0, 3, 6, 10, 12],
    mix: { kick: 0.8, clap: 0.28, hat: 0.1, bass: 0.42, pad: 0.5, pluck: 0.26 },
    ring: 0.24
  },
  drive: {
    chords: [
      [52, 55, 59, 64],
      [48, 55, 60, 64],
      [55, 59, 62, 67],
      [50, 57, 62, 66]
    ],
    kick: [0, 4, 8, 12],
    clap: [4, 12],
    hat: [2, 6, 10, 14, 15],
    bass: [0, 2, 4, 6, 8, 10, 12, 14],
    pluck: [0, 3, 6, 8, 11, 14],
    mix: { kick: 0.95, clap: 0.34, hat: 0.14, bass: 0.5, pad: 0.36, pluck: 0.24 },
    ring: 0.16
  },
  soft: {
    chords: [
      [50, 57, 61, 66],
      [47, 54, 57, 62],
      [43, 50, 54, 59],
      [45, 52, 57, 61]
    ],
    kick: [0, 8],
    clap: [],
    hat: [4, 12],
    bass: [0, 8],
    pluck: [2, 6, 10],
    mix: { kick: 0.5, clap: 0, hat: 0.05, bass: 0.36, pad: 0.7, pluck: 0.22 },
    ring: 0.5
  },
  bright: {
    chords: [
      [48, 55, 60, 64],
      [55, 59, 62, 67],
      [57, 60, 64, 69],
      [53, 57, 60, 65]
    ],
    kick: [0, 6, 8],
    clap: [4, 12],
    hat: [2, 6, 10, 14],
    bass: [0, 4, 6, 8, 12, 14],
    pluck: [0, 2, 4, 6, 8, 10, 12, 14],
    mix: { kick: 0.85, clap: 0.36, hat: 0.12, bass: 0.42, pad: 0.34, pluck: 0.3 },
    ring: 0.14
  }
}

const LOOK_BEDS: Record<LookStyle, string> = {
  clear: 'steady',
  bold: 'drive',
  calm: 'soft',
  lively: 'bright'
}

/** The bed a look comes with. */
export function bedOfLook(style: LookStyle | undefined): string {
  return LOOK_BEDS[style ?? 'clear'] ?? 'steady'
}

export const MUSIC_FILE = /\.(wav|mp3|m4a|ogg)$/i
/** A video is at most a few minutes; a longer file is cut to this. */
export const MAX_MUSIC_SECONDS = 600

/** A track of the shelf is named "shelf:" and its id; "shelf" alone lets the app pick one (decisions §117.9). */
export const SHELF_ID = /^shelf(?::([a-z0-9][a-z0-9-]{0,59}))?$/

export type MusicChoice =
  | { kind: 'none' }
  | { kind: 'bed'; id: string }
  /** One of the moods of `music-moods.ts`, played through a sound font where there is one. */
  | { kind: 'mood'; id: string }
  /** A track of the shelf; with no id, the one that suits the video. */
  | { kind: 'shelf'; id: string | null }
  | { kind: 'file'; path: string }

/**
 * What a video's "music" says: nothing, one of our beds, one of our moods, a
 * track of the shelf, or a file of the user's. Anything else is no music.
 */
export function musicOf(value: unknown, style?: LookStyle): MusicChoice {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === 'auto') return { kind: 'bed', id: bedOfLook(style) }
  if (text in MUSIC_BEDS) return { kind: 'bed', id: text }
  const lower = text.toLowerCase()
  // "lo-fi" is how people write it.
  const mood = lower === 'lo-fi' ? 'lofi' : lower
  if (mood in MUSIC_MOODS) return { kind: 'mood', id: mood }
  const shelf = SHELF_ID.exec(lower)
  if (shelf) return { kind: 'shelf', id: shelf[1] ?? null }
  if (MUSIC_FILE.test(text) && text.length <= 500) return { kind: 'file', path: text }
  return { kind: 'none' }
}

/** A music choice as it is kept with a video; undefined for none. */
export function musicText(music: MusicChoice): string | undefined {
  if (music.kind === 'bed' || music.kind === 'mood') return music.id
  if (music.kind === 'shelf') return music.id ? `shelf:${music.id}` : 'shelf'
  if (music.kind === 'file') return music.path
  return undefined
}

/** The beat every designed scene is given when a video has no music: two a second. */
export const DEFAULT_BEAT: Beat = { bpm: 120, first: 0 }

/** The beat of a video's music where it is known without hearing it; null for a file or none. */
export function beatOfMusic(value: unknown, style?: LookStyle): Beat | null {
  const music = musicOf(value, style)
  if (music.kind === 'bed') return { bpm: MUSIC_BEDS[music.id].bpm, first: 0 }
  // A mood keeps its own tempo whether a sound font plays it or one of the beds does.
  if (music.kind === 'mood') return { bpm: MUSIC_MOODS[music.id].bpm, first: 0 }
  return null
}

/** When the beats fall between two moments (seconds from the track's start). */
export function beatTimes(beat: Beat, from: number, to: number): number[] {
  const every = 60 / beat.bpm
  if (!(every > 0.05)) return []
  const out: number[] = []
  for (let k = Math.ceil((from - beat.first) / every - 1e-6); ; k++) {
    const t = beat.first + k * every
    if (t > to + 1e-6 || out.length > 4000) break
    if (t >= from - 1e-6) out.push(Math.round(Math.max(from, t) * 1000) / 1000)
  }
  return out
}

/**
 * Where a scene should end so the cut falls on a beat: the beat nearest to
 * where it would have ended, but never before `least` (its voice must finish)
 * and never less than a beat and a half after it began.
 */
export function cutOnBeat(beat: Beat, start: number, end: number, least: number): number {
  const every = 60 / beat.bpm
  if (!(every > 0.05)) return end
  const floor = Math.max(least, start + Math.min(1, every * 1.5))
  let k = Math.round((end - beat.first) / every)
  while (beat.first + k * every < floor - 1e-6) k++
  const at = beat.first + k * every
  // Whole frames, so scenes never drift from the picture.
  return Math.round(at * FPS) / FPS
}

// ------------------------------------------------------------------ the beds

/** The same numbers every time: a small generator for the drums' hiss. */
function noise(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1
  }
}

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12)
const TAU = Math.PI * 2

/**
 * A bed, as one channel of samples. It starts on a beat, repeats its four
 * chords for as long as asked, and is the same every time it is made.
 */
export function makeBed(
  id: string,
  seconds: number,
  rate = AUDIO_RATE,
  /** Another tempo than the bed's own: a mood played by a bed keeps the mood's beat (decisions §117.9). */
  tempo?: number
): Float32Array {
  const bed = MUSIC_BEDS[id] ?? MUSIC_BEDS.steady
  const bpm = tempo && tempo >= 40 && tempo <= 220 ? tempo : bed.bpm
  const score = SCORES[bed.id]
  const length = Math.max(0, Math.round(Math.min(seconds, MAX_MUSIC_SECONDS) * rate))
  const out = new Float32Array(length)
  if (!length) return out
  const step = 60 / bpm / 4
  const bar = step * 16
  const bars = Math.ceil(seconds / bar)
  const hiss = noise(117)
  const plucked = new Float32Array(length)

  /** Add one sound at a moment; `voice(t)` is its wave, t in seconds from its start. */
  const add = (
    into: Float32Array,
    at: number,
    lasts: number,
    level: number,
    voice: (t: number, i: number) => number
  ): void => {
    const from = Math.round(at * rate)
    const n = Math.min(Math.round(lasts * rate), length - from)
    for (let i = 0; i < n; i++) into[from + i] += level * voice(i / rate, i)
  }

  for (let b = 0; b < bars; b++) {
    const chord = score.chords[b % score.chords.length]
    const start = b * bar
    // Every fourth bar the drums drop their last hits, so the loop breathes.
    const turn = b % 4 === 3

    for (const s of score.kick) {
      if (turn && s > 8) continue
      add(out, start + s * step, 0.32, score.mix.kick, (t) => {
        // A low thump whose pitch falls fast.
        const phase = TAU * (46 * t + (70 / 28) * (1 - Math.exp(-28 * t)))
        return Math.sin(phase) * Math.exp(-9 * t) * Math.min(1, t * 900)
      })
    }
    for (const s of score.clap) {
      let last = 0
      add(out, start + s * step, 0.2, score.mix.clap, (t) => {
        const raw = hiss()
        // The hiss with its low end taken off, and a short body under it.
        const high = raw - last
        last = raw * 0.6 + last * 0.4
        return high * 0.7 * Math.exp(-26 * t) + Math.sin(TAU * 190 * t) * 0.35 * Math.exp(-34 * t)
      })
    }
    for (const s of score.hat) {
      let last = 0
      add(out, start + s * step, 0.06, score.mix.hat, (t) => {
        const raw = hiss()
        const high = raw - last
        last = raw
        return high * Math.exp(-70 * t)
      })
    }
    for (const s of score.bass) {
      const f = hz(chord[0] - 12)
      add(out, start + s * step, step * 1.9, score.mix.bass, (t) => {
        const env = Math.min(1, t * 260) * Math.exp(-5.5 * t)
        return (Math.sin(TAU * f * t) + 0.32 * Math.sin(TAU * 2 * f * t)) * env
      })
    }
    // The pad: the chord held for the bar, coming in and going out softly.
    for (const [n, note] of chord.entries()) {
      const f = hz(note)
      add(out, start, bar + 0.25, (score.mix.pad * 0.16) / Math.sqrt(chord.length / 3), (t) => {
        const env = Math.min(1, t / 0.35) * Math.min(1, Math.max(0, (bar + 0.25 - t) / 0.3))
        return (
          (Math.sin(TAU * f * t) +
            0.6 * Math.sin(TAU * f * 1.004 * t + n) +
            0.25 * Math.sin(TAU * f * 2 * t + n * 2)) *
          env
        )
      })
    }
    // The plucked line walks up and down the chord, an octave above it.
    for (const [k, s] of score.pluck.entries()) {
      const order = [0, 2, 1, 3, 2, 1, 3, 0]
      const note = chord[order[(k + b) % order.length] % chord.length] + 12
      const f = hz(note)
      add(plucked, start + s * step, score.ring * 4, score.mix.pluck * 0.5, (t) => {
        const env = Math.min(1, t * 500) * Math.exp(-t / score.ring)
        // Between a sine and a triangle: clear, not sharp.
        return (
          (Math.sin(TAU * f * t) +
            0.33 * Math.sin(TAU * 3 * f * t) * Math.exp(-t * 9) +
            0.2 * Math.sin(TAU * 2 * f * t)) *
          env
        )
      })
    }
  }

  // The plucked line echoes three steps later, twice, quieter each time.
  const delay = Math.round(step * 3 * rate)
  for (let i = 0; i < length; i++) {
    const echo = i >= delay ? plucked[i - delay] * 0.34 : 0
    plucked[i] += echo
    out[i] += plucked[i]
  }

  // One level for every bed: the loudest moment sits just under full.
  let peak = 0
  for (let i = 0; i < length; i++) {
    out[i] = Math.tanh(out[i] * 1.1)
    peak = Math.max(peak, Math.abs(out[i]))
  }
  const gain = peak > 0 ? 0.9 / peak : 1
  for (let i = 0; i < length; i++) out[i] *= gain
  return out
}

// ------------------------------------------------------------------ the mix

/** How loud music is under a voice, and with none (decisions §112.8: about 0.14 of full). */
export const MUSIC_UNDER_VOICE = 0.14
export const MUSIC_ALONE = 0.42
/** Between two spoken lines the music comes up to this, and dips again as the voice returns. */
export const MUSIC_BETWEEN = 0.3

/**
 * How loud the music is at each moment under a voice: down while it speaks, up
 * in the gaps between lines. It dips quickly and comes back slowly, so no word
 * starts under loud music. One value every hundredth of a second.
 */
export function duckLevels(voice: Float32Array, rate = AUDIO_RATE): Float32Array {
  const hop = Math.max(1, Math.round(rate / 100))
  const n = Math.ceil(voice.length / hop)
  const speaking = new Uint8Array(n)
  for (let k = 0; k < n; k++) {
    let peak = 0
    for (let i = k * hop; i < Math.min(voice.length, (k + 1) * hop); i++)
      peak = Math.max(peak, Math.abs(voice[i]))
    if (peak > 0.02) speaking[k] = 1
  }
  // The music is already down a quarter of a second before a word, and stays down as long after one.
  const wanted = new Float32Array(n).fill(MUSIC_BETWEEN)
  for (let k = 0; k < n; k++)
    if (speaking[k])
      for (let j = Math.max(0, k - 25); j <= Math.min(n - 1, k + 25); j++)
        wanted[j] = MUSIC_UNDER_VOICE
  const levels = new Float32Array(n)
  let now = wanted[0] ?? MUSIC_UNDER_VOICE
  for (let k = 0; k < n; k++) {
    // Down in about a tenth of a second, back up in about half a second.
    now += (wanted[k] - now) * (wanted[k] < now ? 0.25 : 0.05)
    levels[k] = now
  }
  return levels
}

/**
 * The video's one sound track: the voice, if any, with the music under it.
 * The music starts with the video, comes in over a third of a second, is
 * repeated if the video is longer than it, and goes out over the last second
 * and a bit.
 */
export function mixMusic(
  voice: Float32Array | null,
  music: Float32Array,
  seconds: number,
  rate = AUDIO_RATE,
  /** Where in the music a repeat starts again, in seconds (a whole number of bars). */
  loop?: number
): Float32Array {
  const length = voice ? voice.length : Math.ceil(seconds * rate)
  const out = new Float32Array(length)
  if (voice) out.set(voice)
  if (!music.length || !length) return out
  const levels = voice ? duckLevels(voice, rate) : null
  const hop = Math.max(1, Math.round(rate / 100))
  const again = Math.max(
    1,
    Math.min(music.length, Math.round((loop ?? music.length / rate) * rate))
  )
  const rise = Math.round(0.35 * rate)
  const fall = Math.round(Math.min(1.3, seconds / 4) * rate)
  for (let i = 0; i < length; i++) {
    const sample = i < music.length ? music[i] : music[i % again]
    const fade = Math.min(1, i / rise, (length - 1 - i) / Math.max(1, fall))
    const level = levels ? (levels[Math.floor(i / hop)] ?? MUSIC_UNDER_VOICE) : MUSIC_ALONE
    const mixed = out[i] + sample * level * Math.max(0, fade)
    out[i] = mixed > 1 ? 1 : mixed < -1 ? -1 : mixed
  }
  return out
}

// ------------------------------------------------------------ sound effects

/** The small sounds a video can have (decisions §115): all made here, none recorded. */
export type SoundKind = 'whoosh' | 'click'
export interface SoundCue {
  /** Seconds into the video. */
  at: number
  kind: SoundKind
}
/** How loud each is in the mix: under the voice, over the music. */
export const SOUND_LEVEL: Record<SoundKind, number> = { whoosh: 0.2, click: 0.34 }

/**
 * A small sound as samples, the same every time. A whoosh is air: hiss whose
 * brightness rises and falls, for a cut. A click is a mouse button: a tick and
 * a short knock after it.
 */
export function makeSound(kind: SoundKind, rate = AUDIO_RATE): Float32Array {
  const raw = rawSound(kind, rate)
  // Each at the same peak, so its level in the mix is what `SOUND_LEVEL` says.
  let peak = 0
  for (const v of raw) peak = Math.max(peak, Math.abs(v))
  if (peak > 0) for (let i = 0; i < raw.length; i++) raw[i] = (raw[i] / peak) * 0.9
  return raw
}

function rawSound(kind: SoundKind, rate: number): Float32Array {
  const hiss = noise(kind === 'whoosh' ? 9173 : 4421)
  if (kind === 'whoosh') {
    const n = Math.round(0.34 * rate)
    const out = new Float32Array(n)
    let low = 0
    let lower = 0
    for (let i = 0; i < n; i++) {
      const p = i / n
      // Brighter towards the middle of the move, then away again; loudest a little after the middle.
      const open = 0.02 + 0.34 * Math.sin(Math.PI * Math.min(1, p * 1.15)) ** 2
      low += (hiss() - low) * open
      lower += (low - lower) * 0.02
      out[i] = (low - lower) * Math.sin(Math.PI * p) ** 2 * 1.6
    }
    return out
  }
  const n = Math.round(0.07 * rate)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / rate
    const tick = hiss() * Math.exp(-t * 900) * 0.5
    const knock = Math.sin(TAU * 1900 * t) * Math.exp(-t * 160) * 0.5
    const body =
      t > 0.012 ? Math.sin(TAU * 620 * (t - 0.012)) * Math.exp(-(t - 0.012) * 110) * 0.4 : 0
    out[i] = tick + knock + body
  }
  return out
}

/** The track with each small sound added where it is cued; a new track, never louder than full. */
export function mixSounds(track: Float32Array, cues: SoundCue[], rate = AUDIO_RATE): Float32Array {
  const out = Float32Array.from(track)
  const made = new Map<SoundKind, Float32Array>()
  for (const cue of cues) {
    if (!(cue.at >= 0)) continue
    if (!made.has(cue.kind)) made.set(cue.kind, makeSound(cue.kind, rate))
    const sound = made.get(cue.kind)!
    // A whoosh is centred on its cut; a click starts on its moment.
    const start = Math.round(cue.at * rate) - (cue.kind === 'whoosh' ? sound.length >> 1 : 0)
    for (let i = Math.max(0, -start); i < sound.length && start + i < out.length; i++) {
      const mixed = out[start + i] + sound[i] * SOUND_LEVEL[cue.kind]
      out[start + i] = mixed > 1 ? 1 : mixed < -1 ? -1 : mixed
    }
  }
  return out
}

// ------------------------------------------------------------ finding a beat

/** An in-place FFT of a power-of-two length; only what the beat finder needs. */
function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      const r = re[i]
      re[i] = re[j]
      re[j] = r
      const m = im[i]
      im[i] = im[j]
      im[j] = m
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const angle = -TAU / size
    const wr = Math.cos(angle)
    const wi = Math.sin(angle)
    for (let start = 0; start < n; start += size) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < half; k++) {
        const a = start + k
        const b = a + half
        const tr = re[b] * cr - im[b] * ci
        const ti = re[b] * ci + im[b] * cr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
        const next = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = next
      }
    }
  }
}

const FRAME = 1024
const HOP = 256

/**
 * How strongly something starts at each moment of a track: how much the
 * spectrum grew since the moment before, with the slow rise and fall of the
 * music taken off. One value every `HOP` samples.
 */
export function onsets(samples: Float32Array): Float32Array {
  const frames = Math.max(0, Math.floor((samples.length - FRAME) / HOP) + 1)
  const flux = new Float32Array(frames)
  const window = new Float32Array(FRAME)
  for (let i = 0; i < FRAME; i++) window[i] = 0.5 - 0.5 * Math.cos((TAU * i) / (FRAME - 1))
  const re = new Float32Array(FRAME)
  const im = new Float32Array(FRAME)
  const weight = new Float32Array(FRAME / 2)
  for (let k = 0; k < FRAME / 2; k++) weight[k] = 1 / (1 + Math.pow(k / 5, 2))
  let before = new Float32Array(FRAME / 2)
  let now = new Float32Array(FRAME / 2)
  for (let f = 0; f < frames; f++) {
    const at = f * HOP
    for (let i = 0; i < FRAME; i++) {
      re[i] = samples[at + i] * window[i]
      im[i] = 0
    }
    fft(re, im)
    let sum = 0
    for (let k = 1; k < FRAME / 2; k++) {
      // Loudness as the ear takes it: a quiet sound starting counts too.
      const loud = Math.log1p(40 * Math.hypot(re[k], im[k]))
      now[k] = loud
      const grew = loud - before[k]
      // The beat is carried low (a drum, a bass); a hiss up high fills many more
      // bins and would otherwise outvote it and put the beat on the off-beat.
      if (grew > 0) sum += grew * weight[k]
    }
    flux[f] = sum
    const swap = before
    before = now
    now = swap
  }
  // Take off what the moments around have in common, and keep what stands out.
  const out = new Float32Array(frames)
  const reach = 12
  for (let f = 0; f < frames; f++) {
    let mean = 0
    let n = 0
    for (let k = Math.max(0, f - reach); k <= Math.min(frames - 1, f + reach); k++) {
      mean += flux[k]
      n++
    }
    out[f] = Math.max(0, flux[f] - mean / n)
  }
  // A start is a spike one value wide; spread it a little, so a beat that falls
  // between two values still finds it.
  const wide = new Float32Array(frames)
  for (let f = 0; f < frames; f++)
    wide[f] =
      out[f] * 0.4 +
      ((out[f - 1] ?? 0) + (out[f + 1] ?? 0)) * 0.22 +
      ((out[f - 2] ?? 0) + (out[f + 2] ?? 0)) * 0.08
  return wide
}

/**
 * The beat of a track, or null when it has none we can trust (speech, a
 * drone, silence). Looks at the first ninety seconds.
 */
export function findBeat(
  samples: Float32Array,
  rate = AUDIO_RATE
): (Beat & { sure: number }) | null {
  const part = samples.subarray(0, Math.min(samples.length, Math.round(90 * rate)))
  const env = onsets(part)
  const n = env.length
  const perSecond = rate / HOP
  if (n < perSecond * 4) return null
  let total = 0
  for (let i = 0; i < n; i++) total += env[i]
  if (!(total > 0)) return null

  /** The envelope between two of its values. */
  const at = (x: number): number => {
    const i = Math.floor(x)
    if (i < 0 || i + 1 >= n) return 0
    return env[i] + (env[i + 1] - env[i]) * (x - i)
  }
  /** How well a beat of this length, starting here, lands on what starts in the track. */
  const comb = (period: number, phase: number): number => {
    let sum = 0
    let count = 0
    for (let x = phase; x < n - 1; x += period) {
      sum += at(x)
      count++
    }
    return count ? sum / count : 0
  }
  /** The best start for a beat length, and how well it does. */
  const best = (period: number): { score: number; phase: number } => {
    let top = { score: -1, phase: 0 }
    // Every start, one value apart: a coarser search steps over the spikes.
    const steps = Math.ceil(period)
    for (let s = 0; s < steps; s++) {
      const phase = (s / steps) * period
      const score = comb(period, phase)
      if (score > top.score) top = { score, phase }
    }
    return top
  }

  // Every tempo from 70 to 180 a minute, a little in favour of the middle.
  let pick = { score: -1, period: 0, phase: 0, raw: 0 }
  for (let bpm = 70; bpm <= 180; bpm += 0.5) {
    const period = (60 / bpm) * perSecond
    const found = best(period)
    const lean = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 112) / 0.85, 2))
    if (found.score * lean > pick.score)
      pick = { score: found.score * lean, period, phase: found.phase, raw: found.score }
  }
  if (!pick.period) return null
  // Then finely around it: over a minute a hundredth of a beat adds up.
  let fine = pick
  for (let d = -0.02; d <= 0.02 + 1e-9; d += 0.0005) {
    const period = pick.period * (1 + d)
    const found = best(period)
    if (found.score > fine.raw)
      fine = { score: found.score, period, phase: found.phase, raw: found.score }
  }
  const mean = total / n
  const sure = mean > 0 ? fine.raw / mean : 0
  // A real beat lands on several times what an average moment holds.
  if (sure < 2.2) return null
  // And on most of its beats, not on one loud start.
  let hits = 0
  let beats = 0
  for (let x = fine.phase; x < n - 1; x += fine.period) {
    beats++
    if (at(x) > mean * 1.5) hits++
  }
  if (beats < 6 || hits / beats < 0.5) return null
  const every = fine.period / perSecond
  // A start shows up when it is about three quarters of the way into a window (measured on our beds).
  let first = (fine.phase * HOP + FRAME * 0.75) / rate
  first -= Math.floor(first / every) * every
  return {
    bpm: Math.round((60 / every) * 100) / 100,
    first: Math.round(first * 1000) / 1000,
    sure: Math.round(sure * 100) / 100
  }
}
