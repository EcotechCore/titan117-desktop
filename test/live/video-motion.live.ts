// Entrances, live (decisions §117.1): the same part drawn with three entrances arrives three
// ways in the laptop's real browser, and stands the same once it has arrived. Run with
// `pnpm vitest run -c vitest.live.config.mts test/live/video-motion.live.ts`, or in
// `pnpm eval:video-scenes`. No model and no network; frames are kept in results/video.
import { createHash } from 'crypto'
import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import { launchLocalBrowser } from '../../src/engine/lib/marketing/brand'
import { checkScenePage } from '../../src/engine/lib/marketing/scene-check'
import { openStage } from '../../src/engine/lib/marketing/scene-host'
import { sceneLook } from '../../src/engine/lib/marketing/video'
import { fillPartScene, type Entrance } from '../../src/engine/lib/marketing/video-parts'
import { VIDEO_FORMATS, type VideoLook } from '../../src/shared/video'

const OUT = join(__dirname, 'results', 'video', 'motion')
const LOOK: VideoLook = {
  primary: '#2f7cf6',
  accent: '#2fb4f0',
  font: 'Segoe UI',
  name: 'Titan117',
  logo: ''
}
const hash = (base64: string): string => createHash('sha1').update(base64).digest('hex')

describe('entrances, live', () => {
  mkdirSync(OUT, { recursive: true })

  it('draws three scenes with three entrances: their first frames differ, their middles are the same', async () => {
    const enters: Entrance[] = ['rise', 'left', 'scale']
    const seconds = 3
    const pages = [undefined, ...enters].map(
      (enter) =>
        fillPartScene(
          'checklist',
          {
            title: 'Why teams stay',
            items: ['Runs on your laptop', 'Asks before it acts', 'Free with local models']
          },
          enter
        ).html
    )
    const browser = await launchLocalBrowser()
    try {
      const size = VIDEO_FORMATS.landscape
      const stage = await openStage(
        browser,
        new Map(pages.map((html, i) => [i, { html, seconds, images: [] }])),
        { width: size.width / 2, height: size.height / 2, fps: 30, look: sceneLook(LOOK, '') },
        { keep: true }
      )
      const early: string[] = []
      const settled: string[] = []
      for (let i = 0; i < pages.length; i++) {
        early.push(await stage.shot(i, 0.1))
        settled.push(await stage.shot(i, seconds * 0.75))
        writeFileSync(
          join(OUT, `${i ? enters[i - 1] : 'plain'}-early.jpg`),
          Buffer.from(early[i], 'base64')
        )
        expect(stage.problems(i), `scene ${i}`).toEqual([])
      }
      await stage.close()
      // Each arrives its own way: no two first frames alike, and none like the part with no entrance.
      expect(new Set(early.map(hash)).size).toBe(pages.length)
      // Once arrived, every one stands as the part does without an entrance.
      for (let i = 1; i < pages.length; i++)
        expect(hash(settled[i]), `${enters[i - 1]} at rest`).toBe(hash(settled[0]))
    } finally {
      await browser.close()
    }
  }, 120_000)

  it('passes the scene check with an entrance, in both shapes', async () => {
    for (const format of ['landscape', 'portrait'] as const) {
      const html = fillPartScene(
        'stat-trio',
        { title: 'In numbers', values: ['3', '12', '40'], labels: ['plans', 'agents', 'tools'] },
        'push'
      ).html
      const check = await checkScenePage(
        { html, seconds: 3, images: [] },
        {
          width: VIDEO_FORMATS[format].width,
          height: VIDEO_FORMATS[format].height,
          look: sceneLook(LOOK, '')
        }
      )
      console.log(
        format,
        check.ok,
        check.findings?.map((f: { code: string }) => f.code)
      )
      expect(check.ok, format).toBe(true)
    }
  }, 120_000)

  it('sets a sparse section in our own type with its capture beside it, in both shapes', async () => {
    const browser = await launchLocalBrowser()
    try {
      // The section as the page shows it: a heading and one line.
      const page = await browser.newPage({ viewport: { width: 1200, height: 300 } })
      await page.setContent(
        '<body style="margin:0;padding:48px 64px;font-family:Segoe UI,sans-serif;color:#101828"><h2 style="font-size:40px;margin:0 0 16px">How it works</h2><p style="font-size:18px;color:#475467;margin:0">Install it, tell Titan the job in plain words, approve, and get the result.</p></body>'
      )
      const picture = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`
      await page.close()
      const made = fillPartScene(
        'words-and-shot',
        {
          picture: 'shots/home-how-it-works-desktop.png',
          title: 'How it works',
          text: 'Install it, tell Titan the job in plain words, approve, and get the result.'
        },
        'left'
      )
      expect(made.images).toEqual(['shots/home-how-it-works-desktop.png'])
      for (const format of ['landscape', 'portrait'] as const) {
        const size = VIDEO_FORMATS[format]
        const check = await checkScenePage(
          { html: made.html, seconds: 3.5, images: [picture] },
          { width: size.width, height: size.height, look: sceneLook(LOOK, '') }
        )
        console.log('words-and-shot', format, check.ok, JSON.stringify(check).slice(0, 400))
        const stage = await openStage(
          browser,
          new Map([[0, { html: made.html, seconds: 3.5, images: [picture] }]]),
          { width: size.width / 2, height: size.height / 2, fps: 30, look: sceneLook(LOOK, '') }
        )
        writeFileSync(
          join(OUT, `words-and-shot-${format}.jpg`),
          Buffer.from(await stage.shot(0, 2.6), 'base64')
        )
        await stage.close()
        expect(check.ok, format).toBe(true)
      }
    } finally {
      await browser.close()
    }
  }, 120_000)
})
