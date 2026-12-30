// The shape of a video, live (decisions §117.8): a short video with known cuts
// is made by our own renderer, then read back by video_like's reader in the
// laptop's real Edge or Chrome. The cuts must be found within a quarter second
// and the script handed back must have a line a shot. Run with
// `pnpm eval:video-scenes`. No model and no network.
import { mkdirSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import { openDb } from '../../src/engine/lib/db'
import { createMarketing } from '../../src/engine/lib/marketing/service'
import { createSpeechEngine } from '../../src/engine/lib/speech'
import { checkVideo, renderVideo, timeline } from '../../src/engine/lib/marketing/video'
import { describeLike, planLike } from '../../src/engine/lib/marketing/video-like'
import { AUDIO_RATE, type VideoLook } from '../../src/shared/video'

const OUT = join(__dirname, 'results', 'video')
const LOOK: VideoLook = {
  primary: '#2f7cf6',
  accent: '#2fb4f0',
  font: 'Segoe UI',
  name: 'Titan117',
  logo: '',
  transition: 'cut',
  music: 'none'
} as VideoLook

const ground = (colour: string, seconds: number, inner = ''): Record<string, unknown> => ({
  kind: 'page',
  heading: 'Shot',
  seconds,
  html: `<style>main{position:absolute;inset:0;background:${colour}}${inner}</style><main><i></i><b>Fresh bread at seven</b></main>`
})

describe('the shape of a video, live (decisions §117.8)', () => {
  mkdirSync(OUT, { recursive: true })

  it('finds the cuts of a video we made and hands back a line a shot', async () => {
    const spec = checkVideo({
      title: 'Reference',
      format: 'landscape',
      captions: false,
      sound_effects: false,
      look: LOOK,
      scenes: [
        // Words on a dark ground, still.
        ground(
          '#0b1020',
          2,
          'b{position:absolute;left:8vw;top:40vh;font:700 9vh Segoe UI;color:#fff}i{display:none}'
        ),
        // A green ground a white block crosses: something moves.
        ground(
          '#00c853',
          3,
          'b{display:none}i{position:absolute;top:30vh;left:0;width:20vw;height:40vh;background:#fff;animation:go 3s linear both}@keyframes go{to{left:80vw}}'
        ),
        // Words on a light ground.
        ground(
          '#f4f1ea',
          1.5,
          'b{position:absolute;left:8vw;top:40vh;font:700 9vh Segoe UI;color:#111}i{display:none}'
        ),
        // The same dark ground as the first, other words lower down.
        ground(
          '#0b1020',
          2.5,
          'b{position:absolute;left:30vw;top:70vh;font:700 7vh Segoe UI;color:#fff}i{display:none}'
        )
      ]
    })
    const timed = timeline(spec, [null, null, null, null])
    const cuts = timed.slice(1).map((t) => t.start)
    const total = timed[timed.length - 1].start + timed[timed.length - 1].seconds
    // A click every half second: a beat of 120 a minute.
    const voice = new Float32Array(Math.round(total * AUDIO_RATE))
    for (let beat = 0; beat * 0.5 < total; beat++) {
      const at = Math.round(beat * 0.5 * AUDIO_RATE)
      for (let i = 0; i < 2000 && at + i < voice.length; i++)
        voice[at + i] = 0.6 * Math.sin(i / 6) * Math.exp(-i / 400)
    }
    const made = await renderVideo(spec, { images: new Map(), logo: '', voice, timed })
    writeFileSync(join(OUT, 'like-reference.mp4'), made.mp4)
    console.log('made:', made.seconds, 's; cuts at', cuts.map((c) => c.toFixed(2)).join(', '))

    const marketing = createMarketing({
      db: openDb(':memory:'),
      onChange: () => undefined,
      speech: createSpeechEngine({
        modelsDir: join(tmpdir(), 'titan117-none'),
        scratchDir: join(tmpdir(), 'titan117-speech-test')
      })
    })
    const before = Date.now()
    const shape = await marketing.like(made.mp4, 'video/mp4')
    const text = describeLike('like-reference.mp4', shape)
    console.log(`read in ${((Date.now() - before) / 1000).toFixed(1)} s\n${text}`)
    writeFileSync(join(OUT, 'like-reference.txt'), text)

    expect(shape.width).toBe(1920)
    expect(shape.height).toBe(1080)
    expect(Math.abs(shape.seconds - total)).toBeLessThan(0.2)
    // Every cut, each within a quarter second of where we put it, and no other.
    expect(shape.shots).toHaveLength(cuts.length + 1)
    shape.shots.slice(1).forEach((shot, i) => {
      expect(Math.abs(shot.start - cuts[i])).toBeLessThanOrEqual(0.25)
    })
    // What each shot is.
    expect(shape.shots.map((s) => s.light)).toEqual(['dark', 'mid', 'light', 'dark'])
    expect(shape.shots[0].moves).toBe('still')
    expect(shape.shots[1].moves).not.toBe('still')
    expect(shape.shots[0].kind).toBe('words')
    expect(shape.shots[2].kind).toBe('words')
    expect(shape.shots[3].where).toContain('bottom')
    expect(shape.shots[0].colours[0]).toMatch(/^#0[0-9a-f]1[0-9a-f]2[0-9a-f]$/)
    // Its sound: something is heard, with the beat we put in.
    expect(shape.sound?.heard).toBe(true)
    expect(Math.abs((shape.sound?.bpm ?? 0) - 120)).toBeLessThanOrEqual(3)

    // The script in that shape: a line a shot, each about as long as its shot.
    const { lines } = planLike(shape)
    expect(lines).toHaveLength(4)
    lines.forEach((line, i) => {
      expect(Math.abs(line.seconds - timed[i].seconds)).toBeLessThanOrEqual(0.3)
    })
    expect(text.length).toBeLessThan(2400)
  }, 180_000)

  it('says what to do with a file the browser can’t open', async () => {
    const marketing = createMarketing({
      db: openDb(':memory:'),
      onChange: () => undefined,
      speech: createSpeechEngine({
        modelsDir: join(tmpdir(), 'titan117-none'),
        scratchDir: join(tmpdir(), 'titan117-speech-test')
      })
    })
    await expect(marketing.like(Buffer.from('not a video at all'), 'video/mp4')).rejects.toThrow(
      /couldn’t open that video.*MP4/
    )
  }, 60_000)
})
