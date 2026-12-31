// The shape of a video the user likes (decisions §117.8), on made-up looks:
// where the cuts are found, what each shot is said to be, and the script
// handed back in that shape. The browser that reads a real file is in
// test/live/video-like.live.ts.
import { describe, expect, it } from 'vitest'

import {
  LIKE_STEP,
  SHAPE_ONLY,
  THUMB,
  describeLike,
  findCuts,
  formatLike,
  joinShots,
  mainColours,
  planLike,
  shapeOf,
  shotKind,
  shotsOf,
  soundOf,
  type LikeSample,
  type LikeShot
} from '../src/engine/lib/marketing/video-like'
import { partOf } from '../src/engine/lib/marketing/video-parts'
import { AUDIO_RATE, MAX_SCENES } from '../src/shared/video'

const PIXELS = THUMB.width * THUMB.height

/** A small picture of one colour, with a block of another over part of it. */
function thumb(
  ground: [number, number, number],
  block?: { colour: [number, number, number]; from: number; to: number }
): Uint8Array {
  const out = new Uint8Array(PIXELS * 3)
  for (let p = 0; p < PIXELS; p++) {
    const c = block && p >= block.from * PIXELS && p < block.to * PIXELS ? block.colour : ground
    out.set(c, p * 3)
  }
  return out
}

const sample = (t: Uint8Array, flat = 0.9, edge = 0.01, x = 0.5, y = 0.5): LikeSample => ({
  thumb: t,
  flat,
  edge,
  x,
  y
})

const DARK: [number, number, number] = [11, 16, 32]
const WHITE: [number, number, number] = [250, 250, 250]
const GREEN: [number, number, number] = [0, 200, 83]
const BLUE: [number, number, number] = [47, 124, 246]

describe('where a video cuts', () => {
  it('finds each hard cut at the look after it', () => {
    const looks = [
      ...Array.from({ length: 20 }, () => thumb(DARK)),
      ...Array.from({ length: 30 }, () => thumb(GREEN)),
      ...Array.from({ length: 25 }, () => thumb(WHITE))
    ]
    expect(findCuts(looks)).toEqual([20, 50])
  })

  it('finds one cut in a dissolve over three looks', () => {
    const mix = (k: number): Uint8Array =>
      thumb([
        DARK[0] + (WHITE[0] - DARK[0]) * k,
        DARK[1] + (WHITE[1] - DARK[1]) * k,
        DARK[2] + (WHITE[2] - DARK[2]) * k
      ])
    const looks = [
      ...Array.from({ length: 20 }, () => thumb(DARK)),
      mix(0.25),
      mix(0.5),
      mix(0.75),
      ...Array.from({ length: 20 }, () => thumb(WHITE))
    ]
    const cuts = findCuts(looks)
    expect(cuts).toHaveLength(1)
    expect(Math.abs(cuts[0] * LIKE_STEP - 2.15)).toBeLessThanOrEqual(0.25)
  })

  it('finds a cut between two scenes of words on the same ground', () => {
    // Only the words change: a twentieth of the picture.
    const looks = [
      ...Array.from({ length: 20 }, () => thumb(DARK, { colour: WHITE, from: 0.3, to: 0.35 })),
      ...Array.from({ length: 20 }, () => thumb(DARK, { colour: WHITE, from: 0.6, to: 0.65 }))
    ]
    expect(findCuts(looks)).toEqual([20])
  })

  it('takes steady movement for movement, not for cuts', () => {
    // A block that crosses the frame, a little each look.
    const looks = Array.from({ length: 60 }, (_, i) =>
      thumb(GREEN, { colour: WHITE, from: i / 70, to: i / 70 + 0.1 })
    )
    expect(findCuts(looks)).toEqual([])
  })

  it('keeps the larger of two jumps closer than half a second', () => {
    const looks = [
      ...Array.from({ length: 20 }, () => thumb(DARK)),
      // What arrives just after the cut: one more, smaller, jump.
      ...Array.from({ length: 2 }, () => thumb(WHITE)),
      ...Array.from({ length: 20 }, () => thumb(WHITE, { colour: BLUE, from: 0.4, to: 0.6 }))
    ]
    expect(findCuts(looks)).toEqual([20])
  })

  it('finds none in a video too short to have one', () => {
    expect(findCuts([thumb(DARK), thumb(WHITE)])).toEqual([])
  })
})

describe('what each shot is', () => {
  it('says the kind only when the measures are clear', () => {
    expect(shotKind(0.95, 0.01, 0.9)).toBe('words')
    expect(shotKind(0.6, 0.06, 0.4)).toBe('screen')
    expect(shotKind(0.1, 0.05, 0.2)).toBe('footage')
    expect(shotKind(0.35, 0.01, 0.3)).toBe('unsure')
    // An even ground with nothing on it is not words.
    expect(shotKind(1, 0, 1)).toBe('unsure')
  })

  it('names the colours most of the picture is, the most first', () => {
    const { colours, top } = mainColours([thumb(DARK, { colour: WHITE, from: 0, to: 0.2 })])
    expect(colours).toEqual(['#0b1020', '#fafafa'])
    expect(top).toBeCloseTo(0.8, 1)
  })

  it('gives each shot its start, end, light, movement and place', () => {
    const samples = [
      // Still words on a dark ground, at the left.
      ...Array.from({ length: 20 }, () =>
        sample(thumb(DARK, { colour: WHITE, from: 0.4, to: 0.45 }), 0.93, 0.01, 0.2, 0.5)
      ),
      // Footage: a light picture where a lot moves.
      ...Array.from({ length: 30 }, (_, i) =>
        sample(thumb(WHITE, { colour: GREEN, from: i / 40, to: i / 40 + 0.2 }), 0.1, 0.05)
      )
    ]
    const shots = shotsOf(samples, 5)
    expect(shots).toHaveLength(2)
    expect(shots[0]).toMatchObject({
      start: 0,
      end: 2,
      moves: 'still',
      light: 'dark',
      kind: 'words',
      where: 'middle left'
    })
    expect(shots[1]).toMatchObject({
      start: 2,
      end: 5,
      moves: 'a lot',
      light: 'light',
      kind: 'footage',
      where: ''
    })
  })

  it('makes a shape with no sound of a silent file', () => {
    const shape = shapeOf({
      seconds: 3.04,
      width: 1920,
      height: 1080,
      samples: Array.from({ length: 30 }, () => sample(thumb(DARK))),
      sound: null
    })
    expect(shape).toMatchObject({ seconds: 3, looked: 3, sound: null })
    expect(shape.shots).toHaveLength(1)
  })

  it('names the shape of ours nearest the frame', () => {
    expect(formatLike(1920, 1080)).toBe('landscape')
    expect(formatLike(1080, 1920)).toBe('vertical')
    expect(formatLike(1080, 1080)).toBe('square')
  })
})

describe('what the sound does', () => {
  it('hears nothing in silence and a beat in a click every half second', () => {
    expect(soundOf(null)).toBeNull()
    expect(soundOf(new Float32Array(AUDIO_RATE * 5))).toEqual({
      heard: false,
      bpm: null,
      speech: 'no'
    })
    const clicks = new Float32Array(AUDIO_RATE * 20)
    for (let beat = 0; beat * 0.5 < 20; beat++) {
      const at = Math.round(beat * 0.5 * AUDIO_RATE)
      for (let i = 0; i < 2000 && at + i < clicks.length; i++)
        clicks[at + i] = 0.8 * Math.sin(i / 6) * Math.exp(-i / 400)
    }
    const sound = soundOf(clicks)!
    expect(sound.heard).toBe(true)
    expect(sound.bpm).toBeGreaterThanOrEqual(118)
    expect(sound.bpm).toBeLessThanOrEqual(122)
    expect(sound.speech).toBe('unsure')
  })
})

const shot = (start: number, end: number, kind: LikeShot['kind'] = 'words'): LikeShot => ({
  start,
  end,
  moves: 'some',
  light: 'dark',
  colours: ['#0b1020', '#fafafa'],
  kind,
  where: kind === 'words' ? 'centre' : ''
})

const SHAPE = {
  seconds: 20,
  looked: 20,
  width: 1920,
  height: 1080,
  sound: { heard: true, bpm: 120, speech: 'unsure' as const },
  shots: [
    shot(0, 2.5),
    shot(2.5, 6, 'screen'),
    shot(6, 8, 'words'),
    shot(8, 12.4, 'footage'),
    shot(12.4, 14, 'unsure'),
    shot(14, 17, 'screen'),
    shot(17, 20)
  ]
}

describe('a script in that shape', () => {
  it('has a line a shot, as long as the shot, each with a part of ours', () => {
    const { lines, joined } = planLike(SHAPE)
    expect(joined).toBe(0)
    expect(lines.map((l) => l.seconds)).toEqual([2.5, 3.5, 2, 4.4, 1.6, 3, 3])
    // Never the same part twice, every one a real part, the last an ending.
    expect(new Set(lines.map((l) => l.part)).size).toBe(lines.length)
    for (const line of lines) expect(partOf(line.part)).toBeTruthy()
    expect(partOf(lines[lines.length - 1].part)!.group).toBe('ending')
    // The words are the user's own: only how many fit is said.
    for (const line of lines) expect(line.say).toMatch(/^<your own words, about \d+>$/)
    expect(lines[1].say).toBe('<your own words, about 8>')
    // A screen is shown with a screenshot, footage with a photo.
    expect(lines[1].shows).toContain('screenshot')
    expect(lines[3].shows).toContain('photo')
  })

  it('joins the shortest shots when a video has more than ours takes', () => {
    const many = Array.from({ length: MAX_SCENES + 6 }, (_, i) =>
      shot(i * 2, i * 2 + (i % 5 === 0 ? 0.6 : 2))
    ).map((s, i, all) => ({ ...s, end: i + 1 < all.length ? all[i + 1].start : s.end }))
    const joinedShots = joinShots(many)
    expect(joinedShots).toHaveLength(MAX_SCENES)
    // Nothing of the video's length is lost.
    expect(joinedShots[0].start).toBe(0)
    expect(joinedShots[joinedShots.length - 1].end).toBe(many[many.length - 1].end)
    for (let i = 1; i < joinedShots.length; i++)
      expect(joinedShots[i].start).toBe(joinedShots[i - 1].end)
    const { lines, joined } = planLike({ ...SHAPE, shots: many })
    expect(lines).toHaveLength(MAX_SCENES)
    expect(joined).toBe(6)
  })

  it('is short, says what was found and that only the shape is taken', () => {
    const text = describeLike('ad.mp4', SHAPE)
    expect(text).toContain('ad.mp4: 20.0 s, 1920×1080 (ours: "landscape"), 7 shots')
    expect(text).toContain('music, about 120 beats a minute')
    expect(text).toContain('2. 2.5–6.0 a screen or interface')
    expect(text).toContain('5. 12.4–14.0 unsure what')
    expect(text).toContain(SHAPE_ONLY)
    // A cheap model reads this: a few hundred tokens for a short video.
    expect(text.length).toBeLessThan(3200)
    // Part of a longer video only: it says how much was looked at.
    expect(describeLike('long.mp4', { ...SHAPE, seconds: 400, looked: 180 })).toContain(
      'Only its first 180 s were looked at.'
    )
  })
})
