/**
 * The loose ends of the videos of 30 Dec 2026 (decisions §117.1), tied on 31 Dec: a square
 * video takes the phone twin, a scene's entrance and exit can be chosen by hand and given
 * back, the video's transition leaves a hand-set exit alone, a scene's own exit sounds its
 * own way, and a later line on a sparse capture is set in type. No browser here.
 *
 * Written on 31 Dec 2026 and NOT RUN that day, on the owner's word: run it before trusting it.
 */
import { describe, expect, it } from 'vitest'
import { finishPictures, planScenes, type PlanArea } from '../src/engine/lib/marketing/scene-plan'
import { fillPartScene } from '../src/engine/lib/marketing/video-parts'
import { checkVideo, soundCues } from '../src/engine/lib/marketing/video'
import {
  changeEntrance,
  chosenEnter,
  chosenLeave,
  entranceIn,
  sceneIn,
  scenesForTransition,
  setSceneEnter,
  setSceneLeave,
  takesTwin,
  timeScenes,
  withoutEntrance,
  type Scene
} from '../src/shared/video'

const HOME = 'marketing/brand/shots/home-desktop.png'
const HOME_PHONE = 'marketing/brand/shots/home-phone.png'
const HOW = 'marketing/brand/shots/home-how-it-works-desktop.png'
const HOW_AREAS: PlanArea[] = [
  { name: 'How it works', area: [5, 22, 23, 10] },
  { name: 'Install it and tell Titan the job.', area: [5, 40, 59, 7] },
  { name: 'Approve, and get the result.', area: [5, 52, 40, 7] }
]

describe('a square video and the phone twin', () => {
  it('takes the twin in an upright and a square frame, never in a wide one', () => {
    expect(takesTwin('portrait')).toBe(true)
    expect(takesTwin('square')).toBe(true)
    expect(takesTwin('landscape')).toBe(false)
    const scene = {
      kind: 'image',
      image: HOME,
      heading: '',
      text: '',
      frame: 'none',
      fill: true,
      upright: { image: HOME_PHONE },
      seconds: 3,
      say: 'Home.'
    } as Scene
    const square = sceneIn(scene, 'square')
    const wide = sceneIn(scene, 'landscape')
    expect(square.kind === 'image' && square.image).toBe(HOME_PHONE)
    expect(wide.kind === 'image' && wide.image).toBe(HOME)
    expect('upright' in square).toBe(false)
  })
})

describe('a scene’s entrance, chosen by hand', () => {
  const plain = fillPartScene('headline-slam', { title: 'Ship it today' }).html
  const risen = fillPartScene('headline-slam', { title: 'Ship it today' }, 'rise').html

  it('reads, takes off and changes the entrance of a page of ours', () => {
    expect(entranceIn(plain)).toBe('cut')
    expect(entranceIn(risen)).toBe('rise')
    expect(entranceIn('<p>not ours</p>')).toBeNull()
    expect(withoutEntrance(risen)).toBe(plain)
    expect(withoutEntrance(plain)).toBe(plain)
    const left = changeEntrance(risen, 'left')
    expect(entranceIn(left)).toBe('left')
    expect(left.match(/class="tn-enter"/g)).toHaveLength(1)
    expect(changeEntrance(left, 'rise')).toBe(risen)
    expect(changeEntrance(risen, 'cut')).toBe(plain)
  })

  it('keeps what stood there, and gives it back with "chosen for you"', () => {
    const scene = {
      kind: 'page',
      html: risen,
      images: [],
      heading: 'One',
      seconds: 3,
      say: 'One.'
    } as Scene
    expect(chosenEnter(scene)).toBe('')
    const mine = setSceneEnter(scene, 'scale')
    expect(mine.kind === 'page' && entranceIn(mine.html)).toBe('scale')
    expect(mine.set).toEqual({ enter: 'rise' })
    expect(chosenEnter(mine)).toBe('scale')
    // A second choice still remembers the plan's, not the first choice.
    const again = setSceneEnter(mine, 'left')
    expect(again.set).toEqual({ enter: 'rise' })
    const back = setSceneEnter(again, '')
    expect(back).toEqual(scene)
    // A scene that is no page of ours has no entrance to change.
    const title = { kind: 'title', heading: 'A', text: '', seconds: 2, say: '' } as Scene
    expect(setSceneEnter(title, 'rise')).toBe(title)
  })
})

describe('a scene’s exit, chosen by hand', () => {
  const a = { kind: 'title', heading: 'A', text: '', seconds: 2, say: '', leave: 'push' } as Scene
  const b = { kind: 'title', heading: 'B', text: '', seconds: 2, say: '' } as Scene

  it('keeps what stood there, and gives it back', () => {
    const mine = setSceneLeave(a, 'wipe')
    expect(mine.leave).toBe('wipe')
    expect(mine.set).toEqual({ leave: 'push' })
    expect(chosenLeave(mine)).toBe('wipe')
    expect(setSceneLeave(mine, '')).toEqual(a)
    const other = setSceneLeave(b, 'fade')
    expect(other.set).toEqual({ leave: 'video' })
    expect(setSceneLeave(other, '')).toEqual(b)
    expect(chosenLeave(b)).toBe('')
  })

  it('is left alone by the video’s transition, which takes the plan’s exits', () => {
    const mine = setSceneLeave(b, 'fade')
    const [first, second] = scenesForTransition([a, mine])
    expect('leave' in first).toBe(false)
    expect(second.leave).toBe('fade')
    expect(second.set).toEqual({ leave: 'video' })
  })

  it('survives the check with what the user chose', () => {
    const spec = checkVideo({
      title: 'T',
      scenes: [
        { kind: 'title', heading: 'A', seconds: 2, leave: 'wipe', set: { leave: 'video' } },
        { kind: 'title', heading: 'B', seconds: 2, set: { leave: 'spin', enter: 'spin' } },
        { kind: 'title', heading: 'C', seconds: 2 }
      ]
    })
    expect(spec.scenes[0].leave).toBe('wipe')
    expect(spec.scenes[0].set).toEqual({ leave: 'video' })
    expect('set' in spec.scenes[1]).toBe(false)
  })

  it('sounds its own way: a fade is quiet in a video that pushes, a push is heard in one that fades', () => {
    const scenes = [
      { kind: 'title', heading: 'A', seconds: 2, leave: 'fade' },
      { kind: 'title', heading: 'B', seconds: 2 },
      { kind: 'title', heading: 'C', seconds: 2 }
    ]
    const pushes = checkVideo({ look: { effects: true, transition: 'push' }, scenes })
    expect(
      soundCues(pushes, timeScenes(pushes.scenes, [null, null, null])).map((c) => c.at)
    ).toEqual([4])
    const fades = checkVideo({
      look: { effects: true, transition: 'fade' },
      scenes: [{ ...scenes[0], leave: 'push' }, scenes[1], scenes[2]]
    })
    expect(soundCues(fades, timeScenes(fades.scenes, [null, null, null])).map((c) => c.at)).toEqual(
      [2]
    )
  })
})

describe('later lines on a sparse capture', () => {
  it('are set in our own type, with the capture’s next words, and no camera over it', () => {
    const planned = planScenes([
      { say: 'Setting it up takes a minute.', shows: `the screenshot ${HOW}` },
      { say: 'Then you are done.', shows: `the screenshot ${HOW}` },
      { say: 'Start today.', shows: 'the call to action' }
    ])
    finishPictures(planned, new Map([[HOW, HOW_AREAS]]))
    expect(planned[0].part.id).toBe('words-and-shot')
    expect(planned[1].plain).toBeUndefined()
    expect(['word-rise', 'headline-slam']).toContain(planned[1].part.id)
    expect(planned[1].picture).toBeNull()
    // The first scene took the heading and the first line: the next line of the page comes now.
    expect(planned[1].scene.fill.title).toBe('Approve, and get the result.')
  })
})
