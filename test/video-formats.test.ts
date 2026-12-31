// What a video can be saved as (decisions §117.3): caption files, 60 frames a
// second, 4K, a GIF by our own writer, and the designed scenes with no ground.
// The drawing itself is tried in a real browser by `pnpm eval:video-scenes`.
import { describe, expect, it } from 'vitest'

import { gifEncoder, writeGif } from '../src/engine/lib/marketing/gif'
import { sceneDocument } from '../src/engine/lib/marketing/scene-host'
import { checkVideo, h264Codec, pageJob, timeline } from '../src/engine/lib/marketing/video'
import { alsoOf } from '../src/engine/tools/marketing'
import {
  buildJob,
  captionFiles,
  captionGroups,
  fpsOf,
  sizeOf,
  type TimedScene,
  type VideoSpec
} from '../src/shared/video'

const SCENES = [
  {
    kind: 'title',
    heading: 'Titan117',
    text: 'Your AI team',
    say: 'Meet your AI team. Twelve agents that work on your laptop.'
  },
  { kind: 'outro', heading: 'Download Titan117', url: 'titan117.com', say: 'Try it today.' }
]

function spoken(extra: Record<string, unknown> = {}): { spec: VideoSpec; timed: TimedScene[] } {
  const spec = checkVideo({ title: 'Promo', voiceover: true, scenes: SCENES, ...extra })
  return { spec, timed: timeline(spec, [3.2, 1.1]) }
}

describe('caption files (decisions §117.3)', () => {
  it('writes the groups the video shows, timed the same, as WebVTT and SRT', () => {
    const { spec, timed } = spoken()
    const files = captionFiles(spec, timed)!
    const shown = timed.flatMap(({ scene, voice }) =>
      captionGroups(scene.say, voice!.at, voice!.seconds, voice!.words)
    )
    expect(files.lines).toBe(shown.length)
    expect(files.vtt.startsWith('WEBVTT\n\n1\n00:00:00.350 --> ')).toBe(true)
    expect(files.srt.startsWith('1\n00:00:00,350 --> ')).toBe(true)
    // Every group is there, in order, in both files.
    let at = 0
    for (const group of shown) {
      const found = files.vtt.indexOf(`\n${group.text}\n`, at)
      expect(found).toBeGreaterThan(at - 1)
      at = found
      expect(files.srt).toContain(`\n${group.text}\n`)
    }
    // The second scene's line starts when its voice does: the first scene, then the lead.
    const second = timed[1].voice!.at
    const clock = `00:00:0${Math.floor(second)}.${String(Math.round((second % 1) * 1000)).padStart(3, '0')}`
    expect(files.vtt).toContain(`${clock} --> `)
    expect(files.srt).toContain(`${clock.replace('.', ',')} --> `)
    // SRT has no header and numbers from 1; both end with a line break.
    expect(files.srt).not.toContain('WEBVTT')
    expect(files.vtt.endsWith('\n')).toBe(true)
    expect(files.srt.split('\n\n').length).toBe(shown.length)
  })

  it('gives none when captions are off, nothing is said, or there is no voice', () => {
    const { spec, timed } = spoken()
    expect(captionFiles({ ...spec, captions: false }, timed)).toBeNull()
    expect(captionFiles({ ...spec, voiceover: false }, timed)).toBeNull()
    const silent = checkVideo({ title: 'Promo', voiceover: true, scenes: SCENES })
    expect(captionFiles(silent, timeline(silent, [null, null]))).toBeNull()
  })

  it('keeps what is said from reading as a tag or a timing line, and counts past an hour', () => {
    const spec = checkVideo({
      title: 'Promo',
      voiceover: true,
      scenes: [{ kind: 'title', heading: 'Titan117', say: 'Faster <b>now</b> --> today.' }]
    })
    const timed = timeline(spec, [2])
    timed[0].voice!.at = 3723.5
    const files = captionFiles(spec, timed)!
    expect(files.vtt).toContain('01:02:03.500 --> ')
    expect(files.vtt).not.toMatch(/<b>|now<\/b> -->/)
    expect(files.vtt.match(/-->/g)!.length).toBe(files.lines)
  })
})

describe('60 frames a second and 4K (decisions §117.3)', () => {
  it('are on a video only when chosen', () => {
    expect(checkVideo({ scenes: SCENES }).look).not.toHaveProperty('fps')
    expect(checkVideo({ scenes: SCENES }).look).not.toHaveProperty('size')
    expect(checkVideo({ scenes: SCENES, look: { fps: 60, size: '4K' } }).look).toMatchObject({
      fps: 60,
      size: '4k'
    })
    // Anything else is the usual video.
    const odd = checkVideo({ scenes: SCENES, look: { fps: 24, size: '8k' } }).look
    expect(fpsOf(odd)).toBe(30)
    expect(sizeOf(odd)).toBe('hd')
    expect(odd).not.toHaveProperty('fps')
  })

  it('draw the same scenes at twice the size, with more data for more pictures', () => {
    const media = { images: new Map<string, string>(), logo: '', audio: '' }
    const make = (
      look: Record<string, unknown>,
      format = 'landscape'
    ): ReturnType<typeof buildJob> => {
      const spec = checkVideo({ scenes: SCENES, format, look })
      return buildJob(spec, timeline(spec, [null, null]), media)
    }
    const hd = make({})
    expect([hd.width, hd.height, hd.fps, hd.bitrate]).toEqual([1920, 1080, 30, 6_000_000])
    const smooth = make({ fps: 60 })
    expect([smooth.width, smooth.fps, smooth.bitrate]).toEqual([1920, 60, 9_000_000])
    const big = make({ size: '4k' })
    expect([big.width, big.height, big.fps, big.bitrate]).toEqual([3840, 2160, 30, 24_000_000])
    expect([make({ size: '4k' }, 'portrait').width, make({ size: '4k' }, 'square').height]).toEqual(
      [2160, 2160]
    )
    // The same moments either way: a scene starts and ends where it did.
    expect(big.scenes.map((s) => [s.start, s.seconds])).toEqual(
      hd.scenes.map((s) => [s.start, s.seconds])
    )
    // The editor's preview says its own size, and a 4K video is previewed no larger.
    const spec = checkVideo({ scenes: SCENES, look: { size: '4k' } })
    expect(buildJob(spec, timeline(spec, [null, null]), media, 0.5).width).toBe(960)
  })

  it('ask for the H.264 level the picture needs', () => {
    expect(h264Codec(1920, 1080, 30)).toBe('avc1.640028')
    expect(h264Codec(1080, 1920, 30)).toBe('avc1.640028')
    expect(h264Codec(1920, 1080, 60)).toBe('avc1.64002a')
    expect(h264Codec(3840, 2160, 30)).toBe('avc1.640033')
    expect(h264Codec(2160, 2160, 30)).toBe('avc1.640033')
    expect(h264Codec(3840, 2160, 60)).toBe('avc1.640034')
    const spec = checkVideo({ scenes: SCENES, look: { size: '4k', fps: 60 } })
    const job = pageJob(spec, {
      images: new Map(),
      logo: '',
      voice: null,
      timed: timeline(spec, [null, null])
    })
    expect(job.codec).toBe('avc1.640034')
  })

  it('keep every scene on whole frames at both rates', () => {
    const spec = checkVideo({ scenes: SCENES, voiceover: true, look: { fps: 60 } })
    for (const { start, seconds } of timeline(spec, [3.217, 1.133])) {
      expect(Math.abs(start * 30 - Math.round(start * 30))).toBeLessThan(1e-6)
      expect(Math.abs(seconds * 60 - Math.round(seconds * 60))).toBeLessThan(1e-6)
    }
  })
})

// ---------------------------------------------------------------- reading a GIF back

interface ReadGif {
  width: number
  height: number
  loops: boolean
  delays: number[]
  /** Each frame as it is shown: red, green, blue for every pixel. */
  frames: Uint8Array[]
}

/** A small GIF reader, written apart from the writer, to read back what it wrote. */
function readGif(file: Uint8Array): ReadGif {
  const text = (from: number, to: number): string => String.fromCharCode(...file.subarray(from, to))
  expect(text(0, 6)).toBe('GIF89a')
  const width = file[6] | (file[7] << 8)
  const height = file[8] | (file[9] << 8)
  expect(file[10] & 0x80).toBe(0x80)
  const palette = file.subarray(13, 13 + 3 * (2 << (file[10] & 7)))
  let at = 13 + palette.length
  const canvas = new Uint8Array(width * height * 3)
  const frames: Uint8Array[] = []
  const delays: number[] = []
  let loops = false
  let clear = -1
  const blocks = (): Uint8Array => {
    const parts: number[] = []
    while (file[at]) {
      for (let i = 1; i <= file[at]; i++) parts.push(file[at + i])
      at += file[at] + 1
    }
    at++
    return Uint8Array.from(parts)
  }
  while (file[at] !== 0x3b) {
    if (file[at] === 0x21 && file[at + 1] === 0xf9) {
      clear = file[at + 3] & 1 ? file[at + 6] : -1
      // Kept as it is for the next frame: the writer never asks for anything else.
      expect((file[at + 3] >> 2) & 7).toBe(1)
      delays.push(file[at + 4] | (file[at + 5] << 8))
      at += 8
    } else if (file[at] === 0x21) {
      if (text(at + 3, at + 14) === 'NETSCAPE2.0') loops = true
      at += 2
      blocks()
    } else {
      expect(file[at]).toBe(0x2c)
      const left = file[at + 1] | (file[at + 2] << 8)
      const top = file[at + 3] | (file[at + 4] << 8)
      const w = file[at + 5] | (file[at + 6] << 8)
      const h = file[at + 7] | (file[at + 8] << 8)
      expect(file[at + 9]).toBe(0)
      const min = file[at + 10]
      at += 11
      const data = blocks()
      // LZW, the way the standard describes it.
      const out: number[] = []
      let table: number[][] = []
      const reset = (): void => {
        table = []
        for (let i = 0; i < 1 << min; i++) table.push([i])
        table.push([], [])
      }
      reset()
      let size = min + 1
      let held = 0
      let bits = 0
      let before: number[] | null = null
      for (let i = 0; i < data.length;) {
        while (bits < size && i < data.length) {
          held |= data[i++] << bits
          bits += 8
        }
        if (bits < size) break
        const code = held & ((1 << size) - 1)
        held >>>= size
        bits -= size
        if (code === 1 << min) {
          reset()
          size = min + 1
          before = null
          continue
        }
        if (code === (1 << min) + 1) break
        let entry: number[]
        if (code < table.length) entry = table[code]
        else {
          expect(code).toBe(table.length)
          entry = [...before!, before![0]]
        }
        out.push(...entry)
        if (before && table.length < 4096) table.push([...before, entry[0]])
        if (table.length === 1 << size && size < 12) size++
        before = entry
      }
      expect(out.length).toBe(w * h)
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const index = out[y * w + x]
          if (index === clear) continue
          const p = ((top + y) * width + left + x) * 3
          canvas[p] = palette[index * 3]
          canvas[p + 1] = palette[index * 3 + 1]
          canvas[p + 2] = palette[index * 3 + 2]
        }
      frames.push(canvas.slice())
      clear = -1
    }
  }
  expect(at).toBe(file.length - 1)
  return { width, height, loops, delays, frames }
}

/** A colour a palette of 5 bits a channel holds exactly. */
const exact = (v: number): number => ((v >> 3) << 3) | (v >> 5)

function picture(
  width: number,
  height: number,
  colour: (x: number, y: number) => [number, number, number]
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b] = colour(x, y)
      rgba.set([exact(r), exact(g), exact(b), 255], (y * width + x) * 4)
    }
  return rgba
}

const rgbOf = (rgba: Uint8Array): Uint8Array => {
  const out = new Uint8Array((rgba.length / 4) * 3)
  for (let i = 0, o = 0; i < rgba.length; i += 4, o += 3) out.set(rgba.subarray(i, i + 3), o)
  return out
}

describe('a GIF by our own writer (decisions §117.3)', () => {
  it('writes frames a reader gets back pixel for pixel, timed, looping', () => {
    const W = 24
    const H = 14
    // A dark ground with a block that moves two pixels a frame, then a frame where nothing changes.
    const frame = (n: number): Uint8Array =>
      picture(W, H, (x, y) =>
        x >= 2 + n * 2 && x < 8 + n * 2 && y >= 4 && y < 10 ? [47, 124, 246] : [16, 24, 40]
      )
    const frames = [frame(0), frame(1), frame(2), frame(2), frame(3)]
    const gif = readGif(writeGif(frames, W, H, 15))
    expect([gif.width, gif.height, gif.loops]).toEqual([W, H, true])
    expect(gif.frames.length).toBe(5)
    frames.forEach((rgba, i) => expect([...gif.frames[i]]).toEqual([...rgbOf(rgba)]))
    // 15 a second in hundredths: 7, 6, 7, 7, 6: a second is a hundred.
    expect(gif.delays).toEqual([7, 6, 7, 7, 6])
    expect(gif.delays.reduce((a, b) => a + b, 0)).toBe(33)
  })

  it('writes only the part that changed', () => {
    const W = 200
    const H = 120
    const ground = picture(W, H, (x, y) => [x, y, 90])
    const moved = ground.slice()
    moved.set([exact(255), exact(255), exact(255), 255], (60 * W + 100) * 4)
    const one = writeGif([ground], W, H, 15).length
    const two = writeGif([ground, moved], W, H, 15).length
    // The second frame is one pixel in a box of one.
    expect(two - one).toBeLessThan(40)
    const still = writeGif([ground, ground, ground], W, H, 15)
    expect(readGif(still).frames.length).toBe(3)
    expect(still.length - one).toBeLessThan(80)
  })

  it('holds a busy picture: the code table fills, is emptied and fills again', () => {
    const W = 160
    const H = 120
    // 200 colours in an order with no pattern: far more than 4,096 strings of codes.
    let seed = 12345
    const next = (): number => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 16
    const noise = picture(W, H, () => {
      const c = next() % 200
      return [(c % 8) * 32, ((c >> 3) % 5) * 48, (c >> 5) * 32]
    })
    const gif = readGif(writeGif([noise], W, H, 15))
    expect([...gif.frames[0]]).toEqual([...rgbOf(noise)])
  })

  it('keeps to 255 colours and takes the nearest for the rest', () => {
    const W = 64
    const H = 64
    // 4,096 colours: more than a GIF holds.
    const many = picture(W, H, (x, y) => [x * 4, y * 4, (x + y) * 2])
    const gif = readGif(writeGif([many], W, H, 15))
    const colours = new Set<number>()
    let off = 0
    const want = rgbOf(many)
    for (let i = 0; i < want.length; i += 3) {
      colours.add((gif.frames[0][i] << 16) | (gif.frames[0][i + 1] << 8) | gif.frames[0][i + 2])
      off += Math.abs(gif.frames[0][i] - want[i]) + Math.abs(gif.frames[0][i + 1] - want[i + 1])
    }
    expect(colours.size).toBeLessThanOrEqual(255)
    expect(colours.size).toBeGreaterThan(200)
    // Close to what was asked: under a twentieth of the range a channel, on average.
    expect(off / (W * H * 2)).toBeLessThan(13)
  })

  it('hands the file over in parts as it goes, and ends it once', () => {
    const encoder = gifEncoder(8, 8, 15)
    const red = picture(8, 8, () => [255, 0, 0])
    encoder.sample(red)
    encoder.add(red)
    const first = encoder.take()
    expect(Buffer.concat(first).subarray(0, 6).toString('latin1')).toBe('GIF89a')
    expect(encoder.take()).toEqual([])
    encoder.add(picture(8, 8, () => [0, 0, 255]))
    encoder.finish()
    encoder.finish()
    const rest = encoder.take()
    const file = Buffer.concat([...first, ...rest])
    expect(file[file.length - 1]).toBe(0x3b)
    expect(encoder.frames()).toBe(2)
    // A colour the palette never saw takes the nearest it has: there is only red.
    expect([...readGif(file).frames[1].subarray(0, 3)]).toEqual([255, 0, 0])
  })
})

describe('designed scenes with no ground, and the other files asked for (decisions §117.3)', () => {
  const info = {
    width: 1920,
    height: 1080,
    seconds: 3,
    fps: 30,
    images: [],
    beats: [],
    look: {
      primary: '#2f7cf6',
      onPrimary: '#ffffff',
      accent: '#2fb4f0',
      dark: '#101828',
      light: '#f8f8f6',
      font: '',
      name: 'Titan117',
      logo: ''
    }
  }

  it('takes the ground away only when asked, after everything the scene wrote', () => {
    const html = '<style>.stage{background:red}</style><main class="stage"><h1>Hello</h1></main>'
    expect(sceneDocument(html, info)).not.toContain('transparent!important')
    const clear = sceneDocument(html, { ...info, clear: true })
    expect(clear).toContain(
      'html,body,.stage,.view,[data-ground]{background:transparent!important}'
    )
    expect(clear.indexOf('transparent!important')).toBeGreaterThan(clear.indexOf('background:red'))
  })

  it('reads "also" as a short list of known files', () => {
    expect(alsoOf(undefined)).toEqual({ gif: false, overlay: false })
    expect(alsoOf(['GIF', ' overlay '])).toEqual({ gif: true, overlay: true })
    expect(alsoOf('gif')).toEqual({ gif: true, overlay: false })
    expect(alsoOf(['webm', 4, null])).toEqual({ gif: false, overlay: false })
  })
})
