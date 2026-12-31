/**
 * Pairs of type and the colour of a video's words (decisions §115): pure
 * choices kept with the look and handed to scenes as CSS variables.
 */
import { describe, expect, it } from 'vitest'

import { contrast } from '../src/engine/lib/marketing/scene-check'
import { checkVideo, sceneLook } from '../src/engine/lib/marketing/video'
import {
  TEXT_COLOUR_IDS,
  TYPE_PAIRS,
  TYPE_PAIR_IDS,
  inkOf,
  lookColours,
  styleVars,
  textColourOf,
  typePairOf
} from '../src/shared/video'

const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16)
]
const scenes = [{ kind: 'title', heading: 'Fresh bread' }]

describe('a video’s pair of type and text colour', () => {
  it('keeps a known choice with the look, and nothing when it is the plain one or unknown', () => {
    const spec = checkVideo({ scenes, look: { type: 'editorial', ink: 'warm' } })
    expect(spec.look.type).toBe('editorial')
    expect(spec.look.ink).toBe('warm')
    const plain = checkVideo({ scenes, look: { type: 'plain', ink: 'white' } })
    expect('type' in plain.look).toBe(false)
    expect('ink' in plain.look).toBe(false)
    const odd = checkVideo({ scenes, look: { type: 'Comic Sans', ink: 'url(x)' } })
    expect('type' in odd.look).toBe(false)
    expect(typePairOf('nope')).toBe('plain')
    expect(textColourOf(undefined)).toBe('white')
  })

  it('names shipped OFL faces first, then fonts a laptop has, with nothing a page could load', () => {
    for (const id of TYPE_PAIR_IDS) {
      const pair = TYPE_PAIRS[id]
      expect(`${pair.heading}${pair.body}`).toMatch(/^[A-Za-z0-9 ,-]*$/)
      expect(`${pair.heading} ${pair.body}`).toMatch(
        /Inter|Source Serif 4|Barlow Condensed|IBM Plex Mono/
      )
      expect(pair.scale).toBeGreaterThan(0.7)
      expect(pair.scale).toBeLessThanOrEqual(1)
    }
  })

  it('gives every text colour enough contrast on the dark ground of every look', () => {
    for (const primary of ['#2f7cf6', '#ff6347', '#0f766e', '#facc15', '#111827'])
      for (const style of ['clear', 'bold', 'calm', 'lively'] as const) {
        const dark = lookColours({
          primary,
          accent: '#1f2937',
          font: '',
          name: '',
          logo: '',
          style
        }).dark
        for (const id of TEXT_COLOUR_IDS) {
          const ink = inkOf(id, primary)
          expect(contrast(rgb(ink.heading), rgb(dark))).toBeGreaterThanOrEqual(4.5)
          expect(contrast(rgb(ink.text), rgb(dark))).toBeGreaterThanOrEqual(7)
        }
      }
  })

  it('hands a designed scene the families, the size and the colours as variables', () => {
    const look = checkVideo({
      scenes,
      look: { type: 'technical', ink: 'brand', primary: '#2f7cf6' }
    }).look
    const vars = sceneLook(look, '').vars!
    expect(vars['--font-heading']).toMatch(/^IBM Plex Mono, Cascadia Code, Consolas/)
    expect(vars['--heading-scale']).toBe('0.8')
    expect(vars['--heading-colour']).toMatch(/^#[0-9a-f]{6}$/)
    expect(vars['--heading-colour']).not.toBe('#ffffff')
    expect(vars['--text-colour']).toBe('#ffffff')
    // The plain pair keeps the brand's own font for headings.
    expect(styleVars('clear', { font: 'Figtree', primary: '#2f7cf6' })['--font-heading']).toMatch(
      /^Figtree, Inter, Segoe UI/
    )
    expect(styleVars('clear')['--heading-colour']).toBe('#ffffff')
  })
})
