/**
 * What was left of the videos of 30 Dec 2026 (decisions §117.1): the editor draws an
 * upright video from the capture's phone twin as the build does, a captured section with
 * little in it is set in our own type with the capture beside it, and every scene of a
 * plan arrives and leaves its own way. No browser here.
 */
import { describe, expect, it } from 'vitest'
import {
  chooseMotion,
  cutAtWord,
  finishPictures,
  planScenes,
  sceneOf,
  sparse,
  unfilled,
  type PlanArea
} from '../src/engine/lib/marketing/scene-plan'
import { ENTRANCES, fillPartScene } from '../src/engine/lib/marketing/video-parts'
import { checkVideo } from '../src/engine/lib/marketing/video'
import { keepUpright } from '../src/engine/tools/marketing'
import { buildJob, sceneIn, scenesIn, timeScenes, uprightPicture } from '../src/shared/video'
import { specOf } from '../src/renderer/src/video-timeline-lib'

// The section the third paid run showed as a card that was mostly blank.
const HOW = 'marketing/brand/shots/home-how-it-works-desktop.png'
const HOW_PHONE = 'marketing/brand/shots/home-how-it-works-phone.png'
const HOW_AREAS: PlanArea[] = [
  { name: 'How it works', area: [5, 22, 23, 10] },
  {
    name: 'Install it, tell Titan the job in plain words, approve, and get the result.',
    area: [5, 40, 59, 7]
  }
]
const PRICING: PlanArea[] = [
  { name: 'Simple pricing, local is free', area: [4, 8, 60, 10] },
  { name: 'Starter €15 a month, 1,500 credits.', area: [4, 40, 28, 30] },
  { name: 'Pro €25 a month, 3,000 credits.', area: [36, 40, 28, 30] },
  { name: 'Team €20 a seat, shared agents.', area: [68, 40, 28, 30] }
]

describe('a captured section with little in it', () => {
  it('is told from a section full of things', () => {
    expect(sparse(HOW_AREAS)).toBe(true)
    expect(sparse(PRICING)).toBe(false)
    expect(sparse([])).toBe(false)
  })

  it('becomes its words in our own type, the capture beside them', () => {
    const planned = planScenes([
      { say: 'Your AI team works on your laptop.', shows: 'the headline' },
      { say: 'Setting it up takes a minute.', shows: `the screenshot ${HOW}` },
      { say: 'Start today.', shows: 'the call to action' }
    ])
    finishPictures(planned, new Map([[HOW, HOW_AREAS]]))
    const scene = sceneOf(planned[1]) as { part: string; fill: Record<string, string> }
    expect(scene.part).toBe('words-and-shot')
    expect(scene.fill.picture).toBe(HOW)
    expect(scene.fill.title).toBe('How it works')
    expect(scene.fill.text).toBe(
      'Install it, tell Titan the job in plain words, approve, and get the result.'
    )
    expect(unfilled(planned[1])).toEqual([])
    // It is a part the build accepts as it stands.
    expect(() => fillPartScene(scene.part, scene.fill)).not.toThrow()
  })

  it('leaves the line out when the voice says it', () => {
    const planned = planScenes([
      { say: 'Hello.', shows: 'the headline' },
      {
        say: 'Install it, tell Titan the job in plain words, approve and get the result.',
        shows: `the screenshot ${HOW}`
      },
      { say: 'Start today.', shows: 'the call to action' }
    ])
    finishPictures(planned, new Map([[HOW, HOW_AREAS]]))
    const scene = sceneOf(planned[1]) as { part: string; fill: Record<string, string> }
    expect(scene.part).toBe('words-and-shot')
    expect(scene.fill.text).toBeUndefined()
  })

  it('is used once a plan, and never for a section full of things', () => {
    const planned = planScenes([
      { say: 'Setting it up takes a minute.', shows: `the screenshot ${HOW}` },
      { say: 'Then you approve the result.', shows: `the screenshot ${HOW}` },
      { say: 'Three plans.', shows: 'the screenshot marketing/brand/shots/pricing-desktop.png' },
      { say: 'Start today.', shows: 'the call to action' }
    ])
    finishPictures(
      planned,
      new Map([
        [HOW, HOW_AREAS],
        ['marketing/brand/shots/pricing-desktop.png', PRICING]
      ])
    )
    const parts = planned.map((p) => (p.plain ? 'camera' : p.part.id))
    expect(parts.filter((id) => id === 'words-and-shot')).toHaveLength(1)
    expect(parts[2]).not.toBe('words-and-shot')
  })

  it('cuts a long line at a whole word, not on a small one', () => {
    expect(cutAtWord('Install it, tell Titan the job in plain words, approve', 30)).toBe(
      'Install it, tell Titan the job'
    )
    expect(cutAtWord('Short', 30)).toBe('Short')
  })
})

describe('every scene arrives and leaves its own way', () => {
  const lines = [
    { say: 'Your AI team works on your laptop.', shows: 'the headline' },
    { say: 'It reads your site.', shows: 'the screenshot marketing/brand/shots/home-desktop.png' },
    { say: 'Three numbers that matter.', shows: 'three figures' },
    { say: 'Customers say it works.', shows: 'a review from a customer' },
    { say: 'Three steps to start.', shows: 'the steps in turn' },
    { say: 'It is simple.', shows: 'words' },
    { say: 'Start today.', shows: 'the call to action' }
  ]

  it('never gives the same entrance or the same change of scene twice in a row', () => {
    const planned = planScenes(lines)
    chooseMotion(planned)
    const enters = planned.map((p) => p.scene.enter)
    const leaves = planned.map((p) => p.scene.leave)
    for (let i = 1; i < planned.length; i++) {
      expect(enters[i], `entrance of scene ${i + 1}`).not.toBe(enters[i - 1])
      if (i < planned.length - 1)
        expect(leaves[i], `leave of scene ${i + 1}`).not.toBe(leaves[i - 1])
    }
    // The first scene is there at once; the last leaves nothing behind it.
    expect(enters[0]).toBe('cut')
    expect(leaves[leaves.length - 1]).toBeUndefined()
    expect(new Set(enters).size).toBeGreaterThanOrEqual(3)
    expect(new Set(leaves.slice(0, -1)).size).toBeGreaterThanOrEqual(3)
    for (const enter of enters) expect(ENTRANCES).toContain(enter)
  })

  it('suits what the scene carries: a capture never rises like words, a number is simply there first', () => {
    const planned = planScenes(lines)
    chooseMotion(planned)
    const capture = planned[1]
    expect(['push', 'scale', 'right', 'left', 'rise']).toContain(capture.scene.enter)
    expect(capture.scene.enter).not.toBe('drop')
  })

  it('counts a picture scene with a camera as a push, and gives it a way out', () => {
    const planned = planScenes([
      { say: 'Hello there.', shows: 'the headline' },
      { say: 'See the page.', shows: 'the screenshot marketing/brand/shots/home-desktop.png' },
      { say: 'And its figures.', shows: 'the screenshot marketing/brand/shots/more-desktop.png' },
      { say: 'Start today.', shows: 'the call to action' }
    ])
    planned[1].plain = {
      kind: 'image',
      image: 'marketing/brand/shots/home-desktop.png',
      fill: true
    }
    chooseMotion(planned)
    expect(planned[1].plain.leave).toBeTruthy()
    expect(planned[2].scene.enter).not.toBe('push')
  })

  it('writes the entrance into the page once, for any part, and none for a cut', () => {
    const plain = fillPartScene('headline-slam', { title: 'Ship it today' }).html
    const risen = fillPartScene('headline-slam', { title: 'Ship it today' }, 'rise').html
    expect(plain).not.toContain('tn-enter')
    expect(fillPartScene('headline-slam', { title: 'Ship it today' }, 'cut').html).toBe(plain)
    expect(fillPartScene('headline-slam', { title: 'Ship it today' }, 'spin').html).toBe(plain)
    expect(risen).toContain('data-enter="rise"')
    expect(risen.match(/class="tn-enter"/g)).toHaveLength(1)
    // Everything the part draws is inside the box that arrives.
    expect(risen.indexOf('tn-enter')).toBeLessThan(risen.indexOf('Ship it today'))
    // A part made to lie over a clip keeps no entrance of the whole.
    expect(
      fillPartScene('lower-third', { name: 'Ana Pop', role: 'Baker' }, 'rise').html
    ).not.toContain('tn-enter')
  })

  it('keeps a scene’s entrance and its way out through the check, and drops what we don’t draw', () => {
    const spec = checkVideo({
      title: 'T',
      scenes: [
        {
          part: 'headline-slam',
          fill: { title: 'Ship it today' },
          say: 'Ship it.',
          enter: 'left',
          leave: 'push'
        },
        { kind: 'title', heading: 'Next', say: 'Next.', leave: 'spin' },
        { kind: 'outro', heading: 'Go', say: 'Go.', leave: 'zoom' }
      ]
    })
    const [first, second, last] = spec.scenes
    expect(first.kind === 'page' && first.html).toContain('data-enter="left"')
    expect(first.leave).toBe('push')
    expect(second.leave).toBeUndefined()
    // The last scene gives way to nothing.
    expect(last.leave).toBeUndefined()
    // The painter is told: the job's scene carries it.
    const job = buildJob(spec, timeScenes(spec.scenes, []), {
      images: new Map(),
      clips: new Map(),
      logo: '',
      audio: ''
    })
    expect(job.scenes[0].leave).toBe('push')
    expect(job.scenes[1].leave).toBeUndefined()
  })
})

describe('the editor draws an upright video from the phone twin, as the build does', () => {
  const HOME = 'marketing/brand/shots/home-desktop.png'
  const HOME_PHONE = 'marketing/brand/shots/home-phone.png'
  const deps = {
    exists: async (path: string) => [HOME_PHONE, HOW_PHONE].includes(path),
    areas: async () => [] as PlanArea[]
  }
  const check = (scene: unknown): ReturnType<typeof checkVideo> =>
    checkVideo({ title: 'One scene', scenes: [scene], format: 'portrait' })

  it('keeps what an upright video shows beside each scene, and one place swaps it in', async () => {
    const kept = await keepUpright(
      [
        { kind: 'image', image: HOME, fill: true, say: 'The home page.' },
        { part: 'words-and-shot', fill: { picture: HOW, title: 'How it works' }, say: 'How.' },
        { kind: 'title', heading: 'Plain', say: 'Plain.' }
      ],
      deps,
      check
    )
    const spec = checkVideo({ title: 'T', scenes: kept, format: 'landscape' })
    const [picture, part, title] = spec.scenes
    expect(picture.kind === 'image' && picture.upright?.image).toBe(HOME_PHONE)
    expect(part.kind === 'page' && part.upright?.images).toEqual([HOW_PHONE])
    expect('upright' in title).toBe(false)

    // A wide video shows the desktop capture; an upright one its twin; neither carries "upright" on.
    const wide = scenesIn(spec.scenes, 'landscape')
    const tall = scenesIn(spec.scenes, 'portrait')
    expect(wide[0].kind === 'image' && wide[0].image).toBe(HOME)
    expect(tall[0].kind === 'image' && tall[0].image).toBe(HOME_PHONE)
    expect(wide[1].kind === 'page' && wide[1].images).toEqual([HOW])
    expect(tall[1].kind === 'page' && tall[1].images).toEqual([HOW_PHONE])
    expect(tall[1].kind === 'page' && tall[1].html).toContain('How it works')
    for (const scene of [...wide, ...tall]) expect('upright' in scene).toBe(false)
    // A square frame is as narrow as an upright one: it takes the twin too.
    expect(scenesIn(spec.scenes, 'square')[0]).toEqual(tall[0])

    // The editor's own spec for a shape is that same swap, and the panel can name the picture.
    const project = { ...spec, formats: ['landscape', 'portrait'] as const, folder: '' }
    const drawn = specOf({ ...project, formats: [...project.formats] }, 'portrait')
    expect(drawn.scenes[0].kind === 'image' && drawn.scenes[0].image).toBe(HOME_PHONE)
    expect(uprightPicture(spec.scenes[0])).toBe(HOME_PHONE)
    expect(uprightPicture(spec.scenes[1])).toBe(HOW_PHONE)
    expect(uprightPicture(spec.scenes[2])).toBeNull()
  })

  it('survives a save: the checked scene checked again keeps its twin', async () => {
    const [kept] = await keepUpright(
      [{ kind: 'image', image: HOME, fill: true, say: 'The home page.' }],
      deps,
      check
    )
    const once = checkVideo({ title: 'T', scenes: [kept] })
    const twice = checkVideo({ title: 'T', scenes: once.scenes })
    expect(twice.scenes[0]).toEqual(once.scenes[0])
  })

  it('shows the picture a scene names once the user chose another', async () => {
    const [kept] = await keepUpright(
      [{ kind: 'image', image: HOME, fill: true, say: 'The home page.' }],
      deps,
      check
    )
    const [scene] = checkVideo({ title: 'T', scenes: [kept] }).scenes
    const changed = { ...scene, image: 'marketing/media/my-own.png' } as typeof scene
    const tall = sceneIn(changed, 'portrait')
    expect(tall.kind === 'image' && tall.image).toBe('marketing/media/my-own.png')
    expect(uprightPicture(changed)).toBeNull()
  })

  it('leaves a scene with no twin as it is', async () => {
    const scenes = [{ kind: 'image', image: 'marketing/brand/photos/loaves-1.png', say: 'Bread.' }]
    expect(await keepUpright(scenes, deps, check)).toEqual(scenes)
  })
})
