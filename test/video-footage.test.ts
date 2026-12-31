/**
 * Own footage (decisions §117.4): a clip keeps its sound, is cut into pieces,
 * and a designed scene or a ready part lies over it.
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import { importMedia, safeName } from '../src/engine/lib/marketing/media-import'
import { soundCues } from '../src/engine/lib/marketing/video'

import {
  addTracks,
  checkVideo,
  mixClipSound,
  pageJob,
  stageScenes,
  timeline
} from '../src/engine/lib/marketing/video'
import { footageFindings } from '../src/engine/lib/marketing/video-review'
import { duckLevels, MUSIC_BETWEEN, MUSIC_UNDER_VOICE } from '../src/shared/music'
import { CLIP_LEVEL, footageCarriesOn, footageOf } from '../src/shared/video'

const RATE = 1000
const tone = (seconds: number, value: number): Float32Array =>
  new Float32Array(Math.round(seconds * RATE)).fill(value)

describe('a clip of the user’s own', () => {
  it('keeps its sound, quietens it or leaves it out, and says what else is not a choice', () => {
    const spec = checkVideo({
      scenes: [
        { kind: 'clip', video: 'clips/talk.mp4', sound: 'keep' },
        { kind: 'clip', video: 'clips/talk.mp4', sound: 'quiet', say: 'Over it.' },
        { kind: 'clip', video: 'clips/talk.mp4', sound: 'off' },
        { kind: 'clip', video: 'clips/talk.mp4' }
      ]
    })
    expect(spec.scenes.map((s) => footageOf(s)?.sound)).toEqual(['keep', 'quiet', 'off', 'off'])
    // Not kept when it is off: an old video and a new one are the same data.
    expect('sound' in spec.scenes[2]).toBe(false)
    expect(() => checkVideo({ scenes: [{ kind: 'clip', video: 'a.mp4', sound: 'loud' }] })).toThrow(
      /Scene 1: its "sound" is one of keep, quiet, off/
    )
  })

  it('is cut into pieces: "from" and "to" give each scene its part of one file', () => {
    const spec = checkVideo({
      scenes: [
        { kind: 'clip', video: 'clips/demo.mp4', from: 0, to: 4 },
        { kind: 'clip', video: 'clips/demo.mp4', from: 12.5, to: 16 },
        { kind: 'clip', video: 'clips/demo.mp4', from: 30, to: 30.5 }
      ]
    })
    expect(spec.scenes.map((s) => s.seconds)).toEqual([4, 3.5, 2])
    expect(spec.scenes.map((s) => footageOf(s)?.from)).toEqual([0, 12.5, 30])
    expect(() =>
      checkVideo({ scenes: [{ kind: 'clip', video: 'a.mp4', from: 8, to: 5 }] })
    ).toThrow(/its "to" \(5\) must be after its "from" \(8\)/)
    const job = pageJob(spec, {
      images: new Map(),
      clips: new Map([['clips/demo.mp4', 'data:video/mp4;base64,AAAA']]),
      logo: '',
      voice: null,
      timed: timeline(spec, [null, null, null])
    })
    expect(job.clips).toHaveLength(1)
    expect(job.scenes.map((s) => [s.clip, s.clipFrom])).toEqual([
      [0, 0],
      [0, 12.5],
      [0, 30]
    ])
  })

  it('lies under a designed scene or a ready part, which is then drawn with no ground', () => {
    const spec = checkVideo({
      scenes: [
        {
          part: 'lower-third',
          fill: { name: 'Ana Popescu', role: 'Owner' },
          under: 'clips/ana.mp4',
          from: 3,
          sound: 'keep'
        },
        { kind: 'page', html: '<h1>Hi</h1>', under: 'clips/ana.webm' },
        { kind: 'page', html: '<h1>No clip</h1>' }
      ]
    })
    const [first, second, third] = spec.scenes
    expect(first.kind === 'page' && first.under).toEqual({
      video: 'clips/ana.mp4',
      from: 3,
      sound: 'keep'
    })
    expect(second.kind === 'page' && second.under).toEqual({ video: 'clips/ana.webm', from: 0 })
    expect(third.kind === 'page' && third.under).toBeUndefined()
    // Kept as it was read: the editor saves what it was given.
    expect(checkVideo(spec).scenes).toEqual(spec.scenes)
    expect(() =>
      checkVideo({ scenes: [{ kind: 'page', html: '<h1>Hi</h1>', under: 'photo.png' }] })
    ).toThrow(/its "under" is an MP4 or WebM video/)

    const timed = timeline(spec, [null, null, null])
    const stage = stageScenes(timed, new Map())
    expect([stage.get(0)?.clear, stage.get(1)?.clear, stage.get(2)?.clear]).toEqual([
      true,
      true,
      undefined
    ])
    const job = pageJob(spec, {
      images: new Map(),
      clips: new Map([
        ['clips/ana.mp4', 'data:video/mp4;base64,AAAA'],
        ['clips/ana.webm', 'data:video/webm;base64,BBBB']
      ]),
      logo: '',
      voice: null,
      timed
    })
    expect(job.scenes.map((s) => [s.kind, s.clip, s.clipFrom])).toEqual([
      ['page', 0, 3],
      ['page', 1, 0],
      ['page', -1, 0]
    ])
  })
})

describe('the sound of the clips in the mix', () => {
  const spec = checkVideo({
    scenes: [
      { kind: 'clip', video: 'a.mp4', from: 1, to: 3, sound: 'keep' },
      { kind: 'title', heading: 'Between', seconds: 2 },
      { kind: 'clip', video: 'b.mp4', seconds: 2, sound: 'quiet', say: 'A line.' },
      { kind: 'clip', video: 'a.mp4', seconds: 2 }
    ]
  })
  const timed = timeline(spec, [null, null, null, null])

  it('puts each piece where its scene is, from where the piece starts, at its level', () => {
    // The clip "a" is 0.1 in its first second and 0.5 after it; "b" is 0.4 throughout.
    const a = new Float32Array(4 * RATE).fill(0.5)
    a.fill(0.1, 0, RATE)
    const { loud, quiet } = mixClipSound(
      timed,
      new Map([
        ['a.mp4', a],
        ['b.mp4', tone(5, 0.4)]
      ]),
      RATE
    )
    expect(loud).toHaveLength(8 * RATE)
    // Scene 1 plays the clip from its second second: 0.5, never the 0.1 before it.
    expect(loud![1000]).toBeCloseTo(0.5 * CLIP_LEVEL.keep, 5)
    // It comes in and goes out over a few hundredths of a second, so no cut clicks.
    expect(loud![0]).toBe(0)
    expect(loud![10]).toBeLessThan(0.25)
    expect(loud![1999]).toBe(0)
    // Nothing of it under the title, and nothing where a clip's sound is off.
    expect(Math.max(...loud!.subarray(2000))).toBe(0)
    expect(quiet![5000]).toBeCloseTo(0.4 * CLIP_LEVEL.quiet, 5)
    expect(Math.max(...quiet!.subarray(0, 4000))).toBe(0)
    expect(Math.max(...quiet!.subarray(6000))).toBe(0)
  })

  it('is silent past the end of a short clip, and with no sound read there is no track', () => {
    const { loud } = mixClipSound(timed, new Map([['a.mp4', tone(2, 0.5)]]), RATE)
    // The clip is two seconds and the piece starts at one: one second of it is left.
    expect(loud![500]).toBeCloseTo(0.5, 5)
    expect(Math.max(...loud!.subarray(1000))).toBe(0)
    expect(mixClipSound(timed, new Map(), RATE)).toEqual({ loud: null, quiet: null })
  })

  it('joins tracks within full, and the music dips under a clip that speaks', () => {
    expect(addTracks(null, null)).toBeNull()
    const one = tone(1, 0.7)
    expect(addTracks(one, null)).toBe(one)
    expect(Array.from(addTracks(tone(0.002, 0.7), tone(0.003, 0.6))!)).toEqual([
      1,
      1,
      expect.closeTo(0.6, 5)
    ])
    const { loud } = mixClipSound(timed, new Map([['a.mp4', tone(4, 0.5)]]), RATE)
    const levels = duckLevels(loud!, RATE)
    expect(levels[100]).toBeCloseTo(MUSIC_UNDER_VOICE, 1)
    expect(levels[levels.length - 1]).toBeCloseTo(MUSIC_BETWEEN, 1)
  })
})

describe('what a review says about footage', () => {
  const timedOf = (scenes: unknown[], voices: (number | null)[]): ReturnType<typeof timeline> =>
    timeline(checkVideo({ scenes, voiceover: true }), voices)

  it('sends back a piece that runs past the end of its clip, with the numbers to set', () => {
    const timed = timedOf(
      [
        { kind: 'clip', video: 'clips/demo.mp4', from: 8, seconds: 4 },
        { kind: 'clip', video: 'clips/demo.mp4', from: 2, seconds: 4 },
        { kind: 'clip', video: 'clips/demo.mp4', seconds: 12 }
      ],
      [null, null, null]
    )
    const found = footageFindings(
      timed,
      new Map([['clips/demo.mp4', { seconds: 10, sound: true }]])
    )
    expect(found.map((f) => [f.code, f.rank, f.scene])).toEqual([
      ['clip_past_end', 'must', 1],
      ['clip_past_end', 'must', 3]
    ])
    expect(found[0].message).toContain('from 8 s for 4.0 s, but the clip is 10.0 s long')
    expect(found[0].fix).toBe('Set "from": 6 on scene 1, or keep "from" and set "seconds": 2.')
    expect(found[1].fix).toBe('Set "from": 0 on scene 3 and "seconds": 10.')
    // A clip that couldn't be read is not judged.
    expect(footageFindings(timed, new Map())).toEqual([])
  })

  it('sends back two voices at once, and sound asked of a clip that has none', () => {
    const timed = timedOf(
      [
        { kind: 'clip', video: 'talk.mp4', sound: 'keep', say: 'I speak over her.' },
        { kind: 'clip', video: 'talk.mp4', sound: 'quiet', say: 'This is fine.' },
        { part: 'corner-badge', fill: { text: 'Live' }, under: 'mute.mp4', sound: 'keep' }
      ],
      [1.5, 1.5, null]
    )
    const found = footageFindings(
      timed,
      new Map([
        ['talk.mp4', { seconds: 60, sound: true }],
        ['mute.mp4', { seconds: 60, sound: false }]
      ])
    )
    expect(found.map((f) => [f.code, f.rank, f.scene])).toEqual([
      ['two_voices', 'must', 1],
      ['clip_no_sound', 'should', 3]
    ])
    expect(found[0].fix).toContain('Set "sound": "quiet" on scene 1')
    expect(found[1].message).toContain('“mute.mp4”')
    expect(found[1].fix).toBe(
      'Take "sound" off scene 3 and give it a "say" line, so the scene is not silent.'
    )
  })

  it('says when a scene written by hand paints over the clip it lies on', () => {
    const over = (html: string): string[] =>
      footageFindings(
        timedOf([{ kind: 'page', html, under: 'a.mp4' }], [null]),
        new Map([['a.mp4', { seconds: 60, sound: false }]])
      ).map((f) => f.code)
    expect(
      over('<div style="position:absolute;inset:0;background:#123"><h1>Hi</h1></div>')
    ).toEqual(['clip_hidden'])
    expect(
      over('<div data-ground style="position:absolute;inset:0;background:#123"><h1>Hi</h1></div>')
    ).toEqual([])
    expect(over('<h1 style="background:#123;padding:2vmin">Hi</h1>')).toEqual([])
  })
})

describe('footage that carries on over a cut', () => {
  const spec = checkVideo({
    look: { transition: 'push', effects: true },
    scenes: [
      { kind: 'clip', video: 'talk.mp4', from: 0, to: 3, sound: 'keep' },
      {
        part: 'lower-third',
        fill: { name: 'Ana' },
        under: 'talk.mp4',
        from: 3,
        seconds: 3,
        sound: 'keep'
      },
      { kind: 'clip', video: 'talk.mp4', from: 20, to: 23, sound: 'keep' },
      { kind: 'title', heading: 'The end', seconds: 2 }
    ]
  })
  const timed = timeline(spec, [null, null, null, null])

  it('is known by the same clip going on from where the scene before left it', () => {
    expect(footageCarriesOn(timed[0], timed[1])).toBe(true)
    // The same file from another place is a cut like any other.
    expect(footageCarriesOn(timed[1], timed[2])).toBe(false)
    expect(footageCarriesOn(timed[2], timed[3])).toBe(false)
    const job = pageJob(spec, {
      images: new Map(),
      clips: new Map([['talk.mp4', 'data:video/mp4;base64,AAAA']]),
      logo: '',
      voice: null,
      timed
    })
    expect(job.scenes.map((s) => [!!s.joinsPrev, !!s.joinsNext])).toEqual([
      [false, true],
      [true, false],
      [false, false],
      [false, false]
    ])
  })

  it('makes no sound of a cut there, and the clip’s own sound has no gap', () => {
    expect(soundCues(spec, timed).map((cue) => cue.at)).toEqual([6, 9])
    const { loud } = mixClipSound(timed, new Map([['talk.mp4', tone(30, 0.5)]]), RATE)
    // Full across the cut at 3 s; down to nothing at the real cut at 6 s.
    expect(loud![2999]).toBeCloseTo(0.5, 5)
    expect(loud![3000]).toBeCloseTo(0.5, 5)
    expect(loud![5999]).toBe(0)
    expect(loud![6000]).toBe(0)
  })
})

describe('a file the user picked for a video (decisions §117.5)', () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'titan117-pick-')))
  const allowed = join(root, 'work')
  const elsewhere = join(root, 'downloads')
  const core = join(root, 'app')
  for (const folder of [allowed, elsewhere, core, join(allowed, 'mine')])
    mkdirSync(folder, { recursive: true })
  const policy = { allowed: [allowed], core: [core] }
  const file = (folder: string, name: string, text = 'x'): string => {
    const path = join(folder, name)
    writeFileSync(path, text)
    return path
  }

  it('copies a file from outside into the allowed folder, once, and names it for the video', async () => {
    const source = file(elsewhere, 'My Song (final)!.MP3', 'sound')
    const first = await importMedia(policy, source, 'music')
    expect(first).toEqual({ path: 'marketing/media/music/My-Song-final.mp3', copied: true })
    expect(readFileSync(join(allowed, first.path), 'utf8')).toBe('sound')
    // Picked again: the copy that is there is used.
    expect(await importMedia(policy, source, 'music')).toEqual({ path: first.path, copied: false })
    // Another file of the same name gets a name of its own.
    const other = file(join(elsewhere), 'My Song (final)!.mp3', 'another sound')
    expect((await importMedia(policy, other, 'music')).path).toBe(
      'marketing/media/music/My-Song-final-2.mp3'
    )
  })

  it('uses a file that is already in an allowed folder where it is', async () => {
    const source = file(join(allowed, 'mine'), 'demo.mp4')
    expect(await importMedia(policy, source, 'clip')).toEqual({
      path: 'mine/demo.mp4',
      copied: false
    })
  })

  it('refuses what a video can’t use, and never writes where agents may not', async () => {
    await expect(importMedia(policy, file(elsewhere, 'notes.txt'), 'picture')).rejects.toThrow(
      /A picture for a video is a PNG, JPEG or WebP file; “notes.txt” is not/
    )
    await expect(importMedia(policy, join(elsewhere, 'gone.png'), 'picture')).rejects.toThrow(
      /couldn’t be read/
    )
    await expect(
      importMedia({ allowed: [], core: [core] }, file(elsewhere, 'a.png'), 'picture')
    ).rejects.toThrow(/Choose a folder Titan117 may work in first/)
    // A read-only folder stays read-only: the copy is refused by the folder rules.
    await expect(
      importMedia({ ...policy, readOnly: [allowed] }, file(elsewhere, 'b.png'), 'picture')
    ).rejects.toThrow(/read-only/)
    // The app's own files are never brought into a folder agents can read.
    await expect(importMedia(policy, file(core, 'inside.png'), 'picture')).rejects.toThrow(
      /belongs to the app itself/
    )
    expect(safeName('../../evil name?.PNG')).toBe('evil-name.png')
    expect(safeName('…….webm')).toBe('file.webm')
  })
})
