// The review of a whole video (decisions §112.6): which moments are drawn and
// what is found in what was measured. The drawing itself is tested in the real
// browser (test/live/video-scenes.live.ts).
import { describe, expect, it } from 'vitest'

import type { Scene, TextBox } from '../src/shared/video'
import { partOf } from '../src/engine/lib/marketing/video-parts'
import {
  captionTop,
  changed,
  MAX_SEND_BACKS,
  NOT_SENT_BACK,
  PLACEHOLDER,
  blankFill,
  decideBuild,
  describeReview,
  DESIGN_PASS_COST,
  reviewFindings,
  sheetPictures,
  splitSay,
  stillFix,
  type ReviewFinding,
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
    // The split is written out to copy: the same words in the same order, the second scene a ready part.
    expect(slow.fix).toContain('with "say": "Chat, marketing, video." and no "seconds"')
    expect(slow.fix).toMatch(/Second, new: \{"part":"[a-z-]+","fill":\{.*\},"say":"One app\."\}/)
    expect(slow.fix).toContain('call promo_video again, not video_script')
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
    expect(found[1].message).toMatch(/Scene 2: nothing is on screen from 4\.0 s to 5\.0 s/)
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
    expect(found[0].message).toMatch(/Scene 1: nothing changes on screen from 1\.0 s to 7\.5 s/)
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
            // When a voice starts is counted from the start of the video.
            voice: { at: 6.35, seconds: 2.4 }
          }
        ],
        lively
      )
    )
    expect(found.map((f) => `${f.rank}:${f.code}:${f.scene}`)).toEqual([
      'must:says_it_twice:1',
      'should:slow_pace:1',
      'could:long_tail:1'
    ])
    const told = describeReview({ ok: true, seconds: 11, scenes: 2, findings: found, sheets: [] })
    expect(told).toContain(
      'Must fix:\n- Scene 1 shows the sentence that is being said, or most of it; the captions already show it. Fix: '
    )
    expect(told).toContain('- 2 scenes in 11.0 s: 5.5 s a scene on average')
  })

  it('compares two frames by how much of them changed', () => {
    expect(changed(frame(40), frame(40))).toBe(0)
    expect(changed(frame(40), frame(45))).toBe(0)
    expect(changed(frame(40), frame(40, 100))).toBeCloseTo(0.1)
  })

  // ------------------------------------------ fixes written out to copy (decisions §117.2)

  it('cuts a line in two that say the same words in the same order', () => {
    expect(splitSay('Chat, marketing, video. One app.')).toEqual([
      'Chat, marketing, video.',
      'One app.'
    ])
    // No sentence ends inside it: the comma nearest the middle, else between two words.
    expect(splitSay('Your whole team, on your own laptop')).toEqual([
      'Your whole team,',
      'on your own laptop'
    ])
    expect(splitSay('One two three four five six')).toEqual(['One two three', 'four five six'])
    for (const say of ['Chat, marketing, video. One app.', 'A b c d e f g. H i. J k l m.'])
      expect(splitSay(say)!.join(' ')).toBe(say)
    // Too short to make two scenes of.
    expect(splitSay('Start free today')).toBeNull()
    expect(splitSay('')).toBeNull()
  })

  it('names what goes in each slot of a part, and a scene with one left in can be told', () => {
    const fill = blankFill(partOf('cta-close')!)
    expect(Object.keys(fill).length).toBeGreaterThan(0)
    for (const value of Object.values(fill).flat()) expect(String(value)).toMatch(PLACEHOLDER)
    // A picture the scene already has is put in, not asked for.
    const tour = blankFill(partOf('punch-in')!, 'app/chat.png')
    expect(tour.picture).toBe('app/chat.png')
    expect(PLACEHOLDER.test('Start free')).toBe(false)
    expect(PLACEHOLDER.test('a < b')).toBe(false)
  })

  it('writes a still screenshot’s fix with the areas read from the picture', () => {
    const areas = [
      { name: 'Dashboard', area: [2, 3, 20, 6] as [number, number, number, number] },
      { name: 'Pricing plans', area: [40.4, 30.6, 30, 12] as [number, number, number, number] },
      { name: 'Team members', area: [10, 60, 30, 12] as [number, number, number, number] }
    ]
    // A short scene punches in on the area the line talks about.
    const short = stillFix(2, 'app/home.png', 'See the pricing at a glance.', 3, areas)
    expect(short).toContain(
      '{"part":"punch-in","fill":{"picture":"app/home.png","area":"40 31 30 12","label":"Pricing plans"},"say":"See the pricing at a glance.","seconds":3}'
    )
    expect(short).toContain('Replace scene 2 with this, as it is')
    expect(short).not.toMatch(PLACEHOLDER)
    // A long one tours: the areas the line names first, then the others in the picture's order.
    const long = stillFix(1, 'app/home.png', 'Your team and your pricing.', 6, areas)
    expect(long).toContain('"part":"screen-tour"')
    expect(long).toContain('"areas":["40 31 30 12","10 60 30 12","2 3 20 6"]')
    // With no areas read, the places are left to fill in and the tool to ask is named.
    const blind = stillFix(1, 'app/home.png', 'Look.', 3)
    expect(blind).toMatch(PLACEHOLDER)
    expect(blind).toContain('picture_areas with {"picture": "app/home.png"}')
  })

  it('gives time back from scenes where nothing is said before it asks for fewer words', () => {
    const quiet = reviewFindings(
      input(
        [
          { scene: title('One'), seconds: 5 },
          { scene: title('Two', 'Say it.'), seconds: 3, voice: { at: 5.35, seconds: 2 } },
          { scene: title('Three'), seconds: 4 }
        ],
        lively,
        { fit: 9 }
      )
    ).find((f) => f.code === 'over_length')!
    expect(quiet.rank).toBe('must')
    // 12 s for 9: scene 1 alone gives 3.
    expect(quiet.fix).toBe(
      'Set "seconds": 2 on scene 1 (nothing is said there). Change nothing else.'
    )
    const spoken = reviewFindings(
      input(
        [
          { scene: title('One', 'A b c d e f.'), seconds: 6, voice: { at: 0.35, seconds: 5.5 } },
          { scene: title('Two', 'G h.'), seconds: 4, voice: { at: 6.35, seconds: 3.5 } }
        ],
        lively,
        { fit: 8 }
      )
    ).find((f) => f.code === 'over_length')!
    expect(spoken.scene).toBe(1)
    expect(spoken.fix).toMatch(/Say about 5 words fewer in scene 1/)
    expect(spoken.fix).toContain('video_script')
  })

  it('times a scene’s tail from when its voice really ends, in any scene', () => {
    const found = reviewFindings(
      input(
        [
          { scene: title('One', 'Hello there.'), seconds: 3, voice: { at: 0.35, seconds: 2 } },
          { scene: title('Two', 'And more.'), seconds: 6, voice: { at: 3.35, seconds: 1.5 } }
        ],
        lively
      )
    ).filter((f) => f.code === 'long_tail')
    expect(found.map((f) => f.scene)).toEqual([2])
    expect(found[0].fix).toBe('Set "seconds": 2.4 on scene 2.')
  })

  // ------------------------------------------ a build that reviews itself (decisions §117.2)

  const finding = (rank: ReviewFinding['rank'], scene: number, code = 'x'): ReviewFinding => ({
    code,
    rank,
    scene,
    at: 0,
    message: `${rank} thing in scene ${scene}.`,
    fix: `Change scene ${scene}.`
  })

  it('sends a video back twice for what must be fixed, then makes it and says what is left', () => {
    const must = [finding('must', 2), finding('should', 3), finding('could', 1)]
    const first = decideBuild(must, NOT_SENT_BACK, 'a')
    expect(first.build).toBe(false)
    if (first.build) return
    expect(first.rank).toBe('must')
    expect(first.output).toContain('The video was NOT made.')
    expect(DESIGN_PASS_COST).toMatch(/asks first/)
    expect(DESIGN_PASS_COST).toMatch(/Luna stays the cheap draft/)
    expect(
      sheetPictures([{ name: 'beats', jpeg: Buffer.from('jpeg'), width: 10, height: 8 }])
    ).toEqual([{ mime: 'image/jpeg', width: 10, height: 8, data: Buffer.from('jpeg') }])
    expect(first.output).toContain('time 1 of 2')
    expect(first.output).toContain('- must thing in scene 2. Do this: Change scene 2.')
    // What should be fixed rides along the first time; what could be better is never listed.
    expect(first.output).toContain('- should thing in scene 3.')
    expect(first.output).not.toContain('could thing')
    const second = decideBuild(must, { must: 1, should: true, last: 'a' }, 'b')
    expect(second.build).toBe(false)
    if (second.build) return
    expect(second.output).toContain('time 2 of 2')
    expect(second.output).not.toContain('should thing')
    const third = decideBuild(must, { must: MAX_SEND_BACKS, should: true, last: 'b' }, 'c')
    expect(third.build).toBe(true)
    if (!third.build) return
    expect(third.note).toContain('tell the user')
    expect(third.note).toContain('- must thing in scene 2.')
    expect(third.note).not.toContain('should thing')
  })

  it('makes a video that comes back exactly as it was sent', () => {
    // Asking again changes nothing, and the same call three times stops the task as a loop.
    const again = decideBuild([finding('must', 1)], { must: 1, should: true, last: 'same' }, 'same')
    expect(again.build).toBe(true)
    const should = decideBuild([finding('should', 1)], { must: 0, should: true, last: 'x' }, 'y')
    expect(should.build).toBe(true)
  })

  it('sends a video back once for what should be fixed, and never for what could be better', () => {
    const once = decideBuild([finding('should', 2)], NOT_SENT_BACK, 'a')
    expect(once.build).toBe(false)
    if (once.build) return
    expect(once.rank).toBe('should')
    expect(once.output).toContain('this is said once')
    const next = decideBuild([finding('should', 2)], { must: 0, should: true, last: 'a' }, 'b')
    expect(next).toEqual({ build: true, left: [finding('should', 2)], note: '' })
    expect(decideBuild([finding('could', 1)], NOT_SENT_BACK, 'a').build).toBe(true)
    expect(decideBuild([], NOT_SENT_BACK, 'a')).toEqual({ build: true, left: [], note: '' })
    // Something that must be fixed turns up after the advice was given: it still goes back.
    const late = decideBuild([finding('must', 1)], { must: 0, should: true, last: 'a' }, 'b')
    expect(late.build).toBe(false)
  })
})
