// Ready animated parts (decisions §112.4): a scene names a part and fills its
// words; the engine writes the page. That each part passes the scene check in
// every shape is tested in the real browser (test/live/video-scenes.live.ts).
import { describe, expect, it } from 'vitest'

import { checkVideo, pageHtmlProblem } from '../src/engine/lib/marketing/video'
import {
  PART_IDS,
  VIDEO_PARTS,
  describePart,
  fillPart,
  findParts
} from '../src/engine/lib/marketing/video-parts'

const example = (id: string): Record<string, unknown> =>
  Object.fromEntries(
    VIDEO_PARTS.find((p) => p.id === id)!.slots.map((slot) => [slot.name, slot.example])
  )

describe('ready video parts', () => {
  it('has a shelf of parts, each with a name, a use and an example that fills it', () => {
    expect(VIDEO_PARTS.length).toBeGreaterThanOrEqual(12)
    expect(new Set(PART_IDS).size).toBe(PART_IDS.length)
    for (const part of VIDEO_PARTS) {
      expect(part.id).toMatch(/^[a-z-]+$/)
      expect(part.about.length).toBeGreaterThan(20)
      expect(part.use.length).toBeGreaterThan(10)
      const html = fillPart(part.id, example(part.id))
      // A page the engine takes: nothing loaded, drawn with our own timeline.
      expect(pageHtmlProblem(html)).toBeNull()
      expect(html).toContain('scene.timeline(')
      expect(html).not.toMatch(/gsap|https?:\/\//i)
    }
  })

  it('is a scene by its name: the engine writes the page', () => {
    const spec = checkVideo({
      format: 'portrait',
      scenes: [
        { part: 'headline-slam', fill: { title: 'Your AI team' }, say: 'Meet your AI team.' },
        { part: 'cta-close', fill: { title: 'Get yours', button: 'Start free' }, seconds: 2.5 }
      ]
    })
    const [first, last] = spec.scenes
    expect(first.kind).toBe('page')
    expect(first.kind === 'page' && first.html).toContain('Your AI team')
    expect(first.kind === 'page' && first.heading).toBe('Headline slam')
    expect(first.seconds).toBe(3)
    expect(first.say).toBe('Meet your AI team.')
    expect(last.seconds).toBe(2.5)
  })

  it('says what to change when the words don’t fit the part', () => {
    expect(() => fillPart('nope', {})).toThrow(/no part "nope".*video_parts/)
    expect(() => fillPart('headline-slam', {})).toThrow(/"title" is missing/)
    expect(() =>
      fillPart('headline-slam', {
        title: 'A headline that goes on and on and on, far past what fits'
      })
    ).toThrow(/at most 44.*Say it shorter/)
    expect(() => fillPart('checklist', { title: 'One', items: ['only one'] })).toThrow(
      /list of 2 to 4 lines.*it has 1/
    )
    expect(() => fillPart('cta-close', { title: 'Go', button: 'Start', colour: 'red' })).toThrow(
      /no "colour".*title, button, where/
    )
    expect(() =>
      fillPart('bar-chart', { title: 'Cost', labels: ['A', 'B', 'C'], values: ['1', '2'] })
    ).toThrow(/same number of lines/)
    expect(() => checkVideo({ scenes: [{ part: 'count-up', fill: {} }] })).toThrow(
      /"value" is missing/
    )
  })

  it('keeps the words as words: nothing typed in can become markup or script', () => {
    const html = fillPart('chat-ask', {
      ask: '</script><img src=x onerror=alert(1)>',
      who: '<b>Writer</b>',
      answer: 'Tom & "Ann"'
    })
    expect(html).not.toContain('</script><img')
    expect(html).not.toContain('<b>Writer</b>')
    expect(html).toContain('&#60;b&#62;Writer')
    expect(html).toContain('Tom &#38; &#34;Ann&#34;')
    expect(html.match(/<\/script>/g)).toHaveLength(1)
  })

  it('finds a part by what the scene should show', () => {
    expect(findParts('a number that counts')[0].id).toBe('count-up')
    expect(findParts('a rebuilt product window')[0].id).toBe('ui-window')
    expect(findParts('tour of a screenshot of the app')[0].id).toBe('screen-tour')
    expect(findParts('closing call to action')[0].id).toBe('cta-close')
    expect(findParts('customer testimonial')[0].id).toBe('quote-card')
    expect(findParts('circle one detail with a pen')[0].id).toBe('freeze-mark')
    expect(findParts('the same screen before and after', 'app')[0].id).toBe('before-after-wipe')
    expect(findParts('', 'app').every((part) => part.group === 'app')).toBe(true)
    expect(findParts('', 'app').length).toBeGreaterThanOrEqual(13)
    expect(findParts('')).toHaveLength(VIDEO_PARTS.length)
    expect(findParts('zzzz')).toEqual([])
  })

  it('describes a part in a line, and in full with a scene to copy', () => {
    const part = VIDEO_PARTS.find((p) => p.id === 'checklist')!
    expect(describePart(part)).toMatch(/^checklist: .*Fill: "title", "items" \(list\)\.$/)
    const full = describePart(part, true)
    expect(full).toContain('2 to 4 lines, each up to 34 characters')
    expect(full).toContain('"part":"checklist"')
  })
})
