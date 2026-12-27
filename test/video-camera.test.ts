// Pictures that fill the frame and move, and transitions (decisions §111.10,
// §111.11): a picture scene's camera stops, when the camera arrives at each,
// and how scenes change. No browser here.
import { describe, expect, it } from 'vitest'

import { checkVideo, timeline } from '../src/engine/lib/marketing/video'
import {
  FOCUS_MOVE,
  LOOK_STYLES,
  MAX_FOCUS,
  TRANSITION_LIST,
  buildJob,
  cleanFocus,
  focusTimes,
  spreadWords,
  transitionOf
} from '../src/shared/video'

const IMAGE = 'marketing/brand/shots/pricing-page-desktop.png'

describe('a picture scene’s camera', () => {
  it('keeps up to four stops, inside the picture, one to four times close', () => {
    expect(
      cleanFocus([
        { x: 0.25, y: 1.4, zoom: 9, when: '  the   Pro plan ' },
        { x: -1, y: 0.5 },
        { x: 0.5, y: 0.5, zoom: 2, at: 3.5 },
        'nonsense',
        null,
        { x: 0.1, y: 0.1, zoom: 1 },
        { x: 0.2, y: 0.2 },
        { x: 0.3, y: 0.3 }
      ])
    ).toEqual([
      { x: 0.25, y: 1, zoom: 4, when: 'the Pro plan' },
      { x: 0, y: 0.5, zoom: 1.6 },
      { x: 0.5, y: 0.5, zoom: 2, at: 3.5 },
      { x: 0.1, y: 0.1, zoom: 1 }
    ])
    expect(cleanFocus('no')).toEqual([])
    expect(cleanFocus(Array(9).fill({ x: 0.5, y: 0.5 }))).toHaveLength(MAX_FOCUS)
  })

  it('is part of an image scene, which can fill the frame', () => {
    const scene = checkVideo({
      scenes: [
        {
          kind: 'image',
          image: IMAGE,
          heading: 'Simple pricing',
          frame: 'browser',
          fill: true,
          focus: [{ x: 0.3, y: 0.6, zoom: 2, when: 'Pro' }]
        }
      ]
    }).scenes[0]
    // A picture that fills the frame has no browser around it.
    expect(scene).toMatchObject({
      kind: 'image',
      frame: 'none',
      fill: true,
      focus: [{ x: 0.3, y: 0.6, zoom: 2, when: 'Pro' }]
    })
    const plain = checkVideo({ scenes: [{ kind: 'image', image: IMAGE }] }).scenes[0]
    expect(plain).not.toHaveProperty('fill')
    expect(plain).not.toHaveProperty('focus')
    expect(plain).toMatchObject({ frame: 'browser' })
  })

  it('arrives at a stop when its word is said', () => {
    const say = 'Local is free. The Pro plan adds cloud credits and remote control.'
    const words = spreadWords(say, 6)
    const voice = { at: 10.4, words }
    const stops = cleanFocus([
      { x: 0.2, y: 0.5, zoom: 2, when: 'free' },
      { x: 0.6, y: 0.5, zoom: 2, when: 'Pro plan' },
      { x: 0.6, y: 0.8, zoom: 3, when: 'nowhere' }
    ])
    const times = focusTimes(stops, 8, voice, 10)
    const said = (word: string): number => 0.4 + words.find((w) => w.text.startsWith(word))!.from
    expect(times[0].at).toBeCloseTo(said('free'))
    expect(times[1].at).toBeCloseTo(said('Pro'))
    // A word that is never said: the stop still gets its turn, after the one before.
    expect(times[2].at).toBeGreaterThanOrEqual(times[1].at + FOCUS_MOVE)
    expect(times[2].at).toBeLessThanOrEqual(7.7)
    expect(times.map((t) => [t.x, t.y, t.zoom])).toEqual(stops.map((s) => [s.x, s.y, s.zoom]))
  })

  it('takes a given time, or spreads the stops over the scene, always in order', () => {
    expect(focusTimes(cleanFocus([{ x: 0.5, y: 0.5, at: 2.5 }]), 6, null, 0)[0].at).toBe(2.5)
    const spread = focusTimes(cleanFocus(Array(3).fill({ x: 0.5, y: 0.5 })), 8, null, 0)
    for (const [i, stop] of spread.entries()) {
      expect(stop.at).toBeGreaterThan(0)
      expect(stop.at).toBeLessThanOrEqual(7.7)
      if (i) expect(stop.at - spread[i - 1].at).toBeGreaterThanOrEqual(FOCUS_MOVE)
    }
    // Times given out of order or past the end are put right.
    const fixed = focusTimes(
      cleanFocus([
        { x: 0.1, y: 0.1, at: 5 },
        { x: 0.2, y: 0.2, at: 1 },
        { x: 0.3, y: 0.3, at: 50 }
      ]),
      8,
      null,
      0
    )
    expect(fixed.map((s) => s.at)).toEqual([5, 5.9, 7.7])
  })

  it('reaches the drawing page as moments in the scene', () => {
    const say = 'Local is free. The Pro plan adds cloud credits.'
    const spec = checkVideo({
      voiceover: true,
      scenes: [
        { kind: 'title', heading: 'Titan117' },
        { kind: 'image', image: IMAGE, fill: true, say, focus: [{ x: 0.6, y: 0.5, when: 'Pro' }] },
        { kind: 'image', image: IMAGE }
      ]
    })
    const words = spreadWords(say, 4)
    const timed = timeline(spec, [null, 4, null], [null, words, null])
    const job = buildJob(spec, timed, { images: new Map([[IMAGE, 'data:,']]), logo: '', audio: '' })
    expect(job.scenes[1].fill).toBe(true)
    // Seconds into its own scene, not into the video.
    const at = job.scenes[1].focus![0].at
    expect(at).toBeCloseTo(timed[1].voice!.at - timed[1].start + words[4].from)
    expect(at).toBeLessThan(timed[1].seconds)
    expect(job.scenes[2]).toMatchObject({ fill: false, focus: [] })
    expect(job.scenes[0]).toMatchObject({ fill: false, focus: [] })
  })
})

describe('how scenes change', () => {
  it('comes with the look, unless the video chooses', () => {
    expect(TRANSITION_LIST).toEqual([
      'fade',
      'cut',
      'slide',
      'zoom',
      'wipe',
      'push',
      'doors',
      'iris',
      'whip',
      'flash'
    ])
    expect(LOOK_STYLES.map((style) => transitionOf({ style }))).toEqual([
      'fade',
      'push',
      'fade',
      'zoom'
    ])
    expect(transitionOf({ style: 'bold', transition: 'cut' })).toBe('cut')
    expect(transitionOf({ transition: 'spin' })).toBe('fade')
    const scenes = [{ kind: 'title', heading: 'Hello' }]
    expect(checkVideo({ scenes }).look).not.toHaveProperty('transition')
    expect(checkVideo({ scenes, look: { transition: 'slide' } }).look.transition).toBe('slide')
    expect(checkVideo({ scenes, look: { transition: 'spin' } }).look).not.toHaveProperty(
      'transition'
    )
    const spec = checkVideo({ scenes, look: { style: 'lively' } })
    const job = buildJob(spec, timeline(spec, [null]), { images: new Map(), logo: '', audio: '' })
    expect(job.transition).toBe('zoom')
  })
})
