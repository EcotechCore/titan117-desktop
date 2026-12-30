// What a video can be saved as, live (decisions §117.3): 60 frames a second,
// 4K, a GIF by our own writer, the designed scenes with no ground, and the
// captions as files. Drawn in the laptop's real Edge or Chrome. Run with
// `pnpm eval:video-scenes`. No model and no network; what is made is kept in
// results/video.
import { mkdirSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { openDb } from '../../src/engine/lib/db'
import { launchLocalBrowser } from '../../src/engine/lib/marketing/brand'
import { createMarketing } from '../../src/engine/lib/marketing/service'
import { createSpeechEngine } from '../../src/engine/lib/speech'
import {
  checkVideo,
  renderGif,
  renderOverlay,
  renderVideo,
  timeline,
  vp9KeepsAlpha,
  type VideoAssets
} from '../../src/engine/lib/marketing/video'
import { fillPartScene } from '../../src/engine/lib/marketing/video-parts'
import type { VideoLook } from '../../src/shared/video'

const OUT = join(__dirname, 'results', 'video')
const LOOK: VideoLook = {
  primary: '#2f7cf6',
  accent: '#2fb4f0',
  font: 'Segoe UI',
  name: 'Titan117',
  logo: ''
}

/** A ground of its own, words that arrive, and a green block in the corner to find. */
const PAGE = `<style>
  main{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 9vw}
  h1{font-size:11vmin;margin:0;line-height:1.05;animation:rise .5s cubic-bezier(.16,1,.3,1) both}
  .mark{position:absolute;right:0;top:0;width:12vw;height:12vh;background:#00c853}
  .bar{position:absolute;left:0;bottom:24vh;height:1.4vmin;background:var(--primary);animation:grow 3s linear both}
  @keyframes rise{from{opacity:0;transform:translateY(6vmin)}to{opacity:1;transform:none}}
  @keyframes grow{from{width:0}to{width:100vw}}
</style>
<main class="stage"><h1>Meet your AI team</h1><div class="mark"></div><div class="bar"></div></main>`

function made(look: Partial<VideoLook> & Record<string, unknown> = {}): {
  spec: ReturnType<typeof checkVideo>
  assets: VideoAssets
} {
  const spec = checkVideo({
    title: 'Formats',
    format: 'landscape',
    look: { ...LOOK, ...look },
    scenes: [
      { kind: 'title', heading: 'Titan117', text: 'Your AI team', seconds: 2 },
      { kind: 'page', html: PAGE, heading: 'The team', seconds: 3 }
    ]
  })
  const timed = timeline(
    spec,
    spec.scenes.map(() => null)
  )
  return { spec, assets: { images: new Map(), logo: '', voice: null, timed } }
}

/** Play an MP4 back in the browser and say what it is. */
async function probe(mp4: Buffer): Promise<{ width: number; height: number; duration: number }> {
  const browser = await launchLocalBrowser()
  try {
    const context = await browser.newContext()
    await context.route('**/*', (route) =>
      route.request().url().endsWith('/video.mp4')
        ? route.fulfill({ contentType: 'video/mp4', body: mp4 })
        : route.fulfill({ contentType: 'text/html', body: '<video muted></video>' })
    )
    const page = await context.newPage()
    await page.goto('https://probe.titan117.invalid/')
    return await page.evaluate(async () => {
      const el = document.querySelector('video')!
      el.src = URL.createObjectURL(await (await fetch('/video.mp4')).blob())
      await new Promise((resolve, reject) => {
        el.addEventListener('loadeddata', resolve, { once: true })
        el.addEventListener('error', () => reject(new Error('The made video can’t be played.')), {
          once: true
        })
      })
      return { width: el.videoWidth, height: el.videoHeight, duration: el.duration }
    })
  } finally {
    await browser.close()
  }
}

/** How many pictures an MP4's video track holds: the `stsz` box's count. */
function frameCount(mp4: Buffer): number {
  const at = mp4.indexOf(Buffer.from('stsz'))
  return at < 0 ? 0 : mp4.readUInt32BE(at + 12)
}

describe('what a video can be saved as, live (decisions §117.3)', () => {
  mkdirSync(OUT, { recursive: true })

  it('makes a video at 60 frames a second', async () => {
    // The same video at 30 first, to know what 60 costs.
    const usual = made()
    const before = Date.now()
    const plain = await renderVideo(usual.spec, usual.assets)
    console.log(
      `30 fps: ${plain.seconds} s in ${Date.now() - before} ms, ${(plain.mp4.length / 1e6).toFixed(2)} MB`
    )
    expect(plain.fps).toBe(30)
    expect(plain.fell).toBe('')
    expect(frameCount(plain.mp4)).toBe(150)
    const { spec, assets } = made({ fps: 60 })
    expect(spec.look.fps).toBe(60)
    const started = Date.now()
    const video = await renderVideo(spec, assets)
    const took = Date.now() - started
    writeFileSync(join(OUT, 'formats-60fps.mp4'), video.mp4)
    console.log(
      `60 fps: ${video.seconds} s in ${took} ms, ${video.width}x${video.height} at ${video.fps}, ${(video.mp4.length / 1e6).toFixed(2)} MB${video.fell ? `; ${video.fell}` : ''}`
    )
    const seen = await probe(video.mp4)
    expect(seen.width).toBe(1920)
    expect(seen.duration).toBeCloseTo(5, 1)
    // Twice the pictures where the browser can encode them; 30 a second and a line saying so where it can't.
    expect(frameCount(video.mp4)).toBe(5 * video.fps)
    if (video.fps === 30) expect(video.fell).toMatch(/60 frames/)
    else expect(video.fps).toBe(60)
  })

  it('makes a video in 4K where the browser can encode it, and at 1080p with a line where it can’t', async () => {
    const { spec, assets } = made({ size: '4k' })
    expect(spec.look.size).toBe('4k')
    const started = Date.now()
    const video = await renderVideo(spec, assets)
    const took = Date.now() - started
    writeFileSync(join(OUT, 'formats-4k.mp4'), video.mp4)
    console.log(
      `4K: ${video.seconds} s in ${took} ms, ${video.width}x${video.height} at ${video.fps}, ${(video.mp4.length / 1e6).toFixed(2)} MB${video.fell ? `; ${video.fell}` : ''}`
    )
    const seen = await probe(video.mp4)
    expect(seen.width).toBe(video.width)
    expect(seen.duration).toBeCloseTo(5, 1)
    if (video.fell) {
      expect(video.width).toBe(1920)
      expect(video.fell).toMatch(/4K/)
    } else {
      expect(video.width).toBe(3840)
      expect(video.height).toBe(2160)
    }
  })

  it('says whether this browser’s VP9 encoder keeps transparency', async () => {
    const browser = await launchLocalBrowser()
    try {
      const context = await browser.newContext()
      await context.route('**/*', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<p>probe</p>' })
      )
      const page = await context.newPage()
      await page.goto('https://probe.titan117.invalid/')
      const keeps = await page.evaluate(vp9KeepsAlpha)
      console.log(`VP9 with alpha "keep": ${keeps ? 'supported' : 'not supported'} here`)
      expect(typeof keeps).toBe('boolean')
    } finally {
      await browser.close()
    }
  })

  it('writes a GIF of a video with our own writer, and the browser can read it', async () => {
    const { spec, assets } = made()
    const started = Date.now()
    const gif = await renderGif(spec, assets)
    const took = Date.now() - started
    writeFileSync(join(OUT, 'formats.gif'), gif.gif)
    console.log(
      `GIF: ${gif.frames} pictures, ${gif.width}x${gif.height}, ${gif.seconds} s in ${took} ms, ${(gif.gif.length / 1e6).toFixed(2)} MB`
    )
    expect(gif.gif.subarray(0, 6).toString('latin1')).toBe('GIF89a')
    expect(gif.width).toBe(720)
    expect(gif.height).toBe(406)
    expect(gif.frames).toBe(75)
    expect(gif.cut).toBe(false)

    // The browser's own decoder reads every picture, and the green block is where the scene put it.
    const browser = await launchLocalBrowser()
    try {
      const context = await browser.newContext()
      await context.route('**/*', (route) =>
        route.request().url().endsWith('/video.gif')
          ? route.fulfill({ contentType: 'image/gif', body: gif.gif })
          : route.fulfill({ contentType: 'text/html', body: '<p>probe</p>' })
      )
      const page = await context.newPage()
      await page.goto('https://probe.titan117.invalid/')
      const seen = await page.evaluate(async () => {
        const decoder = new ImageDecoder({
          data: await (await fetch('/video.gif')).arrayBuffer(),
          type: 'image/gif'
        })
        await decoder.tracks.ready
        const track = decoder.tracks.selectedTrack!
        const canvas = document.createElement('canvas')
        const at = async (frameIndex: number): Promise<number[]> => {
          const { image } = await decoder.decode({ frameIndex })
          canvas.width = image.displayWidth
          canvas.height = image.displayHeight
          const ctx = canvas.getContext('2d')!
          ctx.drawImage(image, 0, 0)
          const d = ctx.getImageData(
            Math.round(canvas.width * 0.96),
            Math.round(canvas.height * 0.05),
            1,
            1
          ).data
          image.close()
          return [d[0], d[1], d[2]]
        }
        return {
          frames: track.frameCount,
          loops: track.repetitionCount,
          title: await at(15),
          scene: await at(60)
        }
      })
      console.log(seen)
      expect(seen.frames).toBe(75)
      const green = ([r, g, b]: number[]): boolean => g > 150 && r < 90 && b < 140
      expect(green(seen.title)).toBe(false)
      expect(green(seen.scene)).toBe(true)
    } finally {
      await browser.close()
    }
  })

  it('saves the designed scenes with no ground, as PNG pictures that keep what is see-through', async () => {
    // A ready part too: its ground is the kit's own `.stage`.
    const part = fillPartScene('headline-slam', { title: 'Ship it today' })
    const spec = checkVideo({
      title: 'Overlay',
      format: 'landscape',
      look: LOOK,
      scenes: [
        { kind: 'title', heading: 'Titan117', text: 'Your AI team', seconds: 2 },
        { kind: 'page', html: PAGE, heading: 'The team', seconds: 2 },
        { kind: 'page', html: part.html, heading: 'A part', seconds: 2 }
      ]
    })
    const timed = timeline(
      spec,
      spec.scenes.map(() => null)
    )
    const started = Date.now()
    const overlay = await renderOverlay(spec, {
      images: new Map(),
      logo: '',
      voice: null,
      timed
    })
    const took = Date.now() - started
    writeFileSync(join(OUT, 'formats-overlay.zip'), overlay.zip)
    console.log(
      `overlay: ${overlay.frames} pictures in ${took} ms, ${(overlay.zip.length / 1e6).toFixed(2)} MB`
    )
    expect(overlay.scenes).toEqual([2, 3])
    expect(overlay.others).toBe(1)
    expect(overlay.frames).toBe(120)
    const files = unzipSync(new Uint8Array(overlay.zip))
    const names = Object.keys(files).sort()
    expect(names).toContain('read-me.txt')
    expect(names).toContain('scene-02/scene-02-0001.png')
    expect(names).toContain('scene-03/scene-03-0060.png')
    expect(Buffer.from(files['read-me.txt']).toString('utf8')).toMatch(/1920 x 1080, 30 pictures/)

    const browser = await launchLocalBrowser()
    try {
      const context = await browser.newContext()
      const pictures: Record<string, Uint8Array> = {
        '/own.png': files['scene-02/scene-02-0045.png'],
        '/part.png': files['scene-03/scene-03-0045.png']
      }
      await context.route('**/*', (route) => {
        const picture = pictures[new URL(route.request().url()).pathname]
        return picture
          ? route.fulfill({ contentType: 'image/png', body: Buffer.from(picture) })
          : route.fulfill({ contentType: 'text/html', body: '<p>probe</p>' })
      })
      const page = await context.newPage()
      await page.goto('https://probe.titan117.invalid/')
      const seen = await page.evaluate(async () => {
        const read = async (
          path: string
        ): Promise<{
          w: number
          clear: number
          solid: number
          corner: number[]
          low: number[]
        }> => {
          const bitmap = await createImageBitmap(await (await fetch(path)).blob())
          const canvas = document.createElement('canvas')
          canvas.width = bitmap.width
          canvas.height = bitmap.height
          const ctx = canvas.getContext('2d')!
          ctx.drawImage(bitmap, 0, 0)
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
          let clear = 0
          let solid = 0
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] === 0) clear++
            else if (data[i] === 255) solid++
          }
          const px = (x: number, y: number): number[] => [
            ...ctx.getImageData(Math.round(canvas.width * x), Math.round(canvas.height * y), 1, 1)
              .data
          ]
          return {
            w: canvas.width,
            clear: clear / (data.length / 4),
            solid: solid / (data.length / 4),
            corner: px(0.96, 0.05),
            low: px(0.5, 0.93)
          }
        }
        return { own: await read('/own.png'), part: await read('/part.png') }
      })
      console.log(seen)
      expect(seen.own.w).toBe(1920)
      // The ground is see-through; the green block and the words are not.
      expect(seen.own.low[3]).toBe(0)
      expect(seen.own.corner[3]).toBe(255)
      expect(seen.own.corner[1]).toBeGreaterThan(150)
      expect(seen.own.clear).toBeGreaterThan(0.5)
      expect(seen.own.solid).toBeGreaterThan(0.02)
      // A ready part's ground goes too, and its words stay.
      expect(seen.part.clear).toBeGreaterThan(0.2)
      expect(seen.part.solid).toBeGreaterThan(0.005)
    } finally {
      await browser.close()
    }
  })

  it('gives a spoken video its captions as two files, in the groups the video shows', async () => {
    const marketing = createMarketing({
      db: openDb(':memory:'),
      onChange: () => undefined,
      speech: createSpeechEngine({
        modelsDir: join(tmpdir(), 'titan117-none'),
        scratchDir: join(tmpdir(), 'titan117-speech-test')
      })
    })
    const none = async (): Promise<Buffer> => {
      throw new Error('no files here')
    }
    const video = await marketing.video(
      checkVideo({
        title: 'Captions',
        format: 'landscape',
        voiceover: true,
        look: { ...LOOK, voice: 'laptop' },
        scenes: [
          {
            kind: 'title',
            heading: 'Titan117',
            text: 'Your AI team',
            say: 'Meet your AI team. Twelve agents that work on your laptop.'
          },
          { kind: 'outro', heading: 'Download Titan117', url: 'titan117.com', say: 'Try it today.' }
        ]
      }),
      none
    )
    // A laptop with no voice makes a silent video, and then there is nothing to caption.
    if (!video.voiced) {
      expect(video.captions).toBeNull()
      console.log('no voice on this laptop: no caption files')
      return
    }
    writeFileSync(join(OUT, 'formats-captions.vtt'), video.captions!.vtt)
    writeFileSync(join(OUT, 'formats-captions.srt'), video.captions!.srt)
    console.log(video.captions!.vtt)
    expect(video.captions!.vtt.startsWith('WEBVTT\n\n1\n00:00:00.')).toBe(true)
    expect(video.captions!.srt).toMatch(/^1\n00:00:00,\d{3} --> 00:00:0\d,\d{3}\n/)
    expect(video.captions!.lines).toBeGreaterThanOrEqual(3)
    expect(video.captions!.vtt).toContain('Try it today.')
  })
})
