// Designed scenes, live (decisions §111): a scene written as a page is drawn
// in the laptop's real Edge or Chrome on the fixed clock, checked, and put in
// a video beside the fixed layouts. Run with `pnpm eval:video-scenes`. No
// model and no network are used; what is made is kept in results/video.
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import { VIDEO_PARTS, fillPartScene } from '../../src/engine/lib/marketing/video-parts'
import { describeReview, reviewVideo } from '../../src/engine/lib/marketing/video-review'
import type { VideoAssets } from '../../src/engine/lib/marketing/video'

import { BAKERY_SITE, TITAN_SITE } from '../bench/video/runs'
import { openDb } from '../../src/engine/lib/db'
import { capturePart, launchLocalBrowser, walkPage } from '../../src/engine/lib/marketing/brand'
import { createServer } from 'http'
import type { AddressInfo } from 'net'
import type { TaskNet } from '../../src/engine/lib/web'
import { wordTimes } from '../../src/engine/lib/marketing/captions'
import { createSpeechEngine, readWav } from '../../src/engine/lib/speech'
import { CAPTION_STYLE_LIST, buildJob, videoPainter } from '../../src/shared/video'
import { MUSIC_BED_IDS, makeBed, makeSound, mixMusic, mixSounds } from '../../src/shared/music'
import { tmpdir } from 'os'
import { createScenePreview, previewKey } from '../../src/engine/lib/marketing/scene-fix'
import { createMarketing } from '../../src/engine/lib/marketing/service'
import { checkScenePage, type SceneCheck } from '../../src/engine/lib/marketing/scene-check'
import { openStage } from '../../src/engine/lib/marketing/scene-host'
import {
  checkVideo,
  renderVideo,
  sceneLook,
  timeline,
  type VideoFormat
} from '../../src/engine/lib/marketing/video'
import { VIDEO_FORMATS, type VideoLook } from '../../src/shared/video'

const OUT = join(__dirname, 'results', 'video')
const LOOK: VideoLook = {
  primary: '#2f7cf6',
  accent: '#2fb4f0',
  font: 'Segoe UI',
  name: 'Titan117',
  logo: ''
}

/** Moves with CSS animations only. The green block is there to find in the made video. */
const GOOD = `<style>
  main{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 9vw;background:var(--dark)}
  h1{font-size:11vmin;margin:0;line-height:1.05;animation:rise .5s cubic-bezier(.16,1,.3,1) both}
  p{font-size:4.4vmin;margin:3vmin 0 0;color:rgba(255,255,255,.86);animation:rise .5s .25s cubic-bezier(.16,1,.3,1) both}
  .mark{position:absolute;right:0;top:0;width:12vw;height:12vh;background:#00c853}
  .bar{position:absolute;left:0;bottom:24vh;height:1.4vmin;background:var(--primary);animation:grow 3s linear both}
  @keyframes rise{from{opacity:0;transform:translateY(6vmin)}to{opacity:1;transform:none}}
  @keyframes grow{from{width:0}to{width:100vw}}
</style>
<main><h1>Meet your AI team</h1><p>Twelve agents that work on your laptop</p><div class="mark"></div><div class="bar"></div></main>`

/** Draws everything from t in script, with random dots: the same t must still give the same picture. */
const FROM_T = `<canvas id="c" style="position:absolute;inset:0"></canvas>
<h1 style="position:absolute;left:8vw;top:36vh;font-size:10vmin;margin:0">Drawn from t</h1>
<script>
  const c = document.getElementById('c'); c.width = scene.width; c.height = scene.height
  const x = c.getContext('2d')
  scene.frame = (t) => {
    x.fillStyle = '#101828'; x.fillRect(0, 0, c.width, c.height)
    x.fillStyle = 'rgba(47,124,246,.35)'
    for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(Math.random() * c.width, Math.random() * c.height, 6 + Math.random() * 18, 0, 7); x.fill() }
    x.fillStyle = '#2fb4f0'; x.fillRect(0, c.height * 0.8, c.width * t / scene.seconds, 24)
  }
</script>`

const BAD: Record<string, { html: string; finds: string[] }> = {
  'text on text and off the frame': {
    html: `<main style="position:absolute;inset:0;background:var(--dark)">
      <h1 style="position:absolute;left:8vw;top:30vh;font-size:9vmin;margin:0">Plans for every team</h1>
      <h2 style="position:absolute;left:10vw;top:32vh;font-size:9vmin;margin:0">Start for free today</h2>
      <p style="position:absolute;left:70vw;top:70vh;font-size:8vmin;margin:0;white-space:nowrap">This line is far too long to fit</p>
    </main>`,
    finds: ['text_overlap', 'text_off_frame']
  },
  'text that can’t be read': {
    html: `<main style="position:absolute;inset:0;background:#0e1423;display:grid;place-items:center">
      <p style="font-size:5vmin;color:#2c3a55;animation:in 4s linear both">Dark grey words on a dark page</p></main>
      <style>@keyframes in{from{transform:translateX(-2vw)}to{transform:translateX(2vw)}}</style>`,
    finds: ['low_contrast']
  },
  'a scene that keeps count between frames': {
    html: `<main style="position:absolute;inset:0;background:#0e1423"><h1 id="h" style="position:absolute;top:40vh;left:0;font-size:9vmin;margin:0">Moving on</h1></main>
      <script>let n = 0; scene.frame = () => { n++; document.getElementById('h').style.left = (n * 6) + 'vw' }</script>`,
    finds: ['not_repeatable']
  },
  'a script that throws': {
    html: `<h1 style="font-size:10vmin;margin:30vh 8vw">Halfway there</h1>
      <script>scene.frame = (t) => { if (t > 2) missingThing.draw(t) }</script>`,
    finds: ['script_error']
  },
  'an empty frame': {
    html: '<main style="position:absolute;inset:0;background:#123456"></main>',
    finds: ['empty_frame']
  },
  'loading from the network': {
    html: `<h1 style="font-size:10vmin;margin:30vh 8vw;animation:a 4s both">Phoning home</h1><style>@keyframes a{to{margin-left:12vw}}</style>
      <script>
        const site = 'https:' + '//example.com/'
        new Image().src = site + 'pixel.png'
        fetch(site).catch(() => undefined)
      </script>`,
    finds: ['loads']
  }
}

async function check(
  html: string,
  format: VideoFormat = 'landscape',
  seconds = 5,
  images: string[] = []
): Promise<SceneCheck> {
  const size = VIDEO_FORMATS[format]
  return checkScenePage(
    { html, seconds, images },
    { width: size.width, height: size.height, look: sceneLook(LOOK, '') }
  )
}

describe('designed scenes, live', () => {
  mkdirSync(OUT, { recursive: true })

  for (const format of ['landscape', 'portrait', 'square'] as VideoFormat[])
    it(`passes a well-made scene in ${format}, with the frames to look at`, async () => {
      const started = Date.now()
      const result = await check(GOOD, format)
      console.log(`check ${format}: ${Date.now() - started} ms`, result.findings)
      expect(result.findings.filter((f) => f.level === 'error')).toEqual([])
      expect(result.ok).toBe(true)
      expect(result.sheet!.jpeg.length).toBeGreaterThan(5000)
      writeFileSync(join(OUT, `scene-sheet-${format}.jpg`), result.sheet!.jpeg)
    })

  it('passes a scene drawn from t in script, random dots and all', async () => {
    const result = await check(FROM_T)
    expect(result.findings.filter((f) => f.level === 'error')).toEqual([])
    writeFileSync(join(OUT, 'scene-sheet-from-t.jpg'), result.sheet!.jpeg)
  })

  describe('pictures of the app in a scene', () => {
    // A real capture of the desktop app, 1920 wide, as an agent is handed one.
    const capture = `data:image/png;base64,${readFileSync(
      join(__dirname, '..', 'bench', 'video', 'demo-2026-12-26', '17-editor.png')
    ).toString('base64')}`
    const run = (html: string, format: VideoFormat = 'landscape'): Promise<SceneCheck> => {
      const size = VIDEO_FORMATS[format]
      return checkScenePage(
        { html, seconds: 4, images: [capture] },
        { width: size.width, height: size.height, look: sceneLook(LOOK, '') }
      )
    }
    const codes = (result: SceneCheck): string[] => result.findings.map((f) => f.code)
    const move = '<style>@keyframes in{from{transform:translateY(3vh)}to{transform:none}}</style>'

    it('finds a label half behind the picture and a capture too small to read', async () => {
      // The scene a model made on 26 Dec: a small window with its label running under it.
      const result = await run(`${move}
        <div style="position:absolute;left:4vw;top:46vh;font:800 5vmin var(--font);letter-spacing:.1em;animation:in .5s both">VIDEO EDITOR</div>
        <img alt="The video editor" src="{{image:0}}" style="position:absolute;left:21vw;top:14vh;width:58vw;box-shadow:0 2vh 6vh #0008">`)
      console.log(result.findings.map((f) => `${f.code}: ${f.message}`))
      expect(result.ok).toBe(false)
      expect(codes(result)).toContain('text_covered')
      expect(codes(result)).toContain('picture_too_small')
      const covered = result.findings.find((f) => f.code === 'text_covered')!
      expect(covered.message).toMatch(/VIDEO EDITOR/)
      expect(covered.message).toMatch(/behind img/)
      writeFileSync(join(OUT, 'scene-sheet-app-small.jpg'), result.sheet!.jpeg)
    })

    for (const format of ['landscape', 'portrait', 'square'] as VideoFormat[])
      it(`passes a capture cropped to one part at its own size, in ${format}`, async () => {
        const result = await run(
          `${move}
          <div style="position:absolute;inset:16vh 6vw 8vh;overflow:hidden;border-radius:2vmin;animation:in .5s both">
            <img alt="The video editor" src="{{image:0}}" style="position:absolute;left:0;top:0;width:1920px;max-width:none">
          </div>
          <div style="position:absolute;left:6vw;top:5vh;font:800 5vmin var(--font)">Fix one scene</div>`,
          format
        )
        console.log(
          format,
          result.findings.map((f) => `${f.code}: ${f.message}`)
        )
        expect(codes(result)).not.toContain('picture_too_small')
        expect(codes(result)).not.toContain('text_covered')
      })

    it('passes a capture that starts whole and zooms in to one part', async () => {
      const result = await run(`
        <style>@keyframes zoom{from{transform:scale(.5)}to{transform:scale(1)}}</style>
        <div style="position:absolute;inset:0;overflow:hidden">
          <img alt="The video editor" src="{{image:0}}" style="position:absolute;left:0;top:0;width:1920px;max-width:none;transform-origin:30% 40%;animation:zoom 1s both cubic-bezier(.2,.8,.2,1)">
        </div>`)
      console.log(result.findings.map((f) => `${f.code}: ${f.message}`))
      expect(codes(result)).not.toContain('picture_too_small')
    })

    it('does not call a see-through layer or a backdrop a cover', async () => {
      const result = await run(`${move}
        <img data-decor alt="" src="{{image:0}}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.25">
        <h1 style="position:absolute;left:8vw;top:36vh;font:800 9vmin var(--font);margin:0;animation:in .5s both">Your AI team</h1>
        <div style="position:absolute;inset:0;background:linear-gradient(transparent,rgba(0,0,0,.35));pointer-events:none"></div>`)
      console.log(result.findings.map((f) => `${f.code}: ${f.message}`))
      expect(codes(result)).not.toContain('text_covered')
      expect(codes(result)).not.toContain('picture_too_small')
    })
  })

  for (const [name, { html, finds }] of Object.entries(BAD))
    it(`finds ${name}`, async () => {
      const result = await check(html)
      console.log(
        name,
        result.findings.map((f) => `${f.code}: ${f.message}`)
      )
      expect(result.ok).toBe(false)
      for (const code of finds) expect(result.findings.map((f) => f.code)).toContain(code)
    })

  it('boxes a scene in: nothing loads, nothing is stored, nothing opens', async () => {
    const html = `<pre id="out" style="font-size:3vmin;margin:4vmin"></pre><script>
      const say = (line) => { document.getElementById('out').textContent += line + '\\n' }
      const site = 'https:' + '//example.com/'
      fetch(site).then(() => say('fetch: LOADED'), () => say('fetch: refused'))
      try { localStorage.setItem('a', 'b'); say('storage: STORED') } catch { say('storage: refused') }
      try { document.cookie = 'a=b'; say('cookie: ' + (document.cookie ? 'STORED' : 'refused')) } catch { say('cookie: refused') }
      try { say('window: ' + (window.open(site) ? 'OPENED' : 'refused')) } catch { say('window: refused') }
      try { const s = new WebSocket('wss:' + '//example.com/'); s.onopen = () => say('socket: OPENED'); s.onerror = s.onclose = () => say('socket: refused') } catch { say('socket: refused') }
      try { new Function('return 1')(); say('eval: RAN') } catch { say('eval: refused') }
      try { say('parent: ' + (window.top === window ? 'alone' : 'FRAMED')) } catch { say('parent: refused') }
      say('time: ' + performance.now() + ' ' + new Date().toISOString())
    </script>`
    const browser = await launchLocalBrowser()
    try {
      const stage = await openStage(browser, new Map([[0, { html, seconds: 4, images: [] }]]), {
        width: 1280,
        height: 720,
        fps: 30,
        look: sceneLook(LOOK, '')
      })
      await stage.text(0, 0)
      await new Promise((resolve) => setTimeout(resolve, 1500))
      const text = (await stage.text(0, 1.25)).map((b) => b.text).join(' ')
      const said = await (await browser.contexts()[0].pages()[0].locator('#out').textContent())!
      console.log(said, stage.problems(0))
      expect(said).not.toMatch(/LOADED|STORED|OPENED|RAN|FRAMED/)
      for (const what of ['fetch', 'storage', 'cookie', 'window', 'socket', 'eval'])
        expect(said).toContain(`${what}: refused`)
      // The page read the scene's clock, not the laptop's.
      expect(said).toContain('time: 0 2026-01-01T00:00:00.000Z')
      expect(text.length).toBeGreaterThan(0)
      expect(stage.problems(0).join(' ')).toMatch(/It tried to load/)
      await stage.close()
    } finally {
      await browser.close()
    }
  })

  it('runs a scene’s own timeline from the clock, by either name (decisions §112.5)', async () => {
    const html = `<style>
      body{display:grid;place-items:center;background:var(--dark)}
      h1{font:900 12vmin var(--font);color:#fff;margin:0}
      .bar{position:absolute;left:10vw;bottom:30vh;height:4vmin;width:80vw;background:var(--primary);transform-origin:left}
    </style>
    <h1 id="title">Local is free</h1><div class="bar" id="bar"></div>
    <script>
      const tl = scene.timeline()
      tl.from('#title', { y: 120, opacity: 0, duration: 0.5, ease: 'power4.out' }, 0.2)
      gsap.fromTo('#bar', { scaleX: 0 }, { scaleX: 1, duration: 1, ease: 'expo.out', delay: 1 })
    </script>`
    const browser = await launchLocalBrowser()
    try {
      const stage = await openStage(browser, new Map([[0, { html, seconds: 3, images: [] }]]), {
        width: 1280,
        height: 720,
        fps: 30,
        look: sceneLook(LOOK, '')
      })
      const start = await stage.shot(0, 0)
      const arriving = await stage.shot(0, 0.4)
      const landed = await stage.shot(0, 0.9)
      const bar = await stage.shot(0, 2.5)
      const again = await stage.shot(0, 0.4)
      // The title is hidden at the start, on its way at 0.4 s, still at 0.9 s; the bar grows later.
      expect(arriving).not.toBe(start)
      expect(landed).not.toBe(arriving)
      expect(bar).not.toBe(landed)
      expect(again).toBe(arriving)
      await stage.close()
    } finally {
      await browser.close()
    }
    const result = await check(html, 'landscape')
    console.log('timeline scene:', result.findings)
    expect(result.findings.filter((f) => f.level === 'error')).toEqual([])
  })

  // Every ready part, filled with its own example, passes the check in every shape (decisions §112.4).
  for (const part of VIDEO_PARTS)
    it(`ready part "${part.id}" passes the check in all three shapes`, async () => {
      const fill = Object.fromEntries(part.slots.map((slot) => [slot.name, slot.example]))
      // A part that shows the product is drawn with real screenshots of the app, so the
      // check's two findings about pictures are met for real (decisions §113.7).
      const scene = fillPartScene(part.id, fill)
      const shots = ['17-editor.png', '15-marketing.png', '13-done.png', '16-promo-videos.png']
      const images = scene.images.map((_, i) => {
        const file = join(
          __dirname,
          '..',
          'bench',
          'video',
          'demo-2026-12-26',
          shots[i % shots.length]
        )
        return `data:image/png;base64,${readFileSync(file).toString('base64')}`
      })
      const html = scene.html
      for (const format of ['landscape', 'portrait', 'square'] as VideoFormat[]) {
        const result = await check(html, format, part.seconds, images)
        const errors = result.findings.filter((f) => f.level === 'error')
        if (errors.length || result.findings.length)
          console.log(`part ${part.id} ${format}:`, result.findings)
        if (result.sheet)
          writeFileSync(join(OUT, `part-${part.id}-${format}.jpg`), result.sheet.jpeg)
        expect(errors).toEqual([])
      }
    })

  // The pairs of type and the text colours (decisions §115): the parts that are mostly words still
  // pass with the widest headings in the narrowest shape, and with serif headings in the widest.
  it('ready parts of words pass the check in other pairs of type and text colours', async () => {
    const wordy = VIDEO_PARTS.filter(
      (part) => !part.slots.some((slot) => slot.picture) && part.group !== 'product'
    )
    const failed: string[] = []
    for (const [type, ink, format] of [
      ['technical', 'brand', 'portrait'],
      ['editorial', 'warm', 'landscape'],
      ['condensed', 'cool', 'square']
    ] as const) {
      const size = VIDEO_FORMATS[format]
      for (const part of wordy) {
        const fill = Object.fromEntries(part.slots.map((slot) => [slot.name, slot.example]))
        const result = await checkScenePage(
          { html: fillPartScene(part.id, fill).html, seconds: part.seconds, images: [] },
          { width: size.width, height: size.height, look: sceneLook({ ...LOOK, type, ink }, '') }
        )
        const errors = result.findings.filter((f) => f.level === 'error')
        if (errors.length) {
          failed.push(`${part.id} ${type} ${format}: ${errors.map((e) => e.message).join(' | ')}`)
          if (result.sheet)
            writeFileSync(join(OUT, `type-${type}-${part.id}-${format}.jpg`), result.sheet.jpeg)
        }
        if (part.id === 'headline-slam' && result.sheet)
          writeFileSync(join(OUT, `type-${type}-${ink}.jpg`), result.sheet.jpeg)
      }
    }
    expect(failed).toEqual([])
  }, 900_000)

  it('draws the same moment the same, whatever was drawn before', async () => {
    const browser = await launchLocalBrowser()
    try {
      const stage = await openStage(
        browser,
        new Map([[0, { html: GOOD, seconds: 3, images: [] }]]),
        { width: 1280, height: 720, fps: 30, look: sceneLook(LOOK, '') }
      )
      const first = await stage.shot(0, 0.3)
      const later = await stage.shot(0, 2.5)
      const start = await stage.shot(0, 0)
      const again = await stage.shot(0, 0.3)
      expect(again).toBe(first)
      expect(later).not.toBe(first)
      expect(start).not.toBe(first)
      await stage.close()
    } finally {
      await browser.close()
    }
  })

  it('applies hand edits on every frame, and takes them off again', async () => {
    const size = VIDEO_FORMATS.landscape
    const browser = await launchLocalBrowser()
    try {
      const scene = { html: GOOD, images: [], seconds: 4 }
      const stage = await openStage(
        browser,
        new Map([[0, scene]]),
        { ...size, fps: 30, look: sceneLook(LOOK) },
        { keep: true }
      )
      const heading = async (
        t: number
      ): Promise<{ text: string; was: string; box: number[]; size: number }> => {
        const box = (await stage.text(0, t)).find((b) => b.tag.startsWith('h1'))!
        return { text: box.text, was: box.was, box: box.box, size: box.size }
      }
      const plain = await heading(2)
      expect(plain.text).toBe('Meet your AI team')

      stage.setEdits(0, [
        {
          tag: 'h1',
          was: 'Meet your AI team',
          nth: 0,
          text: 'Meet the whole team',
          dx: 10,
          dy: -5,
          scale: 1.5
        }
      ])
      const edited = await heading(2)
      expect(edited.text).toBe('Meet the whole team')
      // Still known by the words it was written with, so the edit finds it again.
      expect(edited.was).toBe('Meet your AI team')
      expect(edited.box[0] - plain.box[0]).toBeGreaterThan(size.width * 0.05)
      expect(edited.box[1]).toBeLessThan(plain.box[1])
      expect(edited.box[3]).toBeGreaterThan(plain.box[3] * 1.3)
      // The same at another moment, and after going back in time.
      expect((await heading(3.5)).text).toBe('Meet the whole team')
      expect((await heading(1)).text).toBe('Meet the whole team')
      const shown = await stage.shot(0, 2)
      writeFileSync(join(OUT, 'hand-edit.jpg'), shown)

      stage.setEdits(0, [])
      const back = await heading(2)
      expect(back.text).toBe('Meet your AI team')
      expect(back.box).toEqual(plain.box)

      // A smaller picture for the editor: the same frame, a quarter of the pixels.
      const small = await stage.shot(0, 2, 0.5)
      expect(small.length).toBeLessThan(shown.length)
      expect(await stage.problems()).toHaveLength(0)
      await stage.close()
    } finally {
      await browser.close()
    }
  })

  it('gives the editor frames from one warm browser, and keeps an old and a new scene open', async () => {
    let launches = 0
    const preview = createScenePreview({
      launch: () => {
        launches++
        return launchLocalBrowser()
      },
      idleMs: 60_000
    })
    try {
      let opened = 0
      const ask = (html: string, t: number, text = false): ReturnType<typeof preview.frame> =>
        preview.frame({
          key: previewKey([html, 'landscape']),
          scene: async () => {
            opened++
            return { html, images: [], seconds: 4 }
          },
          look: async () => sceneLook(LOOK),
          ...VIDEO_FORMATS.landscape,
          t,
          scale: 0.5,
          edits: [],
          text
        })
      const first = await ask(GOOD, 1, true)
      expect([...Buffer.from(first.jpeg, 'base64').subarray(0, 2)]).toEqual([0xff, 0xd8])
      expect(first.boxes!.some((b) => b.text === 'Meet your AI team')).toBe(true)
      const started = Date.now()
      for (let i = 0; i < 10; i++) await ask(GOOD, 1 + i * 0.2)
      const each = (Date.now() - started) / 10
      console.log(`editor frame: ${Math.round(each)} ms each`)
      expect(each).toBeLessThan(400)
      // Another scene beside it (the changed one), then the first again: nothing is opened twice.
      const other = GOOD.replace('Meet your AI team', 'Meet the whole team')
      const second = await ask(other, 1, true)
      expect(second.boxes!.some((b) => b.text === 'Meet the whole team')).toBe(true)
      await ask(GOOD, 2)
      await ask(other, 2)
      expect(opened).toBe(2)
      expect(launches).toBe(1)
      // The same moment asked twice gives the same picture.
      expect((await ask(GOOD, 2)).jpeg).toBe((await ask(GOOD, 2)).jpeg)
    } finally {
      await preview.close()
    }
  })

  it('takes a changed scene from an agent only when it passes, and leaves the video alone', async () => {
    const marketing = createMarketing({ db: openDb(':memory:'), onChange: () => undefined })
    const none = async (): Promise<Buffer> => {
      throw new Error('no files here')
    }
    try {
      const project = marketing.checkProject({
        title: 'Designed scenes',
        formats: ['landscape', 'portrait'],
        look: LOOK,
        scenes: [
          { kind: 'title', heading: 'Titan117', text: 'Your AI team' },
          {
            kind: 'page',
            html: GOOD,
            heading: 'The team',
            seconds: 4,
            edits: [{ tag: 'p', was: 'Twelve agents that work on your laptop', nth: 0, scale: 1.1 }]
          }
        ]
      })
      const saved = marketing.videos.save(project, 'you')
      const { fix, request } = await marketing.fixes.open(
        {
          id: saved.id,
          project,
          scene: 1,
          at: 2,
          box: [0, 0.2, 0.8, 0.4],
          words: 'Say "the whole team"',
          format: 'landscape'
        },
        none
      )
      // What is shown where the user pointed, read from the real page.
      expect(request).toContain('- h1 “Meet your AI team”')

      const [name, bad] = Object.entries(BAD)[0]
      await expect(
        marketing.fixes.propose(fix.id, { kind: 'page', html: bad.html, seconds: 4 }, '', none),
        name
      ).rejects.toThrow(/didn’t pass the check/)
      expect(marketing.fixes.list(saved.id)[0].status).toBe('working')

      const changed = GOOD.replace('Meet your AI team', 'Meet the whole team')
      const proposed = await marketing.fixes.propose(
        fix.id,
        { kind: 'page', html: changed, heading: 'The team', seconds: 4 },
        'Says the whole team now.',
        none
      )
      expect(proposed.status).toBe('proposed')
      // The user's hand edits go with the scene, whatever the agent sent.
      expect(proposed.proposal).toMatchObject({
        kind: 'page',
        html: changed,
        edits: project.scenes[1].kind === 'page' ? project.scenes[1].edits : []
      })
      const kept = marketing.videos.get(saved.id)!
      expect(kept.version).toBe(1)
      expect(kept.project.scenes[1]).toMatchObject({ html: GOOD })
    } finally {
      marketing.stop()
    }
  })

  it('draws a designed scene by each of the four looks, and checks three scenes at once', async () => {
    // Moves by the look's own variables: how long, how far apart, which curve, which corners.
    const byLook = `<style>
      main{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:3vmin;padding:0 9vw;background:var(--dark)}
      h1{font-size:11vmin;margin:0;font-weight:var(--heading-weight);animation:in var(--move) var(--ease) both}
      p{font-size:4.6vmin;margin:0;animation:in var(--move) var(--ease) both;animation-delay:calc(var(--stagger) * 4)}
      .card{width:30vw;height:12vh;border-radius:var(--radius);background:var(--primary);animation:in var(--move) var(--ease) both;animation-delay:calc(var(--stagger) * 8)}
      @keyframes in{from{opacity:0;transform:translateY(5vmin)}to{opacity:1;transform:none}}
    </style><main><h1>Meet your AI team</h1><p>Twelve agents that work on your laptop</p><div class="card" data-decor></div></main>`
    const marketing = createMarketing({ db: openDb(':memory:'), onChange: () => undefined })
    const none = async (): Promise<Buffer> => {
      throw new Error('no files here')
    }
    try {
      const started = Date.now()
      const styles = ['bold', 'calm', 'lively'] as const
      // Three at the same time, as video_check does for a whole build.
      const checks = await Promise.all(
        styles.map((style) =>
          marketing.checkScene(
            { html: byLook, seconds: 4, format: 'landscape', look: { ...LOOK, style } },
            none
          )
        )
      )
      console.log(`three checks at once: ${Date.now() - started} ms`)
      const sheets = new Set<string>()
      for (const [i, check] of checks.entries()) {
        expect(
          check.findings.filter((f) => f.level === 'error'),
          styles[i]
        ).toEqual([])
        writeFileSync(join(OUT, `look-${styles[i]}.jpg`), check.sheet!.jpeg)
        sheets.add(check.sheet!.jpeg.toString('base64'))
      }
      // Each look draws the same scene differently (weight, corners, ground, timing).
      expect(sheets.size).toBe(3)
    } finally {
      marketing.stop()
    }
  })

  it('times captions to each word of this laptop’s voice, and draws them in every style', async () => {
    if (process.platform !== 'win32') return
    const say =
      'Your AI team works on your own laptop — café included. It writes, plans and builds.'
    const speech = createSpeechEngine({
      modelsDir: join(tmpdir(), 'titan117-none'),
      scratchDir: join(tmpdir(), 'titan117-speech-test')
    })
    const { wav, marks } = await speech.synthesizeTimed(say)
    const { samples, rate } = readWav(wav)
    const { words, measured } = wordTimes(say, samples, rate, marks)
    console.log(
      `voice: ${(samples.length / rate).toFixed(1)} s, ${marks.length} notes for ${words.length} words`
    )
    // The voice itself says when each word starts, also past an accent and a dash.
    expect(measured).toBe(true)
    expect(words.map((w) => w.text).join(' ')).toBe(say)
    const cafe = words.find((w) => w.text === 'café')!
    const it2 = words.find((w) => w.text === 'It')!
    expect(cafe.from).toBeGreaterThan(words[7].from)
    // A new sentence starts after a breath.
    expect(it2.from - words[words.indexOf(it2) - 1].to).toBeGreaterThan(0.15)
    for (const [i, word] of words.entries())
      if (i) expect(word.from, word.text).toBeGreaterThanOrEqual(words[i - 1].from)

    // Drawn by the same painter as the video, at the moment "team" is being said.
    const browser = await launchLocalBrowser()
    try {
      const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
      await page.setContent('<canvas id="c"></canvas>')
      const team = words[2]
      const seen: Record<string, number> = {}
      for (const captions of CAPTION_STYLE_LIST) {
        const spec = checkVideo({
          format: 'landscape',
          voiceover: true,
          look: { ...LOOK, captions },
          scenes: [{ kind: 'title', heading: 'Titan117', text: 'Your AI team', say }]
        })
        const timed = timeline(spec, [samples.length / rate], [words])
        const job = buildJob(spec, timed, { images: new Map(), logo: '', audio: '' }, 0.5)
        const t = timed[0].voice!.at + (team.from + team.to) / 2
        // How many pixels of the caption area have the brand's colour (the pill behind the word).
        seen[captions] = await page.evaluate(
          async ({ painter, job, t }) => {
            const canvas = document.getElementById('c') as HTMLCanvasElement
            const make = new Function(`return (${painter})`)() as typeof videoPainter
            const p = await make(job, canvas)
            await p.seek(0, t)
            p.draw(0, t)
            const ctx = canvas.getContext('2d')!
            const area = ctx.getImageData(
              0,
              canvas.height * 0.7,
              canvas.width,
              canvas.height * 0.25
            ).data
            let n = 0
            for (let i = 0; i < area.length; i += 4)
              if (
                Math.abs(area[i] - 0x2f) < 12 &&
                Math.abs(area[i + 1] - 0x7c) < 12 &&
                Math.abs(area[i + 2] - 0xf6) < 12
              )
                n++
            return n
          },
          { painter: videoPainter.toString(), job, t }
        )
        writeFileSync(join(OUT, `captions-${captions}.png`), await page.locator('#c').screenshot())
      }
      console.log(`brand-coloured caption pixels: ${JSON.stringify(seen)}`)
      // Over a white screenshot a style with no box still gets a dark plate, so it can be read.
      {
        const white =
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC'
        const spec = checkVideo({
          format: 'landscape',
          voiceover: true,
          look: { ...LOOK, captions: 'pop' },
          scenes: [{ kind: 'image', image: 'app.png', heading: '', fill: true, frame: 'none', say }]
        })
        const timed = timeline(spec, [samples.length / rate], [words])
        const job = buildJob(
          spec,
          timed,
          { images: new Map([['app.png', white]]), logo: '', audio: '' },
          0.5
        )
        const t = timed[0].voice!.at + (team.from + team.to) / 2
        const dark = await page.evaluate(
          async ({ painter, job, t }) => {
            const canvas = document.getElementById('c') as HTMLCanvasElement
            const make = new Function(`return (${painter})`)() as typeof videoPainter
            const p = await make(job, canvas)
            await p.seek(0, t)
            p.draw(0, t)
            const area = canvas
              .getContext('2d')!
              .getImageData(0, canvas.height * 0.7, canvas.width, canvas.height * 0.25).data
            let n = 0
            for (let i = 0; i < area.length; i += 4)
              if (area[i] < 130 && area[i + 1] < 130 && area[i + 2] < 130) n++
            return n
          },
          { painter: videoPainter.toString(), job, t }
        )
        writeFileSync(
          join(OUT, 'captions-pop-on-picture.png'),
          await page.locator('#c').screenshot()
        )
        console.log(`dark plate pixels under a caption on a white picture: ${dark}`)
        expect(dark).toBeGreaterThan(5000)
      }
      // Only "pop" puts the word being said on the brand colour.
      expect(seen.pop).toBeGreaterThan(300)
      expect(seen.plain).toBeLessThan(seen.pop / 10)
      expect(seen.follow).toBeLessThan(seen.pop / 10)
    } finally {
      await browser.close()
    }
  })

  it('clicks through a page, keeps each state, and plays it back as a scene', async () => {
    // A small app of our own: two tabs, a menu that opens on a click, and a sign-in form.
    const html = `<!doctype html><meta charset="utf-8"><title>Desk</title>
      <style>body{margin:0;font-family:Segoe UI,sans-serif;background:#f4f6fb;color:#101828}
      nav{display:flex;gap:12px;padding:20px 40px;background:#fff;border-bottom:1px solid #d5dbe7}
      button{font:600 18px Segoe UI;padding:12px 22px;border-radius:10px;border:1px solid #c3cbdb;background:#fff}
      main{padding:50px 40px;font-size:26px} .card{background:#fff;border-radius:16px;padding:40px;min-height:420px}
      #menu{display:none;margin-top:24px;padding:24px;background:#e8f0ff;border-radius:12px}</style>
      <nav><button id="t1">Tasks</button><button id="t2">Reports</button>
      <form method="post" action="/login" style="margin-left:auto"><input type="password" name="p"><button>Sign in</button></form></nav>
      <main><div class="card"><h1 id="h">Today’s tasks</h1><p id="b">Three tasks are waiting.</p>
      <input id="q" placeholder="Search tasks" style="font:20px Segoe UI;padding:10px;margin:0 16px;width:320px"><span id="hits"></span>
      <button id="new">New report</button><div id="menu">Weekly summary · Monthly summary</div></div></main>
      <script>
        t2.onclick = () => { h.textContent = 'Reports'; b.textContent = 'Two reports were made this week.'; document.querySelector('.card').style.background = '#fff7e0' }
        t1.onclick = () => { h.textContent = 'Today’s tasks' }
        document.getElementById('new').onclick = () => { menu.style.display = 'block' }
        q.oninput = () => { hits.textContent = q.value ? '2 found for ' + q.value : '' }
      </script>`
    let posted = 0
    const server = createServer((req, res) => {
      if (req.method !== 'GET') posted++
      res.setHeader('content-type', 'text/html').end(html)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
    const asked: string[] = []
    const net = {
      check: async (address: string) => void asked.push(address),
      fetch,
      fetchOnce: fetch,
      sites: () => []
    } as unknown as TaskNet
    try {
      const walk = await walkPage(
        url,
        [
          { does: 'click', words: 'Reports' },
          { does: 'click', words: 'New report' }
        ],
        { net }
      )
      expect(asked[0]).toBe(url)
      expect(walk.shots).toHaveLength(3)
      expect(walk.steps.map((s) => s.found)).toEqual(['Reports', 'New report'])
      // Each state is a different picture: the click really changed the page.
      expect(walk.shots[0].equals(walk.shots[1])).toBe(false)
      expect(walk.shots[1].equals(walk.shots[2])).toBe(false)
      // The first click is in the bar at the top, left of the middle; the second lower down.
      const [first, second] = walk.steps.map((s) => s.area)
      expect(first[1]).toBeLessThan(10)
      expect(first[0] + first[2] / 2).toBeLessThan(30)
      expect(second[1]).toBeGreaterThan(first[1] + 20)
      for (const area of [first, second]) {
        expect(area[0]).toBeGreaterThanOrEqual(0)
        expect(area[0] + area[2]).toBeLessThanOrEqual(100.1)
        expect(area[2]).toBeGreaterThanOrEqual(6)
        expect(area[3]).toBeGreaterThanOrEqual(5)
      }
      // Nothing that isn’t there, and never a button of a form that asks for a password.
      await expect(walkPage(url, [{ does: 'click', words: 'Careers' }], { net })).rejects.toThrow(
        /Nothing to click.*What there is: .*Reports/s
      )
      await expect(walkPage(url, [{ does: 'click', words: 'Sign in' }], { net })).rejects.toThrow(
        /asks for a password/
      )
      // It types into an ordinary field, and the page answers; never into a password.
      const typed = await walkPage(
        url,
        [{ does: 'type', words: 'Search tasks', text: 'invoice' }],
        {
          net
        }
      )
      expect(typed.steps[0]).toMatchObject({ does: 'type', found: 'Search tasks' })
      expect(typed.shots).toHaveLength(2)
      expect(typed.shots[0].equals(typed.shots[1])).toBe(false)
      writeFileSync(join(OUT, 'walk-typed.png'), typed.shots[1])
      await expect(
        walkPage(url, [{ does: 'type', words: 'p', text: 'hunter2' }], { net })
      ).rejects.toThrow(/never types there/)
      expect(posted).toBe(0)

      // Played back: the part passes its check with the real pictures, in every shape.
      const pictures = walk.shots.map((shot) => `data:image/png;base64,${shot.toString('base64')}`)
      for (const format of ['landscape', 'portrait'] as const) {
        const scene = fillPartScene('click-through', {
          pictures: pictures.map((_, i) => `walk-${i + 1}.png`),
          areas: walk.steps.map((s) => s.area.join(' ')),
          labels: ['Open Reports', 'Start a report']
        })
        const size = VIDEO_FORMATS[format]
        const result = await checkScenePage(
          { html: scene.html, seconds: 7, images: pictures },
          { width: size.width, height: size.height, look: sceneLook(LOOK, '') }
        )
        if (result.sheet) writeFileSync(join(OUT, `walk-${format}.jpg`), result.sheet.jpeg)
        expect(result.findings.filter((f) => f.level === 'error')).toEqual([])
      }
    } finally {
      server.close()
    }
  }, 240_000)

  it('captures a named part of a page, and moves a picture’s camera to it', async () => {
    // A long page of our own, served from this laptop: a hero, features, and green pricing far down.
    const html = `<!doctype html><meta charset="utf-8"><title>Shop</title>
      <style>body{margin:0;font-family:Segoe UI,sans-serif} section{padding:80px 10vw;min-height:700px}
      h1,h2{font-size:56px;margin:0 0 24px} p{font-size:22px}</style>
      <section style="background:#101828;color:#fff"><h1>Fresh bread, every morning</h1><p>Baked at five.</p></section>
      <section><h2>How it works</h2><p>Order by six, collect at eight.</p></section>
      <section id="pricing" style="background:#00c853"><h2>Pricing</h2><p>A loaf is three euros. A dozen rolls is five.</p></section>
      <section><h2>Find us</h2><p>Strada 1, Cluj.</p></section>`
    const server = createServer((_, res) => res.setHeader('content-type', 'text/html').end(html))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
    const asked: string[] = []
    const net = {
      check: async (address: string) => void asked.push(address),
      fetch,
      fetchOnce: fetch,
      sites: () => []
    } as unknown as TaskNet
    try {
      const part = await capturePart(url, { part: 'pricing' }, { net })
      writeFileSync(join(OUT, 'part-pricing.png'), part.image)
      expect(part.found.startsWith('Pricing')).toBe(true)
      // The section's words and no more (it is 700 high on the page, mostly blank), at twice
      // the size so they can be read, and never a thin strip.
      expect(part.width).toBeGreaterThan(700)
      expect(part.width).toBeLessThanOrEqual(2000)
      expect(part.height).toBeLessThan(900)
      expect(part.width / part.height).toBeLessThanOrEqual(3.1)
      expect(part.headings).toEqual([
        'Fresh bread, every morning',
        'How it works',
        'Pricing',
        'Find us'
      ])
      expect(
        (await capturePart(url, { part: '#pricing' }, { net })).found.startsWith('Pricing')
      ).toBe(true)
      // The page was asked for through the task's network policy.
      expect(asked[0]).toBe(url)
      await expect(capturePart(url, { part: 'Careers' }, { net })).rejects.toThrow(
        /Nothing on .* says “Careers”\. Name one of its sections as "part", by the words between the quotes: “Fresh bread, every morning”, “How it works”, “Pricing”, “Find us”$/
      )

      const whole = await capturePart(url, {}, { net })
      writeFileSync(join(OUT, 'part-whole.png'), whole.image)
      const pricing = whole.parts.find((p) => p.text === 'Pricing')!
      expect(pricing.y).toBeGreaterThan(0.5)
      expect(pricing.y).toBeLessThan(0.75)

      // The whole page fills the frame, and the camera goes to the pricing when it is talked about.
      const picture = `data:image/png;base64,${whole.image.toString('base64')}`
      const spec = checkVideo({
        format: 'landscape',
        look: { ...LOOK, transition: 'wipe' },
        scenes: [
          {
            kind: 'image',
            image: 'shots/whole.png',
            heading: 'Simple pricing',
            fill: true,
            seconds: 5,
            // The middle of the green section: a little under its heading.
            focus: [{ x: 0.5, y: pricing.y + 0.06, zoom: 1.4, at: 2.5 }]
          },
          { kind: 'outro', heading: 'Come by', seconds: 3 }
        ]
      })
      const timed = timeline(spec, [null, null])
      const job = buildJob(
        spec,
        timed,
        { images: new Map([['shots/whole.png', picture]]), logo: '', audio: '' },
        0.5
      )
      const browser = await launchLocalBrowser()
      try {
        const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
        await page.setContent('<canvas id="c"></canvas>')
        const at = async (index: number, t: number, name: string): Promise<number[]> => {
          const colour = await page.evaluate(
            async ({ painter, job, index, t }) => {
              const canvas = document.getElementById('c') as HTMLCanvasElement
              const w = window as unknown as { p?: Awaited<ReturnType<typeof videoPainter>> }
              w.p ??= await (new Function(`return (${painter})`)() as typeof videoPainter)(
                job,
                canvas
              )
              await w.p.seek(index, t)
              w.p.draw(index, t)
              const ctx = canvas.getContext('2d')!
              return [
                ...ctx.getImageData(canvas.width * 0.8, canvas.height * 0.6, 1, 1).data
              ].slice(0, 3)
            },
            { painter: videoPainter.toString(), job, index, t }
          )
          writeFileSync(join(OUT, `${name}.png`), await page.locator('#c').screenshot())
          return colour
        }
        const green = (c: number[]): boolean => c[0] < 60 && c[1] > 150 && c[2] < 130
        const blue = (c: number[]): boolean =>
          Math.abs(c[0] - 0x2f) < 14 && Math.abs(c[1] - 0x7c) < 14
        // At the start the top of the page is shown; once the camera has arrived, the pricing.
        expect(green(await at(0, 0.5, 'camera-start'))).toBe(false)
        expect(green(await at(0, 3, 'camera-arrived'))).toBe(true)
        // The wipe: the brand's panel covers the frame as the scene ends, and leaves as the next begins.
        expect(blue(await at(0, 4.97, 'wipe-out'))).toBe(true)
        expect(blue(await at(1, 0.02, 'wipe-in'))).toBe(true)
        expect(blue(await at(1, 1.5, 'wipe-over'))).toBe(false)
      } finally {
        await browser.close()
      }
    } finally {
      server.close()
    }
  })

  // What the second paid run of 30 Dec 2026 found (decisions §117.1), on the benchmark's own sites.
  describe('the run of 30 Dec: a part by its words, and a capture in the frame', () => {
    const sites = async (): Promise<{ url: string; close: () => void }> => {
      const pages: Record<string, string> = {
        ...Object.fromEntries(Object.entries(TITAN_SITE).map(([k, v]) => [`/titan${k}`, v])),
        ...Object.fromEntries(Object.entries(BAKERY_SITE).map(([k, v]) => [`/bakery${k}`, v]))
      }
      const server = createServer((req, res) => {
        const path = (req.url ?? '/').replace(/\/$/, '')
        const page = pages[path] ?? pages[`${path}/`]
        res.writeHead(page ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' })
        res.end(page ?? 'Not found')
      })
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      return {
        url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        close: () => void server.close()
      }
    }
    const net = {
      check: async () => undefined,
      fetch,
      fetchOnce: fetch,
      sites: () => []
    } as unknown as TaskNet
    const data = (image: Buffer): string => `data:image/png;base64,${image.toString('base64')}`
    const pictures = (result: SceneCheck): string[] =>
      result.findings.filter((f) => f.code.startsWith('picture_')).map((f) => f.code)

    it('takes the section named with a full stop, and the nearest to a loose ask', async () => {
      const site = await sites()
      try {
        // The model copied the dot that ended our own list of sections.
        const about = await capturePart(
          `${site.url}/bakery/about`,
          { part: 'A family bakery since 2012.' },
          { net }
        )
        expect(about.found.startsWith('A family bakery since 2012')).toBe(true)
        expect(about.took).toBeUndefined()
        // A loose ask: one section clearly shares the most words with it, and the answer says so.
        const pricing = await capturePart(
          `${site.url}/titan/pricing`,
          { part: 'pricing plans / plan names and pricing cards' },
          { net }
        )
        expect(pricing.took).toBe('Simple pricing, local is free')
        expect(pricing.found.startsWith('Simple pricing, local is free')).toBe(true)
        writeFileSync(join(OUT, 'run30-pricing-loose.png'), pricing.image)
        // Nothing near: the sections are listed between quotes, with no full stop to copy.
        await expect(
          capturePart(`${site.url}/titan/pricing`, { part: 'Careers at the company' }, { net })
        ).rejects.toThrow(
          /Name one of its sections as "part", by the words between the quotes: “One app, every kind of work”, “Simple pricing, local is free”, “Questions”$/
        )
      } finally {
        site.close()
      }
    })

    it('keeps a capture readable and whole in every shape, in the parts a plan hands back', async () => {
      const site = await sites()
      try {
        // As page_capture saves them: a part at twice the size (2880 wide), and a phone's.
        const desktop = await capturePart(
          `${site.url}/titan/`,
          { part: 'Safe by default' },
          { net }
        )
        const bakery = await capturePart(
          `${site.url}/bakery/about`,
          { part: 'A family bakery since 2012' },
          { net }
        )
        const phone = await capturePart(`${site.url}/titan/`, { size: 'phone' }, { net })
        // Cut to its content, and no wider than 2,000 points.
        expect(desktop.width).toBeGreaterThan(900)
        expect(desktop.width).toBeLessThanOrEqual(2000)
        expect(phone.height).toBeGreaterThan(phone.width)
        writeFileSync(join(OUT, 'run30-capture-desktop.png'), desktop.image)
        writeFileSync(join(OUT, 'run30-capture-phone.png'), phone.image)
        const part = async (
          id: string,
          fill: Record<string, unknown>,
          image: Buffer,
          format: VideoFormat,
          name: string
        ): Promise<SceneCheck> => {
          const scene = fillPartScene(id, fill)
          const size = VIDEO_FORMATS[format]
          const result = await checkScenePage(
            { html: scene.html, seconds: 4.5, images: scene.images.map(() => data(image)) },
            { width: size.width, height: size.height, look: sceneLook(LOOK, '') }
          )
          if (result.findings.length)
            console.log(
              `${name} ${format}:`,
              result.findings.map((f) => `${f.code}: ${f.message}`)
            )
          if (result.sheet)
            writeFileSync(join(OUT, `run30-${name}-${format}.jpg`), result.sheet.jpeg)
          return result
        }
        // The parts the first plan handed back drew a 2880-wide capture at half its size in portrait.
        const fills: [string, Record<string, unknown>][] = [
          ['punch-in', { picture: 'a.png', area: '5 20 60 40', label: 'Safe by default' }],
          [
            'areas-marked',
            {
              picture: 'a.png',
              areas: ['5 20 40 20', '50 30 40 30'],
              labels: ['Safe by default', 'Your data stays']
            }
          ],
          ['freeze-mark', { picture: 'a.png', area: '5 20 40 20', label: 'Your data stays' }],
          ['scroll-stop', { picture: 'a.png', area: '5 20 60 40', label: 'Safe by default' }]
        ]
        for (const [id, given] of fills) {
          const takes = new Set(VIDEO_PARTS.find((p) => p.id === id)!.slots.map((s) => s.name))
          const fill = Object.fromEntries(Object.entries(given).filter(([k]) => takes.has(k)))
          for (const format of ['landscape', 'portrait'] as VideoFormat[]) {
            const result = await part(id, fill, desktop.image, format, `desktop-${id}`)
            expect(
              result.findings.filter((f) => f.level === 'error'),
              `${id} ${format}`
            ).toEqual([])
            expect(pictures(result), `${id} ${format}`).toEqual([])
          }
        }
        // The bakery's landscape video drew its heading at 2.5 times its size, cut by the frame.
        const stop = await part(
          'scroll-stop',
          { picture: 'a.png', area: '3 10 60 45', label: 'Since 2012' },
          bakery.image,
          'landscape',
          'bakery-scroll-stop'
        )
        expect(pictures(stop)).toEqual([])
        // A phone's capture in a wide video: set in a phone beside words, nothing is found;
        // drawn full height with empty sides, the check says so.
        const framed = await part(
          'phone-frame',
          { picture: 'a.png', title: 'Works in your pocket' },
          phone.image,
          'landscape',
          'phone-in-frame'
        )
        expect(framed.findings.filter((f) => f.level === 'error')).toEqual([])
        expect(pictures(framed)).not.toContain('picture_leaves_empty')
        const bare = await checkScenePage(
          {
            html: `<style>@keyframes in{from{opacity:0}to{opacity:1}}</style><main style="position:absolute;inset:0;background:var(--dark);display:grid;place-items:center"><img alt="The site on a phone" src="{{image:0}}" style="height:100vh;animation:in .5s both"></main>`,
            seconds: 4,
            images: [data(phone.image)]
          },
          { width: 1920, height: 1080, look: sceneLook(LOOK, '') }
        )
        writeFileSync(join(OUT, 'run30-phone-bare-landscape.jpg'), bare.sheet!.jpeg)
        expect(pictures(bare)).toContain('picture_leaves_empty')
        // And a capture drawn far too close is found too.
        const close = await checkScenePage(
          {
            html: `<style>@keyframes in{from{opacity:.2}to{opacity:1}}</style><main style="position:absolute;inset:0;overflow:hidden;background:var(--dark)"><img alt="The about page" src="{{image:0}}" style="position:absolute;left:-40vw;top:-30vh;width:${Math.max(4200, Math.round(bakery.width * 2.5))}px;max-width:none;animation:in .5s both"></main>`,
            seconds: 4,
            images: [data(bakery.image)]
          },
          { width: 1920, height: 1080, look: sceneLook(LOOK, '') }
        )
        writeFileSync(join(OUT, 'run30-capture-too-close.jpg'), close.sheet!.jpeg)
        expect(pictures(close)).toContain('picture_cut_off')
      } finally {
        site.close()
      }
    }, 240_000)

    it('draws the card parts large enough in a wide frame', async () => {
      for (const id of ['calendar-pick']) {
        const one = VIDEO_PARTS.find((p) => p.id === id)!
        const scene = fillPartScene(
          id,
          Object.fromEntries(one.slots.map((slot) => [slot.name, slot.example]))
        )
        const result = await check(scene.html, 'landscape', one.seconds)
        writeFileSync(join(OUT, `run30-card-${id}-landscape.jpg`), result.sheet!.jpeg)
        expect(result.findings.filter((f) => f.level === 'error')).toEqual([])
      }
    })
  })

  it('shows a full-frame picture whole when it is wider than the frame, under its heading', async () => {
    const browser = await launchLocalBrowser()
    try {
      const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
      await page.setContent('<canvas id="c"></canvas>')
      // A wide section (red at its left edge, green at its right), a long page (red top, green far down)
      // and a phone's screen (red top).
      const make = (w: number, h: number, kind: string): Promise<string> =>
        page.evaluate(
          ({ w, h, kind }) => {
            const c = document.createElement('canvas')
            c.width = w
            c.height = h
            const x = c.getContext('2d')!
            x.fillStyle = '#ffffff'
            x.fillRect(0, 0, w, h)
            x.fillStyle = '#ff0000'
            if (kind === 'wide') x.fillRect(0, 0, w * 0.05, h)
            else x.fillRect(0, 0, w, h * 0.04)
            x.fillStyle = '#00ff00'
            if (kind === 'wide') x.fillRect(w * 0.95, 0, w * 0.05, h)
            else x.fillRect(0, h * 0.8, w, h * 0.2)
            return c.toDataURL('image/png')
          },
          { w, h, kind }
        )
      const pictures = new Map([
        ['wide.png', await make(2880, 1100, 'wide')],
        ['long.png', await make(1440, 5000, 'long')],
        ['phone.png', await make(780, 1688, 'phone')]
      ])
      const spec = checkVideo({
        format: 'landscape',
        look: { ...LOOK, transition: 'cut' },
        scenes: [
          { kind: 'image', image: 'wide.png', heading: 'Three plans', fill: true, seconds: 4 },
          { kind: 'image', image: 'long.png', heading: 'The page', fill: true, seconds: 4 },
          { kind: 'image', image: 'phone.png', fill: true, seconds: 4 },
          {
            kind: 'image',
            image: 'wide.png',
            fill: true,
            seconds: 4,
            focus: [{ x: 1, y: 0.5, zoom: 2, at: 2 }]
          }
        ]
      })
      const job = buildJob(
        spec,
        timeline(spec, [null, null, null, null]),
        { images: pictures, logo: '', audio: '' },
        0.5
      )
      interface Seen {
        redRow: number[]
        greenRow: number[]
        redCol: number[]
        greenCol: number[]
        edge: number[]
      }
      const at = async (index: number, t: number, name: string): Promise<Seen> => {
        const read = await page.evaluate(
          async ({ painter, job, index, t }) => {
            const canvas = document.getElementById('c') as HTMLCanvasElement
            const w = window as unknown as { p?: Awaited<ReturnType<typeof videoPainter>> }
            w.p ??= await (new Function(`return (${painter})`)() as typeof videoPainter)(
              job,
              canvas
            )
            await w.p.seek(index, t)
            w.p.draw(index, t)
            const ctx = canvas.getContext('2d')!
            const px = (x: number, y: number): number[] =>
              [...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3)
            const W = canvas.width
            const H = canvas.height
            const is = (c: number[], which: 'red' | 'green'): boolean =>
              which === 'red'
                ? c[0] > 200 && c[1] < 60 && c[2] < 60
                : c[1] > 200 && c[0] < 60 && c[2] < 60
            // Along a row and a column: where red and green are found, as fractions of the frame.
            const row = (y: number, which: 'red' | 'green'): number[] =>
              Array.from({ length: 200 }, (_, i) => i / 200).filter((f) =>
                is(px(f * W, y * H), which)
              )
            const col = (x: number, which: 'red' | 'green'): number[] =>
              Array.from({ length: 200 }, (_, i) => i / 200).filter((f) =>
                is(px(x * W, f * H), which)
              )
            return {
              redRow: row(0.6, 'red'),
              greenRow: row(0.6, 'green'),
              redCol: col(0.5, 'red'),
              greenCol: col(0.5, 'green'),
              edge: px(2, H * 0.6)
            }
          },
          { painter: videoPainter.toString(), job, index, t }
        )
        writeFileSync(join(OUT, `${name}.png`), await page.locator('#c').screenshot())
        return read
      }
      // The wide section: both of its edges are in the frame, inside the margins, and nothing is cut.
      const wide = await at(0, 1.5, 'fill-wide')
      expect(wide.redRow.length).toBeGreaterThan(3)
      expect(wide.greenRow.length).toBeGreaterThan(3)
      expect(wide.redRow[0]).toBeGreaterThan(0.03)
      expect(wide.greenRow.at(-1)!).toBeLessThan(0.97)
      // The long page: edge to edge, its top just under the heading, and not yet its far end.
      const long = await at(1, 0.6, 'fill-long')
      expect(long.redCol.length).toBeGreaterThan(0)
      expect(long.redCol[0]).toBeGreaterThan(0.12)
      expect(long.greenCol).toEqual([])
      expect(long.edge.every((v) => v > 240)).toBe(true)
      // A phone's screen: a column in the middle, not a sliver stretched across.
      const phone = await at(2, 0.6, 'fill-phone')
      expect(phone.edge.every((v) => v > 240)).toBe(false)
      expect(phone.redCol.length).toBeGreaterThan(0)
      // The camera still moves inside a picture shown whole: to its right edge, where the green is.
      const moved = await at(3, 3, 'fill-wide-moved')
      expect(moved.redRow).toEqual([])
      expect(moved.greenRow.length).toBeGreaterThan(8)
    } finally {
      await browser.close()
    }
  })

  it('reviews a whole video: beats, cuts, phone size, and what to fix (decisions §112.6)', async () => {
    const good = checkVideo({
      title: 'Reviewed',
      format: 'landscape',
      look: LOOK,
      captions: false,
      scenes: [
        { part: 'headline-slam', fill: { title: 'Your AI team, on your laptop', hit: 'laptop' } },
        {
          part: 'ui-window',
          fill: {
            title: 'Your team',
            rows: [
              'Researcher · reading 12 sources',
              'Writer · drafting the post',
              'Designer · making the cover'
            ],
            focus: '2'
          },
          seconds: 3.5
        },
        { part: 'count-up', fill: { value: '9', label: 'specialists, one memory' }, seconds: 2.5 },
        {
          part: 'cta-close',
          fill: { title: 'Get your team today', button: 'Start free', where: 'titan117.com' }
        }
      ]
    })
    const assets = (spec: ReturnType<typeof checkVideo>): VideoAssets => ({
      images: new Map<string, string>(),
      logo: '',
      voice: null,
      timed: timeline(
        spec,
        spec.scenes.map(() => null)
      )
    })
    const started = Date.now()
    const review = await reviewVideo(good, assets(good))
    console.log(`review: ${Date.now() - started} ms\n${describeReview(review)}`)
    for (const sheet of review.sheets)
      writeFileSync(join(OUT, `review-${sheet.name}.jpg`), sheet.jpeg)
    expect(review.sheets.map((s) => s.name)).toEqual(['beats', 'cuts', 'phone'])
    expect(review.findings.filter((f) => f.rank === 'must')).toEqual([])
    expect(review.ok).toBe(true)
    expect(review.scenes).toBe(4)

    // The matched cut (decisions §112.7): around each cut both scenes are in mid-move, the same way.
    const pushed = checkVideo({ ...good, look: { ...LOOK, transition: 'push' } })
    const moving = await reviewVideo(pushed, assets(pushed))
    writeFileSync(
      join(OUT, 'review-cuts-push.jpg'),
      moving.sheets.find((s) => s.name === 'cuts')!.jpeg
    )
    expect(moving.findings.filter((f) => f.rank === 'must')).toEqual([])
    const tallSpec = checkVideo({
      ...good,
      format: 'portrait',
      look: { ...LOOK, transition: 'push' }
    })
    const tall = await reviewVideo(tallSpec, assets(tallSpec))
    for (const sheet of tall.sheets)
      writeFileSync(join(OUT, `review-portrait-${sheet.name}.jpg`), sheet.jpeg)
    expect(tall.findings.filter((f) => f.rank === 'must')).toEqual([])

    // The four cuts of decisions §113.2: each closes on one scene and opens on the next.
    for (const transition of ['doors', 'iris', 'whip', 'flash'] as const) {
      const cut = checkVideo({ ...good, look: { ...LOOK, transition } })
      const seen = await reviewVideo(cut, assets(cut))
      writeFileSync(
        join(OUT, `review-cuts-${transition}.jpg`),
        seen.sheets.find((s) => s.name === 'cuts')!.jpeg
      )
      expect(seen.findings.filter((f) => f.rank === 'must')).toEqual([])
    }

    // A video with the faults a director sends back: it opens empty, then nothing happens.
    const EMPTY_THEN_STILL = `<style>h1{position:absolute;left:9vw;top:40vh;font-size:10vmin;margin:0;animation:in .2s 1.2s both}@keyframes in{from{opacity:0}to{opacity:1}}</style><h1>Nothing else happens here</h1>`
    const bad = checkVideo({
      title: 'Faults',
      format: 'landscape',
      look: LOOK,
      captions: false,
      scenes: [
        { kind: 'page', html: EMPTY_THEN_STILL, seconds: 6 },
        { kind: 'page', html: EMPTY_THEN_STILL.replace('1.2s', '0s'), seconds: 3 }
      ]
    })
    const faults = await reviewVideo(bad, assets(bad))
    console.log(describeReview(faults))
    const codes = faults.findings.map((f) => f.code)
    expect(codes).toContain('first_frame_empty')
    expect(codes).toContain('dead_stretch')
    expect(codes).toContain('same_twice')
    expect(faults.ok).toBe(false)

    // A video that opens on a full-frame screenshot has it on screen from the first frame,
    // and the review names a ready part for a screenshot that only stands there.
    const shot = `data:image/png;base64,${readFileSync(join(__dirname, '..', 'bench', 'video', 'demo-2026-12-26', '17-editor.png')).toString('base64')}`
    const opens = checkVideo({
      title: 'Opens on a screenshot',
      format: 'landscape',
      look: { ...LOOK, transition: 'cut' },
      captions: false,
      scenes: [
        {
          kind: 'image',
          image: 'app.png',
          heading: 'TITAN117',
          frame: 'none',
          fill: true,
          seconds: 2.6
        },
        { kind: 'title', heading: 'Your AI team', text: 'On your laptop', seconds: 2.5 }
      ]
    })
    const opened = await reviewVideo(opens, {
      ...assets(opens),
      images: new Map([['app.png', shot]])
    })
    const openCodes = opened.findings.map((f) => f.code)
    expect(openCodes).not.toContain('first_frame_empty')
    expect(openCodes).toContain('still_screenshot')
    expect(opened.findings.find((f) => f.code === 'still_screenshot')!.fix).toContain(
      '"part":"punch-in"'
    )
  })

  // Music (decisions §114): a video with one of our beds has sound, every cut on a beat,
  // and a part that moves on the beat is told the same beats. A file of the user's (here one
  // of our beds saved as a WAV, shifted a little) is read and its beat is found.
  it('makes a video with music, its cuts on the beat, and reads a sound file of the user’s', async () => {
    const marketing = createMarketing({ db: openDb(':memory:'), onChange: () => undefined })
    const part = fillPartScene('beat-words', {
      words: ['Plan.', 'Write.', 'Design.', 'All of it.'],
      text: 'One team, on your laptop'
    })
    const input = {
      title: 'With music',
      format: 'landscape',
      voiceover: false,
      look: { ...LOOK, style: 'bold', music: 'drive' },
      scenes: [
        { kind: 'title', heading: 'Titan117', text: 'Your AI team', seconds: 2.2 },
        { kind: 'page', html: part.html, heading: 'On the beat', seconds: 4 },
        { kind: 'outro', heading: 'Download Titan117', url: 'titan117.com', seconds: 2.1 }
      ]
    }
    const none = async (): Promise<Buffer> => {
      throw new Error('no file is read for a bed')
    }
    const video = await marketing.video(checkVideo(input), none)
    writeFileSync(join(OUT, 'with-music.mp4'), video.mp4)
    expect(video.sound).toBe(true)
    // 124 beats a minute: a beat is 0.484 s; the cuts are at beats 5 and 13, the end at 17.
    const beat = 60 / 124
    expect(Math.abs(video.seconds - 17 * beat)).toBeLessThan(0.04)

    // Each bed as a file to listen to, and one of them back in as "the user's own file".
    const wav = (samples: Float32Array): Buffer => {
      const out = Buffer.alloc(44 + samples.length * 2)
      out.write('RIFF', 0)
      out.writeUInt32LE(36 + samples.length * 2, 4)
      out.write('WAVEfmt ', 8)
      out.writeUInt32LE(16, 16)
      out.writeUInt16LE(1, 20)
      out.writeUInt16LE(1, 22)
      out.writeUInt32LE(48_000, 24)
      out.writeUInt32LE(96_000, 28)
      out.writeUInt16LE(2, 32)
      out.writeUInt16LE(16, 34)
      out.write('data', 36)
      out.writeUInt32LE(samples.length * 2, 40)
      for (let i = 0; i < samples.length; i++)
        out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2)
      return out
    }
    for (const id of MUSIC_BED_IDS)
      writeFileSync(join(OUT, `music-${id}.wav`), wav(makeBed(id, 16)))
    // The small sounds (decisions §115), alone and as they sit in a video: a voice-shaped tone
    // that speaks and pauses, the music dipping under it, a whoosh on each cut and three clicks.
    writeFileSync(join(OUT, 'sound-whoosh.wav'), wav(makeSound('whoosh')))
    writeFileSync(join(OUT, 'sound-click.wav'), wav(makeSound('click')))
    const talk = new Float32Array(48_000 * 10)
    for (const [from, to] of [
      [0.4, 2.6],
      [4.2, 6.4],
      [7.6, 9.4]
    ])
      for (let i = Math.round(from * 48_000); i < to * 48_000; i++)
        talk[i] = 0.25 * Math.sin(i / 34) * (0.6 + 0.4 * Math.sin(i / 2400))
    writeFileSync(
      join(OUT, 'sound-demo.wav'),
      wav(
        mixSounds(mixMusic(talk, makeBed('drive', 10), 10), [
          { at: 3.4, kind: 'whoosh' },
          { at: 7, kind: 'whoosh' },
          { at: 4.6, kind: 'click' },
          { at: 5.4, kind: 'click' },
          { at: 6.1, kind: 'click' }
        ])
      )
    )
    const late = new Float32Array(48_000 * 20)
    late.set(makeBed('steady', 19.7), Math.round(0.3 * 48_000))
    const file = wav(late)
    const own = await marketing.music({ music: 'music/ours.wav' }, 12, async (path) => {
      expect(path).toBe('music/ours.wav')
      return file
    })
    expect(own!.label).toBe('ours.wav')
    expect(Math.abs(own!.beat!.bpm - 104)).toBeLessThan(0.6)
    expect(Math.abs(own!.beat!.first - 0.3)).toBeLessThan(0.03)
    const made = await marketing.video(
      checkVideo({ ...input, look: { ...LOOK, music: 'music/ours.wav' } }),
      async () => file
    )
    expect(made.sound).toBe(true)
    // Its cuts follow that file's own beat, which starts 0.3 s in.
    const every = 60 / own!.beat!.bpm
    const off = (made.seconds - own!.beat!.first) / every
    expect(Math.abs(off - Math.round(off))).toBeLessThan(0.08)
    // A file that isn't sound is refused in words, before anything is drawn.
    await expect(
      marketing.video(
        checkVideo({ ...input, look: { ...LOOK, music: 'music/bad.wav' } }),
        async () => Buffer.from('not a sound file at all')
      )
    ).rejects.toThrow(/couldn’t be read as music/)
  })

  it('puts a designed scene in a video between two layouts', async () => {
    const spec = checkVideo({
      title: 'Designed scenes',
      format: 'landscape',
      look: LOOK,
      scenes: [
        { kind: 'title', heading: 'Titan117', text: 'Your AI team', seconds: 2 },
        { kind: 'page', html: GOOD, heading: 'The team', seconds: 3 },
        { kind: 'outro', heading: 'Download Titan117', url: 'titan117.com', seconds: 2 }
      ]
    })
    const timed = timeline(
      spec,
      spec.scenes.map(() => null)
    )
    const started = Date.now()
    const video = await renderVideo(spec, { images: new Map(), logo: '', voice: null, timed })
    const took = Date.now() - started
    writeFileSync(join(OUT, 'designed-scenes.mp4'), video.mp4)
    console.log(
      `video: ${video.seconds} s in ${took} ms, ${(video.mp4.length / 1e6).toFixed(2)} MB`
    )
    expect(video.seconds).toBe(7)

    // Play it back and look at three moments: the corner block is only in the designed scene.
    const browser = await launchLocalBrowser()
    try {
      const context = await browser.newContext()
      await context.route('**/*', (route) =>
        route.request().url().endsWith('/video.mp4')
          ? route.fulfill({ contentType: 'video/mp4', body: video.mp4 })
          : route.fulfill({ contentType: 'text/html', body: '<video muted></video>' })
      )
      const page = await context.newPage()
      await page.goto('https://probe.titan117.invalid/')
      const seen = await page.evaluate(async () => {
        const el = document.querySelector('video')!
        // From memory, so every moment can be found by seeking.
        el.src = URL.createObjectURL(await (await fetch('/video.mp4')).blob())
        await new Promise((resolve) => el.addEventListener('loadeddata', resolve, { once: true }))
        const canvas = document.createElement('canvas')
        canvas.width = el.videoWidth
        canvas.height = el.videoHeight
        const ctx = canvas.getContext('2d')!
        const at = async (t: number): Promise<{ corner: number[]; bar: number[] }> => {
          await new Promise((resolve) => {
            el.addEventListener('seeked', resolve, { once: true })
            el.currentTime = t
          })
          // The picture of the new moment is shown a little after the seek is over.
          await new Promise((resolve) => setTimeout(resolve, 300))
          ctx.drawImage(el, 0, 0)
          const px = (x: number, y: number): number[] =>
            [
              ...ctx.getImageData(Math.round(x * canvas.width), Math.round(y * canvas.height), 1, 1)
                .data
            ].slice(0, 3)
          // The corner block, and a point a third of the way along the bar's track.
          return { corner: px(0.96, 0.05), bar: px(0.33, 0.755) }
        }
        return {
          duration: el.duration,
          width: el.videoWidth,
          title: await at(1),
          early: await at(2.5),
          late: await at(4.5),
          outro: await at(6)
        }
      })
      console.log(seen)
      expect(seen.width).toBe(1920)
      expect(seen.duration).toBeCloseTo(7, 1)
      const green = ([r, g, b]: number[]): boolean => g > 150 && r < 90 && b < 140
      const blue = ([r, g, b]: number[]): boolean => b > 180 && r < 110 && g > 80 && g < 170
      expect(green(seen.title.corner)).toBe(false)
      expect(green(seen.early.corner)).toBe(true)
      expect(green(seen.late.corner)).toBe(true)
      expect(green(seen.outro.corner)).toBe(false)
      // The bar grows with the scene's own time: not there yet at 0.5 s, past a third at 2.5 s.
      expect(blue(seen.early.bar)).toBe(false)
      expect(blue(seen.late.bar)).toBe(true)
    } finally {
      await browser.close()
    }
  })
})
