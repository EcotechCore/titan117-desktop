// "Fix this scene" and hand edits (decisions §111.6, §111.7): what the user
// points at, what the Video maker is asked, the proposal it hands back, and
// putting that in the video; a designed scene's hand edits. No browser and no
// model: the engine's part runs with layout scenes, which need neither.
import { describe, expect, it } from 'vitest'

import { openDb } from '../src/engine/lib/db'
import { createMarketing } from '../src/engine/lib/marketing/service'
import {
  MAX_FIXES,
  fixRequest,
  pointedText,
  previewKey,
  pruneFixes,
  sceneLine
} from '../src/engine/lib/marketing/scene-fix'
import { checkVideo } from '../src/engine/lib/marketing/video'
import {
  applyFix,
  dragPart,
  editOf,
  lostEdits,
  pictureRect,
  setEdit,
  targetOf,
  textAt
} from '../src/renderer/src/video-fix-lib'
import {
  MAX_SCENE_EDITS,
  cleanEdits,
  type Scene,
  type TextBox,
  type VideoFix,
  type VideoProject
} from '../src/shared/video'

const PAGE = '<h1 style="font-size:9vmin">Meet your AI team</h1>'
const SCENES = [
  { kind: 'title', heading: 'Titan117', text: 'Your AI team' },
  { kind: 'points', heading: 'What it does', points: ['Writes', 'Plans', 'Builds'] },
  { kind: 'outro', heading: 'Download Titan117', url: 'titan117.com' }
]

function bench(): {
  marketing: ReturnType<typeof createMarketing>
  id: string
  project: VideoProject
  launches: () => number
  changes: () => number
  clock: { now: number }
} {
  let launches = 0
  let changes = 0
  const clock = { now: Date.UTC(2026, 11, 25) }
  const marketing = createMarketing({
    db: openDb(':memory:'),
    now: () => clock.now,
    onChange: () => changes++,
    launch: async () => {
      launches++
      throw new Error('No browser in tests.')
    }
  })
  const project = marketing.checkProject({
    title: 'Titan117 presentation',
    formats: ['landscape', 'portrait'],
    scenes: SCENES
  })
  const saved = marketing.videos.save(project, 'you')
  return {
    marketing,
    id: saved.id,
    project,
    launches: () => launches,
    changes: () => changes,
    clock
  }
}
const noFiles = async (): Promise<Buffer> => {
  throw new Error('no files in this test')
}

describe('pointing at a scene', () => {
  it('records the scene, the moment, the part and the words, and writes what to ask', async () => {
    const b = bench()
    const { fix, request } = await b.marketing.fixes.open(
      {
        id: b.id,
        project: b.project,
        scene: 1,
        at: 2.4,
        range: [3.5, 1.2],
        box: [0.1, 0.2, 0.5, 0.95],
        words: '  The points are   too small.  '
      },
      noFiles
    )
    expect(fix).toMatchObject({
      video: b.id,
      scene: 1,
      at: 2.4,
      range: [1.2, 3.5],
      // A part can't reach past the frame.
      box: [0.1, 0.2, 0.5, 0.8],
      words: 'The points are too small.',
      formats: ['landscape', 'portrait'],
      status: 'working',
      proposal: null
    })
    expect(fix.id).toMatch(/^fix_[a-f0-9]{10}$/)
    expect(fix.before).toEqual(b.project.scenes[1])
    expect(request).toContain(`(fix ${fix.id})`)
    expect(request).toContain('What I want changed: The points are too small.')
    expect(request).toContain(
      'scene 2 of 3 (points “What it does”, 6 s), from 1.2 s to 3.5 s into it'
    )
    expect(request).toContain('from 10% to 60% across and 20% to 100% down')
    expect(request).toContain('landscape, portrait (1920×1080, 1080×1920)')
    expect(request).toContain(
      'Before it: title “Titan117”, 4 s. After it: outro “Download Titan117”, 4 s.'
    )
    expect(request).toContain('"points": [')
    expect(request).toContain(`video_fix_propose (fix "${fix.id}")`)
    // A layout scene is data: no browser was needed to point at it.
    expect(b.launches()).toBe(0)
    expect(b.marketing.fixes.list(b.id).map((f) => f.id)).toEqual([fix.id])
    expect(b.changes()).toBeGreaterThan(0)
  })

  it('needs a saved video, a scene that is there, and words', async () => {
    const b = bench()
    const ask = (more: object): Promise<unknown> =>
      b.marketing.fixes.open(
        { id: b.id, project: b.project, scene: 0, words: 'Bigger', ...more },
        noFiles
      )
    await expect(ask({ id: 'nothing' })).rejects.toThrow(/isn’t saved here/)
    await expect(ask({ scene: 7 })).rejects.toThrow(/Choose the scene/)
    await expect(ask({ scene: 0.5 })).rejects.toThrow(/Choose the scene/)
    await expect(ask({ words: '   ' })).rejects.toThrow(/Say what should change/)
    expect(b.marketing.fixes.list(b.id)).toEqual([])
    // A mark too small to mean anything, and a stretch of no length, are left out.
    const { fix } = (await ask({ box: [0.5, 0.5, 0.001, 0.3], range: [1, 1.05] })) as {
      fix: VideoFix
    }
    expect(fix.box).toBeNull()
    expect(fix.range).toBeNull()
  })

  it('says what a designed scene shows where the user pointed', () => {
    const frame = { width: 1920, height: 1080 }
    const text = (
      t: string,
      at: [number, number, number, number],
      size: number,
      opacity = 1
    ): TextBox => ({
      id: size,
      text: t,
      words: 2,
      rects: [at],
      box: at,
      size,
      bold: false,
      colour: [255, 255, 255, 1],
      opacity,
      clipped: false,
      inside: [],
      decor: false,
      nth: 0,
      was: '',
      tag: 'p'
    })
    const boxes = [
      text('The small print', [200, 900, 300, 30], 24),
      text('Meet your AI team', [200, 300, 900, 100], 96),
      text('Not shown yet', [200, 500, 500, 60], 48, 0),
      text('Far away', [1500, 100, 200, 40], 32)
    ]
    expect(pointedText(boxes, [0.05, 0.2, 0.6, 0.7], frame).map((b) => b.text)).toEqual([
      'Meet your AI team',
      'The small print'
    ])
    // With no part marked, everything shown at that moment.
    expect(pointedText(boxes, null, frame)).toHaveLength(3)
  })

  it('names scenes in a few words, and keeps hand edits out of what the agent is given', () => {
    expect(
      sceneLine({ kind: 'quote', text: 'It saved us a week.', by: 'Ana', seconds: 5, say: '' })
    ).toBe('quote “It saved us a week.”, 5 s')
    const before = checkVideo({
      scenes: [
        {
          kind: 'page',
          html: PAGE,
          edits: [{ tag: 'h1', was: 'Meet your AI team', nth: 0, dx: 4 }]
        }
      ]
    }).scenes[0]
    const project = { title: 'T', formats: ['square'], scenes: [before] } as unknown as VideoProject
    const fix = {
      id: 'fix_0123456789',
      title: 'T',
      scene: 0,
      before,
      at: 1,
      range: null,
      box: null,
      words: 'Bolder',
      formats: ['square']
    } as unknown as VideoFix
    const request = fixRequest(fix, project, [])
    expect(request).toContain('at 1.0 s into it.')
    expect(request).toContain('nothing, it opens the video')
    expect(request).toContain('nothing, it ends the video')
    expect(request).toContain('It is a designed scene: check your version with video_check')
    expect(request).not.toContain('"edits"')
    expect(request).not.toContain('"dx"')
  })

  it('names only the selected code, and the HTML around it', () => {
    const before = checkVideo({
      scenes: [{ kind: 'page', html: '<h1>Meet the team</h1><p>On your laptop</p>', seconds: 4 }]
    }).scenes[0]
    const project = { title: 'T', formats: ['square'], scenes: [before] } as unknown as VideoProject
    const start = before.kind === 'page' ? before.html.indexOf('Meet the team') : 0
    const fix = {
      id: 'fix_0123456789',
      title: 'T',
      scene: 0,
      before,
      at: 1,
      range: null,
      box: null,
      code: { start, end: start + 13, text: 'Meet the team' },
      words: 'Make it shorter',
      formats: ['square']
    } as unknown as VideoFix
    const request = fixRequest(fix, project, [])
    expect(request).toContain('Rewrite only this selection')
    expect(request).toContain('Meet the team')
    expect(request).toContain('On your laptop')
    expect(request).not.toContain('The whole video')
  })
})

describe('the scene an agent hands back', () => {
  async function opened(scene = 1): Promise<ReturnType<typeof bench> & { fix: VideoFix }> {
    const b = bench()
    const { fix } = await b.marketing.fixes.open(
      { id: b.id, project: b.project, scene, words: 'Make the points bigger' },
      noFiles
    )
    return { ...b, fix }
  }

  it('is kept as a proposal: the video itself does not change', async () => {
    const b = await opened()
    const changed = {
      kind: 'points',
      heading: 'What it does',
      points: ['Writes', 'Plans'],
      seconds: 6
    }
    const fix = await b.marketing.fixes.propose(b.fix.id, changed, ' Two points, larger. ', noFiles)
    expect(fix.status).toBe('proposed')
    expect(fix.note).toBe('Two points, larger.')
    expect(fix.proposal).toMatchObject({ kind: 'points', points: ['Writes', 'Plans'] })
    expect(b.marketing.videos.get(b.id)!.project.scenes).toEqual(b.project.scenes)
    expect(b.marketing.videos.get(b.id)!.version).toBe(1)
    // A better version may be handed back while the user hasn't chosen.
    const again = await b.marketing.fixes.propose(
      b.fix.id,
      { ...changed, points: ['Writes'] },
      'One point.',
      noFiles
    )
    expect(again.proposal).toMatchObject({ points: ['Writes'] })
    expect(b.marketing.fixes.list(b.id)).toHaveLength(1)
    expect(b.launches()).toBe(0)
  })

  it('is refused when it isn’t a scene, or the fix is not open', async () => {
    const b = await opened()
    await expect(
      b.marketing.fixes.propose(b.fix.id, { kind: 'points', points: [] }, '', noFiles)
    ).rejects.toThrow(/one to five points/)
    await expect(
      b.marketing.fixes.propose('fix_ffffffffff', { kind: 'title', heading: 'Hi' }, '', noFiles)
    ).rejects.toThrow(/no open fix/)
    b.marketing.fixes.set(b.fix.id, { status: 'dropped' })
    await expect(
      b.marketing.fixes.propose(b.fix.id, { kind: 'title', heading: 'Hi' }, '', noFiles)
    ).rejects.toThrow(/no open fix/)
    expect(b.marketing.fixes.list(b.id)).toEqual([])
  })

  it('goes through the check when it is a designed scene, in every shape', async () => {
    const b = await opened()
    // The check needs the browser (there is none in tests): nothing is handed over without it.
    await expect(
      b.marketing.fixes.propose(b.fix.id, { kind: 'page', html: PAGE }, '', noFiles)
    ).rejects.toThrow(/No browser in tests/)
    expect(b.launches()).toBe(1)
    expect(b.marketing.fixes.list(b.id)[0].status).toBe('working')
    // One that would load from the network never reaches a browser.
    await expect(
      b.marketing.fixes.propose(
        b.fix.id,
        { kind: 'page', html: '<img src="https://example.com/a.png">' },
        '',
        noFiles
      )
    ).rejects.toThrow(/can load nothing/)
    expect(b.launches()).toBe(1)
  })

  it('is closed by the user’s choice only, and is forgotten after a week', async () => {
    const b = await opened()
    expect(b.marketing.fixes.set(b.fix.id, { task: 'task_1' }).task).toBe('task_1')
    expect(b.marketing.fixes.set(b.fix.id, { status: 'proposed' }).status).toBe('working')
    expect(b.marketing.fixes.set(b.fix.id, { status: 'kept' }).status).toBe('kept')
    expect(b.marketing.fixes.list(b.id)).toEqual([])
    expect(() => b.marketing.fixes.set('fix_ffffffffff', { status: 'kept' })).toThrow(/isn’t kept/)

    const DAY = 86_400_000
    const old = { createdAt: 0 } as VideoFix
    const many = Array.from(
      { length: MAX_FIXES + 5 },
      (_, i) => ({ createdAt: DAY * 5 + i }) as VideoFix
    )
    const kept = pruneFixes([old, ...many], DAY * 8)
    expect(kept).toHaveLength(MAX_FIXES)
    expect(kept[0].createdAt).toBe(DAY * 5 + MAX_FIXES + 4)
    expect(kept).not.toContain(old)
  })
})

describe('putting a proposed scene in the video', () => {
  const scenes = checkVideo({ scenes: SCENES }).scenes
  const proposal: Scene = { ...scenes[1], heading: 'What the team does' } as Scene
  const fix = { scene: 1, before: scenes[1], proposal } as VideoFix

  it('replaces the scene the user pointed at, and only that one', () => {
    const applied = applyFix(scenes, fix)!
    expect(applied.index).toBe(1)
    expect(applied.scenes[1]).toEqual(proposal)
    expect(applied.scenes[0]).toBe(scenes[0])
    expect(applied.scenes[2]).toBe(scenes[2])
  })

  it('finds the scene where it is now, when it was moved meanwhile', () => {
    const moved = [scenes[1], scenes[0], scenes[2]]
    expect(applyFix(moved, fix)!.index).toBe(0)
    // Reworded by hand since: still the scene in that place, of that kind.
    const reworded = [scenes[0], { ...scenes[1], heading: 'Reworded' } as Scene, scenes[2]]
    expect(applyFix(reworded, fix)!.index).toBe(1)
  })

  it('does nothing when the scene is gone, or nothing was handed back', () => {
    expect(applyFix([scenes[0], scenes[2]], fix)).toBeNull()
    expect(applyFix(scenes, { ...fix, proposal: null })).toBeNull()
  })

  it('keeps hand edits made while the agent was working', () => {
    const page = checkVideo({ scenes: [{ kind: 'page', html: PAGE }] }).scenes[0]
    const edits = [{ tag: 'h1', was: 'Meet your AI team', nth: 0, scale: 1.2 }]
    const now = [{ ...page, edits } as Scene]
    const applied = applyFix(now, {
      scene: 0,
      before: page,
      proposal: { ...page, html: `${PAGE}<p>New</p>` } as Scene
    } as VideoFix)!
    expect(applied.scenes[0]).toMatchObject({ html: `${PAGE}<p>New</p>`, edits })
  })
})

describe('a designed scene’s hand edits', () => {
  const target = { tag: 'h1', was: 'Meet your AI team', nth: 0 }

  it('are kept beside the scene, cleaned and limited', () => {
    const scene = checkVideo({
      scenes: [
        {
          kind: 'page',
          html: PAGE,
          edits: [
            {
              tag: 'H1',
              was: ' Meet your   AI team ',
              nth: 0,
              text: 'Meet the team',
              dx: 250,
              scale: 9
            },
            { tag: 'p', was: 'Nothing changed', nth: 0, scale: 1 },
            { tag: '<script>', was: 'x', nth: 0, dx: 1 },
            { tag: 'p', was: '', nth: 0, dx: 1 },
            'not an edit'
          ]
        }
      ]
    }).scenes[0]
    expect(scene.kind === 'page' && scene.edits).toEqual([
      { tag: 'h1', was: 'Meet your AI team', nth: 0, text: 'Meet the team', dx: 100, scale: 4 }
    ])
    expect(cleanEdits(Array(60).fill({ tag: 'p', was: 'A', nth: 0, dy: 2 }))).toHaveLength(
      MAX_SCENE_EDITS
    )
    // A scene with none has no list at all.
    expect(
      checkVideo({ scenes: [{ kind: 'page', html: PAGE, edits: [] }] }).scenes[0]
    ).not.toHaveProperty('edits')
  })

  it('are made one piece of text at a time, and an edit that changes nothing is dropped', () => {
    let edits = setEdit(undefined, target, { text: 'Meet the team' })
    edits = setEdit(edits, target, { dx: 3.456, dy: -2 })
    edits = setEdit(edits, { tag: 'p', was: 'Twelve agents', nth: 0 }, { scale: 1.1 })
    expect(edits).toEqual([
      { ...target, text: 'Meet the team', dx: 3.46, dy: -2 },
      { tag: 'p', was: 'Twelve agents', nth: 0, scale: 1.1 }
    ])
    expect(editOf(edits, target)?.text).toBe('Meet the team')
    // Typing the old words back, and moving it home, leaves no edit behind.
    edits = setEdit(edits, target, { text: 'Meet your AI team', dx: 0, dy: 0 })
    expect(editOf(edits, target)).toBeNull()
    expect(setEdit(edits, { tag: 'p', was: 'Twelve agents', nth: 0 }, null)).toEqual([])
    expect(setEdit(undefined, target, { scale: 40 })[0].scale).toBe(4)
  })

  it('name a piece of text by the words it was written with, even after it was retyped', () => {
    const box = {
      tag: 'h1.title',
      text: 'Meet the team',
      was: 'Meet your AI team',
      nth: 1
    } as TextBox
    expect(targetOf(box)).toEqual({ tag: 'h1', was: 'Meet your AI team', nth: 1 })
    expect(targetOf({ ...box, was: '' })).toEqual({ tag: 'h1', was: 'Meet the team', nth: 1 })
    const edits = [
      { ...target, nth: 1, scale: 1.2 },
      { tag: 'p', was: 'Gone now', nth: 0, dx: 2 }
    ]
    expect(lostEdits(edits, [box])).toEqual([edits[1]])
  })
})

describe('pointing on the preview', () => {
  it('finds the picture inside its box, whatever the shape', () => {
    expect(pictureRect({ width: 824, height: 474 }, { width: 1920, height: 1080 })).toEqual({
      left: 12,
      top: 12,
      width: 800,
      height: 450
    })
    const tall = pictureRect({ width: 824, height: 474 }, { width: 1080, height: 1920 })
    expect(tall.height).toBe(450)
    expect(tall.left).toBeCloseTo(12 + (800 - 253.125) / 2)
    expect(pictureRect({ width: 0, height: 0 }, { width: 1920, height: 1080 }).width).toBe(0)
  })

  it('turns a drag into a part of the frame, and a click into nothing', () => {
    const picture = { left: 12, top: 12, width: 800, height: 450 }
    expect(dragPart({ x: 412, y: 237 }, { x: 212, y: 124.5 }, picture)).toEqual([
      0.25, 0.25, 0.25, 0.25
    ])
    // Dragged past the picture's edge: the part stops at the edge.
    expect(dragPart({ x: 612, y: 237 }, { x: 2000, y: 900 }, picture)).toEqual([
      0.75, 0.5, 0.25, 0.5
    ])
    expect(dragPart({ x: 100, y: 100 }, { x: 103, y: 102 }, picture)).toBeNull()
  })

  it('finds the text under a click: the smallest piece there', () => {
    const frame = { width: 1920, height: 1080 }
    const piece = (text: string, box: [number, number, number, number], opacity = 1): TextBox =>
      ({ text, box, opacity }) as TextBox
    const boxes = [
      piece('A whole paragraph', [200, 300, 900, 300]),
      piece('bold', [400, 400, 120, 60]),
      piece('hidden', [400, 400, 60, 30], 0.1)
    ]
    expect(textAt(boxes, 450 / 1920, 430 / 1080, frame)?.text).toBe('bold')
    expect(textAt(boxes, 900 / 1920, 500 / 1080, frame)?.text).toBe('A whole paragraph')
    expect(textAt(boxes, 0.9, 0.9, frame)).toBeNull()
    const shot = {
      ...boxes[0],
      text: 'shot',
      words: 0,
      box: [1600, 900, 200, 120] as [number, number, number, number],
      tag: 'img.shot'
    }
    expect(textAt([...boxes, shot], 0.9, 0.9, frame)?.tag).toBe('img.shot')
  })

  it('opens a scene’s page again only when the page itself changed', () => {
    const key = (html: string, seconds = 5): string => previewKey([html, [], seconds, 'landscape'])
    expect(key(PAGE)).toBe(key(PAGE))
    expect(key(PAGE)).not.toBe(key(`${PAGE} `))
    expect(key(PAGE)).not.toBe(key(PAGE, 6))
  })
})
