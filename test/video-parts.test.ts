// Ready animated parts (decisions §112.4): a scene names a part and fills its
// words; the engine writes the page. That each part passes the scene check in
// every shape is tested in the real browser (test/live/video-scenes.live.ts).
import { describe, expect, it } from 'vitest'

import { checkVideo, pageHtmlProblem } from '../src/engine/lib/marketing/video'
import {
  PART_GROUPS,
  PART_IDS,
  VIDEO_PARTS,
  describePart,
  fillPart,
  fillPartScene,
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

  it('keeps HTML the agent wrote after filling a part', () => {
    const filled = fillPart('headline-slam', { title: 'Your AI team' })
    const edited = filled.replace('Your AI team', 'Your AI team, live')
    const spec = checkVideo({
      scenes: [
        {
          part: 'headline-slam',
          fill: { title: 'Your AI team' },
          html: edited,
          say: 'Meet your AI team.'
        }
      ]
    })
    const [scene] = spec.scenes
    expect(scene.kind === 'page' && scene.html).toContain('Your AI team, live')
    expect(scene.kind === 'page' && scene.html).not.toContain('>Your AI team<')
    expect(scene.cue?.part).toBe('headline-slam')
  })

  it('rebuilds one product piece for a hero beat', () => {
    const html = fillPart('ui-piece', {
      title: 'Approve this post',
      detail: 'Ready for LinkedIn',
      action: 'Approve'
    })
    expect(pageHtmlProblem(html)).toBeNull()
    expect(html).toContain('Approve this post')
    expect(html).toContain('Approve')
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
    // Parts made to lie over a clip are found by their group or by asking for a clip (decisions §117.4).
    expect(findParts('')).toHaveLength(VIDEO_PARTS.filter((p) => p.group !== 'overlay').length)
    expect(findParts('', 'overlay').map((p) => p.id)).toEqual([
      'lower-third',
      'callout-note',
      'corner-badge',
      'highlight-box'
    ])
    expect(findParts('a name over the clip of the owner')[0].id).toBe('lower-third')
    expect(findParts('the name of the owner').some((p) => p.group === 'overlay')).toBe(false)
    expect(findParts('zzzz')).toEqual([])
  })

  // Decisions §117.7: devices, proof, numbers, code and steps.
  it('has over a hundred parts, in nine groups, and still hands over the few that fit', () => {
    expect(VIDEO_PARTS.length).toBeGreaterThanOrEqual(100)
    expect(Object.keys(PART_GROUPS)).toEqual([
      'app',
      'words',
      'product',
      'numbers',
      'proof',
      'steps',
      'overlay',
      'opening',
      'ending'
    ])
    for (const part of VIDEO_PARTS) expect(part.group in PART_GROUPS).toBe(true)
    expect(findParts('', 'proof').length).toBeGreaterThanOrEqual(9)
    expect(findParts('', 'steps').length).toBeGreaterThanOrEqual(7)
    expect(findParts('a customer review with stars')[0].id).toBe('review-card')
    expect(findParts('pricing plans')[0].id).toBe('plans-side')
    expect(findParts('the app in a phone', 'app')[0].id).toBe('phone-frame')
    expect(findParts('a terminal command')[0].id).toBe('terminal-run')
    expect(findParts('a countdown to the launch')[0].id).toBe('count-down')
    expect(findParts('a date in a calendar')[0].id).toBe('calendar-pick')
    expect(findParts('question and answer')[0].id).toBe('ask-answer')
    // Every new part says what it is for in words a search can meet.
    for (const part of VIDEO_PARTS) expect(part.tags.length).toBeGreaterThanOrEqual(5)
  })

  it('shows a screenshot in a device from the picture alone, and close to an area when given', () => {
    for (const id of ['phone-frame', 'laptop-frame']) {
      const alone = fillPartScene(id, {
        picture: 'shots/home.png',
        ...(id === 'phone-frame' ? { title: 'In your pocket' } : {})
      })
      expect(alone.images).toEqual(['shots/home.png'])
      expect(alone.html).toContain('{{image:0}}')
    }
    // One screenshot is shown in both devices; a second one is the phone's own.
    const one = fillPartScene('phone-and-laptop', { picture: 'shots/home.png' })
    expect(one.images).toEqual(['shots/home.png'])
    expect(one.html.match(/\{\{image:0\}\}/g)).toHaveLength(2)
    const two = fillPartScene('phone-and-laptop', {
      picture: 'shots/home.png',
      phone: 'shots/phone.png',
      area: '10 10 40 40'
    })
    expect(two.images).toEqual(['shots/home.png', 'shots/phone.png'])
    expect(two.html).toContain('[10,10,40,40]')
    expect(() =>
      fillPartScene('laptop-frame', { picture: 'shots/home.png', area: '90 90 40 40' })
    ).toThrow(/inside the picture/)
    expect(() => fillPartScene('browser-tabs', { picture: 'home.gif', tabs: ['Home'] })).toThrow(
      /PNG, JPEG or WebP/
    )
    const slides = fillPartScene('screen-slide', {
      pictures: ['a.png', 'b.png'],
      labels: ['First', 'Then']
    })
    expect(slides.images).toEqual(['a.png', 'b.png'])
  })

  it('keeps typed words as words in the parts that type them', () => {
    const terminal = fillPart('terminal-run', {
      command: '</script><b>x</b>',
      lines: ['<i>done</i>']
    })
    expect(terminal.match(/<\/script>/g)).toHaveLength(1)
    expect(terminal).not.toContain('<i>done</i>')
    const palette = fillPart('command-palette', {
      query: '"</script>',
      results: ['One <b>', 'Two', 'Three']
    })
    expect(palette.match(/<\/script>/g)).toHaveLength(1)
    expect(palette).not.toContain('One <b>')
    expect(() =>
      fillPart('plans-side', { names: ['A', 'B'], prices: ['$1'], notes: ['x', 'y'] })
    ).toThrow(/list of 2 to 3 lines/)
    // A request and its answer may have different numbers of lines.
    expect(() =>
      fillPart('api-call', {
        request: 'GET /v1/me',
        body: ['one'],
        status: '200 OK',
        answer: ['a', 'b', 'c']
      })
    ).not.toThrow()
  })

  it('describes a part in a line, and in full with a scene to copy', () => {
    const part = VIDEO_PARTS.find((p) => p.id === 'checklist')!
    expect(describePart(part)).toMatch(
      /^checklist: .*Fill \(≤ is the most characters\): "title" ≤40, "items" \(list\) ≤34\.$/
    )
    const full = describePart(part, true)
    expect(full).toContain('2 to 4 lines, each up to 34 characters')
    expect(full).toContain('"part":"checklist"')
  })
})
