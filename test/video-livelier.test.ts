/**
 * What the third paid run of 30 Dec 2026 showed (decisions §117.1): a desktop page as a
 * small band in an upright video, the same card scene after scene, a plan's card cut at
 * the frame's edge. Each rule here is checked on made-up areas, with no browser.
 */
import { describe, expect, it } from 'vitest'
import {
  familyLimit,
  familyOf,
  familyOfPart,
  finishPictures,
  planScenes,
  sceneOf,
  unfilled,
  placePhotos,
  wholeZoom,
  type PlanArea
} from '../src/engine/lib/marketing/scene-plan'
import {
  alikeNames,
  mapArea,
  mapStop,
  sceneForShape,
  scenesForShape,
  twinOf,
  type ShapeDeps
} from '../src/engine/lib/marketing/scene-shape'
import {
  layoutFindings,
  layoutOf,
  smallCaptureFindings
} from '../src/engine/lib/marketing/video-review'
import { checkVideo } from '../src/engine/lib/marketing/video'

const DESK = 'marketing/brand/shots/pricing-simple-pricing-desktop.png'
const PHONE = 'marketing/brand/shots/pricing-simple-pricing-phone.png'

/** Three plans side by side on a desktop page; one under the other on a phone. */
const WIDE: PlanArea[] = [
  { name: 'Simple pricing, local is free', area: [4, 8, 60, 10] },
  { name: 'Starter €15 a month, 1,500 credits.', area: [4, 40, 28, 30] },
  { name: 'Pro €25 a month, 3,000 credits.', area: [36, 40, 28, 30] },
  { name: 'Team €20 a seat, shared agents.', area: [68, 40, 28, 30] }
]
const TALL: PlanArea[] = [
  { name: 'Simple pricing, local is free', area: [6, 4, 88, 12] },
  { name: 'Starter €15 a month, 1,500 credits.', area: [6, 24, 88, 20] },
  { name: 'Pro €25 a month, 3,000 credits.', area: [6, 48, 88, 20] },
  { name: 'Team €20 a seat, shared agents.', area: [6, 72, 88, 20] }
]

const deps = (files: string[], areas: Record<string, PlanArea[]>): ShapeDeps => ({
  exists: async (path) => files.includes(path),
  areas: async (path) => areas[path] ?? []
})

describe('an upright video shows a capture’s phone twin', () => {
  it('names the twin of a desktop capture, and of nothing else', () => {
    expect(twinOf(DESK)).toBe(PHONE)
    expect(twinOf('marketing/brand/photos/loaves-1.png')).toBeNull()
    expect(twinOf(PHONE)).toBeNull()
  })

  it('finds the same words again whatever the punctuation', () => {
    expect(
      alikeNames('Starter €15 a month, 1,500 credits.', 'Starter 15 a month 1500 credits')
    ).toBe(1)
    expect(alikeNames('Starter', 'Team')).toBe(0)
  })

  it('moves an area and a camera stop to the same words in the twin', () => {
    // The Pro card: the middle of a desktop page, the third quarter of a phone's.
    expect(mapArea([36, 40, 28, 30], WIDE, TALL)).toEqual([4.5, 46.5, 91, 23])
    const stop = mapStop({ x: 0.5, y: 0.55, when: 'pro' }, WIDE, TALL)
    expect(stop).toMatchObject({ x: 0.5, y: 0.58, when: 'pro' })
    // On a phone the whole width is in the frame.
    expect(stop!.zoom).toBe(1)
    // Words that are not in the twin are not guessed at.
    expect(mapArea([36, 40, 28, 30], WIDE, [TALL[0]])).toBeNull()
    expect(mapStop({ x: 0.1, y: 0.95 }, WIDE, TALL)).toBeNull()
  })

  it('swaps the picture of a picture scene in portrait only, with its stops', async () => {
    const scene = {
      kind: 'image',
      image: DESK,
      fill: true,
      focus: [
        { x: 0.18, y: 0.55, zoom: 1.09, when: 'starter' },
        { x: 0.82, y: 0.55, zoom: 1.09, when: 'team' }
      ],
      say: 'Starter is fifteen. Team is twenty a seat.'
    }
    const d = deps([DESK, PHONE], { [DESK]: WIDE, [PHONE]: TALL })
    expect(await sceneForShape(scene, 'landscape', d)).toBe(scene)
    const tall = (await sceneForShape(scene, 'portrait', d)) as typeof scene
    expect(tall.image).toBe(PHONE)
    expect(tall.focus.map((f) => f.when)).toEqual(['starter', 'team'])
    expect(tall.focus[0].y).toBeLessThan(tall.focus[1].y)
    expect(tall.focus.every((f) => f.x === 0.5)).toBe(true)
    // No twin saved: the scene stays as it is.
    expect(await sceneForShape(scene, 'portrait', deps([DESK], { [DESK]: WIDE }))).toBe(scene)
  })

  it('swaps the picture and the area of a ready part, and leaves a laptop its desktop page', async () => {
    const d = deps([DESK, PHONE], { [DESK]: WIDE, [PHONE]: TALL })
    const lit = {
      part: 'one-lit',
      fill: { picture: DESK, area: '36 40 28 30', label: 'Pro' },
      say: 'Pro is twenty-five.'
    }
    const [tall] = (await scenesForShape([lit], 'portrait', d)) as (typeof lit)[]
    expect(tall.fill).toEqual({ picture: PHONE, area: '4.5 46.5 91 23', label: 'Pro' })
    // The scene as given is not changed: the same list makes every shape.
    expect(lit.fill.picture).toBe(DESK)
    const laptop = { part: 'laptop-frame', fill: { picture: DESK }, say: 'On your laptop.' }
    expect(await sceneForShape(laptop, 'portrait', d)).toBe(laptop)
    // An area whose words the twin doesn't show keeps the desktop picture.
    const gone = deps([DESK, PHONE], { [DESK]: WIDE, [PHONE]: [TALL[0]] })
    expect(await sceneForShape(lit, 'portrait', gone)).toBe(lit)
    // The swapped scene is one the video takes.
    expect(() => checkVideo({ title: 'T', scenes: [tall], format: 'portrait' })).not.toThrow()
  })
})

describe('the camera never cuts what stands beside the thing it shows', () => {
  it('stays wide enough for three plans side by side', () => {
    for (const card of WIDE.slice(1)) {
      const zoom = wholeZoom(card, WIDE)
      const wide = 100 / zoom
      const mid = card.area[0] + card.area[2] / 2
      const left = Math.max(0, Math.min(100 - wide, mid - wide / 2))
      for (const other of WIDE.slice(1)) {
        expect(other.area[0]).toBeGreaterThanOrEqual(left - 0.5)
        expect(other.area[0] + other.area[2]).toBeLessThanOrEqual(left + wide + 0.5)
      }
    }
  })

  it('still goes close to a thing that stands alone', () => {
    const alone: PlanArea[] = [
      { name: 'How it works', area: [5, 10, 30, 12] },
      { name: 'Order for tomorrow', area: [5, 70, 22, 10] }
    ]
    expect(wholeZoom(alone[1], alone)).toBeCloseTo(1.33, 2)
  })
})

describe('a plan is not the same layout scene after scene', () => {
  const HOME = 'marketing/brand/shots/home-how-it-works-desktop.png'
  const AREAS: PlanArea[] = [
    { name: 'How it works', area: [5, 10, 30, 12] },
    { name: 'Install it and tell Titan the job', area: [5, 30, 50, 8] },
    { name: 'Approve and get the result', area: [5, 44, 40, 8] },
    { name: 'Download', area: [5, 70, 16, 10] }
  ]

  it('shows one picture three ways when three lines show it', () => {
    const plan = planScenes(
      [
        { say: 'Here is how it works.', shows: `the section ${HOME}` },
        { say: 'Install it and tell Titan the job.', shows: `the first step in ${HOME}` },
        { say: 'Approve, and get the result.', shows: `the second step in ${HOME}` },
        { say: 'Press download to start.', shows: `the download button in ${HOME}` },
        { say: 'Start with Titan117.', shows: 'the ending' }
      ],
      { name: 'Titan117', website: 'https://titan117.com' }
    )
    finishPictures(plan, new Map([[HOME, AREAS]]))
    const families = plan.map(familyOf)
    families.slice(1).forEach((family, i) => expect(family).not.toBe(families[i]))
    // No part twice, and nothing left to write: the plan goes out in one call.
    const parts = plan.filter((p) => !p.plain).map((p) => p.part.id)
    expect(new Set(parts).size).toBe(parts.length)
    expect(plan.flatMap(unfilled)).toEqual([])
    // Each line still shows the picture it names.
    for (const one of plan.slice(0, 4)) expect(JSON.stringify(sceneOf(one))).toContain(HOME)
  })

  it('holds no family in more than a third of the scenes when lines name no picture', () => {
    const lines = [
      'Your team is busy.',
      'Jobs pile up every week.',
      'Titan takes the small ones.',
      'It writes the report.',
      'It checks the site.',
      'It drafts the post.',
      'You approve each one.',
      'Nothing leaves your laptop.',
      'Start today.'
    ].map((say) => ({ say, shows: 'words on the brand’s ground' }))
    const plan = planScenes(lines)
    const families = plan.map(familyOf)
    const most = Math.max(
      ...[...new Set(families)].map((f) => families.filter((x) => x === f).length)
    )
    expect(most).toBeLessThanOrEqual(familyLimit(lines.length) + 1)
    let row = 1
    for (let i = 1; i < families.length; i++) {
      row = families[i] === families[i - 1] ? row + 1 : 1
      expect(row).toBeLessThan(3)
    }
  })

  it('shows the site’s own photos in a plan of words, two at most, never side by side', () => {
    const lines = ['One.', 'Two.', 'Three.', 'Four.', 'Five.', 'Six.'].map((say) => ({
      say: `${say} We bake every morning.`,
      shows: 'words'
    }))
    const plan = planScenes(lines)
    const before = plan.filter((p) => p.part.group === 'words').length
    placePhotos(plan, [
      'marketing/brand/photos/warm-loaves-1.png',
      'marketing/brand/photos/the-oven-2.png',
      'marketing/brand/photos/the-shop-3.png'
    ])
    const photos = plan.filter((p) => p.part.id === 'photo-band')
    expect(photos.length).toBe(Math.min(2, before > 2 ? 2 : photos.length))
    expect(photos.length).toBeGreaterThan(0)
    expect(photos[0].scene.fill).toMatchObject({
      picture: 'marketing/brand/photos/warm-loaves-1.png',
      title: 'Warm loaves'
    })
    expect(familyOf(plan[0])).not.toBe('photo')
    expect(familyOf(plan[plan.length - 1])).not.toBe('photo')
    plan.slice(1).forEach((p, i) => {
      if (familyOf(p) === 'photo') expect(familyOf(plan[i])).not.toBe('photo')
    })
  })

  it('knows the families of the capture parts', () => {
    expect(familyOfPart('one-lit')).toBe('mark')
    expect(familyOfPart('punch-in')).toBe('move')
    expect(familyOfPart('laptop-frame')).toBe('device')
    expect(familyOfPart('headline-slam')).toBe('words')
  })
})

describe('the review finds the same layout in a row and words too small to read', () => {
  const image = (picture: string, say: string, focus = true): Record<string, unknown> => ({
    kind: 'image',
    image: picture,
    fill: true,
    ...(focus ? { focus: [{ x: 0.5, y: 0.5, zoom: 1.1 }] } : {}),
    say
  })
  const spec = (scenes: unknown[], format = 'landscape'): ReturnType<typeof checkVideo> =>
    checkVideo({ title: 'T', scenes, format })

  it('names the second of two scenes that show one picture the same way, with a part to copy', () => {
    const video = spec([
      { kind: 'title', heading: 'Titan117', say: 'Meet Titan.' },
      image(DESK, 'Simple pricing.'),
      image(DESK, 'Pro is twenty-five.'),
      { kind: 'outro', heading: 'Start', say: 'Start today.' }
    ])
    expect(video.scenes.map(layoutOf)).toEqual(['title', 'camera', 'camera', 'outro'])
    const found = layoutFindings(video.scenes)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'same_layout', rank: 'should', scene: 3, picture: DESK })
    expect(found[0].fix).toContain('"part":"one-lit"')
    expect(found[0].fix).toContain(DESK)
    expect(found[0].fix).toContain('"say":"Pro is twenty-five."')
  })

  it('names three scenes of one family in a row, and says nothing of a varied video', () => {
    const other = 'marketing/brand/shots/home-page-desktop.png'
    const third = 'marketing/brand/shots/agents-page-desktop.png'
    const row = spec([image(DESK, 'One.'), image(other, 'Two.'), image(third, 'Three.')])
    expect(layoutFindings(row.scenes).map((f) => f.scene)).toEqual([3])
    const varied = spec([
      { kind: 'title', heading: 'Titan117', say: 'Meet Titan.' },
      image(DESK, 'Simple pricing.'),
      { part: 'one-lit', fill: { picture: DESK, area: '36 40 28 30', label: 'Pro' }, say: 'Pro.' },
      image(other, 'The home page.'),
      { kind: 'outro', heading: 'Start', say: 'Start today.' }
    ])
    expect(layoutFindings(varied.scenes)).toEqual([])
  })

  it('finds a desktop capture whose words are too small, by the renderer’s own sums', () => {
    const sizes: Record<string, { width: number; height: number }> = {
      // A whole desktop section at twice the size, as the third run's videos showed it.
      [DESK]: { width: 2880, height: 1392 },
      // The same part as it is saved now: cut to its content, not past 2,000 points.
      'marketing/brand/shots/cut-desktop.png': { width: 1440, height: 700 },
      [PHONE]: { width: 780, height: 1100 }
    }
    const sizeOf = (path: string): { width: number; height: number } | undefined => sizes[path]
    const old = spec([image(DESK, 'Simple pricing.', false)], 'portrait')
    const found = smallCaptureFindings(old.scenes, 'portrait', sizeOf)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'capture_words_small', rank: 'should', scene: 1 })
    expect(found[0].fix).toContain('page_capture')
    // Cut to its content, or its phone twin: read in both shapes.
    for (const format of ['portrait', 'landscape'] as const) {
      const cut = spec([image('marketing/brand/shots/cut-desktop.png', 'Pricing.')], format)
      expect(smallCaptureFindings(cut.scenes, format, sizeOf)).toEqual([])
    }
    const twin = spec([image(PHONE, 'Pricing.')], 'portrait')
    expect(smallCaptureFindings(twin.scenes, 'portrait', sizeOf)).toEqual([])
  })
})
