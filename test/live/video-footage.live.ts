// Own footage, live (decisions §117.4): a short clip is made in code (a green
// ground with a tone), then a video plays one piece of it, lays a ready part
// over the next piece and keeps the clip's own sound. The video that comes out
// is played back in the laptop's real Edge or Chrome and looked at and listened
// to. Run with `pnpm eval:video-scenes`. No model and no network; what is made
// is kept in results/video.
import { mkdirSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import { openDb } from '../../src/engine/lib/db'
import { launchLocalBrowser } from '../../src/engine/lib/marketing/brand'
import { readClips } from '../../src/engine/lib/marketing/music'
import { createMarketing } from '../../src/engine/lib/marketing/service'
import { createSpeechEngine } from '../../src/engine/lib/speech'
import { checkVideo, renderVideo, timeline } from '../../src/engine/lib/marketing/video'
import { AUDIO_RATE, type VideoLook } from '../../src/shared/video'

const OUT = join(__dirname, 'results', 'video')
const LOOK: VideoLook = {
  primary: '#2f7cf6',
  accent: '#2fb4f0',
  font: 'Segoe UI',
  name: 'Titan117',
  logo: ''
}
const CLIP_SECONDS = 5

/** A clip made in code: a green frame with a white block that crosses it, and a tone. */
async function makeClip(): Promise<Buffer> {
  const spec = checkVideo({
    title: 'Clip',
    format: 'landscape',
    captions: false,
    look: LOOK,
    scenes: [
      {
        kind: 'page',
        heading: 'Footage',
        seconds: CLIP_SECONDS,
        html: `<style>main{position:absolute;inset:0;background:#00c853}
          i{position:absolute;top:8vh;left:0;width:6vw;height:6vh;background:#fff;animation:go ${CLIP_SECONDS}s linear both}
          @keyframes go{to{left:94vw}}</style><main><i></i></main>`
      }
    ]
  })
  const timed = timeline(spec, [null])
  // A steady tone, a third of full: the clip's "voice".
  const voice = new Float32Array(CLIP_SECONDS * AUDIO_RATE)
  for (let i = 0; i < voice.length; i++)
    voice[i] = 0.33 * Math.sin((2 * Math.PI * 440 * i) / AUDIO_RATE)
  const clip = await renderVideo(spec, { images: new Map(), logo: '', voice, timed })
  expect(clip.sound).toBe(true)
  return clip.mp4
}

interface Seen {
  duration: number
  /** The colour at a point of the frame at a moment: red, green, blue. */
  pixels: number[][]
  /** How loud each second of the sound is (root mean square); empty with no sound. */
  loud: number[]
  /** The frame at the last moment looked at, as a JPEG in base64: kept to look at by eye. */
  frames: string[]
}

/** Play a made video back: its colours at some points and moments, and how loud each second is. */
async function watch(mp4: Buffer, looks: { t: number; x: number; y: number }[]): Promise<Seen> {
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
    return await page.evaluate(async (asked) => {
      const bytes = await (await fetch('/video.mp4')).arrayBuffer()
      const el = document.querySelector('video')!
      el.src = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }))
      await new Promise((resolve, reject) => {
        el.addEventListener('loadeddata', resolve, { once: true })
        el.addEventListener('error', () => reject(new Error('The made video can’t be played.')), {
          once: true
        })
      })
      const canvas = document.createElement('canvas')
      canvas.width = el.videoWidth
      canvas.height = el.videoHeight
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      const pixels: number[][] = []
      const frames: Record<string, string> = {}
      for (const look of asked) {
        // The picture of that moment is there once the browser has shown it, not when the seek ends.
        if (Math.abs(el.currentTime - look.t) > 0.001)
          await new Promise<void>((resolve) => {
            el.requestVideoFrameCallback(() => resolve())
            setTimeout(resolve, 3000)
            el.currentTime = look.t
          })
        ctx.drawImage(el, 0, 0)
        const d = ctx.getImageData(
          Math.round(look.x * canvas.width),
          Math.round(look.y * canvas.height),
          1,
          1
        ).data
        pixels.push([d[0], d[1], d[2]])
        frames[String(look.t)] = canvas.toDataURL('image/jpeg', 0.85).split(',')[1]
      }
      let loud: number[] = []
      try {
        const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes)
        const data = sound.getChannelData(0)
        for (let s = 0; s + 48000 <= data.length; s += 48000) {
          let sum = 0
          for (let i = s; i < s + 48000; i++) sum += data[i] * data[i]
          loud.push(Math.sqrt(sum / 48000))
        }
      } catch {
        loud = []
      }
      return { duration: el.duration, pixels, loud, frames: Object.values(frames) }
    }, looks)
  } finally {
    await browser.close()
  }
}

const green = (p: number[]): boolean => p[1] > 150 && p[0] < 90 && p[2] < 140

describe('own footage, live (decisions §117.4)', () => {
  mkdirSync(OUT, { recursive: true })

  it('plays a piece of a clip, lays a part over the next piece and keeps the clip’s sound', async () => {
    const clip = await makeClip()
    writeFileSync(join(OUT, 'footage-clip.mp4'), clip)

    // The browser says how long it is and reads its sound.
    const [read] = await readClips([{ bytes: clip, type: 'video/mp4', sound: true }])
    console.log('clip read:', read.seconds.toFixed(2), 's; sound', read.sound?.length)
    expect(read.seconds).toBeGreaterThan(CLIP_SECONDS - 0.2)
    expect(read.seconds).toBeLessThan(CLIP_SECONDS + 0.2)
    expect(read.sound).not.toBeNull()

    const marketing = createMarketing({
      db: openDb(':memory:'),
      onChange: () => undefined,
      speech: createSpeechEngine({
        modelsDir: join(tmpdir(), 'titan117-none'),
        scratchDir: join(tmpdir(), 'titan117-speech-test')
      })
    })
    const load = async (path: string): Promise<Buffer> => {
      if (path === 'clips/talk.mp4') return clip
      throw new Error(`no file ${path}`)
    }
    const scenes = (sound: 'keep' | 'off'): unknown[] => [
      // One file, two pieces: the first plain, the second with a name over it.
      { kind: 'clip', video: 'clips/talk.mp4', from: 0, to: 2, sound },
      {
        part: 'lower-third',
        fill: { name: 'Ana Popescu', role: 'Owner, Sunrise Bakery' },
        under: 'clips/talk.mp4',
        from: 2,
        seconds: 2,
        sound
      },
      { kind: 'title', heading: 'After the clip', seconds: 2 }
    ]
    const spec = checkVideo({
      title: 'Footage',
      format: 'landscape',
      captions: false,
      look: LOOK,
      scenes: scenes('keep')
    })

    // The review finds nothing wrong with the footage itself.
    const review = await marketing.review(spec, load)
    const codes = review.findings.map((f) => f.code)
    console.log('review:', codes)
    expect(codes.filter((c) => c.startsWith('clip_') || c === 'two_voices')).toEqual([])

    const before = Date.now()
    const video = await marketing.video(spec, load)
    console.log(
      `made in ${((Date.now() - before) / 1000).toFixed(1)} s: ${video.seconds} s, ${(video.mp4.length / 1_000_000).toFixed(2)} MB`
    )
    writeFileSync(join(OUT, 'footage-over.mp4'), video.mp4)
    expect(video.sound).toBe(true)
    expect(video.seconds).toBeCloseTo(6, 1)

    const seen = await watch(video.mp4, [
      // The clip alone: its green in the middle and at the lower left.
      { t: 1, x: 0.5, y: 0.5 },
      { t: 1, x: 0.12, y: 0.62 },
      // With the part over it: the clip still shows in the middle and at the top right…
      { t: 3.5, x: 0.5, y: 0.3 },
      { t: 3.5, x: 0.9, y: 0.5 },
      // …and the name's dark plate covers it at the lower left.
      { t: 3.5, x: 0.12, y: 0.62 },
      // After the clip, the title's own ground.
      { t: 5.5, x: 0.9, y: 0.5 }
    ])
    console.log(
      'pixels:',
      JSON.stringify(seen.pixels),
      'loud:',
      seen.loud.map((v) => v.toFixed(3))
    )
    seen.frames.forEach((jpeg, i) =>
      writeFileSync(join(OUT, `footage-over-${i + 1}.jpg`), Buffer.from(jpeg, 'base64'))
    )
    expect(seen.duration).toBeCloseTo(6, 0)
    expect(green(seen.pixels[0])).toBe(true)
    expect(green(seen.pixels[1])).toBe(true)
    expect(green(seen.pixels[2])).toBe(true)
    expect(green(seen.pixels[3])).toBe(true)
    expect(green(seen.pixels[4])).toBe(false)
    expect(Math.max(...seen.pixels[4])).toBeLessThan(90)
    expect(green(seen.pixels[5])).toBe(false)
    // The clip's tone is heard through both of its pieces, with no gap at the cut, and not after.
    expect(seen.loud.length).toBeGreaterThanOrEqual(5)
    for (const second of [0, 1, 2, 3]) expect(seen.loud[second]).toBeGreaterThan(0.15)
    expect(seen.loud[4]).toBeLessThan(0.02)

    // The same video with the clip's sound off has no sound at all.
    const quiet = await marketing.video(
      checkVideo({ title: 'Quiet', captions: false, look: LOOK, scenes: scenes('off') }),
      load
    )
    expect(quiet.sound).toBe(false)

    // A piece that starts past the end of the clip is sent back, with the number to set.
    const late = await marketing.review(
      checkVideo({
        title: 'Late',
        captions: false,
        look: LOOK,
        scenes: [{ kind: 'clip', video: 'clips/talk.mp4', from: 4, seconds: 3 }]
      }),
      load
    )
    const past = late.findings.find((f) => f.code === 'clip_past_end')
    console.log('late:', past?.message, '|', past?.fix)
    expect(past?.rank).toBe('must')
    expect(past?.fix).toContain('Set "from": ')
  })
})
