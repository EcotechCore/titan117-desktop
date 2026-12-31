// Designed scenes (decisions §111): a scene written as a page, the fixed clock
// it runs on, what boxes it in, and the check it must pass. No browser and no
// network: the clock runs in a bare script context, and the check's rules are
// given the text boxes a page would report. The real browser is in
// `test/live/video-scenes.live.ts`.
import { createContext, runInContext } from 'vm'
import { describe, expect, it } from 'vitest'

import { openDb } from '../src/engine/lib/db'
import { createMarketing } from '../src/engine/lib/marketing/service'
import {
  checkMoments,
  contrast,
  contrastFindings,
  describeCheck,
  layoutFindings,
  pictureFindings,
  readingFindings,
  type Sample
} from '../src/engine/lib/marketing/scene-check'
import {
  SCENE_CLOCK,
  SCENE_POLICY,
  sceneDocument,
  type SceneInfo,
  type PictureBox,
  type TextBox
} from '../src/engine/lib/marketing/scene-host'
import { checkVideo, pageHtmlProblem, stageScenes } from '../src/engine/lib/marketing/video'
import { HAND_KINDS, KIND_LABEL, newScene } from '../src/renderer/src/video-timeline-lib'
import {
  buildJob,
  pageHtmlProblem as sharedPageHtmlProblem,
  timeScenes,
  type VideoSpec
} from '../src/shared/video'

const PAGE = '<style>h1{font-size:9vmin}</style><h1>Meet your AI team</h1>'

describe('a designed scene in a video', () => {
  it('is kept as written, with its pictures and a name', () => {
    const spec = checkVideo({
      scenes: [
        { kind: 'title', heading: 'Titan117' },
        {
          kind: 'page',
          html: `${PAGE}\n<img src="{{image:0}}">`,
          images: ['shots/home.png'],
          heading: '  The   team ',
          seconds: 6,
          say: 'Meet the team.'
        }
      ]
    })
    expect(spec.scenes[1]).toEqual({
      kind: 'page',
      html: `${PAGE}\n<img src="{{image:0}}">`,
      images: ['shots/home.png'],
      heading: 'The team',
      seconds: 6,
      say: 'Meet the team.'
    })
  })

  it('is refused when it is empty or has too many pictures, and kept when its html is long', () => {
    const page = (extra: object): unknown => ({ scenes: [{ kind: 'page', html: PAGE, ...extra }] })
    expect(() => checkVideo(page({ html: '  ' }))).toThrow(/needs its "html"/)
    expect(() => checkVideo(page({ images: Array(7).fill('a.png') }))).toThrow(/at most 6 pictures/)
    expect(() => checkVideo(page({ images: ['notes.txt'] }))).toThrow(/PNG, JPEG or WebP/)
    const long = `<p>${'x'.repeat(80_000)}</p>`
    expect(checkVideo(page({ html: long })).scenes[0]).toMatchObject({ kind: 'page', html: long })
    expect(
      checkVideo({
        scenes: Array(8).fill({ kind: 'page', html: long, heading: 'Long', seconds: 3, say: '' })
      }).scenes
    ).toHaveLength(8)
  })

  it('is refused when it would load anything, before a browser ever starts', () => {
    for (const html of [
      '<script src="https://cdn.example/gsap.js"></script>',
      "<img src='//example.com/a.png'>",
      '<link rel=stylesheet href=https://fonts.example/css>',
      '<style>body{background:url("https://example.com/bg.png")}</style>',
      '<style>@import "theme.css";</style>',
      '<video poster="http://example.com/p.jpg"></video>'
    ])
      expect(pageHtmlProblem(html), html).toMatch(/can load nothing/)
    expect(pageHtmlProblem('<iframe srcdoc="<p>hi</p>"></iframe>')).toMatch(/one page/)
    expect(sharedPageHtmlProblem('<iframe srcdoc="<p>hi</p>"></iframe>')).toMatch(/one page/)
    expect(sharedPageHtmlProblem(PAGE)).toBeNull()
    // An address shown as words is fine, and so are pictures given as data.
    expect(pageHtmlProblem('<p>titan117.com</p><p>https://titan117.com</p>')).toBeNull()
    expect(
      pageHtmlProblem('<img src="{{image:0}}"><img src="data:image/png;base64,AAAA">')
    ).toBeNull()
  })

  it('goes to the drawing page by its kind only; its html stays in the engine', () => {
    const spec = checkVideo({
      scenes: [
        { kind: 'page', html: PAGE, images: ['a.png', 'b.png'], say: 'Hello there.' },
        { kind: 'outro', heading: 'Get it' }
      ],
      voiceover: true
    }) as VideoSpec
    const timed = timeScenes(spec.scenes, [1.2, null])
    const images = new Map([
      ['a.png', 'data:image/png;base64,AA'],
      ['b.png', 'data:image/png;base64,BB']
    ])
    const job = buildJob(spec, timed, { images, logo: '', audio: '' })
    expect(job.scenes[0].kind).toBe('page')
    expect(JSON.stringify(job.scenes)).not.toContain('<h1>')
    // Captions are drawn over a designed scene like any other.
    expect(job.scenes[0].captions.length).toBeGreaterThan(0)
    const staged = stageScenes(timed, images)
    expect([...staged.keys()]).toEqual([0])
    expect(staged.get(0)).toEqual({
      html: PAGE,
      seconds: timed[0].seconds,
      images: ['data:image/png;base64,AA', 'data:image/png;base64,BB']
    })
  })

  it('is on the timeline, but not among the kinds a person adds by hand', () => {
    expect(KIND_LABEL.page).toBe('Designed')
    expect(HAND_KINDS).not.toContain('page')
    expect(() => checkVideo({ scenes: [newScene('page')] })).not.toThrow()
  })
})

const INFO: SceneInfo = {
  width: 1920,
  height: 1080,
  seconds: 5,
  fps: 30,
  images: ['data:image/png;base64,ONE', 'data:image/png;base64,TWO'],
  look: {
    primary: '#2f7cf6',
    onPrimary: '#ffffff',
    accent: '#2fb4f0',
    dark: '#0e1423',
    light: '#f0f3f8',
    font: 'Inter"};body{display:none',
    name: 'Titan117',
    logo: 'data:image/png;base64,LOGO'
  }
}

describe('a scene’s page', () => {
  it('gets the brand as CSS, its pictures as data, and nothing it could break out of', () => {
    const doc = sceneDocument(
      '<img src="{{image:1}}"><img src="{{ image:0 }}"><img src="{{image:9}}"><i>{{logo}}</i>',
      INFO
    )
    expect(doc).toContain('--primary:#2f7cf6')
    expect(doc).toContain(
      '<img src="data:image/png;base64,TWO"><img src="data:image/png;base64,ONE">'
    )
    expect(doc).toContain('<img src=""><i>data:image/png;base64,LOGO</i>')
    // A font's name can't close the style and write its own rules.
    expect(doc).toContain('--font:"InterbodydisplaynonE'.slice(0, 12))
    expect(doc).not.toContain('"};body{display:none')
    expect(doc).toContain("@font-face{font-family:'Inter'")
  })

  it('is allowed its own script and styles and nothing else', () => {
    expect(SCENE_POLICY).toContain("default-src 'none'")
    expect(SCENE_POLICY).toContain("connect-src 'none'")
    expect(SCENE_POLICY).toContain("frame-src 'none'")
    expect(SCENE_POLICY).toContain("form-action 'none'")
    expect(SCENE_POLICY).toContain('sandbox allow-scripts')
    expect(SCENE_POLICY).toContain('font-src data:')
    expect(SCENE_POLICY).not.toMatch(/https?:|\*|unsafe-eval|allow-same-origin|allow-popups/)
  })
})

interface FakeAnimation {
  playState: string
  currentTime: number | null
  pause(): void
  finish(): void
  finished?: boolean
}

/** A bare page: just what the clock touches. */
function fakePage(animations: FakeAnimation[] = []): {
  window: Record<string, unknown>
  run<T>(code: string): T
  clock: { time(t: number): void; hold(t: number): void; errors(): string[] }
} {
  class CSSTransition {}
  const listeners: Record<string, (() => void)[]> = {}
  const window: Record<string, unknown> = {
    performance: { now: () => 987654 },
    setTimeout: () => 7,
    clearTimeout: () => undefined,
    requestAnimationFrame: () => 0,
    CSSTransition,
    addEventListener: (type: string, fn: () => void) => (listeners[type] ??= []).push(fn),
    document: {
      addEventListener: (type: string, fn: () => void) => (listeners[type] ??= []).push(fn),
      getAnimations: () => animations
    },
    made: { CSSTransition },
    log: [] as unknown[]
  }
  window.window = window
  const context = createContext(window)
  runInContext(SCENE_CLOCK, context)
  return {
    window,
    run: (code) => runInContext(code, context),
    clock: window.__titanClock as never
  }
}

describe('the fixed clock', () => {
  it('says the scene’s time everywhere a page can read time', () => {
    const page = fakePage()
    expect(page.run('performance.now()')).toBe(0)
    const epoch = Date.UTC(2026, 0, 1)
    expect(page.run('Date.now()')).toBe(epoch)
    page.clock.time(1.5)
    expect(page.run('performance.now()')).toBe(1500)
    expect(page.run('Date.now()')).toBe(epoch + 1500)
    expect(page.run('new Date().getTime()')).toBe(epoch + 1500)
    expect(page.run('new Date(2020, 0, 1).getFullYear()')).toBe(2020)
    expect(page.run('new Date() instanceof Date')).toBe(true)
  })

  it('gives the same random numbers every time a moment is drawn', () => {
    const page = fakePage()
    const draw = (t: number): number[] => {
      page.clock.time(t)
      return page.run('[Math.random(), Math.random(), Math.random()]')
    }
    const first = draw(2)
    const other = draw(2.5)
    expect(draw(2)).toEqual(first)
    expect(other).not.toEqual(first)
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true)
  })

  it('runs frame callbacks once for each frame drawn, with the scene’s time', () => {
    const page = fakePage()
    page.run(`
      const loop = (ts) => { log.push(ts); requestAnimationFrame(loop) }
      requestAnimationFrame(loop)
      const gone = requestAnimationFrame(() => log.push('cancelled'))
      cancelAnimationFrame(gone)
    `)
    expect(page.window.log).toEqual([])
    page.clock.time(0)
    page.clock.time(0.5)
    page.clock.time(0.2)
    expect(page.window.log).toEqual([0, 500, 200])
  })

  it('fires timers when the scene’s time reaches them, in order, and never runs text', () => {
    const page = fakePage()
    page.run(`
      setTimeout(() => log.push('late ' + performance.now()), 900)
      setTimeout((a, b) => log.push(a + b + ' ' + performance.now()), 300, 'ear', 'ly')
      const off = setTimeout(() => log.push('cleared'), 100)
      clearTimeout(off)
      window.tick = setInterval(() => log.push('tick ' + performance.now()), 400)
      window.asText = setTimeout("log.push('text')", 50)
    `)
    expect(page.window.asText).toBe(0)
    page.clock.time(0.2)
    expect(page.window.log).toEqual([])
    page.clock.time(1)
    expect(page.window.log).toEqual(['early 300', 'tick 400', 'tick 800', 'late 900'])
    page.run('clearInterval(tick)')
    page.clock.time(5)
    expect((page.window.log as unknown[]).length).toBe(4)
  })

  it('keeps going when a page’s callback throws, and says what it threw', () => {
    const page = fakePage()
    page.run(`
      requestAnimationFrame(() => { throw new Error('no such element') })
      requestAnimationFrame(() => log.push('still drawn'))
    `)
    page.clock.time(0.1)
    expect(page.window.log).toEqual(['still drawn'])
    expect(page.clock.errors()).toEqual(['no such element'])
    expect(page.clock.errors()).toEqual([])
  })

  it('holds running animations at the scene’s time, finishes transitions, leaves paused ones', () => {
    const animation = (playState: string): FakeAnimation => ({
      playState,
      currentTime: 0,
      pause() {
        this.playState = 'paused'
      },
      finish() {
        this.finished = true
      }
    })
    const running = animation('running')
    const done = animation('finished')
    const theirs = animation('paused')
    const list = [running, done, theirs]
    const page = fakePage(list)
    const transition = Object.assign(
      Object.create(
        (page.window.made as { CSSTransition: { prototype: object } }).CSSTransition.prototype
      ),
      animation('running')
    ) as FakeAnimation
    list.push(transition)
    page.clock.hold(1.25)
    expect(running).toMatchObject({ playState: 'paused', currentTime: 1250 })
    expect(done).toMatchObject({ playState: 'paused', currentTime: 1250 })
    expect(theirs.currentTime).toBe(0)
    expect(transition.finished).toBe(true)
    // An animation the browser has let go of is still moved with the rest.
    list.length = 0
    page.clock.hold(0.5)
    expect(running.currentTime).toBe(500)
  })
})

const FRAME = { width: 1920, height: 1080 }
let nextId = 1
function box(
  text: string,
  at: [number, number, number, number],
  more: Partial<TextBox> = {}
): TextBox {
  return {
    id: nextId++,
    text,
    words: text.split(' ').length,
    rects: [at],
    box: at,
    size: 64,
    bold: false,
    colour: [255, 255, 255, 1],
    opacity: 1,
    clipped: false,
    inside: [],
    decor: false,
    tag: 'h1',
    ...more
  }
}
const held = (t: number, boxes: TextBox[]): Sample => ({ t, held: true, boxes })

describe('the check’s reading of what hides text and of small screen captures', () => {
  const capture = (scale: number, more: Partial<PictureBox> = {}): PictureBox => ({
    id: 900,
    name: 'The video editor',
    box: [400, 200, 1920 * scale, 1200 * scale],
    natural: [1920, 1200],
    scale,
    flat: 0.92,
    opacity: 1,
    decor: false,
    ...more
  })
  const shown = (t: number, pictures: PictureBox[], isHeld = true): Sample => ({
    t,
    held: isHeld,
    boxes: [],
    pictures
  })

  it('finds text a picture is drawn on top of, and names the picture', () => {
    const label = box('Video editor', [120, 500, 420, 40], { covered: 0.5, under: 'img.shot' })
    const clear = box('Start today', [1400, 500, 300, 60], { covered: 0 })
    const grazed = box('Marketing', [120, 700, 300, 40], { covered: 0.17, under: 'img.shot' })
    const found = layoutFindings([held(1.5, [label, clear, grazed]), held(2.5, [label])], FRAME)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'text_covered', level: 'error', at: [1.5, 2.5] })
    expect(found[0].message).toMatch(/“Video editor” \(h1\) is partly hidden behind img\.shot/)
    const gone = box('Hidden', [120, 500, 420, 40], { covered: 1 })
    expect(layoutFindings([held(1.5, [gone])], FRAME)[0].message).toMatch(
      /is hidden behind something/
    )
    // Still arriving, or decoration: not judged.
    expect(layoutFindings([{ t: 0.1, held: false, boxes: [label] }], FRAME)).toEqual([])
    expect(layoutFindings([held(1.5, [{ ...label, decor: true }])], FRAME)).toEqual([])
  })

  it('finds a screen capture drawn too small to read, with the size its letters come to', () => {
    const found = pictureFindings([shown(1.5, [capture(0.58)]), shown(2.5, [capture(0.58)])], FRAME)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'picture_too_small', level: 'error', at: [1.5, 2.5] })
    expect(found[0].message).toMatch(
      /“The video editor” \(1920 × 1200\) is drawn at 58% of its size/
    )
    expect(found[0].message).toMatch(/about 8 px high/)
    expect(found[0].fix).toMatch(/70% of its size or more/)
  })

  it('leaves alone a capture shown big enough, one that zooms in, a photo, a small picture and a backdrop', () => {
    expect(pictureFindings([shown(1.5, [capture(0.7)])], FRAME)).toEqual([])
    // Judged at its biggest among the held moments.
    expect(
      pictureFindings([shown(1.5, [capture(0.5)]), shown(2.5, [capture(0.95)])], FRAME)
    ).toEqual([])
    expect(pictureFindings([shown(1.5, [capture(0.3, { flat: 0.35 })])], FRAME)).toEqual([])
    expect(pictureFindings([shown(1.5, [capture(0.3, { flat: -1 })])], FRAME)).toEqual([])
    expect(pictureFindings([shown(1.5, [capture(0.3, { natural: [512, 512] })])], FRAME)).toEqual(
      []
    )
    expect(pictureFindings([shown(1.5, [capture(0.3, { decor: true })])], FRAME)).toEqual([])
    expect(pictureFindings([shown(1.5, [capture(0.3, { opacity: 0.1 })])], FRAME)).toEqual([])
    expect(
      pictureFindings([shown(1.5, [capture(0.3, { box: [4000, 0, 500, 300] })])], FRAME)
    ).toEqual([])
    // The start and end of a scene are not judged, and a caller with no pictures is fine.
    expect(pictureFindings([shown(0.1, [capture(0.3)], false)], FRAME)).toEqual([])
    expect(pictureFindings([held(1.5, [])], FRAME)).toEqual([])
  })
})

describe('the check’s reading of the layout', () => {
  it('finds nothing in a scene that is laid out well', () => {
    const samples = [
      held(1.5, [
        box('Meet your AI team', [200, 300, 900, 90]),
        box('Twelve agents', [200, 420, 500, 60])
      ])
    ]
    expect(layoutFindings(samples, FRAME)).toEqual([])
  })

  it('finds text off the frame, but not text still on its way in, nor decoration', () => {
    const off = box('A heading that is far too long for the frame', [1200, 300, 900, 90])
    const arriving = box('Not here yet', [2000, 300, 400, 90])
    const decor = box('TITAN', [-200, 100, 2400, 600], { decor: true })
    const found = layoutFindings([held(1.5, [off, arriving, decor]), held(2.5, [off])], FRAME)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'text_off_frame', level: 'error', at: [1.5, 2.5] })
    expect(found[0].message).toMatch(/runs off the right of the frame/)
    // The start and end of a scene are when things arrive and leave: not judged.
    expect(layoutFindings([{ t: 0.1, held: false, boxes: [off] }], FRAME)).toEqual([])
  })

  it('finds text cut off by its box, and text too small for a phone', () => {
    const found = layoutFindings(
      [
        held(1.5, [
          box('Cut in half', [200, 300, 400, 60], { clipped: true }),
          box('The small print', [200, 900, 300, 20], { size: 18 })
        ])
      ],
      FRAME
    )
    expect(found.map((f) => [f.code, f.level])).toEqual([
      ['text_cut_off', 'error'],
      ['small_text', 'warning']
    ])
    expect(found[1].message).toMatch(/18 px; under 28 px/)
    // The same size is fine where the frame is that much smaller.
    expect(
      layoutFindings([held(1, [box('The small print', [10, 10, 100, 12], { size: 18 })])], {
        width: 640,
        height: 360
      })
    ).toEqual([])
  })

  it('finds text on top of other text, line by line', () => {
    const a = box('First line of words', [200, 300, 600, 80])
    const b = box('Second line of words', [260, 340, 600, 80])
    const faded = box('Leaving', [200, 300, 600, 80], { opacity: 0.1 })
    const found = layoutFindings([held(2, [a, b, faded])], FRAME)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'text_overlap', level: 'error' })

    // A word inside its own paragraph is not on top of it.
    const paragraph = box('A paragraph with', [200, 300, 800, 200])
    const word = box('bold', [400, 360, 90, 60], { inside: [paragraph.id] })
    expect(layoutFindings([held(2, [paragraph, word])], FRAME)).toEqual([])

    // Two runs that wrap share a box around them, but none of their lines touch.
    const wraps: TextBox = {
      ...box('ends one line and starts the next', [200, 300, 800, 120]),
      rects: [
        [700, 300, 300, 60],
        [200, 360, 200, 60]
      ]
    }
    const beside = box('sits after it', [420, 360, 300, 60])
    expect(layoutFindings([held(2, [wraps, beside])], FRAME)).toEqual([])
  })

  it('finds text shown too briefly to read', () => {
    const quick = box('Seven words that pass by far too fast', [200, 300, 900, 80])
    const kept = box('Stays put', [200, 500, 300, 80])
    const one = box('Wow', [200, 700, 200, 80])
    const track: Sample[] = []
    for (let t = 0; t < 5; t += 0.25)
      track.push(held(t, [kept, ...(t >= 1 && t < 2 ? [quick, one] : [])]))
    const found = readingFindings(track, 0.25, FRAME)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'too_brief', level: 'warning', at: [1] })
    expect(found[0].message).toMatch(/about 1\.0 s; 8 words need about 2\.9 s/)
    // Text that is faded out or outside the frame isn't being read.
    const hidden = { ...quick, opacity: 0.2 }
    expect(readingFindings([held(0, [hidden]), held(0.25, [hidden])], 0.25, FRAME)).toEqual([])
  })
})

describe('the check’s reading of the pictures', () => {
  it('measures contrast the way WCAG does', () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
    expect(contrast([255, 255, 255], [255, 255, 255])).toBe(1)
    expect(contrast([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 2)
  })

  it('finds text that can’t be read against what is behind it', () => {
    const grey = box('Hard to read', [200, 300, 500, 40], { size: 36, colour: [130, 130, 130, 1] })
    const large = box('Large and fine', [200, 400, 900, 120], {
      size: 120,
      colour: [130, 130, 130, 1]
    })
    const fading = box('Still fading in', [200, 600, 500, 40], {
      size: 36,
      colour: [130, 130, 130, 1],
      opacity: 0.5
    })
    const gradient = box('A gradient fill', [200, 700, 500, 40], { size: 36, colour: [0, 0, 0, 0] })
    const samples = [held(1.5, [grey, large, fading, gradient])]
    const white: [number, number, number] = [255, 255, 255]
    const found = contrastFindings(
      samples,
      [grey, large, fading, gradient].map((b) => ({ sample: 0, id: b.id, rgb: white })),
      FRAME
    )
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ code: 'low_contrast', level: 'error', at: [1.5] })
    expect(found[0].message).toMatch(/“Hard to read” has a contrast of 3\.8.*needs 4\.5/)
  })

  it('finds text that lies partly on a part of a picture that is nearly its own colour', () => {
    const white = box('Explore Titan117', [100, 400, 900, 90], {
      size: 80,
      colour: [255, 255, 255, 1]
    })
    const dark: [number, number, number] = [40, 46, 60]
    const pale: [number, number, number] = [226, 230, 236]
    // Most of what is behind it is dark, so the middle colour passes; a sixth of it is pale.
    const busy = contrastFindings(
      [held(1.5, [white])],
      [{ sample: 0, id: white.id, rgb: dark, light: pale, dark }],
      FRAME
    )
    expect(busy).toHaveLength(1)
    expect(busy[0]).toMatchObject({ code: 'low_contrast', level: 'error' })
    expect(busy[0].message).toMatch(/Part of “Explore Titan117” lies on a part of the picture/)
    expect(busy[0].fix).toContain('cta-close')
    // On a plain dark ground, or a ground that only shades a little, nothing is found.
    const shaded: [number, number, number] = [70, 78, 96]
    expect(
      contrastFindings(
        [held(1.5, [white])],
        [{ sample: 0, id: white.id, rgb: dark, light: shaded, dark }],
        FRAME
      )
    ).toEqual([])
  })

  it('draws a scene near its start, three times in its middle, and near its end', () => {
    const moments = checkMoments(5)
    expect(moments.map((m) => m.held)).toEqual([false, true, true, true, false])
    expect(moments.map((m) => +m.t.toFixed(3))).toEqual([0.1, 1.5, 2.5, 3.767, 4.9])
    // Whole frames, and never past the last one.
    for (const m of checkMoments(2)) {
      expect(Math.abs(m.t * 30 - Math.round(m.t * 30))).toBeLessThan(1e-9)
      expect(m.t).toBeLessThan(2)
    }
  })

  it('says it in words an agent can act on', () => {
    expect(describeCheck({ ok: true, findings: [], moments: [0.1, 2.5], sheet: null })).toMatch(
      /passed the check: nothing was found at 0\.1 s, 2\.5 s/
    )
    const text = describeCheck(
      {
        ok: false,
        moments: [0.1],
        sheet: null,
        findings: [
          {
            code: 'text_overlap',
            level: 'error',
            message: 'A and B overlap.',
            fix: 'Move one.',
            at: [1.5]
          },
          {
            code: 'small_text',
            level: 'warning',
            message: 'Small.',
            fix: 'Make it larger.',
            at: []
          }
        ]
      },
      'Scene 3 (portrait)'
    )
    expect(text).toContain('Scene 3 (portrait) did not pass: 1 thing(s) to fix, 1 advice.')
    expect(text).toContain('- [fix] text_overlap at 1.5 s: A and B overlap. Move one.')
    expect(text).toContain('- [advice] small_text: Small. Make it larger.')
  })
})

describe('the scene check in the engine', () => {
  function bench(): {
    marketing: ReturnType<typeof createMarketing>
    launches: () => number
    read: string[]
  } {
    let launches = 0
    const read: string[] = []
    const marketing = createMarketing({
      db: openDb(':memory:'),
      launch: async () => {
        launches++
        throw new Error('No browser in tests.')
      }
    })
    return { marketing, launches: () => launches, read }
  }
  const load =
    (read: string[]) =>
    async (path: string): Promise<Buffer> => {
      read.push(path)
      return Buffer.from('picture')
    }

  it('sends back a scene that isn’t one before anything is read or started', async () => {
    const b = bench()
    await expect(b.marketing.checkScene({ html: '' }, load(b.read))).rejects.toThrow(
      /needs its "html"/
    )
    await expect(
      b.marketing.checkScene({ html: '<img src="https://example.com/a.png">' }, load(b.read))
    ).rejects.toThrow(/can load nothing/)
    await expect(
      b.marketing.checkScene({ html: PAGE, format: 'cinema' }, load(b.read))
    ).rejects.toThrow(/format is one of/)
    expect(b.read).toEqual([])
    expect(b.launches()).toBe(0)
  })

  it('reads the scene’s pictures through the caller, then starts the browser', async () => {
    const b = bench()
    await expect(
      b.marketing.checkScene({ html: PAGE, images: ['shots/home.png'] }, load(b.read))
    ).rejects.toThrow(/No browser in tests/)
    expect(b.read).toEqual(['shots/home.png'])
    expect(b.launches()).toBe(1)
    // A picture the caller may not read stops the check before the browser.
    const refused = bench()
    await expect(
      refused.marketing.checkScene({ html: PAGE, images: ['../secret.png'] }, async () => {
        throw new Error('outside the allowed folders')
      })
    ).rejects.toThrow(/outside the allowed folders/)
    expect(refused.launches()).toBe(0)
  })
})
