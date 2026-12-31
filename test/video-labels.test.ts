/**
 * The three layout faults of the videos of 31 Dec 2026 (decisions §117.1): a label stood on
 * the page's own headline, a label stood at the top of the frame far from the card it
 * named, and a section with a heading and a line was a small capture in an empty frame.
 * No browser here: the parts' label placer is run with a made-up camera and picture.
 */
import { describe, expect, it } from 'vitest'
import {
  finishPictures,
  planScenes,
  tieLabels,
  type PlanArea
} from '../src/engine/lib/marketing/scene-plan'
import {
  layoutFindings,
  pictureFindings,
  type Sample
} from '../src/engine/lib/marketing/scene-check'
import { LABELS } from '../src/engine/lib/marketing/video-parts-app'
import { fillPartScene, partOf } from '../src/engine/lib/marketing/video-parts'
import type { PictureBox, TextBox } from '../src/shared/video'

type Rect = [number, number, number, number]
const W = 1920
const H = 1080

/**
 * The placer as the page runs it, over a picture that fills the frame and has writing in
 * the given areas (percent of the picture): every other column of them is dark.
 */
interface Placer {
  choose: (
    key: unknown,
    el: object,
    a: Rect,
    at: number,
    taken?: Rect[]
  ) => { side: string; x?: number; y?: number }
  spot: (
    key: unknown,
    el: object,
    a: Rect,
    t: number,
    at: number,
    taken?: Rect[]
  ) => { x: number; y: number; far: boolean }
}
function placer(written: Rect[], width = W, height = H): Placer {
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage: () => undefined,
      getImageData: (_x: number, _y: number, w: number, h: number) => {
        const data = new Uint8ClampedArray(w * h * 4).fill(255)
        for (const [l, t, aw, ah] of written)
          for (let y = Math.floor((t / 100) * h); y < ((t + ah) / 100) * h; y++)
            for (let x = Math.floor((l / 100) * w); x < ((l + aw) / 100) * w; x++)
              if (x % 2 === 0) data.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3)
        return { data }
      }
    })
  }
  const document = {
    querySelector: () => ({ complete: true, naturalWidth: 2880, naturalHeight: 1620 }),
    createElement: () => canvas
  }
  const cam = { point: (x: number, y: number) => ({ x: (x / 100) * width, y: (y / 100) * height }) }
  const make = new Function(
    'cam',
    'document',
    'innerWidth',
    'innerHeight',
    'unit',
    'round',
    `${LABELS}; return { choose, spot };`
  )
  return make(
    cam,
    document,
    width,
    height,
    () => Math.min(width, height) / 100,
    (v: number) => Math.round(v * 100) / 100
  ) as Placer
}
const label = (w: number, h: number): object => ({
  offsetWidth: w,
  offsetHeight: h,
  setAttribute: () => undefined
})

// The bakery's page as the video showed it: a headline, the line under it, a button.
const BAKERY: Rect[] = [
  [17, 33, 64, 10],
  [17, 46, 60, 8],
  [17, 57, 12, 8]
]
// The pricing capture of the run: a heading, a line, and the three plans (their areas as the plan gave them).
const PRICING: Rect[] = [
  [4, 33, 35, 5],
  [4, 41, 37, 3],
  [5, 51, 8, 14],
  [35, 51, 6, 14],
  [67, 53, 6, 8],
  [70, 63, 14, 7]
]

describe('a label on a screen capture', () => {
  it('goes under the line it names when the headline stands above it', () => {
    const { choose } = placer(BAKERY)
    const pick = choose(0, label(420, 64), [17, 46, 60, 8], 3)
    expect(pick.side).toBe('below')
  })

  it('goes above an area with nothing written above it', () => {
    const { choose } = placer(BAKERY)
    expect(choose(0, label(420, 64), [17, 33, 64, 10], 3).side).toBe('above')
  })

  it('stands by the Pro card, not on the line above it, and stays in the frame', () => {
    const { spot } = placer(PRICING)
    const at = spot(0, label(380, 60), [35, 51, 6, 14], 3, 3)
    expect(at.far).toBe(false)
    // Under the card: the heading's line stands above it.
    expect(at.y).toBeGreaterThan(0.65 * H)
    expect(at.y + 60).toBeLessThanOrEqual(0.8 * H)
    // Its middle is the card's middle.
    expect(Math.abs(at.x + 190 - 0.38 * W)).toBeLessThan(2)
  })

  it('takes the least written place near the area, with a line to it, when no side is free', () => {
    // Writing all round the area, and room only in the top right corner.
    const crowded: Rect[] = [
      [0, 0, 60, 100],
      [60, 30, 40, 70]
    ]
    const { spot } = placer(crowded)
    const at = spot(0, label(300, 60), [20, 40, 20, 10], 3, 3)
    expect(at.far).toBe(true)
    expect(at.x).toBeGreaterThanOrEqual(0.6 * W)
    expect(at.y + 60).toBeLessThanOrEqual(0.3 * H + 1)
  })

  it('keeps two labels off each other and off the other area', () => {
    const { choose } = placer([])
    const taken: Rect[] = [
      [200, 400, 500, 500],
      [200, 540, 500, 640]
    ]
    const a = choose(0, label(260, 60), [10.4, 37, 15.6, 9.3], 3, taken)
    const b = choose(1, label(260, 60), [10.4, 50, 15.6, 9.3], 3, taken)
    expect(a.side).toBe('above')
    // Above the second is the first area, and under it nothing.
    expect(b.side).toBe('below')
  })

  it('is the same in an upright frame', () => {
    const { choose } = placer(BAKERY, 1080, 1920)
    expect(choose(0, label(300, 64), [17, 46, 60, 8], 3).side).toBe('below')
  })

  it('is drawn by every part that names an area with its placer, and none at the top of the frame', () => {
    for (const id of [
      'punch-in',
      'pull-back',
      'one-lit',
      'freeze-mark',
      'step-closer',
      'scroll-stop'
    ]) {
      const html = fillPartScene(id, {
        picture: 'shots/a.png',
        area: '35 51 6 14',
        label: 'Pro plan'
      }).html
      expect(html, id).toContain('class="tag at"')
      expect(html, id).toContain('pinTo(0,')
      expect(html, id).not.toContain('class="tags"')
    }
    // Pull back keeps the area it came from ringed.
    expect(
      fillPartScene('pull-back', { picture: 'shots/a.png', area: '35 51 6 14', label: 'Pro plan' })
        .html
    ).toContain('class="ring"')
  })
})

describe('a label tied to the area it names', () => {
  const AREAS: PlanArea[] = [
    { name: 'Simple pricing, local is free', area: [4, 33, 35, 5] },
    { name: 'Starter €15 a month, 1,500 credits.', area: [5, 51, 22, 14] },
    { name: 'Pro €25 a month, 3,000 credits.', area: [35, 51, 22, 14] },
    { name: 'Team €20 a seat, shared agents.', area: [67, 51, 22, 14] }
  ]

  it('moves one label to the area that holds its words', () => {
    const part = partOf('pull-back')!
    const fill = { picture: 'p.png', area: '4 33 35 5', label: 'Pro plan' }
    expect(tieLabels(fill, part, AREAS).area).toBe('35 51 22 14')
  })

  it('leaves an area that already holds the label’s words, and a label no area names', () => {
    const part = partOf('punch-in')!
    const right = { picture: 'p.png', area: '35 51 6 14', label: 'Pro' }
    expect(tieLabels(right, part, AREAS)).toBe(right)
    const none = { picture: 'p.png', area: '4 33 35 5', label: 'Start today' }
    expect(tieLabels(none, part, AREAS)).toBe(none)
    // "credits" stands in two areas: it names neither.
    const two = { picture: 'p.png', area: '4 33 35 5', label: 'credits' }
    expect(tieLabels(two, part, AREAS)).toBe(two)
  })

  it('puts several labels in the order of their areas', () => {
    const part = partOf('areas-marked')!
    const fill = {
      picture: 'p.png',
      areas: ['5 51 22 14', '35 51 22 14', '67 51 22 14'],
      labels: ['Team', 'Starter', 'Pro']
    }
    expect(tieLabels(fill, part, AREAS).labels).toEqual(['Starter', 'Pro', 'Team'])
    const right = { ...fill, labels: ['Starter', 'Pro', 'Team'] }
    expect(tieLabels(right, part, AREAS)).toBe(right)
  })
})

describe('a section with little in it', () => {
  const HOW = 'marketing/brand/shots/home-how-it-works-desktop.png'
  const HOW_AREAS: PlanArea[] = [
    { name: 'How it works', area: [0, 38, 30, 14] },
    {
      name: 'Install it, tell Titan the job in plain words, approve, and get the result.',
      area: [0, 60, 100, 15]
    }
  ]

  it('is set in our own type on the first line that shows it, whatever part the plan gave the later one', () => {
    // The presentation of 31 Dec 2026: two lines on the same sparse capture.
    const planned = planScenes([
      { say: 'Give your small company an AI team on your own laptop.', shows: 'the product' },
      {
        say: 'Start with a job in plain words. Titan hands work to the right specialist.',
        shows: HOW
      },
      { say: 'You tell Titan the job, approve, and get the result.', shows: HOW },
      { say: 'See how Titan117 works.', shows: 'the name' }
    ])
    // As the plan of that day had it: the later line already holds the part.
    const beside = partOf('words-and-shot')!
    planned[2].part = beside
    planned[2].scene = {
      ...planned[2].scene,
      part: beside.id,
      fill: { picture: HOW, title: '<t>' }
    }
    finishPictures(planned, new Map([[HOW, HOW_AREAS]]))
    expect(planned[1].scene.part).toBe('words-and-shot')
    expect(planned[1].scene.fill.title).toBe('How it works')
    // The later line: its words in our own type, the capture not shown again, no camera on it.
    expect(planned[2].picture).toBeNull()
    expect(['word-rise', 'headline-slam']).toContain(planned[2].scene.part)
    expect(planned.filter((p) => p.scene.part === 'words-and-shot')).toHaveLength(1)
  })

  const capture = (over: Partial<PictureBox>): PictureBox => ({
    id: 1,
    name: 'The product',
    box: [0, 0, 1920, 1080],
    natural: [2400, 1350],
    scale: 0.8,
    flat: 0.98,
    opacity: 1,
    decor: false,
    ...over
  })
  const at = (pictures: PictureBox[]): Sample[] => [{ t: 2, held: true, boxes: [], pictures }]

  it('is found when shown as a capture, in a wide and in an upright frame', () => {
    // "How it works" and its line: about a quarter of the picture's width, a tenth of its height.
    const sparse = capture({ content: [0.26, 0.44, 0.48, 0.13] })
    const wide = pictureFindings(at([sparse]), { width: 1920, height: 1080 })
    expect(wide.map((f) => f.code)).toContain('picture_leaves_empty')
    expect(wide.find((f) => f.code === 'picture_leaves_empty')!.fix).toContain('words-and-shot')
    const upright = pictureFindings(
      at([
        capture({
          box: [150, 700, 780, 500],
          natural: [780, 500],
          scale: 1,
          content: [0.1, 0.2, 0.6, 0.4]
        })
      ]),
      { width: 1080, height: 1920 }
    )
    // 780 wide is under the size of a capture that is judged; the desktop one in the same frame is.
    expect(upright).toEqual([])
    const band = pictureFindings(
      at([capture({ box: [0, 660, 1080, 608], scale: 0.45, content: [0.26, 0.44, 0.48, 0.13] })]),
      { width: 1080, height: 1920 }
    )
    expect(band.map((f) => f.code)).toContain('picture_leaves_empty')
  })

  it('is not found for a capture full of things, nor for one of several', () => {
    const full = capture({ content: [0.04, 0.2, 0.92, 0.6] })
    expect(
      pictureFindings(at([full]), { width: 1920, height: 1080 }).map((f) => f.code)
    ).not.toContain('picture_leaves_empty')
    const sparse = capture({ content: [0.26, 0.44, 0.48, 0.13] })
    expect(
      pictureFindings(at([sparse, { ...sparse, id: 2 }]), { width: 1920, height: 1080 }).map(
        (f) => f.code
      )
    ).not.toContain('picture_leaves_empty')
  })
})

describe('the scene check and a label on the page’s words', () => {
  const box = (over: Partial<TextBox>): TextBox => ({
    id: 1,
    text: 'so your bread is warm',
    words: 5,
    rects: [[440, 380, 560, 96]],
    box: [440, 380, 560, 96],
    size: 52,
    bold: true,
    colour: [255, 255, 255, 1],
    opacity: 1,
    clipped: false,
    inside: [],
    decor: false,
    nth: 0,
    was: '',
    tag: 'div.tag',
    ...over
  })

  it('must be fixed when a label hides what the capture has written, with where to put it', () => {
    const found = layoutFindings(
      [{ t: 2, held: true, boxes: [box({ hides: 0.22, over: 'The product' })] }],
      { width: 1920, height: 1080 }
    )
    const one = found.find((f) => f.code === 'label_covers')!
    expect(one.level).toBe('error')
    expect(one.message).toContain('covers the page’s own words')
    expect(one.fix).toContain('punch-in')
  })

  it('says nothing of a label on blank ground, or one that is still arriving', () => {
    const frame = { width: 1920, height: 1080 }
    expect(
      layoutFindings([{ t: 2, held: true, boxes: [box({ hides: 0.01 })] }], frame).map(
        (f) => f.code
      )
    ).not.toContain('label_covers')
    expect(layoutFindings([{ t: 0.1, held: false, boxes: [box({ hides: 0.4 })] }], frame)).toEqual(
      []
    )
  })
})
