// What the second paid run of 30 Dec 2026 found (decisions §117.1), each with the run's
// own strings: a mistyped file answered by name, every limit of a part at once and a small
// overrun fitted, the one call an approved script hands back, a plan that finishes itself,
// and the Video maker's tools from its first step. No model and no browser are used.
import { describe, expect, it } from 'vitest'

import { FIRST_TOOLS, agentMayUse, BUILT_IN_AGENTS } from '../src/engine/lib/agents'
import {
  cameraScene,
  familyOf,
  finishPictures,
  labelFrom,
  planScenes,
  sceneOf,
  titleFromFile,
  unfilled,
  type PlanArea
} from '../src/engine/lib/marketing/scene-plan'
import { pictureFindings, type Sample } from '../src/engine/lib/marketing/scene-check'
import { readyCall, scriptBrief, type VideoScript } from '../src/engine/lib/marketing/script'
import { fillPartScene, partsNamedBy } from '../src/engine/lib/marketing/video-parts'
import { splitOnPicture, wordsFindings } from '../src/engine/lib/marketing/video-review'
import { checkVideo, type VideoSpec } from '../src/engine/lib/marketing/video'
import { createToolChoice } from '../src/engine/tool-choice'
import { builtInTools } from '../src/engine/tools'
import { missingMedia, scenesFor } from '../src/engine/tools/marketing'
import type { PictureBox, Scene } from '../src/shared/video'
import type { ChatMessage } from '../src/shared/api'

const SHOTS = 'marketing/titan117-brand/shots'

describe('a file that is not there (the run’s ENOENT)', () => {
  const files = {
    list: async (folder: string) => {
      if (folder !== SHOTS) throw new Error('no such folder')
      return [
        'home-your-ai-team-on-your-own-laptop-desktop.png',
        'home-your-ai-team-on-your-own-laptop-phone.png',
        'agents-meet-the-agents-desktop.png',
        'pricing-simple-pricing-local-is-free-desktop.png'
      ].map((name) => ({ name, kind: 'file' }))
    }
  }
  const spec = (image: string): VideoSpec =>
    checkVideo({
      title: 'Titan117 presentation',
      scenes: [
        { kind: 'title', heading: 'Titan117' },
        { part: 'punch-in', fill: { picture: image, area: '10 10 60 40', label: 'Your AI team' } },
        { kind: 'image', image: `${SHOTS}/agents-meet-the-agents-desktop.png` }
      ]
    })

  it('names the scene and the files that are there, the nearest name first', async () => {
    // The name the model wrote from memory: "own" was left out.
    const missing = await missingMedia(
      spec(`${SHOTS}/home-your-ai-team-on-your-laptop-desktop.png`),
      files
    )
    expect(missing).toHaveLength(1)
    expect(missing[0]).toMatch(
      /^Scene 2: there is no file marketing\/titan117-brand\/shots\/home-your-ai-team-on-your-laptop-desktop\.png\. In that folder, nearest name first: marketing\/titan117-brand\/shots\/home-your-ai-team-on-your-own-laptop-desktop\.png, /
    )
    expect(missing[0]).not.toMatch(/ENOENT|[A-Z]:\\/)
  })

  it('says nothing when every file is there, and says so when the folder is not', async () => {
    expect(
      await missingMedia(spec(`${SHOTS}/home-your-ai-team-on-your-own-laptop-desktop.png`), files)
    ).toEqual([])
    const gone = await missingMedia(
      checkVideo({ title: 'T', scenes: [{ kind: 'image', image: 'nowhere/a.png' }] }),
      files
    )
    expect(gone[0]).toMatch(
      /^Scene 1: there is no file nowhere\/a\.png\. The folder nowhere isn’t there/
    )
  })
})

describe('what a part takes (the run’s 21 of 20, then 12 and 11 of 10)', () => {
  it('fits an overrun of up to a fifth by setting the type smaller', () => {
    // 21 characters in a field of 20.
    const close = fillPartScene('cta-close', {
      title: 'Order for tomorrow',
      button: 'Order at Ana’s Bakery'
    })
    expect(close.html).toContain('Order at Ana’s Bakery')
    expect(close.html).toMatch(/--fit:0?\.9[0-9]*/)
    // 12 and 11 characters in a field of 10.
    const swap = fillPartScene('word-swap', {
      start: 'We bake with',
      words: ['and rolls', 'nearby flour', 'fresh bread']
    })
    expect(swap.html).toContain('nearby flour')
    expect(swap.html).toMatch(/--fit:0?\.8[0-9]*/)
    // Words that fit are drawn at their own size.
    expect(
      fillPartScene('cta-close', { title: 'Order today', button: 'Order now' }).html
    ).not.toMatch(/--fit:0?\.\d/)
  })

  it('refuses beyond that, and says everything that is wrong in one answer', () => {
    let said = ''
    try {
      fillPartScene('cta-close', {
        title: 'x'.repeat(60),
        button: 'Order for tomorrow at Ana’s',
        url: 'anas.example'
      })
    } catch (error) {
      said = (error as Error).message
    }
    const lines = said.split('\n')
    expect(lines).toHaveLength(3)
    expect(said).toMatch(/"title" is 60 characters; it is at most 40/)
    expect(said).toMatch(/"button" is 27 characters; it is at most 20/)
    expect(said).toMatch(/has no "url"\. It takes: title, button, where/)
  })

  it('reports every scene of a video in one answer', () => {
    let said = ''
    try {
      checkVideo({
        title: 'T',
        scenes: [
          { part: 'cta-close', fill: { title: 'x'.repeat(60), button: 'Go' } },
          { kind: 'title', heading: 'Fine' },
          { part: 'word-swap', fill: { start: 'We bake', words: ['one', 'a very long ending'] } }
        ]
      })
    } catch (error) {
      said = (error as Error).message
    }
    expect(said).toMatch(/things to change, all in one go/)
    expect(said).toMatch(/Scene 1: /)
    expect(said).toMatch(/Scene 3: /)
    expect(said).not.toMatch(/Scene 2: /)
  })
})

describe('the plan an approved script hands back', () => {
  const HOME = `${SHOTS}/home-desktop.png`
  const PRICING = `${SHOTS}/pricing-simple-pricing-local-is-free-desktop.png`
  const CARDS: PlanArea[] = [
    { name: 'Simple pricing, local is free', area: [4, 8, 60, 10] },
    { name: 'Starter €15 a month, 1,500 credits.', area: [4, 40, 28, 30] },
    { name: 'Pro €25 a month, 3,000 credits.', area: [36, 40, 28, 30] },
    { name: 'Team €20 a seat, shared agents.', area: [68, 40, 28, 30] }
  ]

  it('cuts a label at whole words, never on a small word or a comma', () => {
    // The two labels the run's videos showed: "Titan runs the" and "in plain words,".
    expect(labelFrom('Titan runs the team and hands each part of a job', 16)).toBe('Titan runs')
    expect(labelFrom('in plain words, and nothing more', 16)).toBe('in plain words')
    expect(labelFrom('Starter', 16)).toBe('Starter')
    expect(titleFromFile('marketing/brand/photos/warm-loaves-on-the-shelf-1.png', 34)).toBe(
      'Warm loaves on the shelf'
    )
  })

  it('visits each area of a picture that one line names several of', () => {
    // The first run's pricing line: three plans, one picture.
    const plan = planScenes([
      { say: 'Titan117 pricing is simple, and local is free.', shows: 'the name, large' },
      {
        say: 'Starter is fifteen euros, Pro is twenty-five, and Team is twenty a seat.',
        shows: `the pricing part ${PRICING}, moving plan to plan`
      },
      { say: 'Pick a plan and download Titan117.', shows: 'the ending' }
    ])
    finishPictures(plan, new Map([[PRICING, CARDS]]))
    // Three plans side by side fill the picture's width: the camera can't go closer to one
    // without cutting the next, so each is marked in turn on the whole picture, as said.
    const scene = sceneOf(plan[1]) as {
      part: string
      fill: { picture: string; areas: string[]; labels: string[] }
    }
    expect(scene.part).toBe('areas-marked')
    expect(scene.fill.picture).toBe(PRICING)
    expect(scene.fill.areas).toEqual(['4 40 28 30', '36 40 28 30', '68 40 28 30'])
    expect(scene.fill.labels).toEqual(['Starter €15', 'Pro €25 a month', 'Team €20 a seat'])
    expect(unfilled(plan[1])).toEqual([])
    // What comes back is a video promo_video takes as it is.
    expect(() => checkVideo({ title: 'T', scenes: [scene] })).not.toThrow()
  })

  it('gives a picture that several lines show to the camera, one plan a line', () => {
    const lines = [
      { say: 'Simple pricing, and local is free.', shows: `the pricing part ${PRICING}` },
      { say: 'Starter is fifteen euros a month.', shows: `the Starter plan in ${PRICING}` },
      { say: 'Pro is twenty-five euros a month.', shows: `the Pro plan in ${PRICING}` },
      { say: 'Team is twenty euros a seat.', shows: `the Team plan in ${PRICING}` },
      { say: 'Pick a plan and download Titan117.', shows: 'the ending: the name' }
    ]
    const plan = planScenes(lines, { name: 'Titan117', website: 'https://titan117.com/' })
    finishPictures(plan, new Map([[PRICING, CARDS]]))
    // Each line shows its own plan only ("a month" is on two cards), and never the same way
    // twice in a row: the camera, then a part that marks the plan, then the camera again.
    const stops = plan.slice(1, 4).map((p) => {
      const scene = sceneOf(p) as {
        kind?: string
        focus?: { x: number }[]
        fill?: { area?: string }
      }
      if (scene.kind === 'image') {
        expect(scene.focus).toHaveLength(1)
        return scene.focus![0].x * 100
      }
      const [left, , width] = String(scene.fill?.area).split(' ').map(Number)
      return left + width / 2
    })
    expect(stops[0]).toBeLessThan(stops[1])
    expect(stops[1]).toBeLessThan(stops[2])
    const families = plan.map(familyOf)
    families.slice(1).forEach((family, i) => expect(family).not.toBe(families[i]))
    // The ending is the brand's own name and address, with nothing left to write.
    const end = plan[4]
    expect(end.part.id).toBe('ring-to-name')
    expect(end.scene.fill).toMatchObject({ name: 'Titan117', text: 'titan117.com' })
    expect(plan.flatMap(unfilled)).toEqual([])
  })

  it('shows a photo as a photo, titled by its own name, and leaves a missing picture alone', () => {
    const photo = 'marketing/brand/photos/warm-loaves-on-the-shelf-1.png'
    const plan = planScenes([
      { say: 'Warm bread at eight, every morning.', shows: `the bakery’s photo ${photo}` },
      { say: 'We bake at five.', shows: `the home page ${HOME}` },
      { say: 'Order for tomorrow.', shows: 'the ending' }
    ])
    // The photo was read and has no words in it; the home page couldn't be opened.
    finishPictures(plan, new Map([[photo, []]]))
    expect(plan[0].part.id).toBe('photo-band')
    expect(plan[0].scene.fill).toMatchObject({ picture: photo, title: 'Warm loaves on the shelf' })
    expect(JSON.stringify(sceneOf(plan[1]))).toContain(HOME)
    expect(unfilled(plan[1]).length).toBeGreaterThan(0)
  })

  it('stops on the plan a line names when its price is an area of its own', () => {
    // As picture_areas reads the capture: a name and a price are two areas, and "a month" is on two.
    const read: PlanArea[] = [
      { name: 'Starter', area: [6, 42, 10, 5] },
      { name: '€15 a month, 1,500 credits.', area: [6, 50, 22, 4] },
      { name: 'Pro', area: [38, 42, 5, 5] },
      { name: '€25 a month, 3,000 credits.', area: [38, 50, 22, 4] }
    ]
    const plan = planScenes([
      { say: 'Pro is twenty-five euros a month.', shows: `the Pro plan in ${PRICING}` },
      { say: 'Done.', shows: 'the ending' }
    ])
    const scene = cameraScene(plan[0], read) as { focus: { x: number; when?: string }[] }
    expect(scene.focus).toHaveLength(1)
    expect(scene.focus[0]).toMatchObject({ x: 0.405, when: 'pro' })
  })

  it('stops on the area a line names, at a size with what is around it in frame', () => {
    const plan = planScenes([
      { say: 'Pro is twenty-five euros a month.', shows: `the Pro plan in ${PRICING}` },
      { say: 'Done.', shows: 'the ending' }
    ])
    const scene = cameraScene(plan[0], CARDS) as { focus: { x: number; y: number; zoom: number }[] }
    // Not so close that the frame's side cuts the plans beside it (the third plan's card was
    // cut at the edge in the videos of 30 Dec 2026): all three are whole in the frame.
    expect(scene.focus).toEqual([{ x: 0.5, y: 0.55, zoom: 1, when: 'pro' }])
    // A heading two thirds of the picture wide is not zoomed past its own edges.
    const wide = planScenes([
      { say: 'Simple pricing, and local is free.', shows: `the heading in ${PRICING}` },
      { say: 'Done.', shows: 'the ending' }
    ])
    const head = cameraScene(wide[0], CARDS) as { focus: { zoom: number }[] }
    // With the plans under it in the frame, the heading is shown with them, whole.
    expect(head.focus[0].zoom).toBe(1)
  })
})

describe('one call builds an approved script', () => {
  const script: VideoScript = {
    id: 'script_0123456789',
    task: 't1',
    title: 'Ana’s Bakery promo',
    idea: 'For the neighbourhood: warm bread at eight.',
    style: 'clear',
    formats: ['landscape', 'portrait'],
    voiceover: true,
    folder: 'videos',
    lines: [
      { say: 'Warm bread at eight.', shows: 'the photo' },
      { say: 'Order for tomorrow.', shows: 'the ending' }
    ],
    seconds: [1.6, 1.4],
    measured: false,
    approvedAt: 0,
    builds: 0
  }
  const plan = [
    {
      part: 'photo-band',
      fill: { picture: 'a.png', title: 'Warm loaves' },
      say: 'Warm bread at eight.'
    },
    {
      part: 'cta-close',
      fill: {
        title: '<what to do, up to 40 characters>',
        button: '<what to do, up to 20 characters>'
      },
      say: 'Order for tomorrow.'
    }
  ]

  it('writes the call out whole, with no scenes and only the open words to write', () => {
    const words = { '2': plan[1].fill as Record<string, unknown> }
    const call = readyCall(script, words)
    expect(
      call.startsWith('promo_video {"script":"script_0123456789","title":"Ana’s Bakery promo"')
    ).toBe(true)
    const sent = JSON.parse(call.slice('promo_video '.length)) as Record<string, unknown>
    expect(sent).not.toHaveProperty('scenes')
    expect(sent.formats).toEqual(['landscape', 'portrait'])
    expect(sent.words).toEqual(words)
    const brief = scriptBrief(script, ['1. {…}', '2. {…}'], { words })
    const lines = brief.split('\n')
    expect(lines[0]).toMatch(/Build it now with ONE call/)
    expect(lines[1]).toBe('The call, with only the words of scene 2 left for you to write:')
    expect(lines[2]).toBe(call)
    // With nothing to write, the call is sent as it is.
    expect(scriptBrief(script, ['1. {…}', '2. {…}'], { words: {} }).split('\n')[1]).toBe(
      'The call, to send exactly as it is:'
    )
  })

  it('builds the kept scenes when none are sent, with the words put in', () => {
    const built = scenesFor(
      { words: { '2': { title: 'Order for tomorrow', button: 'Order now' } } },
      plan
    ) as typeof plan
    expect(built[0]).toEqual(plan[0])
    expect(built[1].fill).toEqual({ title: 'Order for tomorrow', button: 'Order now' })
    expect(built[1].say).toBe('Order for tomorrow.')
    // Scenes that are sent win; with neither, there is nothing to build.
    const own = [{ kind: 'title', heading: 'Mine' }]
    expect(scenesFor({ scenes: own }, plan)).toBe(own)
    expect(scenesFor({}, undefined)).toBeNull()
    expect(scenesFor({ scenes: [] }, undefined)).toBeNull()
  })
})

describe('the Video maker’s tools', () => {
  const maker = BUILT_IN_AGENTS.find((a) => a.name === 'Video maker')!
  const tools = builtInTools.filter((t) => agentMayUse(maker, t, { isPart: false }))
  const user = (text: string): ChatMessage => ({ role: 'user', text })

  it('are shown from the first step, so none is asked for', () => {
    const first = FIRST_TOOLS['Video maker']
    expect(first).toEqual(
      expect.arrayContaining(['video_script', 'video_parts', 'picture_areas', 'promo_video'])
    )
    const shown = createToolChoice(tools, { local: false, first })
      .specs([user('Make a promo video from our website.')])
      .map((t) => t.name)
    expect(shown).toEqual(expect.arrayContaining(first))
    // Without the list they are not all there: that is what cost the run its extra steps.
    const before = createToolChoice(tools, { local: false })
      .specs([user('Make a promo video from our website.')])
      .map((t) => t.name)
    expect(first.every((name) => before.includes(name))).toBe(false)
  })
})

describe('a capture in the frame', () => {
  const FRAME = { width: 1920, height: 1080 }
  const picture = (box: [number, number, number, number], natural: [number, number]): PictureBox =>
    ({
      id: 1,
      name: 'home-desktop.png',
      box,
      natural,
      scale: box[2] / natural[0],
      flat: 0.9,
      opacity: 1,
      decor: false
    }) as unknown as PictureBox
  const at = (p: PictureBox): Sample[] =>
    [1.5, 2.5].map((t) => ({ t, held: true, boxes: [], pictures: [p] }) as unknown as Sample)

  it('finds a capture drawn so large that the frame cuts through its words', () => {
    // The bakery's landscape video: a 2880-wide capture at 2.5 times its size.
    const found = pictureFindings(at(picture([-2600, -900, 7200, 4500], [2880, 1800])), FRAME)
    expect(found.map((f) => f.code)).toEqual(['picture_cut_off'])
    expect(found[0].message).toMatch(/drawn at 250% of its size: the frame shows 27% of its width/)
    expect(found[0].fix).toContain('"part":"punch-in"')
    // At the size the camera now keeps to, nothing is found.
    expect(pictureFindings(at(picture([-600, -400, 3200, 2000], [2880, 1800])), FRAME)).toEqual([])
  })

  it('finds a phone’s capture standing in a wide frame with empty sides', () => {
    const found = pictureFindings(at(picture([660, -100, 600, 1298], [780, 1688])), FRAME)
    expect(found.map((f) => f.code)).toEqual(['picture_leaves_empty'])
    expect(found[0].message).toMatch(/fills 31% of the width and the rest is empty/)
    expect(found[0].fix).toMatch(/"size": "desktop"/)
    expect(found[0].fix).toContain('"part":"phone-frame"')
    // The same capture in a tall frame is as it should be.
    expect(
      pictureFindings(at(picture([0, 0, 1080, 1920], [780, 1688])), { width: 1080, height: 1920 })
    ).toEqual([])
  })
})

describe('a fix that is written out to copy', () => {
  it('offers a part only when the line itself names one', () => {
    // The guesses the run's videos were built with: a calendar, and a line struck out.
    expect(
      partsNamedBy('Order by six in the evening, collect from eight.').map((p) => p.id)
    ).not.toContain('calendar-pick')
    expect(partsNamedBy('Fifteen hundred credits a month.').map((p) => p.id)).not.toContain(
      'diff-lines'
    )
    expect(partsNamedBy('Pick the day on the calendar.').map((p) => p.id)).toContain(
      'calendar-pick'
    )
  })

  it('keeps the second half of a split on the same picture, written whole', () => {
    const areas = [
      {
        name: 'Fresh bread, every morning',
        area: [5, 10, 50, 12] as [number, number, number, number]
      },
      { name: 'Order for tomorrow', area: [5, 60, 22, 8] as [number, number, number, number] }
    ]
    const fix = splitOnPicture(
      2,
      'We bake at five, from flour milled nearby. Then you order for tomorrow.',
      'marketing/brand/shots/home-desktop.png',
      areas
    )!
    expect(fix).toContain('Put two scenes in place of scene 2.')
    expect(fix).toContain(
      'with "say": "We bake at five, from flour milled nearby." and no "seconds"'
    )
    const second = JSON.parse(
      /Second, new, as it is: (\{.*\})\. Every word/.exec(fix)![1]
    ) as Record<string, unknown>
    expect(second).toMatchObject({
      kind: 'image',
      image: 'marketing/brand/shots/home-desktop.png',
      fill: true,
      say: 'Then you order for tomorrow.'
    })
    expect(fix).not.toMatch(/<[^<>]{2,}>/)
    // A picture that says none of those words: no such fix.
    expect(splitOnPicture(2, 'We bake at five. Come by any day.', 'a.png', areas)).toBeNull()
  })

  it('sends a scene of only words to the real page when no part is named by it', () => {
    const words = (say: string): Scene => ({ kind: 'title', heading: say, text: '', say }) as Scene
    const found = wordsFindings(
      [
        words('We bake at five.'),
        words('Order by six in the evening.'),
        words('Collect from eight.'),
        words('Order for tomorrow.')
      ],
      []
    )
    expect(found.length).toBeGreaterThan(0)
    for (const f of found) {
      expect(f.fix).not.toContain('calendar-pick')
      expect(f.fix).toMatch(/page_capture|"part":"/)
    }
  })
})
