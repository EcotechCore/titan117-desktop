/**
 * Music by mood, and a shelf of tracks (decisions §117.9).
 *
 * **A mood** is a small score of ours: a tempo, a key, a row of chords and
 * what a drum kit, a bass, keys, a pad and a lead play in a bar. `arrange`
 * turns it into notes for one video: it starts thin, fills in, lifts where the
 * video turns, and lands on the home chord so the last note rings out before
 * the last frame. The notes are played through a sound font by the engine
 * (`music-font.ts`); with no sound font on the laptop the mood is played by
 * one of the four beds of `music.ts` at the mood's tempo. Every note is
 * written here by us: nothing is recorded or copied from anyone's music.
 *
 * **The shelf** is a list of tracks other people gave to the public domain
 * (CC0), each with the page it came from, its licence and the day that page
 * was read. A track is offered only when its file is on the laptop.
 *
 * All of it is plain arithmetic, so the engine and the tests see the same notes.
 */
import type { LookStyle } from './video'

// ------------------------------------------------------------------ a score

/** The channels a mood plays on; drums are on 9, as General MIDI has them. */
export const CH = { bass: 0, keys: 1, pad: 2, lead: 3, drums: 9 } as const

/** Drum notes of General MIDI that the scores use. */
export const DRUM = {
  kick: 36,
  rim: 37,
  snare: 38,
  clap: 39,
  hat: 42,
  openHat: 46,
  tom: 45,
  crash: 49,
  ride: 51,
  tambourine: 54,
  shaker: 70
} as const

export interface MoodScore {
  id: string
  label: string
  /** For the user and the agent: what it is like and what it suits. */
  about: string
  /** Beats a minute. */
  bpm: number
  /** The home note, as MIDI (48 is the C below middle C). */
  root: number
  minor: boolean
  /** One chord a bar, as a step of the scale (1 is home, 5 the one that leads home). */
  bars: number[]
  /** The chords after the turn, when they differ. */
  lift?: number[]
  /** Chords of four notes, not three. */
  sevenths?: boolean
  /** How late every second sixteenth falls, as a part of a step (0 to 0.3). */
  swing?: number
  /** The instruments, as General MIDI programs counted from 0. */
  voices: { bass: number; keys: number; pad: number; lead: number }
  /** Steps (0 to 15) of a bar where each drum hits. */
  drums: {
    kick: number[]
    snare: number[]
    hat: number[]
    /** The drum that plays on "snare": a snare, a clap or a rim click. */
    snareNote?: number
    /** One more drum, from the turn on. */
    extra?: { note: number; steps: number[] }
  }
  bass: number[]
  /** The keys play the whole chord on each step, or one note of it in turn. */
  keys: { steps: number[]; style: 'chord' | 'arp' }
  /** The lead: where it plays, and which note of the chord each time (4 and up is an octave higher). */
  lead: { steps: number[]; tones: number[] }
  /** How loud each is, 0 to 1. */
  level: { drums: number; bass: number; keys: number; pad: number; lead: number }
  /** The bed of `music.ts` that plays it when the laptop has no sound font. */
  fallback: 'steady' | 'drive' | 'soft' | 'bright'
}

const mood = (score: MoodScore): MoodScore => score

/** The moods, a dozen. No id is the same as a bed's, so the four old names keep their meaning. */
export const MUSIC_MOODS: Record<string, MoodScore> = {
  calm: mood({
    id: 'calm',
    label: 'Calm',
    about: 'Slow electric piano and soft strings, almost no drums. For services and quiet brands.',
    bpm: 78,
    root: 50,
    minor: false,
    bars: [1, 5, 6, 4],
    sevenths: true,
    voices: { bass: 32, keys: 4, pad: 49, lead: 11 },
    drums: {
      kick: [0],
      snare: [],
      hat: [4, 12],
      extra: { note: DRUM.shaker, steps: [2, 6, 10, 14] }
    },
    bass: [0, 8],
    keys: { steps: [0, 6, 10], style: 'arp' },
    lead: { steps: [4, 12], tones: [2, 4, 1, 2] },
    level: { drums: 0.35, bass: 0.6, keys: 0.62, pad: 0.6, lead: 0.5 },
    fallback: 'soft'
  }),
  sunny: mood({
    id: 'sunny',
    label: 'Sunny',
    about: 'Plucked guitar, a clap and a light beat. For friendly, everyday products.',
    bpm: 112,
    root: 48,
    minor: false,
    bars: [1, 4, 6, 5],
    voices: { bass: 33, keys: 25, pad: 89, lead: 12 },
    drums: {
      kick: [0, 6, 8],
      snare: [4, 12],
      hat: [2, 6, 10, 14],
      snareNote: DRUM.clap,
      extra: { note: DRUM.tambourine, steps: [4, 12] }
    },
    bass: [0, 6, 8, 14],
    keys: { steps: [0, 2, 4, 6, 8, 10, 12, 14], style: 'arp' },
    lead: { steps: [0, 3, 6, 10], tones: [4, 2, 1, 2, 4, 5] },
    level: { drums: 0.62, bass: 0.66, keys: 0.6, pad: 0.4, lead: 0.55 },
    fallback: 'bright'
  }),
  driving: mood({
    id: 'driving',
    label: 'Driving',
    about: 'Four on the floor, a pushing bass and a synth line. For launches and offers.',
    bpm: 124,
    root: 52,
    minor: true,
    bars: [1, 6, 3, 7],
    voices: { bass: 38, keys: 81, pad: 90, lead: 80 },
    drums: {
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      hat: [2, 6, 10, 14],
      snareNote: DRUM.clap,
      extra: { note: DRUM.openHat, steps: [2, 10] }
    },
    bass: [0, 2, 4, 6, 8, 10, 12, 14],
    keys: { steps: [0, 3, 6, 8, 11, 14], style: 'chord' },
    lead: { steps: [0, 3, 6, 8, 11, 14], tones: [4, 2, 4, 5, 4, 1] },
    level: { drums: 0.78, bass: 0.74, keys: 0.42, pad: 0.42, lead: 0.5 },
    fallback: 'drive'
  }),
  warm: mood({
    id: 'warm',
    label: 'Warm',
    about: 'Nylon guitar, a round bass and brushed time. For food, family and local shops.',
    bpm: 92,
    root: 55,
    minor: false,
    bars: [1, 6, 4, 5],
    sevenths: true,
    swing: 0.16,
    voices: { bass: 32, keys: 24, pad: 48, lead: 73 },
    drums: {
      kick: [0, 10],
      snare: [4, 12],
      hat: [0, 2, 4, 6, 8, 10, 12, 14],
      snareNote: DRUM.rim,
      extra: { note: DRUM.shaker, steps: [2, 6, 10, 14] }
    },
    bass: [0, 6, 8],
    keys: { steps: [0, 3, 6, 8, 11, 14], style: 'arp' },
    lead: { steps: [0, 6, 12], tones: [2, 4, 1, 0] },
    level: { drums: 0.45, bass: 0.64, keys: 0.66, pad: 0.42, lead: 0.5 },
    fallback: 'steady'
  }),
  playful: mood({
    id: 'playful',
    label: 'Playful',
    about: 'Marimba, plucked strings and a bouncing beat. For lively, fun videos.',
    bpm: 118,
    root: 53,
    minor: false,
    bars: [1, 2, 5, 1],
    lift: [4, 5, 6, 5],
    swing: 0.2,
    voices: { bass: 32, keys: 12, pad: 45, lead: 9 },
    drums: {
      kick: [0, 7, 8],
      snare: [4, 12],
      hat: [2, 6, 10, 14],
      snareNote: DRUM.clap,
      extra: { note: DRUM.tambourine, steps: [2, 6, 10, 14] }
    },
    bass: [0, 4, 8, 12],
    keys: { steps: [0, 3, 4, 7, 8, 11, 12, 14], style: 'arp' },
    lead: { steps: [2, 6, 10, 14], tones: [4, 5, 6, 4, 2, 4] },
    level: { drums: 0.6, bass: 0.62, keys: 0.66, pad: 0.4, lead: 0.5 },
    fallback: 'bright'
  }),
  serious: mood({
    id: 'serious',
    label: 'Serious',
    about: 'Piano over low strings, a slow pulse. For finance, law, health and safety.',
    bpm: 88,
    root: 45,
    minor: true,
    bars: [1, 6, 4, 5],
    voices: { bass: 43, keys: 0, pad: 48, lead: 60 },
    drums: { kick: [0, 8], snare: [], hat: [], extra: { note: DRUM.tom, steps: [12, 14] } },
    bass: [0, 8],
    keys: { steps: [0, 4, 8, 12], style: 'chord' },
    lead: { steps: [0, 8], tones: [4, 2, 1, 2] },
    level: { drums: 0.4, bass: 0.6, keys: 0.6, pad: 0.66, lead: 0.42 },
    fallback: 'soft'
  }),
  tech: mood({
    id: 'tech',
    label: 'Tech',
    about: 'A clean synth pulse, a tight beat and a bell line. For software and tools.',
    bpm: 108,
    root: 50,
    minor: true,
    bars: [1, 7, 6, 7],
    lift: [1, 3, 6, 7],
    voices: { bass: 38, keys: 4, pad: 88, lead: 98 },
    drums: {
      kick: [0, 6, 10],
      snare: [4, 12],
      hat: [0, 2, 4, 6, 8, 10, 12, 14],
      snareNote: DRUM.rim,
      extra: { note: DRUM.clap, steps: [12] }
    },
    bass: [0, 3, 6, 10, 12],
    keys: { steps: [0, 2, 4, 6, 8, 10, 12, 14], style: 'arp' },
    lead: { steps: [0, 6, 10], tones: [4, 6, 5, 4, 2] },
    level: { drums: 0.6, bass: 0.68, keys: 0.5, pad: 0.5, lead: 0.46 },
    fallback: 'steady'
  }),
  cinematic: mood({
    id: 'cinematic',
    label: 'Cinematic',
    about: 'Strings that build, low drums and horns at the turn. For a story or a big reveal.',
    bpm: 96,
    root: 50,
    minor: true,
    bars: [1, 6, 3, 7],
    voices: { bass: 43, keys: 48, pad: 49, lead: 60 },
    drums: { kick: [0, 10], snare: [], hat: [], extra: { note: DRUM.tom, steps: [6, 8, 14] } },
    bass: [0, 8],
    keys: { steps: [0, 2, 4, 6, 8, 10, 12, 14], style: 'chord' },
    lead: { steps: [0, 8], tones: [4, 5, 6, 4] },
    level: { drums: 0.62, bass: 0.66, keys: 0.42, pad: 0.72, lead: 0.58 },
    fallback: 'drive'
  }),
  lofi: mood({
    id: 'lofi',
    label: 'Lo-fi',
    about: 'A lazy swung beat, electric piano and a soft bass. For relaxed, personal videos.',
    bpm: 82,
    root: 51,
    minor: false,
    bars: [2, 5, 1, 6],
    sevenths: true,
    swing: 0.26,
    voices: { bass: 33, keys: 4, pad: 89, lead: 11 },
    drums: {
      kick: [0, 7, 10],
      snare: [4, 12],
      hat: [0, 2, 4, 6, 8, 10, 12, 14],
      snareNote: DRUM.rim
    },
    bass: [0, 7, 10],
    keys: { steps: [0, 6, 10], style: 'chord' },
    lead: { steps: [3, 8, 14], tones: [2, 4, 3, 1] },
    level: { drums: 0.56, bass: 0.66, keys: 0.6, pad: 0.36, lead: 0.42 },
    fallback: 'soft'
  }),
  upbeat: mood({
    id: 'upbeat',
    label: 'Upbeat',
    about: 'Bright piano, a full beat and a clap. For good news and happy customers.',
    bpm: 126,
    root: 55,
    minor: false,
    bars: [1, 5, 6, 4],
    voices: { bass: 33, keys: 0, pad: 50, lead: 61 },
    drums: {
      kick: [0, 4, 8, 12],
      snare: [4, 12],
      hat: [2, 6, 10, 14],
      snareNote: DRUM.clap,
      extra: { note: DRUM.tambourine, steps: [0, 2, 4, 6, 8, 10, 12, 14] }
    },
    bass: [0, 3, 6, 8, 11, 14],
    keys: { steps: [0, 3, 6, 8, 11, 14], style: 'chord' },
    lead: { steps: [0, 4, 8, 11, 14], tones: [4, 2, 4, 5, 6, 4] },
    level: { drums: 0.74, bass: 0.7, keys: 0.6, pad: 0.4, lead: 0.5 },
    fallback: 'drive'
  }),
  tender: mood({
    id: 'tender',
    label: 'Tender',
    about:
      'A music box, a harp-like guitar and held strings, no drums. For care, gifts and thanks.',
    bpm: 72,
    root: 53,
    minor: false,
    bars: [1, 3, 4, 5],
    voices: { bass: 32, keys: 24, pad: 49, lead: 10 },
    drums: { kick: [], snare: [], hat: [] },
    bass: [0],
    keys: { steps: [0, 2, 4, 6, 8, 10, 12, 14], style: 'arp' },
    lead: { steps: [0, 6, 8, 14], tones: [4, 5, 6, 4, 2, 4] },
    level: { drums: 0, bass: 0.54, keys: 0.62, pad: 0.6, lead: 0.5 },
    fallback: 'soft'
  }),
  bold: mood({
    id: 'bold',
    label: 'Bold',
    about: 'A heavy beat, a low synth bass and brass hits. For strong claims and sport.',
    bpm: 100,
    root: 48,
    minor: true,
    bars: [1, 1, 6, 7],
    voices: { bass: 38, keys: 61, pad: 90, lead: 81 },
    drums: {
      kick: [0, 3, 8, 10],
      snare: [4, 12],
      hat: [0, 2, 4, 6, 8, 10, 12, 14],
      extra: { note: DRUM.crash, steps: [0] }
    },
    bass: [0, 3, 6, 8, 10, 14],
    keys: { steps: [0, 3, 8, 10], style: 'chord' },
    lead: { steps: [0, 6, 8, 14], tones: [4, 4, 6, 5] },
    level: { drums: 0.82, bass: 0.76, keys: 0.5, pad: 0.4, lead: 0.46 },
    fallback: 'drive'
  })
}
export const MUSIC_MOOD_IDS = Object.keys(MUSIC_MOODS)

/** The mood a look comes with when nothing in the script points to another. */
const LOOK_MOODS: Record<LookStyle, string> = {
  clear: 'sunny',
  bold: 'driving',
  calm: 'calm',
  lively: 'playful'
}

/** Words in a script that point to a mood; the first row that is met twice, or once with no other, wins. */
const MOOD_WORDS: [string, RegExp][] = [
  [
    'tech',
    /\b(software|app|apps|api|code|developer|developers|data|cloud|ai|agent|agents|automat\w*|dashboard|laptop|platform|tool|tools)\b/gi
  ],
  [
    'serious',
    /\b(bank|banking|finance|financial|insurance|law|legal|lawyer|tax|audit|compliance|security|secure|safety|medical|clinic|health|pension)\b/gi
  ],
  [
    'warm',
    /\b(bakery|bread|bake|baked|coffee|café|cafe|kitchen|restaurant|family|home|homemade|handmade|local|farm|garden|neighbou?r\w*)\b/gi
  ],
  [
    'tender',
    /\b(baby|babies|wedding|gift|gifts|care|caring|love|thank|thanks|memory|memories|flowers?)\b/gi
  ],
  ['playful', /\b(kids|children|toy|toys|game|games|fun|play|party|pets?|puppy|candy)\b/gi],
  [
    'upbeat',
    /\b(sale|offer|discount|deal|new|launch|launching|now|today|free|join|celebrate|win|winner)\b/gi
  ],
  ['bold', /\b(sport|sports|gym|fitness|power|strong|fast|faster|race|racing|workout|energy)\b/gi],
  ['cinematic', /\b(story|journey|imagine|dream|future|world|vision|discover|adventure|film)\b/gi],
  ['lofi', /\b(study|relax|relaxed|cosy|cozy|slow|weekend|journal|diary|podcast)\b/gi],
  ['calm', /\b(spa|yoga|wellness|calm|quiet|sleep|therapy|massage|mindful\w*|meditat\w*)\b/gi]
]

/**
 * The mood for a video, from its look and its own words (the idea and what is
 * said). Our code picks, so a model need not: a mood whose words are met at
 * least twice and more than any other's wins; otherwise the look decides.
 */
export function moodFor(style: LookStyle | undefined, text = ''): string {
  let best = { id: '', hits: 0, tie: false }
  for (const [id, words] of MOOD_WORDS) {
    const hits = (text.match(words) ?? []).length
    if (hits > best.hits) best = { id, hits, tie: false }
    else if (hits === best.hits && hits > 0) best.tie = true
  }
  if (best.hits >= 2 && !best.tie) return best.id
  return LOOK_MOODS[style ?? 'clear'] ?? 'sunny'
}

// --------------------------------------------------------------- the notes

export interface NoteEvent {
  /** Seconds from the start of the music. */
  at: number
  /** How long the note is held, in seconds. */
  lasts: number
  /** The channel: see `CH`. */
  ch: number
  /** The note, as MIDI; on the drum channel, which drum. */
  note: number
  /** How hard it is played, 1 to 127. */
  vel: number
}

export interface Arrangement {
  events: NoteEvent[]
  /** Which instrument plays on which channel. */
  programs: [number, number][]
  /** Where the music fills in after its thin start, lifts, and lands, in seconds. */
  marks: { body: number; lift: number | null; land: number }
  bpm: number
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]

/** The notes of the chord on a step of the scale, low to high, near the home note. */
export function chordOf(score: MoodScore, degree: number, leading = false): number[] {
  const scale = score.minor ? MINOR : MAJOR
  const at = (step: number): number =>
    score.root + scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7)
  const d = degree - 1
  const notes = [at(d), at(d + 2), at(d + 4)]
  // The chord that leads home has a major third in a minor key too: that is what makes it lead.
  if (leading && score.minor) notes[1] = notes[0] + 4
  if (score.sevenths && !leading) notes.push(at(d + 6))
  // Kept within an octave and a bit of home, so the chords move by small steps.
  return notes.map((n) => (n - score.root >= 14 ? n - 12 : n)).sort((a, b) => a - b)
}

/** The same small numbers every time, for how hard each note is played. */
function touch(seed: number): number {
  let t = (seed * 0x9e3779b1) >>> 0
  t ^= t >>> 15
  t = Math.imul(t, 0x85ebca6b) >>> 0
  t ^= t >>> 13
  return (t % 1000) / 1000
}

/**
 * A mood as notes for one video of `seconds`. `turns` are the moments the
 * video changes scene (seconds): the music lifts at the one nearest to a bit
 * past the middle, on its bar line. The last chord is struck early enough to
 * ring out, and nothing is played after it, so the music ends with the video
 * instead of being cut.
 */
export function arrange(score: MoodScore, seconds: number, turns: number[] = []): Arrangement {
  const beat = 60 / score.bpm
  const step = beat / 4
  const bar = beat * 4
  const events: NoteEvent[] = []
  const programs: [number, number][] = [
    [CH.bass, score.voices.bass],
    [CH.keys, score.voices.keys],
    [CH.pad, score.voices.pad],
    [CH.lead, score.voices.lead]
  ]
  const total = Math.max(0, seconds)
  if (total < beat * 2)
    return { events, programs, marks: { body: 0, lift: null, land: 0 }, bpm: score.bpm }

  // The landing: the last half-bar line that leaves the chord time to ring.
  const ring = Math.max(1.4, beat * 2)
  const half = beat * 2
  const land = Math.max(0, Math.floor((total - ring) / half + 1e-6) * half)
  const landBar = Math.floor(land / bar + 1e-6)

  // A thin start, where the video is long enough for one.
  const intro = total < 9 ? 0 : total < 22 ? 1 : 2
  const body = intro * bar

  // The lift: the scene change nearest to a bit past the middle, on its bar line.
  const want = total * 0.58
  const near = turns
    .filter((t) => t > total * 0.3 && t < total * 0.8)
    .sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0]
  let liftBar: number | null = Math.round((near ?? want) / bar)
  if (liftBar < intro + 2 || liftBar > landBar - 2) liftBar = null
  // A short video still gets one step up: straight after the start.
  if (liftBar === null && landBar - intro >= 3) liftBar = intro + Math.ceil((landBar - intro) / 2)
  const lift = liftBar === null ? null : liftBar * bar

  const add = (
    at: number,
    lasts: number,
    ch: number,
    note: number,
    level: number,
    seed: number
  ): void => {
    if (at >= land - 1e-6 || level <= 0) return
    const vel = Math.round(Math.max(1, Math.min(127, 127 * level * (0.86 + 0.14 * touch(seed)))))
    events.push({ at, lasts: Math.max(0.03, Math.min(lasts, land - at)), ch, note, vel })
  }
  const swung = (s: number): number => (s % 2 === 1 ? (score.swing ?? 0) * step : 0)

  for (let b = 0; b * bar < land - 1e-6; b++) {
    const start = b * bar
    const lifted = lift !== null && start >= lift - 1e-6
    const thin = b < intro
    const row = lifted && score.lift ? score.lift : score.bars
    // The last bar before the landing leads home.
    const leading = start >= land - bar - 1e-6
    const chord = leading ? chordOf(score, 5, true) : chordOf(score, row[b % row.length])
    const up = lifted ? 1.12 : 1
    // The bar before the lift fills; every fourth bar the drums leave their last hits out.
    const fill = lift !== null && Math.abs(start + bar - lift) < 1e-6
    const breathe = !fill && b % 4 === 3

    // The pad holds the chord for the bar.
    for (const [n, note] of chord.entries())
      add(start, bar * 0.98, CH.pad, note, score.level.pad * (thin ? 0.8 : up) * 0.8, b * 31 + n)

    // The keys.
    for (const [k, s] of score.keys.steps.entries()) {
      const at = start + s * step + swung(s)
      if (score.keys.style === 'chord')
        for (const [n, note] of chord.entries())
          add(
            at,
            step * 1.8,
            CH.keys,
            note + 12,
            score.level.keys * (thin ? 0.7 : up) * 0.82,
            b * 53 + k * 7 + n
          )
      else {
        const walk = [0, 2, 1, 2, 0, 1, 2, 1]
        const note = chord[walk[(k + b) % walk.length] % chord.length] + 12
        add(at, step * 2.6, CH.keys, note, score.level.keys * (thin ? 0.7 : up), b * 53 + k)
      }
    }
    if (thin) continue

    // The bass, on the chord's lowest note, an octave down.
    for (const [k, s] of score.bass.entries())
      add(
        start + s * step + swung(s),
        step * 1.9,
        CH.bass,
        chord[0] - 12,
        score.level.bass * up,
        b * 71 + k
      )

    // The drums.
    const drum = (note: number, s: number, level: number, seed: number): void =>
      add(start + s * step + swung(s), 0.12, CH.drums, note, score.level.drums * level, seed)
    for (const s of score.drums.kick) if (!(breathe && s > 8)) drum(DRUM.kick, s, 1, b * 11 + s)
    for (const s of score.drums.snare)
      if (!(breathe && s > 12)) drum(score.drums.snareNote ?? DRUM.snare, s, 0.9, b * 13 + s)
    for (const s of score.drums.hat) drum(DRUM.hat, s, s % 4 === 0 ? 0.62 : 0.46, b * 17 + s)
    if (lifted && score.drums.extra)
      for (const s of score.drums.extra.steps) drum(score.drums.extra.note, s, 0.6, b * 19 + s)
    if (fill && score.level.drums > 0)
      for (const s of [12, 13, 14, 15]) drum(DRUM.snare, s, 0.5 + (s - 12) * 0.14, b * 23 + s)
    if (lifted && Math.abs(start - (lift ?? -1)) < 1e-6 && score.level.drums > 0)
      drum(DRUM.crash, 0, 0.8, b * 29)

    // The lead comes in with the lift.
    if (lifted)
      for (const [k, s] of score.lead.steps.entries()) {
        const tone = score.lead.tones[(k + b * score.lead.steps.length) % score.lead.tones.length]
        const note = chord[tone % chord.length] + 12 * (1 + Math.floor(tone / chord.length))
        add(start + s * step + swung(s), step * 3, CH.lead, note, score.level.lead, b * 37 + k)
      }
  }

  // The landing: the home chord, struck once and left to ring. Nothing after it.
  const home = chordOf({ ...score, sevenths: false }, 1)
  const held = Math.max(0.6, total - land - 0.25)
  const strike = (ch: number, note: number, level: number, seed: number): void => {
    if (level <= 0) return
    events.push({
      at: land,
      lasts: ch === CH.drums ? 0.2 : held,
      ch,
      note,
      vel: Math.round(Math.max(1, Math.min(127, 127 * level * (0.9 + 0.1 * touch(seed)))))
    })
  }
  for (const [n, note] of home.entries()) {
    strike(CH.pad, note, score.level.pad * 0.9, 900 + n)
    strike(CH.keys, note + 12, score.level.keys * 0.9, 910 + n)
  }
  strike(CH.bass, home[0] - 12, score.level.bass, 920)
  strike(CH.lead, home[0] + 24, score.level.lead * 0.8, 921)
  if (score.level.drums > 0 && score.drums.kick.length) {
    strike(CH.drums, DRUM.kick, score.level.drums, 930)
    strike(CH.drums, DRUM.crash, score.level.drums * 0.7, 931)
  }

  events.sort((a, b) => a.at - b.at || a.ch - b.ch || a.note - b.note)
  return { events, programs, marks: { body, lift, land }, bpm: score.bpm }
}

// ---------------------------------------------------------------- the shelf

/** A track someone gave to the public domain, with where it came from. */
export interface ShelfTrack {
  id: string
  title: string
  author: string
  /** The track's own page. */
  source: string
  /** Its licence as that page states it. Only "CC0 1.0" and "Public domain" are taken. */
  licence: string
  /** The day that page was read (YYYY-MM-DD). */
  checked: string
  /** The file's name in the shelf folder. */
  file: string
  /** The moods it suits; the first is its own. */
  moods: string[]
  /** Beats a minute, when known: scenes then change on its beat without listening for it. */
  bpm?: number
  /** Seconds to its first beat. */
  first?: number
  /** Its length in seconds, when known. */
  seconds?: number
  /** Where it may repeat from and to, in seconds, when the video is longer than it. */
  loop?: [number, number]
  /** Whether a person of ours has listened to it and said it suits a product video. */
  heard?: boolean
}

const OPEN_LICENCE = /^(cc0( 1\.0)?|public domain)$/i

/** A manifest as it was read from a file: only whole, open entries are kept. */
export function cleanShelf(input: unknown): ShelfTrack[] {
  const list = Array.isArray((input as { tracks?: unknown })?.tracks)
    ? ((input as { tracks: unknown[] }).tracks as Record<string, unknown>[])
    : []
  const out: ShelfTrack[] = []
  const seen = new Set<string>()
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue
    const text = (key: string, most: number): string =>
      typeof raw[key] === 'string' ? (raw[key] as string).trim().slice(0, most) : ''
    const id = text('id', 60).toLowerCase()
    const file = text('file', 120)
    const source = text('source', 300)
    const licence = text('licence', 40)
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || seen.has(id)) continue
    // A file name only, never a path: the shelf can't be pointed out of its folder.
    if (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]*\.(mp3|ogg|wav|m4a)$/i.test(file)) continue
    if (!/^https:\/\//.test(source) || !OPEN_LICENCE.test(licence)) continue
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text('checked', 10))) continue
    const moods = (Array.isArray(raw.moods) ? raw.moods : [])
      .map(String)
      .filter((m) => m in MUSIC_MOODS)
    const number = (key: string, low: number, high: number): number | undefined =>
      typeof raw[key] === 'number' && (raw[key] as number) >= low && (raw[key] as number) <= high
        ? (raw[key] as number)
        : undefined
    const loop =
      Array.isArray(raw.loop) &&
      raw.loop.length === 2 &&
      raw.loop.every((n) => typeof n === 'number' && n >= 0) &&
      (raw.loop[1] as number) - (raw.loop[0] as number) >= 2
        ? ([raw.loop[0], raw.loop[1]] as [number, number])
        : undefined
    seen.add(id)
    out.push({
      id,
      title: text('title', 120) || id,
      author: text('author', 80) || 'Unknown',
      source,
      licence,
      checked: text('checked', 10),
      file,
      moods: moods.length ? moods : ['calm'],
      ...(number('bpm', 40, 220) === undefined ? {} : { bpm: number('bpm', 40, 220) }),
      ...(number('first', 0, 10) === undefined ? {} : { first: number('first', 0, 10) }),
      ...(number('seconds', 1, 3600) === undefined ? {} : { seconds: number('seconds', 1, 3600) }),
      ...(loop ? { loop } : {}),
      ...(raw.heard === true ? { heard: true } : {})
    })
  }
  return out
}

/**
 * The track of the shelf for a video: of the mood asked for first (its own
 * mood before a mood it only suits), then one long enough to play through
 * without repeating, the shortest such; with none long enough, the longest.
 * The same video gets the same track every time. Null when the shelf is empty.
 */
export function pickShelf<T extends ShelfTrack>(
  tracks: T[],
  want: string,
  seconds: number
): T | null {
  if (!tracks.length) return null
  const rank = (t: ShelfTrack): number => {
    const at = t.moods.indexOf(want)
    const mood = at === 0 ? 0 : at > 0 ? 1 : 2
    const length = t.seconds ?? 0
    const fits = length >= seconds ? 0 : t.loop ? 1 : 2
    // Among those that fit, the one nearest the video's length; among the rest, the longest.
    const spare = fits === 0 ? length - seconds : 100_000 - length
    return mood * 1e12 + fits * 1e9 + Math.round(spare * 10) + (t.heard ? 0 : 0.5)
  }
  return [...tracks].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0]
}

/**
 * A track cut to a video: exactly `seconds` of it. A track that is too short
 * repeats between its loop points (or as a whole), each repeat joined over a
 * twentieth of a second so there is no click. The fade at the very end is the
 * mixer's (`mixMusic`), as for every music.
 */
export function fitTrack(
  samples: Float32Array,
  seconds: number,
  rate: number,
  loop?: [number, number]
): Float32Array {
  const length = Math.max(0, Math.round(seconds * rate))
  const out = new Float32Array(length)
  if (!samples.length || !length) return out
  if (samples.length >= length) {
    out.set(samples.subarray(0, length))
    return out
  }
  const from = Math.max(0, Math.min(samples.length - 1, Math.round((loop?.[0] ?? 0) * rate)))
  const to = Math.max(
    from + 1,
    Math.min(samples.length, Math.round((loop?.[1] ?? samples.length / rate) * rate))
  )
  const join = Math.max(1, Math.min(Math.round(0.05 * rate), Math.floor((to - from) / 2)))
  out.set(samples.subarray(0, to))
  let at = to
  while (at < length) {
    // The repeat starts under the tail of what came before.
    const start = at - join
    for (let i = 0; i < to - from && start + i < length; i++) {
      const s = samples[from + i]
      if (i < join) {
        const mix = i / join
        out[start + i] = out[start + i] * (1 - mix) + s * mix
      } else out[start + i] = s
    }
    at = start + (to - from)
  }
  return out
}

/** What the editor shows under a shelf track: who made it, its licence and where it is from. */
export function shelfCredit(track: ShelfTrack): string {
  return `“${track.title}” by ${track.author}. ${track.licence}: free to use, no credit asked. Read on ${track.checked} at ${track.source}`
}
