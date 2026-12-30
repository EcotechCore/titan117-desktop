// What the third paid run of 30 Dec 2026 showed (decisions §117.1), in the laptop's real
// browser: a captured part is cut to its content, an upright video shows the capture's
// phone twin, three plans side by side are whole in the frame, and one picture that
// several lines show is not the same card scene after scene. Run with
// `pnpm eval:video-scenes`. No model and no network; frames are kept in results/video.
import { mkdirSync, writeFileSync } from 'fs'
import { createServer } from 'http'
import type { AddressInfo } from 'net'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import { capturePart, launchLocalBrowser } from '../../src/engine/lib/marketing/brand'
import { areasFromWords } from '../../src/engine/lib/marketing/picture-areas'
import {
  familyOf,
  finishPictures,
  planScenes,
  sceneOf,
  unfilled,
  wholeZoom,
  type PlanArea
} from '../../src/engine/lib/marketing/scene-plan'
import { scenesForShape, twinOf } from '../../src/engine/lib/marketing/scene-shape'
import { checkVideo, timeline } from '../../src/engine/lib/marketing/video'
import { layoutFindings, smallCaptureFindings } from '../../src/engine/lib/marketing/video-review'
import { recognizeWords } from '../../src/engine/lib/ocr'
import type { TaskNet } from '../../src/engine/lib/web'
import { buildJob, videoPainter, type VideoLook } from '../../src/shared/video'

const OUT = join(__dirname, 'results', 'video', 'livelier')
const LOOK: VideoLook = {
  primary: '#2f7cf6',
  accent: '#2fb4f0',
  font: 'Segoe UI',
  name: 'Titan117',
  logo: ''
}

/** A page as the benchmark's sites are: a sparse section, and three plans side by side. */
const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Titan117</title>
<style>body{margin:0;font-family:Segoe UI,sans-serif;color:#101828} section{padding:72px 8vw;min-height:560px;box-sizing:border-box}
h1,h2{font-size:40px;margin:0 0 16px} p{font-size:18px;color:#475467;margin:0}
.plans{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:28px} .plan{border:1px solid #98a2b3;border-radius:12px;padding:20px}
.plan h3{margin:0 0 8px;font-size:22px;color:#fff} .plan p{color:#d0d5dd;font-size:15px}
@media (max-width:600px){.plans{grid-template-columns:1fr} h1,h2{font-size:30px}}</style>
<section><h1>Your AI team, on your laptop</h1><p>Titan runs the team and hands each part of a job to a specialist.</p></section>
<section id="how"><h2>How it works</h2><p>Install it, tell Titan the job in plain words, approve, and get the result.</p></section>
<section id="pricing" style="background:#0b1220;color:#fff"><h2 style="color:#fff">Simple pricing, local is free</h2><p style="color:#d0d5dd">Local models are free. Credits pay only for cloud models.</p>
<div class="plans"><div class="plan"><h3>Starter</h3><p>€15 a month, 1,500 credits.</p></div><div class="plan"><h3>Pro</h3><p>€25 a month, 3,000 credits.</p></div><div class="plan"><h3>Team</h3><p>€20 a seat, shared agents.</p></div></div></section>`

const areasOf = async (image: Buffer, width: number, height: number): Promise<PlanArea[]> =>
  areasFromWords(await recognizeWords(image), width, height)

describe('livelier videos, live (the third run of 30 Dec)', () => {
  mkdirSync(OUT, { recursive: true })

  it('cuts a part to its content, pairs it with a phone twin, and shows each shape its own', async () => {
    const server = createServer((_, res) => res.setHeader('content-type', 'text/html').end(PAGE))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
    const net = {
      check: async () => undefined,
      fetch,
      fetchOnce: fetch,
      sites: () => []
    } as unknown as TaskNet
    try {
      // A heading and one line: the section is 560 high on the page; the picture is its words.
      const how = await capturePart(url, { part: 'How it works' }, { net })
      writeFileSync(join(OUT, 'how-desktop.png'), how.image)
      console.log(`how it works, desktop: ${how.width}×${how.height}`)
      expect(how.found.startsWith('How it works')).toBe(true)
      expect(how.width).toBeLessThanOrEqual(2000)
      // Never a thin strip, and not the blank section: about a third of its height at most.
      expect(how.width / how.height).toBeLessThanOrEqual(3.1)
      expect(how.width / how.height).toBeGreaterThan(1.2)
      const howAreas = await areasOf(how.image, how.width, how.height)
      const words = howAreas.find((a) => /Install it/.test(a.name))!
      expect(words).toBeTruthy()
      // Its words fill the picture: more than half its width, where they were a quarter of the section.
      expect(Math.max(...howAreas.map((a) => a.area[0] + a.area[2]))).toBeGreaterThan(60)

      // Three plans: taken at the page's own size (no wider than 2,000 points), all of them in it.
      const desk = await capturePart(url, { part: 'Simple pricing' }, { net })
      const phone = await capturePart(url, { part: 'Simple pricing', size: 'phone' }, { net })
      writeFileSync(join(OUT, 'pricing-desktop.png'), desk.image)
      writeFileSync(join(OUT, 'pricing-phone.png'), phone.image)
      console.log(
        `pricing: desktop ${desk.width}×${desk.height}, phone ${phone.width}×${phone.height}`
      )
      expect(desk.width).toBeLessThanOrEqual(2000)
      expect(phone.width).toBeLessThanOrEqual(780)
      expect(phone.height).toBeGreaterThan(phone.width * 0.8)
      const DESK = 'marketing/brand/shots/home-simple-pricing-desktop.png'
      const PHONE = twinOf(DESK)!
      const deskAreas = await areasOf(desk.image, desk.width, desk.height)
      const phoneAreas = await areasOf(phone.image, phone.width, phone.height)
      const plans = ['Starter', 'Pro', 'Team'].map((name) =>
        deskAreas.find((a) => a.name.startsWith(name))!
      )
      expect(plans.every(Boolean)).toBe(true)
      // The camera on any plan leaves the other two whole in the frame.
      for (const plan of plans) {
        const wide = 100 / wholeZoom(plan, deskAreas)
        const mid = plan.area[0] + plan.area[2] / 2
        const left = Math.max(0, Math.min(100 - wide, mid - wide / 2))
        for (const other of deskAreas.filter((a) => Math.abs(a.area[1] - plan.area[1]) < 20)) {
          expect(other.area[0]).toBeGreaterThanOrEqual(left - 0.6)
          expect(other.area[0] + other.area[2]).toBeLessThanOrEqual(left + wide + 0.6)
        }
      }

      // The plan for four lines on the one picture: never the same layout twice in a row.
      const plan = planScenes(
        [
          { say: 'Simple pricing, and local is free.', shows: `the pricing part ${DESK}` },
          { say: 'Starter is fifteen euros a month.', shows: `the Starter plan in ${DESK}` },
          { say: 'Pro is twenty-five euros a month.', shows: `the Pro plan in ${DESK}` },
          { say: 'Team is twenty euros a seat.', shows: `the Team plan in ${DESK}` },
          { say: 'Pick a plan at Titan117.', shows: 'the ending: the name' }
        ],
        { name: 'Titan117', website: 'https://titan117.com' }
      )
      finishPictures(plan, new Map([[DESK, deskAreas]]))
      const families = plan.map(familyOf)
      console.log(`plan: ${families.join(' → ')}`)
      families.slice(1).forEach((family, i) => expect(family).not.toBe(families[i]))
      expect(plan.flatMap(unfilled)).toEqual([])
      const scenes = plan.map((p) => ({ ...sceneOf(p), seconds: 3 }))

      // Each shape its own picture: the desktop one in a wide video, the twin upright.
      const deps = {
        exists: async (path: string) => path === DESK || path === PHONE,
        areas: async (path: string) => (path === PHONE ? phoneAreas : deskAreas)
      }
      const images = new Map([
        [DESK, `data:image/png;base64,${desk.image.toString('base64')}`],
        [PHONE, `data:image/png;base64,${phone.image.toString('base64')}`]
      ])
      const sizes: Record<string, { width: number; height: number }> = {
        [DESK]: { width: desk.width, height: desk.height },
        [PHONE]: { width: phone.width, height: phone.height }
      }
      const browser = await launchLocalBrowser()
      try {
        for (const format of ['landscape', 'portrait'] as const) {
          const shaped = await scenesForShape(scenes, format, deps)
          const spec = checkVideo({ format, look: LOOK, title: 'Pricing', scenes: shaped })
          const shown = spec.scenes.flatMap((s) =>
            s.kind === 'image' ? [s.image] : s.kind === 'page' ? s.images : []
          )
          // Upright: the twin, in every scene that shows the capture. Wide: the desktop one.
          expect(new Set(shown)).toEqual(new Set([format === 'portrait' ? PHONE : DESK]))
          expect(layoutFindings(spec.scenes)).toEqual([])
          expect(smallCaptureFindings(spec.scenes, format, (path) => sizes[path])).toEqual([])
          // The picture scenes, as the video draws them, to look at.
          const timed = timeline(
            spec,
            spec.scenes.map(() => null)
          )
          const job = buildJob(spec, timed, { images, logo: '', audio: '' }, 0.5)
          const size =
            format === 'landscape' ? { width: 960, height: 540 } : { width: 540, height: 960 }
          const page = await browser.newPage({ viewport: size })
          await page.setContent('<canvas id="c"></canvas>')
          for (const [index, scene] of spec.scenes.entries()) {
            if (scene.kind !== 'image') continue
            await page.evaluate(
              async ({ painter, job, index }) => {
                const canvas = document.getElementById('c') as HTMLCanvasElement
                const w = window as unknown as { p?: Awaited<ReturnType<typeof videoPainter>> }
                w.p ??= await (new Function(`return (${painter})`)() as typeof videoPainter)(
                  job,
                  canvas
                )
                await w.p.seek(index, 2.4)
                w.p.draw(index, 2.4)
              },
              { painter: videoPainter.toString(), job, index }
            )
            writeFileSync(
              join(OUT, `pricing-${format}-scene${index + 1}.png`),
              await page.locator('#c').screenshot()
            )
          }
          await page.close()
        }

        // With no twin, an upright video shows a desktop capture closer in, not as a band:
        // about three fifths of its width at a time, large enough to read.
        const alone = checkVideo({
          format: 'portrait',
          look: LOOK,
          title: 'How',
          scenes: [{ kind: 'image', image: 'how.png', fill: true, seconds: 4 }]
        })
        expect(
          smallCaptureFindings(alone.scenes, 'portrait', () => ({
            width: how.width,
            height: how.height
          }))
        ).toEqual([])
        const job = buildJob(
          alone,
          timeline(alone, [null]),
          {
            images: new Map([['how.png', `data:image/png;base64,${how.image.toString('base64')}`]]),
            logo: '',
            audio: ''
          },
          0.5
        )
        const page = await browser.newPage({ viewport: { width: 540, height: 960 } })
        await page.setContent('<canvas id="c"></canvas>')
        const card = await page.evaluate(
          async ({ painter, job }) => {
            const canvas = document.getElementById('c') as HTMLCanvasElement
            const p = await (new Function(`return (${painter})`)() as typeof videoPainter)(
              job,
              canvas
            )
            await p.seek(0, 0.6)
            p.draw(0, 0.6)
            // How high the picture's card stands in the frame: rows that are not the ground.
            const ctx = canvas.getContext('2d')!
            const mid = Math.round(canvas.width / 2)
            const ground = [...ctx.getImageData(4, 4, 1, 1).data]
            let rows = 0
            for (let y = 0; y < canvas.height; y++) {
              const px = ctx.getImageData(mid, y, 1, 1).data
              if (
                Math.abs(px[0] - ground[0]) +
                  Math.abs(px[1] - ground[1]) +
                  Math.abs(px[2] - ground[2]) >
                40
              )
                rows++
            }
            return rows / canvas.height
          },
          { painter: videoPainter.toString(), job }
        )
        writeFileSync(join(OUT, 'how-portrait-alone.png'), await page.locator('#c').screenshot())
        console.log(
          `how it works alone, upright: the card is ${Math.round(card * 100)}% of the frame's height`
        )
        // Shown whole, this picture (three times as wide as high) would be a band a sixth of
        // the frame high; closer in, it is about a quarter, its words half as large again.
        expect(card).toBeGreaterThan(0.22)
      } finally {
        await browser.close()
      }
    } finally {
      server.close()
    }
  }, 240_000)
})
