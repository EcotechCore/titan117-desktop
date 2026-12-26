/**
 * When each word of a voiceover is said (decisions §111.8), for captions that
 * follow the voice word by word. First choice: the system voice's own notes
 * (Windows gives one a word). Otherwise the sound itself: the words are laid
 * over the stretches where something is being said, so a pause between
 * sentences is a pause in the captions too. No model is used.
 */
import { spreadWords, type WordTime } from '../../../shared/video'
import type { SpeechMark } from '../speech'

/** The stretches of a recording where something is said, in seconds. */
export function voicedSpans(samples: Float32Array, rate: number): [number, number][] {
  const step = Math.max(1, Math.round(rate * 0.02))
  const levels: number[] = []
  for (let i = 0; i < samples.length; i += step) {
    let sum = 0
    const end = Math.min(samples.length, i + step)
    for (let k = i; k < end; k++) sum += samples[k] * samples[k]
    levels.push(Math.sqrt(sum / (end - i)))
  }
  const peak = levels.reduce((max, l) => Math.max(max, l), 0)
  if (peak <= 0) return []
  const floor = Math.max(0.002, peak * 0.06)
  const spans: [number, number][] = []
  levels.forEach((level, i) => {
    if (level < floor) return
    const from = (i * step) / rate
    const to = Math.min(samples.length, (i + 1) * step) / rate
    const last = spans[spans.length - 1]
    // A gap under a fifth of a second is inside a word or between two words, not a pause.
    if (last && from - last[1] < 0.2) last[1] = to
    else spans.push([from, to])
  })
  return spans
}

/** Words placed over the stretches where something is said, by their length. */
export function wordsBySound(say: string, samples: Float32Array, rate: number): WordTime[] {
  const seconds = samples.length / rate
  const spans = voicedSpans(samples, rate)
  const voiced = spans.reduce((sum, [from, to]) => sum + to - from, 0)
  if (!spans.length || voiced < 0.2) return spreadWords(say, seconds)
  // Where a moment of speaking time falls in the recording.
  const real = (spoken: number): number => {
    let left = spoken
    for (const [from, to] of spans) {
      if (left <= to - from) return from + left
      left -= to - from
    }
    return spans[spans.length - 1][1]
  }
  const tokens = say.split(/\s+/).filter(Boolean)
  const weights = tokens.map((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length + 1)
  const total = weights.reduce((sum, w) => sum + w, 0)
  let at = 0
  return tokens.map((text, i) => {
    const from = real((at / total) * voiced)
    at += weights[i]
    const to = Math.max(from, real((at / total) * voiced))
    return { text, from, to }
  })
}

/**
 * When each word of `say` is said. `marks` are the voice's own notes about
 * the text it was given; they are used when they cover the words, otherwise
 * the sound is.
 */
export function wordTimes(
  say: string,
  samples: Float32Array,
  rate: number,
  marks: SpeechMark[] = []
): { words: WordTime[]; measured: boolean } {
  const seconds = samples.length / rate
  const tokens: { text: string; from: number; to: number }[] = []
  for (const m of say.matchAll(/\S+/g))
    tokens.push({ text: m[0], from: m.index, to: m.index + m[0].length })
  if (!tokens.length) return { words: [], measured: false }
  // Each word starts at the first note that falls inside it.
  const starts = tokens.map((token) => {
    const mark = marks.find((m) => m.from < token.to && m.from + Math.max(1, m.length) > token.from)
    return mark && mark.at >= 0 && mark.at <= seconds ? mark.at : null
  })
  const known = starts.filter((s) => s !== null).length
  const ordered = starts
    .filter((s): s is number => s !== null)
    .every((s, i, all) => i === 0 || s >= all[i - 1])
  if (known < tokens.length * 0.7 || !ordered)
    return { words: wordsBySound(say, samples, rate), measured: false }
  // A word with no note (a dash, a symbol the voice skips) shares its neighbour's moment.
  const words: WordTime[] = tokens.map((token, i) => {
    let from = starts[i]
    if (from === null) {
      const before =
        starts
          .slice(0, i)
          .reverse()
          .find((s) => s !== null) ?? 0
      const after = starts.slice(i + 1).find((s) => s !== null) ?? seconds
      from = (before + after) / 2
    }
    return { text: token.text, from, to: from }
  })
  words.forEach((word, i) => {
    const next = words[i + 1]
    // It lasts until the next word starts, but a pause after it isn't part of it.
    word.to = Math.max(
      word.from,
      Math.min(next ? next.from : seconds, word.from + 0.25 + word.text.length * 0.09)
    )
  })
  return { words, measured: true }
}
