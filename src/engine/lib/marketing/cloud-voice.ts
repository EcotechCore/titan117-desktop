/**
 * A natural voice for a video's voiceover (decisions §112.3): OpenRouter's
 * speech endpoint, through the user's credits (our proxy charges each call
 * once) or their own OpenRouter key. The laptop's own voice stays for when
 * there is no cloud access, no internet, or the call fails.
 *
 * Checked against OpenRouter's pages and with real calls on 26 Dec 2026
 * (external-services.md, "OpenRouter media"): `POST /audio/speech` with
 * `timestamp_granularities: ["word"]` answers JSON `{audio (base64),
 * media_type, words: [{text, start, end}]}`. Sound is asked as 16-bit PCM,
 * whose sample rate the pages don't state, so it is read from the media type
 * when given and otherwise worked out from when the last word ends.
 */
import type { VoiceChoice } from '../../../shared/video'
import type { CloudAccess } from '../openrouter'
import type { SpeechMark } from '../speech'

export interface VoiceRead {
  samples: Float32Array
  rate: number
  /** When each word of the text starts; empty when the voice gave no usable times. */
  marks: SpeechMark[]
}

export interface CloudVoice {
  /** Whether a natural voice can be asked for now. */
  ready(): boolean
  read(text: string, voice: VoiceChoice, signal?: AbortSignal): Promise<VoiceRead>
}

export class VoiceError extends Error {}

const RATES = [24000, 44100, 22050, 16000, 48000]
export const MAX_VOICE_CHARS = 2000

/** The sample rate of `count` samples whose last word ends at `lastEnd` seconds. */
export function pcmRate(mediaType: string, count: number, lastEnd: number | null): number {
  const said = /rate=(\d{4,6})/.exec(mediaType)
  if (said) return Number(said[1])
  if (lastEnd === null || lastEnd <= 0) return RATES[0]
  // The sound is a little longer than its last word: the rate that says so, the likeliest first.
  const fits = RATES.filter((rate) => {
    const seconds = count / rate
    return seconds >= lastEnd - 0.05 && seconds <= lastEnd + Math.max(1, lastEnd * 0.25)
  })
  if (fits.length) return fits[0]
  return RATES.reduce((best, rate) =>
    Math.abs(count / rate - lastEnd) < Math.abs(count / best - lastEnd) ? rate : best
  )
}

/** The voice's words as notes about the text it was given: one a word, when they match up. */
export function marksOf(
  text: string,
  words: { text?: unknown; word?: unknown; start?: unknown }[]
): SpeechMark[] {
  const tokens = [...text.matchAll(/\S+/g)]
  const timed = words.filter((w) => typeof w.start === 'number' && Number.isFinite(w.start))
  if (!tokens.length || timed.length !== tokens.length) return []
  return tokens.map((token, i) => ({
    from: token.index,
    length: token[0].length,
    at: Math.max(0, timed[i].start as number)
  }))
}

export function createCloudVoice(deps: {
  fetch: typeof fetch
  access(): CloudAccess | null
}): CloudVoice {
  return {
    ready: () => deps.access() !== null,
    async read(text, voice, signal) {
      const access = deps.access()
      if (!access) throw new VoiceError('A natural voice needs credits or your own OpenRouter key.')
      const input = text.trim().slice(0, MAX_VOICE_CHARS)
      if (!input) throw new VoiceError('Nothing to read aloud.')
      const response = await deps.fetch(`${access.base}/audio/speech`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${access.key}`,
          'X-Title': 'Titan117',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: voice.model,
          input,
          voice: voice.speaker,
          response_format: 'pcm',
          timestamp_granularities: ['word']
        }),
        signal
      })
      if (!response.ok) {
        const said = (await response.text().catch(() => '')).slice(0, 200)
        throw new VoiceError(
          response.status === 402
            ? 'There are not enough credits for a natural voice.'
            : `The voice service answered ${response.status}${said ? `: ${said}` : ''}.`
        )
      }
      const type = response.headers.get('content-type') ?? ''
      let bytes: Buffer
      let media = type
      let words: { text?: unknown; word?: unknown; start?: unknown; end?: unknown }[] = []
      if (type.includes('json')) {
        const body = (await response.json()) as {
          audio?: string
          media_type?: string
          words?: typeof words
        }
        bytes = Buffer.from(body.audio ?? '', 'base64')
        media = body.media_type ?? ''
        words = Array.isArray(body.words) ? body.words : []
      } else bytes = Buffer.from(await response.arrayBuffer())
      if (media && !/pcm|l16|octet/i.test(media))
        throw new VoiceError(`The voice service sent ${media.slice(0, 40)}, not plain sound.`)
      const count = Math.floor(bytes.length / 2)
      if (count < 800) throw new VoiceError('The voice service sent no sound.')
      const samples = new Float32Array(count)
      for (let i = 0; i < count; i++) samples[i] = bytes.readInt16LE(i * 2) / 32768
      const ends = words.map((w) => w.end).filter((e): e is number => typeof e === 'number')
      const rate = pcmRate(media, count, ends.length ? Math.max(...ends) : null)
      return { samples, rate, marks: marksOf(input, words) }
    }
  }
}
