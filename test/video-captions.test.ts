// Captions timed to each word (decisions §111.8): when each word is said (from
// the voice's own notes, or from the sound), the groups of three to five words
// shown one at a time, and the caption styles. No voice and no browser here.
import { describe, expect, it } from 'vitest'

import { voicedSpans, wordTimes, wordsBySound } from '../src/engine/lib/marketing/captions'
import { checkVideo, timeline } from '../src/engine/lib/marketing/video'
import { readMarks } from '../src/engine/lib/speech'
import {
  CAPTION_STYLE_LIST,
  CAPTION_WORDS,
  LOOK_STYLES,
  buildJob,
  captionGroups,
  captionStyleOf,
  spreadWords,
  timeScenes,
  type WordTime
} from '../src/shared/video'

const RATE = 16_000

/** A recording that is loud where something is said and silent between: [from, to] in seconds. */
function sound(seconds: number, said: [number, number][]): Float32Array {
  const samples = new Float32Array(Math.round(seconds * RATE))
  for (const [from, to] of said)
    for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++)
      samples[i] = Math.sin(i / 7) * 0.5
  return samples
}

describe('when each word is said', () => {
  const SAY = 'Your AI team works on your own laptop. It writes, plans and builds.'

  it('comes from the voice’s own notes, one a word', () => {
    // What Windows' voice wrote for this line: place, length, milliseconds.
    const marks = readMarks(
      '0 4 137\r\n5 2 413\n8 4 764\n13 5 1184\n19 2 1618\n22 4 1859\n27 3 2087\n31 6 2376\n39 2 4402\n42 6 4602\n50 5 5373\n56 3 6290\n60 6 6531\nnot a note\n'
    )
    expect(marks).toHaveLength(13)
    const { words, measured } = wordTimes(
      SAY,
      sound(7.5, [
        [0.1, 3],
        [4.4, 7.2]
      ]),
      RATE,
      marks
    )
    expect(measured).toBe(true)
    expect(words.map((w) => w.text).join(' ')).toBe(SAY)
    expect(words[0]).toMatchObject({ text: 'Your', from: 0.137 })
    expect(words[7]).toMatchObject({ text: 'laptop.', from: 2.376 })
    // "It" starts after the pause; "laptop." ended long before, not at the pause's end.
    expect(words[8]).toMatchObject({ text: 'It', from: 4.402 })
    expect(words[7].to).toBeLessThan(3.6)
    for (const [i, word] of words.entries()) {
      expect(word.to).toBeGreaterThanOrEqual(word.from)
      if (i) expect(word.from).toBeGreaterThanOrEqual(words[i - 1].from)
      if (words[i + 1]) expect(word.to).toBeLessThanOrEqual(words[i + 1].from)
    }
  })

  it('keeps one note for a number read as several words, and places a word with no note', () => {
    expect(readMarks('67 4 6999\n67 4 7536\n67 4 7902\n72 3 8439')).toEqual([
      { from: 67, length: 4, at: 6.999 },
      { from: 72, length: 3, at: 8.439 }
    ])
    // The dash is never said: it sits between its neighbours.
    const say = 'Open 24/7 — always.'
    const marks = readMarks('0 4 100\n5 4 600\n12 6 2000')
    const { words, measured } = wordTimes(say, sound(3, [[0.1, 2.8]]), RATE, marks)
    expect(measured).toBe(true)
    expect(words.map((w) => [w.text, w.from])).toEqual([
      ['Open', 0.1],
      ['24/7', 0.6],
      ['—', 1.3],
      ['always.', 2]
    ])
  })

  it('comes from the sound when the voice gives no notes, or notes that can’t be right', () => {
    const samples = sound(6, [
      [0.2, 2.2],
      [3.4, 5.6]
    ])
    expect(voicedSpans(samples, RATE).map(([a, b]) => [+a.toFixed(1), +b.toFixed(1)])).toEqual([
      [0.2, 2.2],
      [3.4, 5.6]
    ])
    const none = wordTimes(SAY, samples, RATE)
    expect(none.measured).toBe(false)
    expect(none.words.map((w) => w.text).join(' ')).toBe(SAY)
    // Nothing is said in the pause, so no word starts there.
    for (const word of none.words) expect(word.from > 2.25 && word.from < 3.35).toBe(false)
    expect(none.words[0].from).toBeCloseTo(0.2, 1)
    expect(none.words[none.words.length - 1].to).toBeCloseTo(5.6, 1)
    // Notes for a few words only, or out of order, are not trusted.
    expect(wordTimes(SAY, samples, RATE, readMarks('0 4 100\n5 2 400')).measured).toBe(false)
    expect(
      wordTimes('One two three', samples, RATE, readMarks('0 3 900\n4 3 400\n8 5 1200')).measured
    ).toBe(false)
    // Silence, or nothing to say.
    expect(wordsBySound('One two', new Float32Array(RATE), RATE)).toEqual(spreadWords('One two', 1))
    expect(wordTimes('  ', samples, RATE)).toEqual({ words: [], measured: false })
  })

  it('is spread by length, with a breath after a sentence, when nobody measured it', () => {
    const words = spreadWords('Hello there. We bake bread, daily.', 6)
    expect(words.map((w) => w.text)).toEqual(['Hello', 'there.', 'We', 'bake', 'bread,', 'daily.'])
    expect(words[0].from).toBe(0)
    expect(words[5].to).toBeCloseTo(6)
    const gap = (i: number): number => words[i + 1].from - words[i].to
    expect(gap(1)).toBeGreaterThan(gap(4))
    expect(gap(4)).toBeGreaterThan(gap(0))
    expect(spreadWords('', 3)).toEqual([])
    expect(spreadWords('Hello', 0)).toEqual([])
  })
})

describe('captions in groups', () => {
  const SAY =
    'Titan117 is a general assistant and nine specialists that work on your own laptop. Your files stay with you, always.'

  it('shows three to five words at a time, one group after the other', () => {
    const groups = captionGroups(SAY, 10, 8)
    expect(groups.map((g) => g.text).join(' ')).toBe(SAY)
    for (const [i, group] of groups.entries()) {
      expect(group.words.length, group.text).toBeGreaterThanOrEqual(2)
      expect(group.words.length, group.text).toBeLessThanOrEqual(CAPTION_WORDS.max)
      expect(group.words.map((w) => w.text).join(' ')).toBe(group.text)
      // One at a time: it leaves when the next arrives.
      if (groups[i + 1]) expect(group.to).toBe(groups[i + 1].from)
      expect(group.from).toBe(group.words[0].from)
    }
    expect(groups.filter((g) => g.words.length < CAPTION_WORDS.min).length).toBeLessThanOrEqual(1)
    expect(groups[0].from).toBe(10)
    expect(groups[groups.length - 1].to).toBeGreaterThanOrEqual(18)
    // A sentence ends its caption: the next starts with the next sentence.
    expect(groups.some((g) => g.text.endsWith('laptop.'))).toBe(true)
    expect(groups.some((g) => g.text.startsWith('Your files'))).toBe(true)
  })

  it('follows the measured words, and keeps a pause as a pause', () => {
    const words: WordTime[] = [
      { text: 'Fresh', from: 0.1, to: 0.5 },
      { text: 'bread.', from: 0.5, to: 1.0 },
      { text: 'Every', from: 2.5, to: 2.9 },
      { text: 'single', from: 2.9, to: 3.3 },
      { text: 'morning.', from: 3.3, to: 4.0 }
    ]
    const groups = captionGroups('Fresh bread. Every single morning.', 20, 4.2, words)
    expect(groups.map((g) => g.text)).toEqual(['Fresh bread.', 'Every single morning.'])
    expect(groups[0].words[1]).toEqual({ text: 'bread.', from: 20.5, to: 21 })
    expect(groups[1].from).toBe(22.5)
    expect(groups[1].to).toBeCloseTo(24.35)
    // Measured words for other text are not used: the line was changed since.
    const other = captionGroups('Fresh rolls. Every single morning.', 20, 4.2, words)
    expect(other[0].words[1].from).not.toBe(20.5)
    expect(other.map((g) => g.text).join(' ')).toBe('Fresh rolls. Every single morning.')
  })

  it('never leaves one word alone when its neighbour can take it', () => {
    for (const say of [
      'One two three four five six',
      'A very long sentence with exactly eleven words in it, friend',
      'Internationalisation considerations notwithstanding, everything works'
    ]) {
      const groups = captionGroups(say, 0, 5)
      expect(groups.map((g) => g.text).join(' ')).toBe(say)
      if (groups.length > 1)
        for (const group of groups)
          expect(group.words.length, `${say}: ${group.text}`).toBeGreaterThan(1)
    }
    expect(captionGroups('', 0, 3)).toEqual([])
    expect(captionGroups('Hello', 0, 0)).toEqual([])
    expect(captionGroups('Hello', 2, 1)).toMatchObject([{ text: 'Hello', from: 2 }])
  })

  it('reach the drawing page with each word’s moment, when captions and the voice are on', () => {
    const spec = checkVideo({
      voiceover: true,
      scenes: [
        { kind: 'title', heading: 'Bakery', say: 'Fresh bread. Every single morning.' },
        { kind: 'outro', heading: 'Come by' }
      ]
    })
    const words = spreadWords('Fresh bread. Every single morning.', 3)
    const timed = timeline(spec, [3, null], [words, null])
    expect(timed[0].voice!.words).toBe(words)
    const job = buildJob(spec, timed, { images: new Map(), logo: '', audio: '' })
    expect(job.scenes[0].captions.map((c) => c.text)).toEqual([
      'Fresh bread.',
      'Every single morning.'
    ])
    expect(job.scenes[0].captions[0].words![0].from).toBe(timed[0].voice!.at)
    expect(job.scenes[1].captions).toEqual([])
    // No words measured: still groups, spread by length.
    expect(timeScenes(spec.scenes, [3, null])[0].voice).toEqual({
      at: timed[0].voice!.at,
      seconds: 3
    })
    const off = buildJob({ ...spec, captions: false }, timed, {
      images: new Map(),
      logo: '',
      audio: ''
    })
    expect(off.scenes[0].captions).toEqual([])
  })
})

describe('caption styles', () => {
  it('come with the look, unless the video chooses one', () => {
    expect(CAPTION_STYLE_LIST).toEqual(['box', 'follow', 'pop', 'plain'])
    expect(LOOK_STYLES.map((style) => captionStyleOf({ style }))).toEqual([
      'box',
      'pop',
      'plain',
      'follow'
    ])
    expect(captionStyleOf({ style: 'bold', captions: 'plain' })).toBe('plain')
    expect(captionStyleOf({ style: 'bold', captions: 'neon' })).toBe('pop')
    expect(captionStyleOf({})).toBe('box')
  })

  it('are kept with the video only when chosen', () => {
    const scenes = [{ kind: 'title', heading: 'Hello' }]
    expect(checkVideo({ scenes }).look).not.toHaveProperty('captions')
    expect(checkVideo({ scenes, look: { captions: 'follow' } }).look.captions).toBe('follow')
    expect(checkVideo({ scenes, look: { captions: 'neon' } }).look).not.toHaveProperty('captions')
    const spec = checkVideo({ scenes, look: { style: 'lively' } })
    const job = buildJob(spec, timeline(spec, [null]), { images: new Map(), logo: '', audio: '' })
    expect(job.captionStyle).toBe('follow')
  })
})
