/**
 * A timeline for designed scenes (decisions §112.5): `scene.timeline()` with
 * `to`, `from`, `fromTo`, `set`, a place in seconds, `stagger`, and eases by
 * the names agents already write (`power4.out`, `expo.out`, `back.out`…).
 *
 * It is our own code. GSAP, whose calls it resembles, is not used or shipped:
 * its licence isn't an open-source one (decisions §4). The common calls are
 * also offered as `gsap.timeline()`, `gsap.to()` and so on, so a scene written
 * from habit still runs; what isn't offered throws, and the check reports it.
 *
 * It keeps no state between frames: `render(t)` works out every value from
 * `t` alone, so a moment always draws the same picture (the scene's rule).
 *
 * `installTimeline` runs in the scene's page and must stay self-contained.
 */

interface Tween {
  el: HTMLElement
  prop: string
  start: number
  dur: number
  ease: (p: number) => number
  from: string | number | null
  to: string | number | null
  /** A `from` tween shows its start before it begins; a `to` tween doesn't. */
  early: boolean
  repeat: number
  yoyo: boolean
  order: number
}

export interface SceneTimeline {
  to(targets: unknown, vars: Record<string, unknown>, at?: unknown): SceneTimeline
  from(targets: unknown, vars: Record<string, unknown>, at?: unknown): SceneTimeline
  fromTo(
    targets: unknown,
    from: Record<string, unknown>,
    to: Record<string, unknown>,
    at?: unknown
  ): SceneTimeline
  set(targets: unknown, vars: Record<string, unknown>, at?: unknown): SceneTimeline
  addLabel(name: string, at?: unknown): SceneTimeline
  duration(): number
  render(t: number): void
}

interface TimelineWindow {
  document: Document
  getComputedStyle(el: Element): CSSStyleDeclaration
  scene?: Record<string, unknown>
  gsap?: unknown
  __titanTimelines?: SceneTimeline[]
}

/** Runs in the scene's page. Self-contained: nothing from outside this function. */
export function installTimeline(w: TimelineWindow): void {
  const all: SceneTimeline[] = (w.__titanTimelines = [])
  const TRANSFORMS: Record<string, number> = {
    x: 0,
    y: 0,
    xPercent: 0,
    yPercent: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    rotate: 0,
    skewX: 0,
    skewY: 0,
    // Depth (decisions §113.2): turning about the flat axes, and nearer or further.
    rotationX: 0,
    rotationY: 0,
    z: 0,
    perspective: 0
  }
  /** Not CSS values of their own: a soft focus in pixels, and how much of a line is drawn (0 to 1). */
  const SPECIAL: Record<string, number> = { blur: 0, draw: 1 }
  const PX =
    /^(width|height|top|left|right|bottom|margin|padding|fontSize|letterSpacing|borderRadius|borderWidth|gap|maxWidth|maxHeight|minWidth|minHeight)/
  const CONTROL =
    /^(duration|ease|delay|stagger|repeat|yoyo|overwrite|immediateRender|id|onStart|onUpdate|onComplete|onRepeat|lazy|paused|defaults|force3D|transformOrigin_)$/

  const clamp = (p: number): number => (p < 0 ? 0 : p > 1 ? 1 : p)
  const powers: Record<string, number> = {
    power1: 2,
    power2: 3,
    power3: 4,
    power4: 5,
    quad: 2,
    cubic: 3,
    quart: 4,
    quint: 5,
    strong: 5
  }
  const ins: Record<string, (p: number) => number> = {
    expo: (p) => (p === 0 ? 0 : Math.pow(2, 10 * (p - 1))),
    sine: (p) => 1 - Math.cos((p * Math.PI) / 2),
    circ: (p) => 1 - Math.sqrt(1 - p * p),
    back: (p) => p * p * (2.70158 * p - 1.70158),
    elastic: (p) =>
      p === 0 || p === 1
        ? p
        : -Math.pow(2, 10 * (p - 1)) * Math.sin(((p - 1.075) * (2 * Math.PI)) / 0.3),
    bounce: (p) => {
      const q = 1 - p
      const n = 7.5625
      const d = 2.75
      const out =
        q < 1 / d
          ? n * q * q
          : q < 2 / d
            ? n * (q - 1.5 / d) * (q - 1.5 / d) + 0.75
            : q < 2.5 / d
              ? n * (q - 2.25 / d) * (q - 2.25 / d) + 0.9375
              : n * (q - 2.625 / d) * (q - 2.625 / d) + 0.984375
      return 1 - out
    }
  }
  const easeOf = (name: unknown): ((p: number) => number) => {
    if (typeof name === 'function') return name as (p: number) => number
    const curve =
      typeof name === 'string'
        ? /^cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)$/.exec(
            name.trim()
          )
        : null
    if (curve) {
      const [x1, y1, x2, y2] = curve.slice(1).map(Number)
      const at = (a: number, b: number, s: number): number =>
        3 * a * s * (1 - s) * (1 - s) + 3 * b * s * s * (1 - s) + s * s * s
      return (p) => {
        if (p <= 0 || p >= 1) return p <= 0 ? 0 : 1
        let lo = 0
        let hi = 1
        for (let i = 0; i < 24; i++) {
          const mid = (lo + hi) / 2
          if (at(x1, x2, mid) < p) lo = mid
          else hi = mid
        }
        return at(y1, y2, (lo + hi) / 2)
      }
    }
    // A spring: overshoots and settles. spring(0.25) bounces once clearly; spring(1) doesn't.
    const spring =
      typeof name === 'string' ? /^spring(?:\(\s*([\d.]+)\s*\))?$/.exec(name.trim()) : null
    if (spring) {
      const damp = Math.min(1, Math.max(0.05, Number(spring[1] ?? 0.35)))
      const raw = (p: number): number =>
        1 - Math.exp(-p * (4 + 8 * damp)) * Math.cos(p * Math.PI * 2 * (1.6 - damp * 1.1))
      const last = raw(1)
      return (p) => (p <= 0 ? 0 : p >= 1 ? 1 : raw(p) + (1 - last) * p)
    }
    const text = typeof name === 'string' ? name.replace(/\(.*\)$/, '') : 'power1.out'
    const [family, kind = 'out'] = text.split('.')
    if (family === 'none' || family === 'linear') return (p) => p
    const power = powers[family]
    const into = power ? (p: number): number => Math.pow(p, power) : ins[family]
    if (!into) return (p) => 1 - Math.pow(1 - p, 2)
    if (kind === 'in' || kind === 'easeIn') return into
    if (kind === 'inOut' || kind === 'easeInOut')
      return (p) => (p < 0.5 ? into(p * 2) / 2 : 1 - into((1 - p) * 2) / 2)
    return (p) => 1 - into(1 - p)
  }

  const targetsOf = (targets: unknown): HTMLElement[] => {
    if (!targets) return []
    if (typeof targets === 'string')
      return Array.from(w.document.querySelectorAll(targets)) as HTMLElement[]
    if (typeof (targets as { length?: unknown }).length === 'number' && !(targets as Node).nodeType)
      return Array.from(targets as ArrayLike<unknown>).flatMap(targetsOf)
    return [targets as HTMLElement]
  }

  /** Colours in one spelling, so any two can be moved between: rgba(r, g, b, a). */
  const hex = (text: string): string =>
    text
      .replace(/#([0-9a-f]{3,8})\b/gi, (whole, h: string) => {
        const full = h.length <= 4 ? h.replace(/./g, (c) => c + c) : h
        if (full.length !== 6 && full.length !== 8) return whole
        const n = (i: number): number => parseInt(full.slice(i, i + 2), 16)
        const alpha = full.length === 8 ? Math.round((n(6) / 255) * 1000) / 1000 : 1
        return `rgba(${n(0)}, ${n(2)}, ${n(4)}, ${alpha})`
      })
      .replace(/rgb\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*\)/g, 'rgba($1, $2, $3, 1)')
      .replace(
        /rgba\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*[,/]\s*([\d.]+)\s*\)/g,
        'rgba($1, $2, $3, $4)'
      )
  const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi
  /** Between two values: numbers move; text that matches but for its numbers moves number by number. */
  const between = (from: string | number, to: string | number, p: number): string | number => {
    if (typeof from === 'number' && typeof to === 'number') return from + (to - from) * p
    // A bare number next to a length takes the length's unit: 0 and "6vmin" are 0vmin and 6vmin.
    const unitOf = (v: string | number): string =>
      typeof v === 'string' ? (/^-?\d*\.?\d+([a-z%]+)$/i.exec(v.trim())?.[1] ?? '') : ''
    const a = hex(typeof from === 'number' ? `${from}${unitOf(to)}` : from)
    const b = hex(typeof to === 'number' ? `${to}${unitOf(from)}` : to)
    const an = a.match(NUMBER) ?? []
    const bn = b.match(NUMBER) ?? []
    if (an.length !== bn.length || a.replace(NUMBER, '#') !== b.replace(NUMBER, '#'))
      return p >= 1 ? to : p <= 0 ? from : p < 0.5 ? from : to
    let i = 0
    return b.replace(NUMBER, () => {
      const x = Number(an[i])
      const y = Number(bn[i++])
      const whole = /^rgba?\(/.test(b) && i <= 3
      const v = x + (y - x) * p
      return String(whole ? Math.round(v) : Math.round(v * 10000) / 10000)
    })
  }

  const cssName = (prop: string): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
  const bases = new Map<HTMLElement, Record<string, string>>()
  const lengths = new Map<HTMLElement, number>()
  const baseOf = (el: HTMLElement, prop: string): string | number => {
    if (prop in TRANSFORMS) return TRANSFORMS[prop]
    if (prop in SPECIAL) return SPECIAL[prop]
    let known = bases.get(el)
    if (!known) bases.set(el, (known = {}))
    if (!(prop in known)) {
      const name = prop === 'autoAlpha' ? 'opacity' : cssName(prop)
      known[prop] = w.getComputedStyle(el).getPropertyValue(name) || ''
    }
    const value = known[prop]
    return prop === 'opacity' || prop === 'autoAlpha' ? Number(value || 1) : value
  }
  const unit = (prop: string, value: unknown): string | number => {
    if (typeof value === 'number')
      return prop in TRANSFORMS ||
        prop in SPECIAL ||
        prop === 'opacity' ||
        prop === 'autoAlpha' ||
        !PX.test(prop)
        ? value
        : `${value}px`
    return String(value)
  }

  const make = (defaults: Record<string, unknown> = {}): SceneTimeline => {
    const tweens: Tween[] = []
    const labels: Record<string, number> = {}
    let end = 0
    let lastStart = 0
    let order = 0
    let built = false

    const place = (at: unknown): number => {
      if (typeof at === 'number') return Math.max(0, at)
      if (typeof at !== 'string' || !at) return end
      const m = /^(<|>)?\s*(?:([+-])=)?\s*(-?\d*\.?\d+)?$/.exec(at)
      if (m && (m[1] || m[2] || m[3])) {
        const base = m[1] === '<' ? lastStart : end
        const amount = m[3] ? Number(m[3]) : 0
        return Math.max(0, base + (m[2] === '-' ? -amount : amount))
      }
      const label = /^([A-Za-z_][\w-]*)\s*(?:([+-])=\s*(-?\d*\.?\d+))?$/.exec(at)
      if (label && label[1] in labels)
        return Math.max(
          0,
          labels[label[1]] + (label[3] ? (label[2] === '-' ? -1 : 1) * Number(label[3]) : 0)
        )
      return end
    }

    const add = (
      targets: unknown,
      from: Record<string, unknown> | null,
      to: Record<string, unknown> | null,
      at: unknown,
      instant = false
    ): SceneTimeline => {
      // Names from habit for things we do offer.
      for (const source of [from, to])
        if (source) {
          if ('transformPerspective' in source) {
            source.perspective = source.transformPerspective
            delete source.transformPerspective
          }
          if ('drawSVG' in source) {
            const text = String(source.drawSVG)
            source.draw = /%/.test(text) ? parseFloat(text) / 100 : Number(text) || 0
            delete source.drawSVG
          }
        }
      const vars = { ...defaults, ...(from ?? {}), ...(to ?? {}) } as Record<string, unknown>
      for (const key of ['keyframes', 'scrollTrigger', 'motionPath', 'morphSVG'])
        if (key in vars) throw new Error(`"${key}" isn't offered by the scene's timeline.`)
      if (vars.repeat === -1)
        throw new Error(
          'A tween can’t repeat for ever: a scene has an end. Give "repeat" a number.'
        )
      const els = targetsOf(targets)
      const dur = instant ? 0 : Math.max(0, Number(vars.duration ?? 0.5))
      const delay = Number(vars.delay ?? 0) || 0
      const each =
        typeof vars.stagger === 'number'
          ? vars.stagger
          : Number((vars.stagger as { each?: number } | undefined)?.each ?? 0) || 0
      const amount = Number((vars.stagger as { amount?: number } | undefined)?.amount ?? 0)
      const gap = amount && els.length > 1 ? amount / (els.length - 1) : each
      const repeat = Math.max(0, Math.floor(Number(vars.repeat ?? 0)) || 0)
      const begin = place(at) + delay
      const ease = easeOf(vars.ease)
      const props = new Set<string>()
      for (const source of [from, to])
        for (const key of Object.keys(source ?? {})) if (!CONTROL.test(key)) props.add(key)
      els.forEach((el, i) => {
        for (const prop of props) {
          const name = prop === 'rotate' ? 'rotation' : prop
          tweens.push({
            el,
            prop: name,
            start: begin + i * gap,
            dur,
            ease,
            from: from && prop in from ? unit(name, from[prop]) : null,
            to: to && prop in to ? unit(name, to[prop]) : null,
            early: !!from && vars.immediateRender !== false,
            repeat,
            yoyo: vars.yoyo === true,
            order: order++
          })
        }
      })
      lastStart = begin
      end = Math.max(end, begin + dur * (repeat + 1) + Math.max(0, els.length - 1) * gap)
      built = false
      return api
    }

    /** Each element's tweens by what they change, in the order they start. */
    let chains = new Map<HTMLElement, Record<string, Tween[]>>()
    /** Fill in each tween's missing end from what came before it, or the element's own style. */
    const build = (): void => {
      chains = new Map()
      for (const tween of tweens) {
        let props = chains.get(tween.el)
        if (!props) chains.set(tween.el, (props = {}))
        ;(props[tween.prop] ??= []).push(tween)
      }
      for (const props of chains.values())
        for (const list of Object.values(props)) {
          list.sort((a, b) => a.start - b.start || a.order - b.order)
          list.forEach((tween, i) => {
            const base = i > 0 ? (list[i - 1].to as string | number) : baseOf(tween.el, tween.prop)
            if (tween.to === null) tween.to = base
            if (tween.from === null) tween.from = base
          })
        }
      built = true
    }

    const render = (t: number): void => {
      if (!built) build()
      const values = new Map<HTMLElement, Record<string, string | number>>()
      for (const [el, props] of chains) {
        const out: Record<string, string | number> = {}
        for (const [prop, list] of Object.entries(props)) {
          // The last tween that has started decides; before any has, the first one's start does.
          let tween = list[0]
          for (const next of list) if (next.start <= t) tween = next
          if (t < tween.start && !tween.early) {
            out[prop] = baseOf(el, prop)
            continue
          }
          let p = tween.dur > 0 ? (t - tween.start) / tween.dur : t >= tween.start ? 1 : 0
          if (tween.repeat > 0 && p > 0) {
            const turn = Math.min(tween.repeat, Math.floor(p))
            const done = p >= tween.repeat + 1
            p = done ? 1 : p - turn
            if (tween.yoyo && (done ? tween.repeat : turn) % 2 === 1) p = 1 - p
          }
          out[prop] = between(
            tween.from as string | number,
            tween.to as string | number,
            tween.ease(clamp(p))
          )
        }
        values.set(el, out)
      }
      for (const [el, out] of values) {
        let moved = false
        for (const prop of Object.keys(out)) if (prop in TRANSFORMS) moved = true
        if (moved) {
          const v = (name: string): number =>
            typeof out[name] === 'number' ? (out[name] as number) : TRANSFORMS[name]
          const px = (name: string): string =>
            typeof out[name] === 'string' ? (out[name] as string) : `${v(name)}px`
          const scale = v('scale')
          const deep =
            'rotationX' in out || 'rotationY' in out || 'z' in out || 'perspective' in out
          el.style.transform =
            (v('perspective') > 0 ? `perspective(${px('perspective')}) ` : '') +
            `translate(${px('x')}, ${px('y')}) translate(${v('xPercent')}%, ${v('yPercent')}%) ` +
            (deep
              ? `translateZ(${px('z')}) rotateX(${v('rotationX')}deg) rotateY(${v('rotationY')}deg) `
              : '') +
            `rotate(${v('rotation')}deg) skew(${v('skewX')}deg, ${v('skewY')}deg) ` +
            `scale(${scale * v('scaleX')}, ${scale * v('scaleY')})`
        }
        for (const [prop, value] of Object.entries(out)) {
          if (prop in TRANSFORMS) continue
          if (prop === 'blur') {
            const soft = Math.max(0, Number(value) || 0)
            el.style.filter = soft > 0.01 ? `blur(${Math.round(soft * 100) / 100}px)` : 'none'
            continue
          }
          if (prop === 'draw') {
            // A line drawn on: as much of its length as `draw` says, from its start.
            const line = el as unknown as { getTotalLength?: () => number }
            const length = lengths.get(el) ?? (line.getTotalLength ? line.getTotalLength() : 0)
            lengths.set(el, length)
            const share = Math.min(1, Math.max(0, Number(value) || 0))
            el.style.strokeDasharray = `${length} ${length}`
            el.style.strokeDashoffset = String(Math.round(length * (1 - share) * 100) / 100)
            continue
          }
          if (prop === 'autoAlpha') {
            el.style.opacity = String(value)
            el.style.visibility = Number(value) <= 0 ? 'hidden' : 'inherit'
          } else if (prop.startsWith('--')) el.style.setProperty(prop, String(value))
          else (el.style as unknown as Record<string, string>)[prop] = String(value)
        }
      }
    }

    const api: SceneTimeline = {
      to: (targets, vars, at) => add(targets, null, vars, at),
      from: (targets, vars, at) => add(targets, vars, null, at),
      fromTo: (targets, from, to, at) => add(targets, from, to, at),
      set: (targets, vars, at) => add(targets, null, vars, at, true),
      addLabel(name, at) {
        labels[name] = place(at)
        return api
      },
      duration: () => end,
      render
    }
    // The calls a scene written from habit makes on a timeline: they change nothing here.
    const quiet = api as unknown as Record<string, unknown>
    for (const name of ['play', 'pause', 'paused', 'restart', 'progress', 'time', 'kill'])
      quiet[name] = () => api
    quiet.seek = quiet.totalTime = (t: unknown) => {
      if (typeof t === 'number') render(t)
      return api
    }
    quiet.add = (what: unknown, at: unknown) => {
      if (typeof what === 'string') return api.addLabel(what, at)
      return api
    }
    all.push(api)
    return api
  }

  let root: SceneTimeline | null = null
  const loose = (): SceneTimeline => (root ??= make())
  const scene = (w.scene ??= {})
  scene.timeline = (defaults?: { defaults?: Record<string, unknown> } & Record<string, unknown>) =>
    make((defaults?.defaults ?? {}) as Record<string, unknown>)
  /** A function drawn with the timelines at every moment: for a number that counts or text that types. */
  scene.onFrame = (fn: (t: number, scene: unknown) => void) => {
    all.push({ render: (t: number) => fn(t, scene) } as unknown as SceneTimeline)
  }
  /** The look's own pace, in seconds, and its ease: what its CSS variables say. */
  scene.motion = () => {
    const style = w.getComputedStyle(w.document.documentElement)
    const seconds = (name: string, or: number): number =>
      parseFloat(style.getPropertyValue(name)) || or
    return {
      move: seconds('--move', 0.45),
      out: seconds('--out', 0.25),
      stagger: seconds('--stagger', 0.08),
      ease: style.getPropertyValue('--ease').trim() || 'power4.out'
    }
  }
  /**
   * A camera over a picture or a page (decisions §113.2): the stage is moved and scaled so
   * that an area of it fills the frame. An area is "whole", "cover", an element or selector inside the
   * stage, or [x, y, width, height] in percent of the stage. The stage keeps its own size, so
   * a picture laid out at its own pixels stays sharp when the camera is close.
   */
  scene.camera = (
    stageTarget: unknown,
    options: {
      frame?: unknown
      fill?: number
      inside?: boolean
      max?: number
      /** A screen capture: never so far that its words can't be read, never so close that they are cut off. */
      sharp?: boolean
    } = {}
  ) => {
    const stage = targetsOf(stageTarget)[0]
    if (!stage) throw new Error('scene.camera: the stage was not found.')
    const frameEl = options.frame ? targetsOf(options.frame)[0] : null
    stage.style.transformOrigin = '0 0'
    interface Stop {
      at: number
      dur: number
      ease: (p: number) => number
      area: unknown
      fill: number
    }
    const stops: Stop[] = []
    const frame = (): { w: number; h: number } =>
      frameEl
        ? { w: frameEl.clientWidth, h: frameEl.clientHeight }
        : { w: w.document.documentElement.clientWidth, h: w.document.documentElement.clientHeight }
    /** The area in the stage's own pixels. */
    const rectOf = (area: unknown): [number, number, number, number] => {
      const sw = stage.offsetWidth
      const sh = stage.offsetHeight
      if (Array.isArray(area) && area.length === 4) {
        const [x, y, rw, rh] = area.map(Number)
        return [(x / 100) * sw, (y / 100) * sh, (rw / 100) * sw, (rh / 100) * sh]
      }
      if (area && area !== 'whole' && area !== 'cover') {
        const el = targetsOf(area)[0]
        if (el) {
          let x = 0
          let y = 0
          for (
            let a: HTMLElement | null = el;
            a && a !== stage;
            a = a.offsetParent as HTMLElement | null
          ) {
            x += a.offsetLeft
            y += a.offsetTop
          }
          return [x, y, el.offsetWidth, el.offsetHeight]
        }
      }
      return [0, 0, sw, sh]
    }
    /**
     * Where the capture has ink (letters, lines), on a coarse grid: read once from the
     * picture itself, so the frame's edge can be put between two lines of words and not
     * through one (the videos of 30 Dec 2026, decisions §117.1). Null when it can't be read.
     */
    let ink: { cols: number; rows: number; at: Uint8Array } | null | undefined
    const inkOf = (): typeof ink => {
      if (ink !== undefined) return ink
      const img = (
        stage.tagName === 'IMG' ? stage : stage.querySelector('img')
      ) as HTMLImageElement | null
      if (!img || !img.complete || !img.naturalWidth) return null
      try {
        const cols = 192
        const rows = Math.max(
          8,
          Math.min(900, Math.round((cols * img.naturalHeight) / img.naturalWidth))
        )
        const canvas = w.document.createElement('canvas')
        canvas.width = cols
        canvas.height = rows
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(img, 0, 0, cols, rows)
        const px = ctx.getImageData(0, 0, cols, rows).data
        const lum = (i: number): number =>
          px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1
        const at = new Uint8Array(cols * rows)
        for (let r = 0; r < rows; r++)
          for (let c = 1; c < cols; c++)
            if (Math.abs(lum(r * cols + c) - lum(r * cols + c - 1)) > 18) at[r * cols + c] = 1
        ink = { cols, rows, at }
      } catch {
        ink = null
      }
      return ink
    }
    /** How far to shift the frame's edges (in stage pixels) so they fall where nothing is written. */
    const nudged = new Map<string, { dx: number; dy: number }>()
    const nudge = (
      key: string,
      x0: number,
      y0: number,
      vw: number,
      vh: number,
      keep: [number, number, number, number]
    ): { dx: number; dy: number } => {
      const known = nudged.get(key)
      if (known) return known
      const grid = inkOf()
      if (!grid) return { dx: 0, dy: 0 }
      const sw = Math.max(1, stage.offsetWidth)
      const sh = Math.max(1, stage.offsetHeight)
      const col = (x: number): number => Math.round((x / sw) * grid.cols)
      const row = (y: number): number => Math.round((y / sh) * grid.rows)
      const busyRow = (y: number, xa: number, xb: number): boolean => {
        const r = row(y)
        if (r <= 0 || r >= grid.rows - 1) return false
        let n = 0
        for (let c = Math.max(0, col(xa)); c < Math.min(grid.cols, col(xb)); c++)
          n += grid.at[r * grid.cols + c]
        return n >= 3
      }
      const busyCol = (x: number, ya: number, yb: number): boolean => {
        const c = col(x)
        if (c <= 0 || c >= grid.cols - 1) return false
        let n = 0
        for (let r = Math.max(0, row(ya)); r < Math.min(grid.rows, row(yb)); r++)
          n += grid.at[r * grid.cols + c] | grid.at[r * grid.cols + Math.min(grid.cols - 1, c + 1)]
        return n >= 3
      }
      // The nearest shift, up to a tenth of the view, at which neither edge cuts through ink
      // and the area asked for is still inside.
      const search = (
        size: number,
        busy: (d: number) => boolean,
        low: number,
        high: number
      ): number => {
        if (!busy(0)) return 0
        const step = size / 60
        for (let k = 1; k <= 6; k++)
          for (const d of [-k * step, k * step]) if (d >= low && d <= high && !busy(d)) return d
        return 0
      }
      const [kx, ky, kw, kh] = keep
      const dy = search(
        vh,
        (d) => busyRow(y0 + d, x0, x0 + vw) || busyRow(y0 + vh + d, x0, x0 + vw),
        Math.max(-y0, ky + kh - (y0 + vh)),
        Math.min(sh - (y0 + vh), ky - y0)
      )
      const dx = search(
        vw,
        (d) =>
          busyCol(x0 + d, y0 + dy, y0 + dy + vh) || busyCol(x0 + vw + d, y0 + dy, y0 + dy + vh),
        Math.max(-x0, kx + kw - (x0 + vw)),
        Math.min(sw - (x0 + vw), kx - x0)
      )
      const out = { dx, dy }
      nudged.set(key, out)
      return out
    }
    const view = (stop: Stop): { x: number; y: number; scale: number } => {
      const f = frame()
      const [x, y, rw, rh] = rectOf(stop.area)
      // "cover": the whole stage fills the frame, its edges cut off, as a background does.
      const fit = stop.area === 'cover' ? Math.max : Math.min
      let scale = fit(f.w / Math.max(1, rw), f.h / Math.max(1, rh)) * stop.fill
      // "max": never closer than this many times the whole stage filling the frame, however
      // small the area: a button is shown with enough around it to know where it is.
      if (options.max && stop.area !== 'cover' && stop.area !== 'whole') {
        const cover = Math.max(
          f.w / Math.max(1, stage.offsetWidth),
          f.h / Math.max(1, stage.offsetHeight)
        )
        scale = Math.min(scale, cover * options.max)
      }
      if (options.sharp) {
        // A capture's words are read at 70% of its own size or more (the scene check's rule),
        // and the frame shows at least three quarters of its width, so a headline in it is not cut
        // through (the videos of 30 Dec 2026, decisions §117.1). A small picture may still grow
        // until it fits whole, and one of nearly the frame's shape until it covers it.
        const sw = Math.max(1, stage.offsetWidth)
        const sh = Math.max(1, stage.offsetHeight)
        const whole = Math.min(f.w / sw, f.h / sh)
        const cover = Math.max(f.w / sw, f.h / sh)
        const lo = Math.max(sw, sh) >= 900 ? 0.72 : 0
        // A capture whose whole width can be read in the frame is never shown closer than
        // that: closer only cuts what stands beside the thing shown (the third plan's card,
        // 30 Dec 2026). What is shown is then lit, ringed or pointed at, not zoomed to.
        const wide = lo > 0 && f.w / sw >= lo
        const hi = wide
          ? Math.max(f.w / sw, whole)
          : Math.max(lo, Math.min(1.6, f.w / (0.75 * sw)), whole, cover <= whole * 1.25 ? cover : 0)
        const area = stop.area !== 'cover' && stop.area !== 'whole'
        scale = Math.min(hi, area ? Math.max(lo, scale) : scale)
      }
      let left = f.w / 2 - (x + rw / 2) * scale
      let top = f.h / 2 - (y + rh / 2) * scale
      if (options.inside) {
        // Never look past the stage's edge where the stage is large enough to fill the
        // frame: an area in a corner is shown off-centre, with no empty ground beside it.
        const sw = stage.offsetWidth * scale
        const sh = stage.offsetHeight * scale
        left = sw >= f.w ? Math.min(0, Math.max(f.w - sw, left)) : (f.w - sw) / 2
        top = sh >= f.h ? Math.min(0, Math.max(f.h - sh, top)) : (f.h - sh) / 2
      }
      if (options.sharp && stop.area !== 'cover' && stop.area !== 'whole') {
        // The frame's edges go between lines of words, never through one, where a small
        // shift does it and the area asked for stays whole.
        const d = nudge(
          `${stops.indexOf(stop)}:${f.w}x${f.h}:${stage.offsetWidth}`,
          -left / scale,
          -top / scale,
          f.w / scale,
          f.h / scale,
          [x, y, rw, rh]
        )
        left -= d.dx * scale
        top -= d.dy * scale
      }
      return { x: left, y: top, scale }
    }
    const state = (t: number): { x: number; y: number; scale: number } => {
      if (!stops.length) return view({ at: 0, dur: 0, ease: (p) => p, area: 'whole', fill: 1 })
      let i = 0
      for (let k = 0; k < stops.length; k++) if (stops[k].at <= t) i = k
      const to = view(stops[i])
      if (i === 0 || stops[i].dur <= 0) return to
      const from = view(stops[i - 1])
      const p = stops[i].ease(clamp((t - stops[i].at) / stops[i].dur))
      // The scale moves evenly to the eye when its logarithm does.
      const scale = Math.exp(Math.log(from.scale) + (Math.log(to.scale) - Math.log(from.scale)) * p)
      let x = from.x + (to.x - from.x) * p
      let y = from.y + (to.y - from.y) * p
      if (options.inside) {
        // On the way between two stops too: the shift moves evenly and the scale by its
        // logarithm, so half-way the stage can be smaller than its shift allows for, and the
        // frame would show the ground beside it.
        const f = frame()
        const sw = stage.offsetWidth * scale
        const sh = stage.offsetHeight * scale
        x = sw >= f.w ? Math.min(0, Math.max(f.w - sw, x)) : (f.w - sw) / 2
        y = sh >= f.h ? Math.min(0, Math.max(f.h - sh, y)) : (f.h - sh) / 2
      }
      return { x, y, scale }
    }
    const camera = {
      /** Be at an area from a moment on; with a duration, fly there from where it was. */
      to(area: unknown, at = 0, vars: { duration?: number; ease?: unknown; fill?: number } = {}) {
        stops.push({
          at: Math.max(0, Number(at) || 0),
          dur: Math.max(0, Number(vars.duration ?? 0)),
          ease: easeOf(vars.ease ?? 'power3.inOut'),
          area,
          fill: Number(vars.fill ?? options.fill ?? 1) || 1
        })
        stops.sort((a, b) => a.at - b.at)
        return camera
      },
      /** Where the camera is at a moment: the stage's shift and scale. */
      state,
      /** Where a point of the stage (in percent of it) is in the frame at a moment, in pixels. */
      point(xPercent: number, yPercent: number, t: number) {
        const s = state(t)
        return {
          x: s.x + (xPercent / 100) * stage.offsetWidth * s.scale,
          y: s.y + (yPercent / 100) * stage.offsetHeight * s.scale
        }
      },
      render(t: number) {
        const s = state(t)
        stage.style.transform = `translate(${Math.round(s.x * 100) / 100}px, ${Math.round(s.y * 100) / 100}px) scale(${Math.round(s.scale * 100000) / 100000})`
      }
    }
    all.push(camera as unknown as SceneTimeline)
    return camera
  }
  /** Wrap each word (or letter) of an element in its own span, to move them one by one. */
  scene.split = (target: unknown, by: 'words' | 'letters' = 'words') => {
    const out: HTMLElement[] = []
    for (const el of targetsOf(target)) {
      const text = el.textContent ?? ''
      el.textContent = ''
      const pieces = by === 'letters' ? Array.from(text) : text.split(/(\s+)/)
      for (const piece of pieces) {
        if (!piece.trim()) {
          el.appendChild(w.document.createTextNode(piece))
          continue
        }
        const span = w.document.createElement('span')
        span.textContent = piece
        span.style.display = 'inline-block'
        el.appendChild(span)
        out.push(span)
      }
    }
    return out
  }
  w.gsap = {
    timeline: scene.timeline,
    to: (targets: unknown, vars: Record<string, unknown>) => loose().to(targets, vars, 0),
    from: (targets: unknown, vars: Record<string, unknown>) => loose().from(targets, vars, 0),
    fromTo: (targets: unknown, from: Record<string, unknown>, to: Record<string, unknown>) =>
      loose().fromTo(targets, from, to, 0),
    set: (targets: unknown, vars: Record<string, unknown>) => loose().set(targets, vars, 0),
    registerPlugin: () => undefined,
    utils: {
      toArray: targetsOf,
      clamp: (lo: number, hi: number, v: number) => Math.min(hi, Math.max(lo, v))
    }
  }
}

/** Put in a scene's page before its own script, after the fixed clock and `window.scene`. */
export const SCENE_TIMELINE = `(${installTimeline.toString()})(window)`
