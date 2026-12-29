// The review of a whole video (decisions §112.6): which moments are drawn and
// what is found in what was measured. The drawing itself is tested in the real
// browser (test/live/video-scenes.live.ts).
import { describe, expect, it } from 'vitest'

import type { Scene, TextBox } from '../src/shared/video'
import {
  captionTop,
  changed,
  describeReview,
  reviewFindings,
  reviewMoments,
  type Measured,
  type ReviewInput
} from '../src/engine/lib/marketing/video-review'

const title = (heading: string, say = ''): Scene =>
  ({ kind: 'title', heading, text: '', seconds: 3, say }) as Scene
const pageScene = (say = ''): Scene =>
  ({ kind: 'page', html: '<h1>x</h1>', images: [], heading: 'Designed', seconds: 3, say }) as Scene

/** A frame's grey copy: `fill` everywhere, with `marks` cells set apart. */
const frame = (fill: number, marks = 0, shade = 255): number[] =>
  Array.from({ length: 1000 }, (_, i) => (i < marks ? shade : fill))

function input(
  scenes: { scene: Scene; seconds: number; voice?: { at: number; seconds: number } }[],
  look: (t: number, scene: number) => Measured,
  more: Partial<ReviewInput> = {}
): ReviewInput {
  let start = 0
  const timed = scenes.map((s) => {
    const entry = { scene: s.scene, start, seconds: s.seconds, voice: s.voice ?? null }
    start += s.seconds
    return entry
  })
  const moments = reviewMoments(timed)
  return {
    timed,
    moments,
    measured: moments.map((m) => look(m.t, m.scene)),
    text: new Map(),
    captionTop: null,
    width: 1920,
    height: 1080,
    ...more
  }
}
/** A lively video: every scene differs and something changes at every step. */
const lively = (t: number, scene: number): Measured => ({
  ink: 0.08,
  grey: frame(20 + scene * 60, 100 + (Math.round(t * 10) % 50) * 10)
})
const codes = (i: ReviewInput): string[] => reviewFindings(i).map((f) => f.code)

describe('the review of a video', () => {
  it('draws three beats a scene, four frames around each cut, and steps to measure by', () => {
    const moments = reviewMoments([
      { start: 0, seconds: 3 },
      { start: 3, seconds: 2 },
      { start: 5, seconds: 4 }
    ])
    const beats = moments.filter((m) => m.use === 'beat')
    expect(beats).toHaveLength(9)
    expect(beats.slice(0, 3).map((m) => m.t)).toEqual([0.15, 1.5, 2.85])
    expect(beats[3].label).toBe('2 · start · 3.1 s')
    const cuts = moments.filter((m) => m.use === 'cut')
    expect(cuts).toHaveLength(8)
    // Two frames before the cut belong to the scene that leaves, two after to the one that arrives.
    expect(cuts.slice(0, 4).map((m) => m.scene)).toEqual([0, 0, 1, 1])
    expect(cuts[0].label).toBe('1→2 · -0.30 s')
    const steps = moments.filter((m) => m.use === 'step')
    expect(steps[0].t).toBe(0)
    expect(steps).toHaveLength(18)
    expect(steps.every((m) => m.t < 9)).toBe(true)
  })

  it('finds nothing in a video that keeps moving', () => {
    const good = input(
      [
        { scene: title('Your AI team'), seconds: 3 },
        { scene: title('On your laptop'), seconds: 3 },
        { scene: title('Start free'), seconds: 2.5 }
      ],
      lively
    )
    expect(reviewFindings(good)).toEqual([])
    expect(describeReview({ ok: true, seconds: 8.5, scenes: 3, findings: [], sheets: [] })).toMatch(
      /3 scenes, 8\.5 s\. Nothing was found by measuring\. Now look/
    )
  })

  it('names a ready part for a screenshot that stands still, and none for one that moves', () => {
    const still: Scene = {
      kind: 'image',
      image: 'app/chat.png',
      heading: 'AT WORK',
      text: '',
      say: 'Watch it work.'
    }
    const own: Scene = {
      kind: 'page',
      html: '<img src="{{image:0}}">',
      images: ['app/editor.png'],
      heading: 'Editor',
      say: 'Make it yours.'
    }
    const moving: Scene = {
      kind: 'page',
      html: '<img src="{{image:0}}"><script>scene.camera("#s")</script>',
      images: ['app/editor.png'],
      heading: 'Editor',
      say: 'Refine.'
    }
    const found = reviewFindings(
      input(
        [
          { scene: still, seconds: 2.2 },
          { scene: own, seconds: 6 },
          { scene: moving, seconds: 3 }
        ],
        lively
      )
    ).filter((f) => f.code === 'still_screenshot')
    expect(found.map((f) => f.scene)).toEqual([1, 2])
    expect(found[0].rank).toBe('should')
    expect(found[0].fix).toContain('"part":"punch-in"')
    expect(found[0].fix).toContain('"picture":"app/chat.png"')
    expect(found[1].fix).toContain('"part":"screen-tour"')
  })

  it('says when a video is slow, and which scene to split', () => {
    const long = { ...title('Two'), say: 'Chat, marketing, video. One app.' } as Scene
    const slow = reviewFindings(
      input(
        [
          { scene: title('One'), seconds: 3.4 },
          { scene: long, seconds: 4.3 },
          { scene: title('Three'), seconds: 3.4 }
        ],
        lively
      )
    ).find((f) => f.code === 'slow_pace')!
    expect(slow.rank).toBe('could')
    expect(slow.scene).toBe(2)
    expect(slow.message).toMatch(/3 scenes in 11\.1 s: 3\.7 s a scene/)
    expect(slow.fix).toContain('about 4 scenes')
    expect(slow.fix).toContain('“Chat, marketing, video.” and “One app.”')
    const fast = input(
      [
        { scene: title('One'), seconds: 2.5 },
        { scene: title('Two'), seconds: 3 }
      ],
      lively
    )
    expect(codes(fast)).not.toContain('slow_pace')
  })

  it('asks for an ending part when the last scene puts words over a picture', () => {
    const over: Scene = {
      kind: 'page',
      html: '<img src="{{image:0}}"><h1>Explore</h1><script>scene.timeline()</script>',
      images: ['app/a.png'],
      heading: '',
      seconds: 3,
      say: 'Explore Titan117 today.'
    }
    const part: Scene = { ...over, heading: 'Closing call' }
    const found = reviewFindings(
      input(
        [
          { scene: title('One'), seconds: 3 },
          { scene: over, seconds: 3 }
        ],
        lively
      )
    )
    const ending = found.find((f) => f.code === 'own_ending')!
    expect(ending.rank).toBe('should')
    expect(ending.scene).toBe(2)
    expect(ending.fix).toContain('"part":"cta-close"')
    expect(ending.fix).toContain('"say":"Explore Titan117 today."')
    expect(
      codes(
        input(
          [
            { scene: title('One'), seconds: 3 },
            { scene: part, seconds: 3 }
          ],
          lively
        )
      )
    ).not.toContain('own_ending')
    expect(
      codes(
        input(
          [
            { scene: over, seconds: 3 },
            { scene: title('Two'), seconds: 3 }
          ],
          lively
        )
      )
    ).not.toContain('own_ending')
  })

  it('finds an empty first frame and a blank stretch, and puts them first', () => {
    const bad = input(
      [
        { scene: title('One'), seconds: 3 },
        { scene: title('Two'), seconds: 3 }
      ],
      (t, scene) =>
        t < 0.3 || (t > 3.9 && t < 5.2)
          ? { ink: 0, grey: frame(20 + scene * 60) }
          : lively(t, scene)
    )
    const found = reviewFindings(bad)
    expect(found.map((f) => f.code)).toEqual(['first_frame_empty', 'blank_span'])
    expect(found.every((f) => f.rank === 'must')).toBe(true)
    expect(found[1].message).toMatch(/Nothing is on screen from 4\.0 s to 5\.0 s/)
    expect(found[1].scene).toBe(2)
  })

  it('finds more than three seconds with nothing new, and two scenes that look the same', () => {
    const still = input(
      [
        { scene: title('One'), seconds: 5 },
        { scene: title('Two'), seconds: 3 }
      ],
      (t) => ({ ink: 0.08, grey: frame(40, t < 1 ? Math.round(t * 100) : 200) })
    )
    const found = reviewFindings(still)
    expect(found.map((f) => f.code)).toEqual(['dead_stretch', 'same_twice', 'slow_pace'])
    expect(found[0].message).toMatch(/Nothing changes on screen from 1\.0 s to 7\.5 s/)
    expect(found[1].message).toBe('Scenes 1 and 2 look the same.')
    expect(found.slice(0, 2).every((f) => f.rank === 'should')).toBe(true)
  })

  it('finds a designed scene’s words under our captions, only while it speaks', () => {
    const box = (text: string, y: number): TextBox =>
      ({
        id: 1,
        text,
        words: 2,
        rects: [],
        box: [200, y, 600, 80],
        size: 60,
        bold: true,
        colour: null,
        opacity: 1
      }) as unknown as TextBox
    const scenes = [
      { scene: pageScene('Start today.'), seconds: 3, voice: { at: 0.35, seconds: 1.2 } },
      { scene: pageScene(), seconds: 3 }
    ]
    const top = captionTop(1920, 1080)
    expect(top).toBeGreaterThan(0.72)
    expect(top).toBeLessThan(0.82)
    const text = new Map([
      [0, [box('Start free', 900), box('Titan117', 200)]],
      [1, [box('titan117.com', 940)]]
    ])
    const found = reviewFindings(input(scenes, lively, { text, captionTop: top }))
    expect(found.map((f) => f.code)).toEqual(['caption_covers_text'])
    expect(found[0].message).toBe('Scene 1: the captions are drawn over “Start free”.')
    // With captions off there is nothing to cover.
    expect(codes(input(scenes, lively, { text }))).toEqual([])
  })

  it('finds the spoken sentence written on screen, a scene that outstays its line, and a slow pace', () => {
    const found = reviewFindings(
      input(
        [
          {
            scene: title('Meet your new AI team.', 'Meet your new AI team!'),
            seconds: 6,
            voice: { at: 0.35, seconds: 1.5 }
          },
          {
            scene: title('Start free', 'It runs on your own laptop.'),
            seconds: 5,
            voice: { at: 0.35, seconds: 2.4 }
          }
        ],
        lively
      )
    )
    expect(found.map((f) => `${f.rank}:${f.code}:${f.scene}`)).toEqual([
      'should:says_it_twice:1',
      'should:slow_pace:1',
      'could:long_tail:1'
    ])
    const told = describeReview({ ok: true, seconds: 11, scenes: 2, findings: found, sheets: [] })
    expect(told).toContain('Should fix:\n- Scene 1 shows the sentence that is being said. Fix: ')
    expect(told).toContain('- 2 scenes in 11.0 s: 5.5 s a scene on average')
  })

  it('compares two frames by how much of them changed', () => {
    expect(changed(frame(40), frame(40))).toBe(0)
    expect(changed(frame(40), frame(45))).toBe(0)
    expect(changed(frame(40), frame(40, 100))).toBeCloseTo(0.1)
  })
})
