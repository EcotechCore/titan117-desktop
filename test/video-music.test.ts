// Music under a video and its beat (decisions §114): the beds are made by our
// own code, the same every time; the beat finder hears the tempo we wrote.
import { describe, expect, it } from 'vitest'

import {
  MUSIC_BEDS,
  MUSIC_BED_IDS,
  MUSIC_UNDER_VOICE,
  beatOfMusic,
  beatTimes,
  cutOnBeat,
  findBeat,
  makeBed,
  mixMusic,
  musicOf,
  MUSIC_BETWEEN,
  SOUND_LEVEL,
  duckLevels,
  makeSound,
  mixSounds
} from '../src/shared/music'
import { checkVideo, soundCues } from '../src/engine/lib/marketing/video'
import { timeScenes, type Scene } from '../src/shared/video'

const RATE = 48_000
const loudest = (s: Float32Array): number => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0)

describe('music for a video', () => {
  it('makes each bed the same every time, at one level, with sound all the way', () => {
    for (const id of MUSIC_BED_IDS) {
      const a = makeBed(id, 6, RATE)
      const b = makeBed(id, 6, RATE)
      expect(a.length).toBe(6 * RATE)
      expect(Buffer.from(a.buffer).equals(Buffer.from(b.buffer))).toBe(true)
      expect(loudest(a)).toBeGreaterThan(0.85)
      expect(loudest(a)).toBeLessThanOrEqual(0.9001)
      expect(loudest(a.subarray(5 * RATE))).toBeGreaterThan(0.1)
      expect(a.every((v) => Number.isFinite(v))).toBe(true)
    }
  })

  it('hears the tempo of each bed, and where its first beat falls', () => {
    for (const id of MUSIC_BED_IDS) {
      const found = findBeat(makeBed(id, 24, RATE), RATE)
      expect(found, id).not.toBeNull()
      const every = 60 / MUSIC_BEDS[id].bpm
      expect(Math.abs(found!.bpm - MUSIC_BEDS[id].bpm), `${id} ${found!.bpm}`).toBeLessThan(0.6)
      // The first beat is at the start, give or take a fortieth of a second.
      const off = Math.min(found!.first, 60 / found!.bpm - found!.first)
      expect(off, `${id} first ${found!.first}`).toBeLessThan(0.025)
      expect(every).toBeGreaterThan(0.3)
    }
  })

  it('finds a beat that starts late, and none in a hum or in silence', () => {
    const bed = makeBed('drive', 20, RATE)
    const late = new Float32Array(bed.length + Math.round(0.2 * RATE))
    late.set(bed, Math.round(0.2 * RATE))
    const found = findBeat(late, RATE)!
    expect(Math.abs(found.bpm - 124)).toBeLessThan(0.6)
    expect(Math.abs(found.first - 0.2)).toBeLessThan(0.025)
    const hum = new Float32Array(10 * RATE).map(
      (_, i) => 0.4 * Math.sin((2 * Math.PI * 220 * i) / RATE)
    )
    expect(findBeat(hum, RATE)).toBeNull()
    expect(findBeat(new Float32Array(10 * RATE), RATE)).toBeNull()
    expect(findBeat(new Float32Array(100), RATE)).toBeNull()
  })

  it('puts the music under the voice, quietly, in and out without a click', () => {
    const music = new Float32Array(2 * RATE).fill(0.9)
    const alone = mixMusic(null, music, 5, RATE)
    expect(alone.length).toBe(5 * RATE)
    expect(alone[0]).toBe(0)
    expect(alone[alone.length - 1]).toBe(0)
    // Repeated past its end, and louder with no voice to cover.
    expect(alone[3 * RATE]).toBeCloseTo(0.9 * 0.42, 3)
    const voice = new Float32Array(5 * RATE).fill(0.5)
    const under = mixMusic(voice, music, 5, RATE)
    expect(under[2 * RATE]).toBeCloseTo(0.5 + 0.9 * MUSIC_UNDER_VOICE, 3)
    expect(voice[2 * RATE]).toBe(0.5)
    // Never past full.
    expect(
      loudest(mixMusic(new Float32Array(RATE).fill(0.99), music, 1, RATE))
    ).toBeLessThanOrEqual(1)
  })

  it('reads what a video says about its music', () => {
    expect(musicOf('drive')).toEqual({ kind: 'bed', id: 'drive' })
    expect(musicOf('auto', 'calm')).toEqual({ kind: 'bed', id: 'soft' })
    expect(musicOf('music/our-song.mp3')).toEqual({ kind: 'file', path: 'music/our-song.mp3' })
    expect(musicOf('none')).toEqual({ kind: 'none' })
    expect(musicOf(undefined)).toEqual({ kind: 'none' })
    expect(musicOf('notes.txt')).toEqual({ kind: 'none' })
    expect(beatOfMusic('drive')).toEqual({ bpm: 124, first: 0 })
    expect(beatOfMusic('music/our-song.mp3')).toBeNull()
  })

  it('lists the beats of a stretch, and ends a scene on the nearest one its voice allows', () => {
    const beat = { bpm: 120, first: 0.25 }
    expect(beatTimes(beat, 0, 2)).toEqual([0.25, 0.75, 1.25, 1.75])
    expect(beatTimes(beat, 1.25, 2.25)).toEqual([1.25, 1.75, 2.25])
    // 4.1 is nearest to 4.25; the voice is done by 3.
    expect(cutOnBeat(beat, 0, 4.1, 3)).toBeCloseTo(4.25, 1)
    // 4.4 is nearest to 4.25, but the voice runs to 4.3: the next beat.
    expect(cutOnBeat(beat, 0, 4.4, 4.3)).toBeCloseTo(4.75, 1)
    // A scene is never cut to less than a beat and a half.
    expect(cutOnBeat(beat, 4.25, 4.5, 0)).toBeCloseTo(5.25, 1)
    // Whole frames.
    const at = cutOnBeat({ bpm: 104, first: 0 }, 0, 5, 0)
    expect(Math.abs(at * 30 - Math.round(at * 30))).toBeLessThan(1e-6)
  })

  it('times scenes so every cut is on a beat, never before the voice is done, and tells each its beats', () => {
    const scene = (seconds: number): Scene => ({
      kind: 'title',
      heading: 'A',
      text: '',
      seconds,
      say: 'x'
    })
    const beat = { bpm: 120, first: 0 }
    const plain = timeScenes([scene(2.2), scene(3.1)], [null, null])
    expect(plain.map((s) => s.seconds)).toEqual([2.2, 3.1])
    expect(plain[0].beats).toBeUndefined()
    const timed = timeScenes([scene(2.2), scene(3.1), scene(2)], [null, 3.4, null], [], beat)
    // 2.2 goes to 2; the second needs its voice (lead + 3.4 s) and ends on the next beat after it.
    expect(timed[0].seconds).toBe(2)
    for (const s of timed) expect(((s.start + s.seconds) * 2) % 1).toBeCloseTo(0, 5)
    expect(timed[1].start + timed[1].seconds).toBeGreaterThanOrEqual(timed[1].voice!.at + 3.4)
    expect(timed[0].beats).toEqual([0, 0.5, 1, 1.5, 2])
    expect(timed[1].beats![0]).toBe(0)
  })

  it('cuts spoken scenes close to their last word when the video would run over the length asked for', () => {
    const scene = (seconds: number): Scene => ({
      kind: 'title',
      heading: 'A',
      text: '',
      seconds,
      say: 'x'
    })
    const scenes = [scene(2.6), scene(3.3), scene(3.4), scene(2.4)]
    const spoken = [2.6, 3.3, 3.4, 2.4]
    const end = (timed: ReturnType<typeof timeScenes>): number =>
      timed[timed.length - 1].start + timed[timed.length - 1].seconds
    // As written: each line and 0.85 s around it, 15.1 s.
    expect(end(timeScenes(scenes, spoken))).toBeGreaterThan(15.05)
    // Held to 15 s: 0.5 s around each line, and every scene is still there.
    const fitted = timeScenes(scenes, spoken, [], null, 15)
    expect(fitted).toHaveLength(4)
    expect(end(fitted)).toBeLessThan(13.9)
    for (const [i, s] of fitted.entries())
      expect(s.seconds).toBeGreaterThanOrEqual(0.35 + spoken[i])
    // A length it already fits changes nothing.
    expect(end(timeScenes(scenes, spoken, [], null, 20))).toBeGreaterThan(15.05)
  })

  it('brings the music up between spoken lines and down again before the next word', () => {
    // A voice that speaks for a second, is silent for two, and speaks again.
    const voice = new Float32Array(5 * RATE)
    for (let i = 0; i < RATE; i++) voice[i] = voice[4 * RATE + i] = 0.5 * Math.sin(i / 20)
    const levels = duckLevels(voice, RATE)
    expect(levels[50]).toBeCloseTo(MUSIC_UNDER_VOICE, 2)
    // Up in the gap, never above the level for a gap.
    expect(levels[250]).toBeGreaterThan(0.25)
    expect(Math.max(...levels)).toBeLessThanOrEqual(MUSIC_BETWEEN + 1e-6)
    // Down again a moment before the voice returns at 4 s.
    expect(levels[395]).toBeLessThan(0.17)
    expect(levels[450]).toBeCloseTo(MUSIC_UNDER_VOICE, 2)
  })

  it('makes a whoosh and a click that are the same every time, and adds them where they are cued', () => {
    for (const kind of ['whoosh', 'click'] as const) {
      const sound = makeSound(kind, RATE)
      expect(Array.from(sound)).toEqual(Array.from(makeSound(kind, RATE)))
      expect(loudest(sound)).toBeGreaterThan(0.2)
      expect(loudest(sound)).toBeLessThanOrEqual(1)
      // It starts and ends in silence: no tick of its own at either end of a whoosh.
      if (kind === 'whoosh')
        expect(Math.abs(sound[0]) + Math.abs(sound[sound.length - 1])).toBeLessThan(0.01)
    }
    const quiet = new Float32Array(3 * RATE)
    const mixed = mixSounds(
      quiet,
      [
        { at: 1, kind: 'click' },
        { at: 2, kind: 'whoosh' },
        { at: 9, kind: 'click' }
      ],
      RATE
    )
    expect(loudest(quiet)).toBe(0)
    expect(loudest(mixed.subarray(0, RATE - 1))).toBe(0)
    expect(loudest(mixed.subarray(RATE, RATE + 2000))).toBeGreaterThan(0.05)
    expect(loudest(mixed.subarray(2 * RATE - 4000, 2 * RATE + 4000))).toBeGreaterThan(0.02)
    expect(loudest(mixed)).toBeLessThanOrEqual(SOUND_LEVEL.click + 0.01)
  })

  it('cues a whoosh at each change of scene and a click where a part’s cursor clicks', () => {
    const spec = checkVideo({
      look: { effects: true, transition: 'push' },
      scenes: [
        { kind: 'title', heading: 'One', seconds: 2 },
        {
          part: 'cursor-clicks',
          fill: {
            picture: 'app/a.png',
            areas: ['10 10 20 20', '60 50 20 20'],
            labels: ['Open it', 'Save it']
          },
          seconds: 5
        }
      ]
    })
    const timed = timeScenes(spec.scenes, [null, null])
    const cues = soundCues(spec, timed)
    expect(cues.map((c) => c.kind)).toEqual(['whoosh', 'click', 'click'])
    expect(cues[0].at).toBe(2)
    expect(cues[1].at).toBeGreaterThan(2.5)
    expect(cues[2].at).toBeGreaterThan(cues[1].at + 1.5)
    expect(cues[2].at).toBeLessThan(7)
    // Off unless asked for, and a fade makes no whoosh.
    expect(soundCues({ ...spec, look: { ...spec.look, effects: false } }, timed)).toEqual([])
    expect(
      soundCues({ ...spec, look: { ...spec.look, transition: 'fade' } }, timed).map((c) => c.kind)
    ).toEqual(['click', 'click'])
  })
})
