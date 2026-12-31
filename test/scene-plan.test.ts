// A part for every line in one go, and the findings that keep a video from being
// a slideshow of words (decisions §117.1, after the paid run of 30 Dec 2026).
import { describe, expect, it } from 'vitest'

import type { Scene, TextBox } from '../src/shared/video'
import {
  blankFill,
  describePlan,
  pictureIn,
  placeAreas,
  planScenes,
  rankAreas,
  type PlanArea
} from '../src/engine/lib/marketing/scene-plan'
import { fillPartScene, partOf } from '../src/engine/lib/marketing/video-parts'
import {
  NOT_SENT_BACK,
  PLACEHOLDER,
  THIN_SHARE,
  decideBuild,
  reviewFindings,
  reviewMoments,
  sceneIsWords,
  wordsFindings,
  wordsFixFrom,
  type Measured,
  type ReviewInput
} from '../src/engine/lib/marketing/video-review'

const AREAS: PlanArea[] = [
  { name: 'Dashboard', area: [2, 3, 20, 6] },
  { name: 'Approve every action', area: [60, 20, 30, 10] },
  { name: 'Credits left 1,500', area: [10, 70, 25, 8] }
]

describe('a part for every line of a script', () => {
  const lines = [
    { say: 'Meet your AI team.', shows: 'the name, large' },
    {
      say: 'It asks before it acts.',
      shows: 'the screenshot marketing/brand/shots/home-page-desktop.png'
    },
    { say: 'Nothing leaves your laptop.', shows: 'a few words' },
    { say: 'Safe by default.', shows: 'a few words' },
    { say: 'Fifteen hundred credits a month.', shows: 'a number counting up' },
    { say: 'Start free today.', shows: 'the name and the address' }
  ]

  it('gives one part a line, never the same twice, the last an ending', () => {
    const plan = planScenes(lines)
    expect(plan).toHaveLength(lines.length)
    expect(new Set(plan.map((p) => p.part.id)).size).toBe(lines.length)
    expect(plan[plan.length - 1].part.group).toBe('ending')
    plan.forEach((p, i) => {
      expect(p.scene.say).toBe(lines[i].say)
      expect(p.others.length).toBeLessThanOrEqual(2)
      expect(p.others.map((o) => o.id)).not.toContain(p.part.id)
    })
  })

  it('shows a named screenshot with a part that takes it, and no picture where none is named', () => {
    const plan = planScenes(lines)
    expect(pictureIn(lines[1].shows)).toBe('marketing/brand/shots/home-page-desktop.png')
    expect(plan[1].scene.fill.picture).toBe('marketing/brand/shots/home-page-desktop.png')
    for (const [i, p] of plan.entries())
      if (i !== 1) expect(p.part.slots.some((s) => s.picture && !s.optional)).toBe(false)
    expect(pictureIn('three points')).toBeNull()
  })

  it('leaves out three cards, three numbers and a laptop mockup unless the line asks', () => {
    const plan = planScenes([
      { say: 'Meet your AI team.', shows: 'the name, large' },
      { say: 'It builds apps, videos and tests.', shows: 'what the product does' },
      {
        say: 'See it on your laptop.',
        shows: 'the screenshot marketing/brand/shots/home-desktop.png'
      },
      { say: 'Start today.', shows: 'the call to action' }
    ])
    expect(plan.map((p) => p.part.id)).not.toContain('stat-trio')
    expect(plan.map((p) => p.part.id)).not.toContain('card-deal')
    expect(plan.map((p) => p.part.id)).not.toContain('laptop-frame')
    const asked = planScenes([
      { say: 'Three numbers that matter.', shows: 'three figures' },
      { say: 'Start today.', shows: 'the call to action' }
    ])
    expect(asked[0].part.group).toBe('numbers')
  })

  it('never puts two parts of only words in a row', () => {
    const wordy = Array.from({ length: 7 }, (_, i) => ({
      say: `Line ${i + 1} of the words.`,
      shows: 'a few words on screen'
    }))
    const plan = planScenes(wordy)
    plan.forEach((p, i) => {
      if (i) expect(p.part.group === 'words' && plan[i - 1].part.group === 'words').toBe(false)
    })
  })

  it('writes each scene out to copy, with <…> where the words are the agent’s', () => {
    const told = describePlan(planScenes(lines))
    expect(told).toHaveLength(lines.length)
    expect(told[0]).toMatch(/^1\. \{"part":"/)
    expect(PLACEHOLDER.test(told[0])).toBe(true)
    // A copied scene with a placeholder left in is refused; with words in, it is a scene.
    const first = planScenes(lines)[0]
    const fill = Object.fromEntries(
      Object.entries(blankFill(first.part)).map(([k, v]) => [
        k,
        Array.isArray(v) ? v.map(() => 'AI') : 'AI'
      ])
    )
    expect(() => fillPartScene(first.part.id, fill)).not.toThrow()
  })

  it('places the areas a line talks about, with their own words as labels', () => {
    expect(rankAreas('You approve every action.', AREAS)[0].area.name).toBe('Approve every action')
    const one = planScenes([
      { say: 'You approve every action.', shows: 'the screenshot app/home.png, one button' },
      { say: 'Start free.', shows: 'the name' }
    ])[0]
    placeAreas(one, AREAS)
    const fill = one.scene.fill
    const area = one.part.slots.find((s) => s.area && !s.optional)
    if (area && !area.list) expect(fill[area.name]).toBe('60 20 30 10')
    if (area?.list) {
      const places = fill[area.name] as string[]
      expect(places).toContain('60 20 30 10')
      for (const slot of one.part.slots)
        if (slot.list && !slot.optional && !slot.picture)
          expect(fill[slot.name] as string[]).toHaveLength(places.length)
    }
  })
})

const title = (heading: string, say = ''): Scene =>
  ({ kind: 'title', heading, text: '', seconds: 3, say }) as Scene
const shot = (image: string, say = ''): Scene =>
  ({ kind: 'image', image, heading: '', seconds: 3, say, fill: true }) as unknown as Scene
const part = (id: string, say = ''): Scene =>
  ({
    kind: 'page',
    html: '<h1>x</h1>',
    images: [],
    heading: id,
    seconds: 3,
    say,
    cue: { part: id }
  }) as unknown as Scene

describe('a video that is mostly words', () => {
  const SHOT = 'marketing/brand/shots/home-page-desktop.png'
  const PHOTO = 'marketing/brand/photos/the-bakery-1.png'

  it('knows a scene of only words', () => {
    expect(sceneIsWords(title('Hello'))).toBe(true)
    expect(sceneIsWords(part('headline-slam'))).toBe(true)
    expect(sceneIsWords(part('count-up'))).toBe(false)
    expect(sceneIsWords(shot(SHOT))).toBe(false)
  })

  it('says nothing of a video that shows things, or of one scene of words', () => {
    const fine = [title('A'), shot(SHOT), part('count-up'), part('stat-trio'), title('End')]
    expect(wordsFindings(fine, [SHOT])).toEqual([])
    expect(wordsFindings([title('A'), title('End')], [SHOT])).toEqual([])
  })

  it('must be fixed with a picture at hand: two in a row, or more than a third', () => {
    const row = [
      shot(SHOT),
      title('A', 'One.'),
      title('B', 'Two.'),
      part('count-up'),
      part('bar-chart'),
      part('stat-trio'),
      title('End')
    ]
    const found = wordsFindings(row, [SHOT, PHOTO])
    expect(found.map((f) => `${f.rank}:${f.code}:${f.scene}`)).toEqual(['must:mostly_words:3'])
    // The picture not yet in the video is offered first; a photo is shown as a photo.
    expect(found[0].fix).toContain(`"part":"photo-band"`)
    expect(found[0].fix).toContain(PHOTO)
    expect(found[0].fix).toContain('"say":"Two."')
    expect(PLACEHOLDER.test(found[0].fix)).toBe(true)

    const third = [
      title('A'),
      part('count-up'),
      title('B'),
      part('bar-chart'),
      title('C'),
      title('End')
    ]
    const more = wordsFindings(third, [SHOT])
    expect(more.every((f) => f.rank === 'must')).toBe(true)
    expect(more.length).toBeGreaterThan(0)
    expect(more.length).toBeLessThanOrEqual(2)
    expect(more[0].fix).toContain(SHOT)
  })

  it('should be fixed without a picture, with a part that is not only words', () => {
    const found = wordsFindings([title('A', 'One.'), title('B', 'Two.'), title('End')], [])
    expect(found.map((f) => `${f.rank}:${f.scene}`)).toEqual(['should:2'])
    const id = /"part":"([a-z-]+)"/.exec(found[0].fix)![1]
    expect(partOf(id)!.group).not.toBe('words')
    expect(found[0].fix).toContain('page_capture')
  })

  it('writes the fix with the screenshot whose own words the line says', () => {
    const fix = wordsFixFrom(2, 'You approve every action.', 3, [
      {
        picture: 'a.png',
        areas: [{ name: 'Pricing', area: [1, 1, 10, 5], kind: 'heading' }] as never
      },
      { picture: SHOT, areas: AREAS.map((a) => ({ ...a, kind: 'text' })) as never }
    ])
    expect(fix).toContain(SHOT)
    expect(fix).toContain('60 20 30 10')
    expect(wordsFixFrom(2, 'Nothing in common.', 3, [{ picture: 'a.png', areas: [] }])).toBeNull()
  })
})

describe('words that repeat the voice, and a frame left empty', () => {
  const pageScene = (say: string): Scene =>
    ({
      kind: 'page',
      html: '<h1>x</h1>',
      images: [],
      heading: 'Designed',
      seconds: 3,
      say
    }) as Scene
  const box = (text: string): TextBox =>
    ({ text, x: 100, y: 200, width: 600, height: 90, size: 80 }) as unknown as TextBox

  function input(
    scenes: Scene[],
    look: (scene: number) => Measured,
    more: Partial<ReviewInput> = {}
  ): ReviewInput {
    let start = 0
    const timed = scenes.map((scene) => {
      const entry = { scene, start, seconds: 3, voice: null }
      start += 3
      return entry
    })
    const moments = reviewMoments(timed)
    return {
      timed,
      moments,
      measured: moments.map((m) => look(m.scene)),
      text: new Map(),
      captionTop: null,
      width: 1920,
      height: 1080,
      ...more
    }
  }
  const grey = (scene: number, t = 0): number[] =>
    Array.from({ length: 1000 }, (_, i) => (i < 100 + scene * 37 + t ? 255 : 20 + scene * 50))
  let tick = 0
  const full = (scene: number): Measured => ({
    ink: 0.08,
    grey: grey(scene, (tick += 11) % 300),
    box: [0.05, 0.1, 0.95, 0.75]
  })

  it('finds most of the spoken line on screen, by its words and not its exact text', () => {
    const say = 'Nothing goes out of your laptop without your OK.'
    const scenes = [pageScene(say), pageScene('Start free today.')]
    const found = reviewFindings(
      input(scenes, full, { text: new Map([[0, [box('Nothing goes out without your OK')]]]) })
    )
    const twice = found.filter((f) => f.code === 'says_it_twice')
    expect(twice.map((f) => `${f.rank}:${f.scene}`)).toEqual(['must:1'])
    expect(twice[0].fix).toContain('at most three words')
    // Two or three words that matter are what belongs on screen.
    const short = reviewFindings(
      input(scenes, full, { text: new Map([[0, [box('Your OK first')]]]) })
    )
    expect(short.filter((f) => f.code === 'says_it_twice')).toEqual([])
  })

  it('finds a scene whose content sits in a corner of the frame', () => {
    const corner = (scene: number): Measured =>
      scene === 0 ? { ...full(scene), box: [0.05, 0.4, 0.4, 0.6] } : full(scene)
    const scenes = [pageScene('One thing.'), pageScene('Another thing.'), pageScene('The end.')]
    const found = reviewFindings(input(scenes, corner)).filter((f) => f.code === 'thin_scene')
    expect(found.map((f) => `${f.rank}:${f.scene}`)).toEqual(['should:1'])
    expect(found[0].message).toContain('7% of the frame')
    expect(THIN_SHARE).toBeCloseTo(0.3)
    // A frame that is filled, and one that wasn't measured, say nothing.
    expect(reviewFindings(input(scenes, full)).some((f) => f.code === 'thin_scene')).toBe(false)
    const unmeasured = (scene: number): Measured => ({ ink: 0.08, grey: full(scene).grey })
    expect(reviewFindings(input(scenes, unmeasured)).some((f) => f.code === 'thin_scene')).toBe(
      false
    )
  })
})

describe('a send-back that is short to read', () => {
  it('writes a fix out once when two findings ask for the same change', () => {
    const fix = 'Put two scenes in place of scene 1. First: scene 1 as it is.'
    const told = decideBuild(
      [
        { code: 'slow_pace', rank: 'should', message: 'Slow.', fix, at: 0, scene: 1 },
        {
          code: 'dead_stretch',
          rank: 'should',
          message: 'Scene 1: nothing changes.',
          fix,
          at: 0,
          scene: 1
        }
      ],
      NOT_SENT_BACK,
      'video-a'
    )
    expect(told.build).toBe(false)
    if (told.build) return
    expect(told.output.split(fix)).toHaveLength(2)
    expect(told.output).toContain('Do this: the same change as written above for scene 1.')
  })
})
