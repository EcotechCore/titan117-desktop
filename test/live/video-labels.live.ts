// The three layout faults of the videos of 31 Dec 2026, live (decisions §117.1): a label on a
// capture stands beside the area it names and on none of the page's words, in both shapes;
// a section with little in it is found when shown as a bare capture; a hand-written label on
// the page's headline is sent back. Run with
// `pnpm vitest run -c vitest.live.config.mts test/live/video-labels.live.ts`.
// No model and no network; frames are kept in results/video/labels to look at.
import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import { launchLocalBrowser } from '../../src/engine/lib/marketing/brand'
import { checkScenePage } from '../../src/engine/lib/marketing/scene-check'
import { openStage } from '../../src/engine/lib/marketing/scene-host'
import { sceneLook } from '../../src/engine/lib/marketing/video'
import { fillPartScene } from '../../src/engine/lib/marketing/video-parts'
import { VIDEO_FORMATS, type VideoLook } from '../../src/shared/video'

const OUT = join(__dirname, 'results', 'video', 'labels')
const LOOK: VideoLook = {
  primary: '#b9530f',
  accent: '#e08a3c',
  font: 'Georgia',
  name: 'Ana’s Bakery',
  logo: ''
}

const BAKERY = `<body style="margin:0;background:#fffbf3;font-family:Georgia,serif;color:#1d1a16">
  <div style="padding:150px 170px 140px"><h1 id="head" style="font-size:66px;margin:0 0 22px">Fresh bread, every morning</h1>
  <p id="line" style="font-size:22px;color:#4a443c;margin:0 0 28px;max-width:640px">We bake at five, so your bread is warm at eight. Sourdough, rye and rolls, from flour milled nearby.</p>
  <a id="order" style="display:inline-block;background:#b9530f;color:#fff;padding:14px 26px;border-radius:8px;font-size:20px">Order for tomorrow</a></div></body>`
const PRICING = `<body style="margin:0;background:#0b1220;font-family:Segoe UI,sans-serif;color:#fff">
  <div style="padding:90px 56px 220px"><h2 style="font-size:36px;margin:0 0 18px">Simple pricing, local is free</h2>
  <p style="color:#b6c2d6;margin:0 0 28px;font-size:18px">Local models are free. Credits pay only for cloud models.</p>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px">
  ${[
    'Starter|€15 a month, 1,500 credits.',
    'Pro|€25 a month, 3,000 credits.',
    'Team|€20 a seat, shared agents.'
  ]
    .map(
      (c, i) =>
        `<div id="plan${i}" style="border:1px solid #9aa7bd;border-radius:14px;padding:22px"><b style="font-size:26px">${c.split('|')[0]}</b><div style="margin-top:10px;font-size:17px">${c.split('|')[1]}</div></div>`
    )
    .join('')}</div></div></body>`
const HOW = `<body style="margin:0;background:#fff;padding:60px 64px;font-family:Segoe UI,sans-serif;color:#101828"><h2 id="how" style="font-size:40px;margin:0 0 16px">How it works</h2><p style="font-size:18px;color:#475467;margin:0">Install it, tell Titan the job in plain words, approve, and get the result.</p></body>`

describe('labels on a capture, live', () => {
  mkdirSync(OUT, { recursive: true })

  it('draws the three cases of 31 Dec in both shapes and checks them', async () => {
    const browser = await launchLocalBrowser()
    try {
      // A page as a capture at twice its size, and where its things are, in percent of it.
      const shoot = async (
        html: string,
        width: number,
        height: number,
        ids: string[]
      ): Promise<{ picture: string; areas: Record<string, string> }> => {
        const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 })
        await page.setContent(html)
        const areas: Record<string, string> = {}
        for (const id of ids) {
          const b = (await page.locator(`#${id}`).boundingBox())!
          areas[id] = [
            (b.x / width) * 100,
            (b.y / height) * 100,
            (b.width / width) * 100,
            (b.height / height) * 100
          ]
            .map((n) => Math.round(n * 10) / 10)
            .join(' ')
        }
        const picture = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`
        await page.close()
        return { picture, areas }
      }
      const bakery = await shoot(BAKERY, 1280, 620, ['head', 'line', 'order'])
      const pricing = await shoot(PRICING, 1280, 600, ['plan0', 'plan1', 'plan2'])
      const how = await shoot(HOW, 1200, 240, ['how'])

      const cases: {
        name: string
        part: string
        fill: Record<string, unknown>
        picture: string
        seconds: number
        sparse?: boolean
      }[] = [
        {
          name: 'bakery-punch-in',
          part: 'punch-in',
          picture: bakery.picture,
          seconds: 4,
          fill: { picture: 'a.png', area: bakery.areas.line, label: 'so your bread is warm' }
        },
        {
          name: 'bakery-freeze-mark',
          part: 'freeze-mark',
          picture: bakery.picture,
          seconds: 4.5,
          fill: { picture: 'a.png', area: bakery.areas.order, label: 'Order for tomorrow' }
        },
        {
          name: 'bakery-cursor',
          part: 'cursor-clicks',
          picture: bakery.picture,
          seconds: 6,
          fill: {
            picture: 'a.png',
            areas: [bakery.areas.line, bakery.areas.order],
            labels: ['Warm at eight', 'Order today']
          }
        },
        {
          name: 'pricing-pull-back',
          part: 'pull-back',
          picture: pricing.picture,
          seconds: 5,
          fill: { picture: 'a.png', area: pricing.areas.plan1, label: 'Pro plan' }
        },
        {
          name: 'pricing-one-lit',
          part: 'one-lit',
          picture: pricing.picture,
          seconds: 4.5,
          fill: { picture: 'a.png', area: pricing.areas.plan1, label: 'Pro plan' }
        },
        {
          name: 'pricing-step-closer',
          part: 'step-closer',
          picture: pricing.picture,
          seconds: 4,
          fill: { picture: 'a.png', area: pricing.areas.plan1, label: 'Pro plan' }
        },
        {
          name: 'pricing-areas-marked',
          part: 'areas-marked',
          picture: pricing.picture,
          seconds: 5,
          fill: {
            picture: 'a.png',
            areas: [pricing.areas.plan0, pricing.areas.plan1, pricing.areas.plan2],
            labels: ['Starter', 'Pro', 'Team']
          }
        },
        {
          name: 'pricing-screen-tour',
          part: 'screen-tour',
          picture: pricing.picture,
          seconds: 7,
          fill: {
            picture: 'a.png',
            areas: [pricing.areas.plan0, pricing.areas.plan2],
            labels: ['Fifteen a month', 'Twenty a seat']
          }
        },
        {
          name: 'how-freeze-mark',
          part: 'freeze-mark',
          picture: how.picture,
          seconds: 4.5,
          sparse: true,
          fill: { picture: 'a.png', area: how.areas.how, label: 'Install it' }
        }
      ]
      const said: string[] = []
      for (const one of cases) {
        const made = fillPartScene(one.part, one.fill)
        for (const format of ['landscape', 'portrait'] as const) {
          const size = VIDEO_FORMATS[format]
          const scene = {
            html: made.html,
            seconds: one.seconds,
            images: made.images.map(() => one.picture)
          }
          const check = await checkScenePage(scene, {
            width: size.width,
            height: size.height,
            look: sceneLook(LOOK, '')
          })
          const codes = check.findings.map((f) => `${f.level}:${f.code}`)
          said.push(`${one.name} ${format}: ${check.ok ? 'ok' : 'NOT ok'} ${codes.join(', ')}`)
          const stage = await openStage(browser, new Map([[0, scene]]), {
            width: size.width / 2,
            height: size.height / 2,
            fps: 30,
            look: sceneLook(LOOK, '')
          })
          for (const share of [0.6, 0.92])
            writeFileSync(
              join(OUT, `${one.name}-${format}-${Math.round(share * 100)}.jpg`),
              Buffer.from(await stage.shot(0, one.seconds * share), 'base64')
            )
          expect(stage.problems(0), `${one.name} ${format}`).toEqual([])
          await stage.close()
          // No label of ours covers the page's words, in either shape.
          expect(codes, `${one.name} ${format}`).not.toContain('error:label_covers')
          if (one.sparse)
            expect(codes, `${one.name} ${format}`).toContain('warning:picture_leaves_empty')
        }
      }
      console.log(said.join('\n'))

      // A hand-written scene with a label on the page's headline is sent back.
      const hand = `<style>.v{position:absolute;inset:0;background:#fffbf3}.v img{position:absolute;left:0;top:0;width:100%}.l{position:absolute;left:14vw;top:21vh;padding:1.5vmin 3.8vmin;border-radius:10vmin;background:#b9530f;color:#fff;font:800 4.8vmin Georgia}</style><main class="v"><img alt="The bakery page" src="{{image:0}}"><div class="l">so your bread is warm</div></main><script>const tl = scene.timeline(); tl.from('.l', { opacity: 0, duration: .3 }, .2);</script>`
      const check = await checkScenePage(
        { html: hand, seconds: 3, images: [bakery.picture] },
        { width: 1920, height: 1080, look: sceneLook(LOOK, '') }
      )
      console.log(
        'hand-written',
        check.ok,
        check.findings.map((f) => `${f.code}: ${f.message}`).join(' | ')
      )
      expect(check.findings.map((f) => f.code)).toContain('label_covers')
      expect(check.ok).toBe(false)
    } finally {
      await browser.close()
    }
  }, 300_000)
})
