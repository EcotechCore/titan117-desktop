// The designed scenes' own timeline (decisions §112.5): the same calls agents
// already write, worked out from the moment alone. A stand-in page, no browser.
import { describe, expect, it } from 'vitest'

import {
  SCENE_TIMELINE,
  installTimeline,
  type SceneTimeline
} from '../src/engine/lib/marketing/scene-timeline'

interface El {
  style: Record<string, string> & { setProperty(name: string, value: string): void }
  base: Record<string, string>
}
function page(names: string[]): {
  els: Record<string, El>
  scene: { timeline(o?: object): SceneTimeline }
  gsap: Record<string, (...args: unknown[]) => SceneTimeline>
  lines: SceneTimeline[]
} {
  const els: Record<string, El> = {}
  for (const name of names) {
    const style = { setProperty: (n: string, v: string) => void (style[n] = v) } as El['style']
    els[name] = { style, base: { opacity: '1', color: 'rgb(0, 0, 0)', width: '100px' } }
  }
  const w = {
    document: {
      documentElement: { clientWidth: 1920, clientHeight: 1080 },
      querySelectorAll: (sel: string) =>
        sel === '.all'
          ? Object.values(els)
          : sel
              .split(',')
              .map((s) => els[s.trim().slice(1)])
              .filter(Boolean)
    },
    getComputedStyle: (el: El) => ({ getPropertyValue: (n: string) => el.base[n] ?? '' })
  } as unknown as Parameters<typeof installTimeline>[0]
  installTimeline(w)
  const made = w as unknown as {
    scene: { timeline(o?: object): SceneTimeline }
    gsap: Record<string, (...args: unknown[]) => SceneTimeline>
    __titanTimelines: SceneTimeline[]
  }
  return { els, scene: made.scene, gsap: made.gsap, lines: made.__titanTimelines }
}
const opacity = (el: El): number => Number(el.style.opacity)

describe('a scene’s timeline', () => {
  it('moves a thing from where it is to where it is told, eased, and stays there', () => {
    const { els, scene } = page(['a'])
    const tl = scene.timeline()
    tl.to('#a', { x: 200, opacity: 0, duration: 1, ease: 'none' }, 1)
    tl.render(0.5)
    expect(els.a.style.transform).toContain('translate(0px, 0px)')
    expect(opacity(els.a)).toBe(1)
    tl.render(1.5)
    expect(els.a.style.transform).toContain('translate(100px, 0px)')
    expect(opacity(els.a)).toBeCloseTo(0.5)
    tl.render(9)
    expect(els.a.style.transform).toContain('translate(200px, 0px)')
    expect(opacity(els.a)).toBe(0)
    expect(tl.duration()).toBe(2)
  })

  it('draws a moment the same whatever was drawn before', () => {
    const { els, scene } = page(['a'])
    const tl = scene.timeline()
    tl.from('#a', { y: 80, opacity: 0, duration: 0.4, ease: 'power4.out' }, 0.2)
    tl.to('#a', { scale: 1.5, duration: 0.5, ease: 'back.out' }, 1)
    tl.render(0.4)
    const first = { ...els.a.style }
    tl.render(1.3)
    tl.render(0)
    tl.render(0.4)
    expect({ ...els.a.style }).toEqual(first)
  })

  it('shows a "from" before it begins, and a "to" only once it has', () => {
    const { els, scene } = page(['a', 'b'])
    const tl = scene.timeline()
    tl.from('#a', { opacity: 0, duration: 0.5 }, 1)
    tl.to('#b', { opacity: 0, duration: 0.5 }, 1)
    tl.render(0)
    expect(opacity(els.a)).toBe(0)
    expect(opacity(els.b)).toBe(1)
    tl.render(2)
    expect(opacity(els.a)).toBe(1)
    expect(opacity(els.b)).toBe(0)
  })

  it('places tweens one after another, together ("<"), later ("+=") and at a label', () => {
    const { els, scene } = page(['a', 'b', 'c', 'd'])
    const tl = scene.timeline({ defaults: { duration: 1, ease: 'none' } })
    tl.to('#a', { x: 100 })
    tl.to('#b', { x: 100 }, '<')
    tl.to('#c', { x: 100 }, '+=1')
    tl.addLabel('end', 5)
    tl.to('#d', { x: 100 }, 'end')
    const x = (el: El): string => /translate\(([-\d.]+)px/.exec(el.style.transform)![1]
    tl.render(0.5)
    expect([x(els.a), x(els.b), x(els.c), x(els.d)]).toEqual(['50', '50', '0', '0'])
    tl.render(2.5)
    expect(x(els.c)).toBe('50')
    tl.render(5.5)
    expect(x(els.d)).toBe('50')
    expect(tl.duration()).toBe(6)
  })

  it('staggers a list, one after another', () => {
    const { els, scene } = page(['a', 'b', 'c'])
    const tl = scene.timeline()
    tl.from('.all', { opacity: 0, duration: 0.2, ease: 'none', stagger: 0.1 }, 0)
    tl.render(0.15)
    expect(
      [opacity(els.a), opacity(els.b), opacity(els.c)].map((v) => Math.round(v * 100))
    ).toEqual([75, 25, 0])
  })

  it('moves colours, blurs and sizes number by number', () => {
    const { els, scene } = page(['a'])
    const tl = scene.timeline()
    tl.fromTo('#a', { filter: 'blur(8px)' }, { filter: 'blur(0px)', duration: 1, ease: 'none' }, 0)
    tl.to('#a', { color: '#ff0000', width: 300, duration: 1, ease: 'none' }, 0)
    tl.render(0.5)
    expect(els.a.style.filter).toBe('blur(4px)')
    expect(els.a.style.color).toBe('rgba(128, 0, 0, 1)')
    expect(els.a.style.width).toBe('200px')
  })

  it('knows the eases by their names', () => {
    const { els, scene } = page(['a', 'b', 'c'])
    const tl = scene.timeline()
    tl.to('#a', { opacity: 0, duration: 1, ease: 'power4.out' }, 0)
    tl.to('#b', { opacity: 0, duration: 1, ease: 'power3.in' }, 0)
    tl.to('#c', { opacity: 0, duration: 1, ease: 'expo.inOut' }, 0)
    tl.render(0.25)
    // Out is ahead of the clock, in is behind it.
    expect(opacity(els.a)).toBeLessThan(0.3)
    expect(opacity(els.b)).toBeGreaterThan(0.95)
    tl.render(0.5)
    expect(opacity(els.c)).toBeCloseTo(0.5)
  })

  it('answers to the names a scene written from habit uses, and refuses what it doesn’t offer', () => {
    const { els, gsap, lines } = page(['a'])
    gsap.registerPlugin()
    const tl = gsap.timeline({ paused: true })
    tl.fromTo('#a', { opacity: 0 }, { opacity: 1, duration: 1, ease: 'none' }, 0)
    gsap.to('#a', { x: 40, duration: 1, ease: 'none' })
    expect(lines).toHaveLength(2)
    for (const line of lines) line.render(0.5)
    expect(opacity(els.a)).toBeCloseTo(0.5)
    expect(els.a.style.transform).toContain('translate(20px, 0px)')
    expect(() => tl.to('#a', { x: 1, repeat: -1 })).toThrow(/can’t repeat for ever/)
    expect(() => tl.to('#a', { keyframes: [] })).toThrow(/isn't offered/)
  })

  it('turns a thing in depth, softens it, springs it and draws a line on (decisions §113.2)', () => {
    const { els, scene } = page(['a', 'b', 'c'])
    const tl = scene.timeline()
    tl.fromTo(
      '#a',
      { rotationX: 60, z: -200, perspective: 900, blur: 12 },
      { rotationX: 0, z: 0, perspective: 900, blur: 0, duration: 1, ease: 'none' },
      0
    )
    tl.render(0.5)
    expect(els.a.style.transform).toMatch(/^perspective\(900px\) /)
    expect(els.a.style.transform).toContain('translateZ(-100px) rotateX(30deg) rotateY(0deg)')
    expect(els.a.style.filter).toBe('blur(6px)')
    tl.render(1)
    expect(els.a.style.filter).toBe('none')
    // A thing moved flat keeps the flat transform it had before depth was offered.
    tl.to('#b', { x: 10, duration: 1, ease: 'spring(0.25)' }, 0)
    tl.render(1)
    expect(els.b.style.transform).not.toContain('rotateX')
    expect(els.b.style.transform).toContain('translate(10px, 0px)')
    let over = 0
    for (let t = 0; t <= 1; t += 0.02) {
      tl.render(t)
      over = Math.max(over, Number(/translate\(([-\d.]+)px/.exec(els.b.style.transform)![1]))
    }
    expect(over).toBeGreaterThan(10.3)
    // A line: as much of its length as asked, by either name.
    ;(els.c as unknown as { getTotalLength(): number }).getTotalLength = () => 400
    tl.fromTo('#c', { draw: 0 }, { draw: 1, duration: 1, ease: 'none' }, 0)
    tl.render(0.25)
    expect(els.c.style.strokeDasharray).toBe('400 400')
    expect(els.c.style.strokeDashoffset).toBe('300')
    const other = page(['c'])
    ;(other.els.c as unknown as { getTotalLength(): number }).getTotalLength = () => 100
    const tl2 = other.scene.timeline()
    tl2.fromTo('#c', { drawSVG: '0%' }, { drawSVG: '100%', duration: 1, ease: 'none' }, 0)
    tl2.render(0.5)
    expect(other.els.c.style.strokeDashoffset).toBe('50')
  })

  it('flies a camera to an area of a stage and holds there (decisions §113.2)', () => {
    const { els, scene, lines } = page(['shot', 'row'])
    const w = scene as unknown as {
      camera(
        stage: string,
        o?: object
      ): {
        to(area: unknown, at?: number, vars?: object): unknown
        state(t: number): { x: number; y: number; scale: number }
        point(x: number, y: number, t: number): { x: number; y: number }
      }
    }
    Object.assign(els.shot, { offsetWidth: 1920, offsetHeight: 1200 })
    Object.assign(els.row, {
      offsetWidth: 480,
      offsetHeight: 270,
      offsetLeft: 960,
      offsetTop: 600,
      offsetParent: els.shot
    })
    const cam = w.camera('#shot')
    cam.to('whole', 0)
    cam.to([50, 50, 25, 22.5], 1, { duration: 1, ease: 'none' })
    cam.to('#row', 3)
    // The whole stage, fitted in a 1920 by 1080 frame.
    expect(cam.state(0)).toEqual({ x: 96, y: 0, scale: 0.9 })
    // A quarter of its width fills the frame: four times closer, its middle in the middle.
    const close = cam.state(2)
    expect(close.scale).toBeCloseTo(4)
    expect(close.x).toBeCloseTo(960 - 1200 * 4)
    expect(close.y).toBeCloseTo(540 - 735 * 4)
    // Half way there the scale is the geometric middle: even to the eye.
    expect(cam.state(1.5).scale).toBeCloseTo(Math.sqrt(0.9 * 4))
    // An element inside the stage is an area too, and a point of the stage can be followed.
    expect(cam.state(3).scale).toBeCloseTo(4)
    expect(cam.point(62.5, 61.25, 2)).toEqual({ x: 960, y: 540 })
    for (const line of lines) line.render(2)
    expect(els.shot.style.transform).toBe('translate(-3840px, -2400px) scale(4)')
    expect(els.shot.style.transformOrigin).toBe('0 0')
  })

  it('is one piece of script a page can run', () => {
    expect(SCENE_TIMELINE.startsWith('(')).toBe(true)
    expect(SCENE_TIMELINE.endsWith(')(window)')).toBe(true)
    expect(SCENE_TIMELINE).not.toMatch(/\bimport\b|\brequire\(/)
  })
})
