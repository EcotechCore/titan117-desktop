// A natural voice for a video (decisions §112.3): the short list, OpenRouter's
// speech answer turned into sound and word times, and the laptop's voice when
// the cloud can't be reached. No network, no browser and no model.
import { describe, expect, it } from 'vitest'

import { openDb } from '../src/engine/lib/db'
import { cleanMarketingBrand } from '../src/engine/lib/marketing/brand'
import {
  VoiceError,
  createCloudVoice,
  marksOf,
  pcmRate
} from '../src/engine/lib/marketing/cloud-voice'
import { cleanScript, describeScript, scriptBrief } from '../src/engine/lib/marketing/script'
import { createMarketing } from '../src/engine/lib/marketing/service'
import { checkVideo } from '../src/engine/lib/marketing/video'
import {
  LAPTOP_VOICE,
  LOOK_STYLES,
  VOICES,
  VOICE_IDS,
  voiceCost,
  voiceFor,
  voiceLabel,
  voiceOf
} from '../src/shared/video'

const SAY = 'Your AI team. On your own laptop.'
const WORDS = [
  { text: 'Your', start: 0, end: 0.3 },
  { text: 'AI', start: 0.4, end: 0.7 },
  { text: 'team.', start: 0.8, end: 1.3 },
  { text: 'On', start: 1.6, end: 1.7 },
  { text: 'your', start: 1.8, end: 1.9 },
  { text: 'own', start: 2, end: 2.2 },
  { text: 'laptop.', start: 2.3, end: 2.9 }
]
/** Silence with a little noise, as 16-bit sound. */
const pcm = (seconds: number, rate: number): Buffer => {
  const out = Buffer.alloc(Math.round(seconds * rate) * 2)
  for (let i = 0; i < out.length / 2; i++) out.writeInt16LE(((i * 37) % 200) - 100, i * 2)
  return out
}
const answer = (seconds: number, rate: number, media = 'audio/pcm'): Response =>
  new Response(
    JSON.stringify({
      audio: pcm(seconds, rate).toString('base64'),
      media_type: media,
      words: WORDS
    }),
    { headers: { 'content-type': 'application/json' } }
  )
const access = { base: 'https://proxy.example/v1', key: 'token', via: 'credits' as const }
const SCRIPT = {
  title: 'Titan117 in fifteen seconds',
  idea: 'For small companies: an AI team on your own laptop.',
  lines: [
    { say: SAY, shows: 'the headline lands word by word' },
    { say: 'Get your team today.', shows: 'the ending' }
  ]
}

describe('the list of voices', () => {
  it('is short, each with a model, a speaker and words about it', () => {
    expect(VOICES.length).toBeGreaterThanOrEqual(6)
    expect(VOICES.length).toBeLessThanOrEqual(10)
    for (const v of VOICES) {
      expect(v.model).toMatch(/^[a-z0-9-]+\/[a-z0-9.-]+$/)
      expect(v.speaker).toBeTruthy()
      expect(v.about.length).toBeGreaterThan(5)
    }
    expect(new Set(VOICE_IDS).size).toBe(VOICES.length + 1)
    expect(VOICE_IDS[0]).toBe(LAPTOP_VOICE)
  })

  it('gives every look a voice of its own', () => {
    const picks = LOOK_STYLES.map(voiceFor)
    expect(new Set(picks).size).toBe(LOOK_STYLES.length)
    for (const id of picks) expect(voiceOf(id)).not.toBeNull()
    expect(voiceLabel('brian')).toBe('Brian (deep and steady, American)')
    expect(voiceLabel(LAPTOP_VOICE)).toBe('this laptop’s voice')
    expect(voiceCost(1000)).toBe(0.08)
  })
})

describe('the sound a voice sends', () => {
  it('has the rate its media type says, or the one that fits its last word', () => {
    expect(pcmRate('audio/pcm;rate=44100', 100_000, 2)).toBe(44100)
    // 3.2 s of sound whose last word ends at 2.9 s.
    for (const rate of [24000, 44100, 16000])
      expect(pcmRate('audio/pcm', Math.round(3.2 * rate), 2.9)).toBe(rate)
    // 22,050 and 24,000 are too close to tell apart by timing: 24,000, the usual one, is taken.
    expect(pcmRate('audio/pcm', Math.round(3.2 * 22050), 2.9)).toBe(24000)
    expect(pcmRate('', 50_000, null)).toBe(24000)
  })

  it('gives each word of the text its moment, only when the words match up', () => {
    const marks = marksOf(SAY, WORDS)
    expect(marks).toHaveLength(7)
    expect(marks[2]).toEqual({ from: 8, length: 5, at: 0.8 })
    expect(SAY.slice(marks[6].from, marks[6].from + marks[6].length)).toBe('laptop.')
    expect(marksOf(SAY, WORDS.slice(1))).toEqual([])
    expect(marksOf(SAY, [])).toEqual([])
  })
})

describe('asking for a natural voice', () => {
  it('sends the model, the speaker and the text, and reads sound and word times back', async () => {
    const sent: { url: string; init: RequestInit }[] = []
    const voice = createCloudVoice({
      fetch: (async (url: string, init: RequestInit) => {
        sent.push({ url, init })
        return answer(3.2, 24000)
      }) as unknown as typeof fetch,
      access: () => access
    })
    expect(voice.ready()).toBe(true)
    const read = await voice.read(SAY, voiceOf('liam')!)
    expect(sent[0].url).toBe('https://proxy.example/v1/audio/speech')
    expect(JSON.parse(String(sent[0].init.body))).toEqual({
      model: 'elevenlabs/eleven-v4',
      input: SAY,
      voice: 'liam',
      response_format: 'pcm',
      timestamp_granularities: ['word']
    })
    expect((sent[0].init.headers as Record<string, string>).Authorization).toBe('Bearer token')
    expect(read.rate).toBe(24000)
    expect(read.samples.length).toBe(76_800)
    expect(read.marks).toHaveLength(7)
  })

  it('says why when it can’t: no access, no credits, no sound, not plain sound', async () => {
    const withFetch = (response: () => Response, has = true): ReturnType<typeof createCloudVoice> =>
      createCloudVoice({
        fetch: (async () => response()) as unknown as typeof fetch,
        access: () => (has ? access : null)
      })
    const brian = voiceOf('brian')!
    expect(withFetch(() => answer(1, 24000), false).ready()).toBe(false)
    await expect(withFetch(() => answer(1, 24000), false).read(SAY, brian)).rejects.toThrow(
      /credits or your own OpenRouter key/
    )
    await expect(
      withFetch(() => new Response('no', { status: 402 })).read(SAY, brian)
    ).rejects.toThrow(/not enough credits/)
    await expect(withFetch(() => answer(0.01, 24000)).read(SAY, brian)).rejects.toThrow(VoiceError)
    await expect(withFetch(() => answer(1, 24000, 'audio/mpeg')).read(SAY, brian)).rejects.toThrow(
      /not plain sound/
    )
    await expect(withFetch(() => answer(1, 24000)).read('  ', brian)).rejects.toThrow(/Nothing/)
  })
})

describe('a script and its voice', () => {
  it('names who reads it and what that costs before the user approves', () => {
    const chosen = cleanScript({ ...SCRIPT, voice: 'jessica' })
    expect(chosen.voice).toBe('jessica')
    expect(describeScript(chosen, 'videos')).toMatch(
      /read aloud by Jessica \(bright and upbeat, American\), a natural voice \(about \$0\.01 from your credits/
    )
    // None chosen: the look's own voice is named.
    expect(describeScript(cleanScript({ ...SCRIPT, look: 'bold' }), 'videos')).toContain('Liam')
    expect(describeScript(cleanScript({ ...SCRIPT, voice: 'laptop' }), 'videos')).toContain(
      'this laptop’s voice (free)'
    )
    expect(() => cleanScript({ ...SCRIPT, voice: 'morgan' })).toThrow(/isn’t a voice/)
  })

  it('is measured with the natural voice, once a line, and kept with the script', async () => {
    let asked = 0
    const marketing = createMarketing({
      db: openDb(':memory:'),
      cloudVoice: {
        ready: () => true,
        read: async () => {
          asked++
          return { samples: new Float32Array(24000 * 3), rate: 24000, marks: [] }
        }
      }
    })
    const script = await marketing.scripts.approve({ ...SCRIPT, look: 'bold' }, 'task_1', 'videos')
    expect(script.voice).toBe('liam')
    expect(script.measured).toBe(true)
    expect(script.seconds).toEqual([3, 3])
    expect(asked).toBe(2)
    expect(scriptBrief(script)).toContain('"voice": "liam"')
    expect(scriptBrief(script)).toContain('measured with Liam')
    // The same lines again are not paid for again.
    await marketing.scripts.approve({ ...SCRIPT, look: 'bold' }, 'task_1', 'videos')
    expect(asked).toBe(2)
  })

  it('falls back to the laptop’s voice when the natural one fails, or there is no cloud', async () => {
    const laptop = { synthesize: async () => wav(2.5) }
    const failing = createMarketing({
      db: openDb(':memory:'),
      speech: laptop,
      cloudVoice: {
        ready: () => true,
        read: async () => {
          throw new VoiceError('The voice service answered 500.')
        }
      }
    })
    const one = await failing.scripts.approve(SCRIPT, 'task_1', 'videos')
    expect(one.measured).toBe(true)
    expect(one.seconds).toEqual([2.5, 2.5])
    const offline = createMarketing({
      db: openDb(':memory:'),
      speech: laptop,
      cloudVoice: { ready: () => false, read: async () => Promise.reject(new Error('never')) }
    })
    expect((await offline.scripts.approve(SCRIPT, 'task_1', 'videos')).voice).toBe(LAPTOP_VOICE)
    // The user asked for the laptop's voice: the cloud is not asked at all.
    const chosen = await failing.scripts.approve({ ...SCRIPT, voice: 'laptop' }, 'task_1', 'videos')
    expect(chosen.voice).toBe(LAPTOP_VOICE)
  })
})

describe('a video and the brand kit', () => {
  it('keep a voice only when one was chosen', () => {
    const scenes = [{ kind: 'title', heading: 'Hello' }]
    expect(checkVideo({ title: 'A', scenes }).look.voice).toBeUndefined()
    expect(checkVideo({ title: 'A', scenes, look: { voice: 'george' } }).look.voice).toBe('george')
    expect(checkVideo({ title: 'A', scenes }, { voice: 'sarah' }).look.voice).toBe('sarah')
    expect(checkVideo({ title: 'A', scenes, look: { voice: 'nobody' } }).look.voice).toBeUndefined()
    expect(cleanMarketingBrand({ name: 'Titan117', videoVoice: 'brian' }, 1).videoVoice).toBe(
      'brian'
    )
    expect(cleanMarketingBrand({ name: 'Titan117', videoVoice: 'x' }, 1).videoVoice).toBe('')
  })
})

/** A WAV file of silence, as the laptop's voice would write. */
function wav(seconds: number): Buffer {
  const rate = 22050
  const data = Buffer.alloc(Math.round(seconds * rate) * 2)
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(rate, 24)
  head.writeUInt32LE(rate * 2, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(data.length, 40)
  return Buffer.concat([head, data])
}
