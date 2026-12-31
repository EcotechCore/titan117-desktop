// The timeline editor (15.15; decisions §63): its logic out of React (undo,
// moving, trimming, where a drop lands, the ruler), the saved videos with
// their versions, and the job the preview draws. No browser and no network.
import { describe, expect, it } from 'vitest'

import { openDb } from '../src/engine/lib/db'
import { createMarketing } from '../src/engine/lib/marketing/service'
import { MAX_VERSIONS, checkProject, createVideoStore } from '../src/engine/lib/marketing/videos'
import {
  amend,
  blocksOf,
  clampSeconds,
  clampTime,
  clock,
  commit,
  dropIndex,
  dropMark,
  duplicateScene,
  splitClip,
  fitZoom,
  insertScene,
  moveScene,
  newScene,
  patchScene,
  projectProblems,
  redo,
  removeScene,
  resizeScene,
  rulerTicks,
  sceneAt,
  sceneLabel,
  specOf,
  startHistory,
  totalSeconds,
  trimClipStart,
  undo,
  voiceTexts
} from '../src/renderer/src/video-timeline-lib'
import {
  MAX_SCENES,
  buildJob,
  timeScenes,
  type Scene,
  type VideoProject
} from '../src/shared/video'

const title = (heading: string, seconds = 4): Scene => ({
  kind: 'title',
  heading,
  text: '',
  seconds,
  say: ''
})
const clip = (from: number, seconds: number): Scene => ({
  kind: 'clip',
  video: 'videos/oven.mp4',
  from,
  heading: '',
  text: '',
  seconds,
  say: ''
})
const project = (scenes: Scene[], more: Partial<VideoProject> = {}): VideoProject => ({
  title: 'Bakery promo',
  formats: ['landscape', 'portrait'],
  scenes,
  voiceover: false,
  captions: true,
  look: { primary: '#b45309', accent: '#1f2937', font: '', name: 'Bakery', logo: '' },
  folder: 'videos',
  ...more
})
const names = (scenes: Scene[]): string => scenes.map(sceneLabel).join(' ')

describe('undo and redo', () => {
  it('goes back and forward through changes, and a new change drops what was undone', () => {
    let h = startHistory('a')
    h = commit(h, 'b')
    h = commit(h, 'c')
    expect(commit(h, 'c')).toBe(h)
    h = undo(h)
    expect(h.present).toBe('b')
    h = undo(h)
    expect(h.present).toBe('a')
    expect(undo(h)).toBe(h)
    h = redo(h)
    expect(h.present).toBe('b')
    h = commit(h, 'd')
    expect(h.future).toEqual([])
    expect(redo(h)).toBe(h)
    expect(undo(h).present).toBe('b')
  })

  it('takes back a whole run of typing in one step', () => {
    let h = startHistory('')
    h = amend(h, 'F')
    h = amend(h, 'Fr')
    h = amend(h, 'Fresh')
    expect(h.past).toEqual([''])
    expect(undo(h).present).toBe('')
    h = commit(h, 'Fresh bread')
    h = amend(h, 'Fresh bread!')
    expect(undo(h).present).toBe('Fresh')
  })

  it('keeps the last hundred steps', () => {
    let h = startHistory(0)
    for (let i = 1; i <= 150; i++) h = commit(h, i)
    expect(h.past.length).toBe(100)
    expect(h.past[0]).toBe(50)
  })
})

describe('moving, trimming and removing scenes', () => {
  const scenes = [title('A'), title('B'), title('C'), title('D')]

  it('moves a scene to where it is dropped', () => {
    expect(names(moveScene(scenes, 0, 2))).toBe('B C A D')
    expect(names(moveScene(scenes, 3, 0))).toBe('D A B C')
    expect(names(moveScene(scenes, 1, 99))).toBe('A C D B')
    expect(moveScene(scenes, 2, 2)).toBe(scenes)
    expect(moveScene(scenes, 9, 0)).toBe(scenes)
  })

  it('keeps a scene between 2 and 30 seconds, in tenths', () => {
    expect(clampSeconds(0.3)).toBe(2)
    expect(clampSeconds(99)).toBe(30)
    expect(clampSeconds(4.26)).toBe(4.3)
    expect(clampSeconds(Number.NaN)).toBe(2)
    expect(resizeScene(scenes, 1, 7.04)[1].seconds).toBe(7)
    expect(resizeScene(scenes, 1, 4)).toBe(scenes)
    expect(resizeScene(scenes, 1, 7)[0]).toBe(scenes[0])
  })

  it('trims a clip from its start and keeps its end where it was', () => {
    const [trimmed] = trimClipStart([clip(1, 6)], 0, 1.5)
    expect(trimmed).toMatchObject({ from: 2.5, seconds: 4.5 })
    // Never under two seconds, and never before the footage begins.
    expect(trimClipStart([clip(1, 6)], 0, 20)[0]).toMatchObject({ from: 5, seconds: 2 })
    expect(trimClipStart([clip(1, 6)], 0, -20)[0]).toMatchObject({ from: 0, seconds: 7 })
    // Only clips have a start to trim.
    expect(trimClipStart(scenes, 0, 1)).toBe(scenes)
    const same = [clip(0, 6)]
    expect(trimClipStart(same, 0, -3)).toBe(same)
  })

  it('removes, copies and adds scenes, up to the most a video takes', () => {
    expect(names(removeScene(scenes, 1))).toBe('A C D')
    expect(removeScene(scenes, 7)).toBe(scenes)
    expect(names(duplicateScene(scenes, 0))).toBe('A A B C D')
    expect(names(insertScene(scenes, 1, title('X')))).toBe('A X B C D')
    const full = Array.from({ length: MAX_SCENES }, (_, i) => title(String(i)))
    expect(insertScene(full, 0, title('X'))).toBe(full)
    for (const kind of ['title', 'points', 'image', 'clip', 'quote', 'outro'] as const)
      expect(newScene(kind).kind).toBe(kind)
  })

  it('changes a scene’s words, never its kind', () => {
    const next = patchScene(scenes, 2, { heading: 'New', kind: 'quote' } as Partial<Scene>)
    expect(next[2]).toMatchObject({ kind: 'title', heading: 'New' })
    expect(patchScene(scenes, 2, { heading: 'C' } as Partial<Scene>)).toBe(scenes)
  })

  it('says what stops a video from being saved', () => {
    const fine = project(scenes)
    expect(projectProblems(fine, timeScenes(scenes, []))).toEqual([])
    const broken = project([title(''), newScene('image'), ...scenes])
    expect(projectProblems(broken, timeScenes(broken.scenes, []))).toEqual([
      'Scene 1: A title needs a heading.',
      'Scene 2: Give a PNG, JPEG or WebP picture in the folders Titan117 may use.'
    ])
    const long = project(Array.from({ length: 7 }, () => title('Long', 30)))
    expect(projectProblems(long, timeScenes(long.scenes, []))[0]).toMatch(/210 seconds/)
    expect(projectProblems(project([]), [])[0]).toMatch(/at least one scene/)
  })
})

describe('the timeline', () => {
  const scenes = [title('A', 4), title('B', 6), title('C', 2)]
  const timed = timeScenes(scenes, [])

  it('finds the scene under the playhead', () => {
    expect(totalSeconds(timed)).toBe(12)
    expect(sceneAt(timed, 0)).toEqual({ index: 0, t: 0 })
    expect(sceneAt(timed, 4)).toEqual({ index: 1, t: 0 })
    expect(sceneAt(timed, 9.5)).toEqual({ index: 1, t: 5.5 })
    // The very end still shows the last scene.
    expect(sceneAt(timed, 12)).toEqual({ index: 2, t: 2 })
    expect(sceneAt([], 3)).toEqual({ index: -1, t: 0 })
  })

  it('keeps the playhead inside the video, on whole frames', () => {
    expect(clampTime(-2, 12)).toBe(0)
    expect(clampTime(40, 12)).toBe(12)
    expect(clampTime(1.01, 12)).toBeCloseTo(30 / 30, 5)
    expect(clampTime(1.02, 12)).toBeCloseTo(31 / 30, 5)
  })

  it('lays the blocks out by time', () => {
    expect(blocksOf(timed, 10)).toEqual([
      { index: 0, x: 0, width: 40 },
      { index: 1, x: 40, width: 60 },
      { index: 2, x: 100, width: 20 }
    ])
    expect(fitZoom(12, 600)).toBe(50)
    expect(fitZoom(1000, 600)).toBe(8)
    expect(fitZoom(0, 600)).toBe(60)
  })

  it('drops a dragged scene among the others by where its middle is', () => {
    // A (0-4), B (4-10), C (10-12). Dragging A:
    expect(dropIndex(timed, 0, 2)).toBe(0)
    expect(dropIndex(timed, 0, 7.5)).toBe(1)
    expect(dropIndex(timed, 0, 11.5)).toBe(2)
    // Dragging C to the front.
    expect(dropIndex(timed, 2, 1)).toBe(0)
    expect(dropIndex(timed, 2, 5)).toBe(1)
    // The mark is drawn at the gap between the others.
    expect(dropMark(timed, 0, 0)).toBe(4)
    expect(dropMark(timed, 0, 1)).toBe(10)
    expect(dropMark(timed, 0, 2)).toBe(12)
    expect(dropMark(timed, 2, 0)).toBe(0)
  })

  it('marks the ruler on round numbers that stay readable', () => {
    expect(rulerTicks(12, 70).map((t) => t.label)).toEqual(
      Array.from({ length: 13 }, (_, i) => `0:${String(i).padStart(2, '0')}`)
    )
    expect(rulerTicks(12, 20).map((t) => t.t)).toEqual([0, 5, 10])
    expect(clock(75.5)).toBe('1:15.5')
    expect(clock(0)).toBe('0:00')
  })

  it('lets a voiceover stretch its scene, and reads only what is said', () => {
    const spoken = [{ ...scenes[0], say: 'Fresh   bread every morning.' }, scenes[1]]
    expect(voiceTexts(project(spoken))).toEqual([null, null])
    expect(voiceTexts(project(spoken, { voiceover: true }))).toEqual([
      'Fresh bread every morning.',
      null
    ])
    const stretched = timeScenes(spoken, [6, null])
    expect(stretched[0].seconds).toBeCloseTo(6.85, 1)
    expect(stretched[1].start).toBeCloseTo(6.85, 1)
  })

  it('builds the job the preview draws, smaller than the real video', () => {
    const p = project(scenes, { voiceover: true })
    const job = buildJob(
      specOf(p, 'portrait'),
      timed,
      { images: new Map(), logo: '', audio: '' },
      0.5
    )
    expect(job).toMatchObject({ width: 540, height: 960, seconds: 12 })
    expect(job.scenes.map((s) => s.heading)).toEqual(['A', 'B', 'C'])
  })
})

describe('saved videos and their versions', () => {
  const scenes = [
    { kind: 'title', heading: 'Fresh bread' },
    { kind: 'outro', heading: 'Visit us' }
  ]

  it('checks a video once for every shape it is made in', () => {
    const checked = checkProject({ title: 'Promo', scenes, formats: ['portrait', 'square', 'x'] })
    expect(checked.formats).toEqual(['portrait', 'square'])
    expect(checked.scenes[0]).toMatchObject({ kind: 'title', seconds: 4 })
    expect(checkProject({ scenes }).formats).toEqual(['landscape'])
    expect(() => checkProject({ scenes, formats: ['round'] })).toThrow(/format is one of/)
    expect(() => checkProject({ scenes: [] })).toThrow(/1 to 24 scenes/)
  })

  it('saves each change as a new version the user can go back to', () => {
    let now = 1000
    const store = createVideoStore({ db: openDb(':memory:'), now: () => now })
    const first = store.save(checkProject({ title: 'Promo', scenes }), 'Video maker')
    expect(first).toMatchObject({ title: 'Promo', version: 1, scenes: 2, seconds: 8 })

    now = 2000
    const edited = { ...first.project, scenes: [first.project.scenes[1], first.project.scenes[0]] }
    const second = store.save(edited, 'you', first.id)
    expect(second.version).toBe(2)
    expect(second.versions.map((v) => [v.n, v.by, v.at])).toEqual([
      [2, 'you', 2000],
      [1, 'Video maker', 1000]
    ])
    // Saving the same thing again adds nothing.
    expect(store.save(edited, 'you', first.id).version).toBe(2)

    // The older version is still there, and saving it again is a third one.
    const old = store.version(first.id, 1)!
    expect(old.scenes[0]).toMatchObject({ heading: 'Fresh bread' })
    expect(store.save(old, 'you', first.id).version).toBe(3)
    expect(store.version(first.id, 9)).toBeNull()
    expect(store.list()).toHaveLength(1)
    expect(store.list()[0]).toMatchObject({ id: first.id, version: 3, updatedAt: 2000 })
  })

  it('keeps an agent’s new take of the same video as its next version', () => {
    const store = createVideoStore({ db: openDb(':memory:') })
    const first = store.save(checkProject({ title: 'Promo', scenes }), 'Video maker')
    const again = store.save(
      checkProject({ title: 'promo', scenes: [...scenes, { kind: 'quote', text: 'Lovely.' }] }),
      'Video maker'
    )
    expect(again.id).toBe(first.id)
    expect(again.version).toBe(2)
    const other = store.save(checkProject({ title: 'Winter offer', scenes }), 'Video maker')
    expect(other.id).not.toBe(first.id)
    expect(() => store.save(first.project, 'you', 'gone')).toThrow(/isn’t saved here/)
  })

  it('keeps the last versions only, and removes them with the video', () => {
    const db = openDb(':memory:')
    const store = createVideoStore({ db })
    const base = checkProject({ title: 'Promo', scenes })
    let saved = store.save(base, 'you')
    for (let i = 0; i < MAX_VERSIONS + 5; i++)
      saved = store.save({ ...base, scenes: [title(`Take ${i}`), base.scenes[1]] }, 'you', saved.id)
    expect(saved.version).toBe(MAX_VERSIONS + 6)
    expect(saved.versions).toHaveLength(MAX_VERSIONS)
    expect(store.version(saved.id, 1)).toBeNull()
    store.remove(saved.id)
    expect(store.get(saved.id)).toBeNull()
    expect((db.prepare('select count(*) as n from video_versions').get() as { n: number }).n).toBe(
      0
    )
  })

  it('reads a line aloud once for the preview, and says so when there is no voice', async () => {
    let read = 0
    const wav = Buffer.alloc(44 + 48_000 * 2)
    wav.write('RIFF', 0, 'ascii')
    wav.writeUInt32LE(wav.length - 8, 4)
    wav.write('WAVEfmt ', 8, 'ascii')
    wav.writeUInt32LE(16, 16)
    wav.writeUInt16LE(1, 20)
    wav.writeUInt16LE(1, 22)
    wav.writeUInt32LE(48_000, 24)
    wav.writeUInt32LE(96_000, 28)
    wav.writeUInt16LE(2, 32)
    wav.writeUInt16LE(16, 34)
    wav.write('data', 36, 'ascii')
    wav.writeUInt32LE(48_000 * 2, 40)
    const marketing = createMarketing({
      db: openDb(':memory:'),
      speech: {
        synthesize: async () => {
          read++
          return wav
        }
      }
    })
    const voice = await marketing.voice('Fresh  bread.')
    expect(voice?.seconds).toBeCloseTo(1, 2)
    expect(Buffer.from(voice!.pcm, 'base64')).toHaveLength(96_000)
    await marketing.voice('Fresh bread.')
    expect(read).toBe(1)
    expect(await marketing.voice('  ')).toBeNull()
    expect(await createMarketing({ db: openDb(':memory:') }).voice('Hello')).toBeNull()
  })

  it('gives a saved video the brand kit’s look', () => {
    const marketing = createMarketing({ db: openDb(':memory:') })
    marketing.brand.save({ name: 'Bakery', primary: '#b45309' })
    const checked = marketing.checkProject({ title: 'Promo', scenes })
    expect(checked.look).toMatchObject({ primary: '#b45309', name: 'Bakery' })
    const saved = marketing.videos.save(checked, 'you')
    expect(marketing.videos.get(saved.id)?.project.look.primary).toBe('#b45309')
  })
})

describe('cutting a clip in two (decisions §117.4)', () => {
  const clip: Scene = {
    kind: 'clip',
    video: 'clips/talk.mp4',
    from: 4,
    sound: 'keep',
    heading: 'Ana',
    text: '',
    seconds: 6,
    say: 'Hello.'
  }
  const title: Scene = { kind: 'title', heading: 'A', text: '', seconds: 3, say: '' }

  it('the second half goes on in the clip where the first ends, with the same sound', () => {
    const cut = splitClip([title, clip], 1, 2.52)
    expect(cut).toHaveLength(3)
    expect(cut[1]).toMatchObject({ from: 4, seconds: 2.5, heading: 'Ana', say: 'Hello.' })
    expect(cut[2]).toMatchObject({
      kind: 'clip',
      video: 'clips/talk.mp4',
      from: 6.5,
      seconds: 3.5,
      sound: 'keep',
      heading: '',
      say: ''
    })
  })

  it('changes nothing when a half would be too short, or the scene is no clip', () => {
    const scenes = [title, clip]
    expect(splitClip(scenes, 1, 1)).toBe(scenes)
    expect(splitClip(scenes, 1, 5)).toBe(scenes)
    expect(splitClip(scenes, 0, 1.5)).toBe(scenes)
    expect(splitClip(scenes, 7, 3)).toBe(scenes)
  })
})
