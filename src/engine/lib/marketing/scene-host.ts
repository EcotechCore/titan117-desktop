/**
 * Where a designed scene runs (decisions §111): a page an agent wrote for one
 * scene's content, opened in the laptop's own Edge or Chrome and drawn at any
 * moment asked for. The same moment always gives the same picture, because
 * everything the page can read time from says the scene's time, not the
 * laptop's.
 *
 * The page is code from a model, so it is boxed in: it runs in a browser
 * profile of its own with every request refused, under a content policy that
 * allows no loading, no connecting and no frames, with no origin of its own
 * (so no storage). It gets its pictures as data and reaches no file, no
 * engine route and no other scene. What it says is data, never instructions.
 *
 * The fixed clock's time, date, random numbers and held animations are
 * adapted from OpenFilm (MIT, see SOURCES.md); the frame and timer queues are
 * our own.
 */
import type { Browser, BrowserContext, CDPSession, Page } from 'playwright-core'

import { MarketingError } from './brand'
import { SCENE_TIMELINE } from './scene-timeline'
import { DEFAULT_BEAT, beatTimes } from '../../../shared/music'
import type { PictureBox, SceneEdit, TextBox } from '../../../shared/video'
import { videoFontCss } from './video-fonts'

export type { PictureBox, TextBox } from '../../../shared/video'

/**
 * The fixed clock, put in a scene's page before any of its own script.
 *
 * - `performance.now()` and `Date` say the scene's time (the date starts at a
 *   fixed day), from 0 while the page loads.
 * - `requestAnimationFrame` callbacks wait for the next frame the host draws
 *   and get the scene's time. Timers with a delay wait until the scene's time
 *   reaches them.
 * - `Math.random` restarts from a seed of the moment, so random particles are
 *   the same every time a moment is drawn.
 * - CSS animations and Web Animations are held at the scene's time; a CSS
 *   transition, whose progress is history, is finished.
 */
export const SCENE_CLOCK = `(() => {
  if (window.__titanClock) return
  const RealDate = Date
  const EPOCH = RealDate.UTC(2026, 0, 1)
  const realSetTimeout = window.setTimeout.bind(window)
  const realClearTimeout = window.clearTimeout.bind(window)
  let now = 0
  let seed = 0x2545f491
  let nextId = 1e9
  let order = 0
  let frames = []
  const timers = new Map()
  const claimed = []
  const seen = new WeakSet()
  const errors = []
  const run = (fn, args) => {
    try {
      fn.apply(window, args)
    } catch (e) {
      errors.push(String((e && e.message) || e).slice(0, 200))
    }
  }

  performance.now = () => now
  function SceneDate(...a) {
    const d = a.length ? new RealDate(...a) : new RealDate(EPOCH + now)
    return new.target ? d : d.toString()
  }
  SceneDate.prototype = RealDate.prototype
  SceneDate.now = () => EPOCH + now
  SceneDate.parse = RealDate.parse
  SceneDate.UTC = RealDate.UTC
  window.Date = SceneDate
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }

  window.requestAnimationFrame = (cb) => {
    const id = nextId++
    if (typeof cb === 'function') frames.push([id, cb])
    return id
  }
  window.cancelAnimationFrame = (id) => {
    frames = frames.filter((f) => f[0] !== id)
  }
  const add = (fn, delay, args, every) => {
    // Text is never run as code.
    if (typeof fn !== 'function') return 0
    const d = Math.max(0, Number(delay) || 0)
    if (!every && d === 0) return realSetTimeout(() => run(fn, args), 0)
    const id = nextId++
    timers.set(id, { due: now + Math.max(1, d), fn, args, every: every ? Math.max(1, d) : 0, order: order++ })
    return id
  }
  window.setTimeout = (fn, delay, ...args) => add(fn, delay, args, false)
  window.setInterval = (fn, delay, ...args) => add(fn, delay, args, true)
  window.clearTimeout = window.clearInterval = (id) => {
    if (!timers.delete(id)) realClearTimeout(id)
  }

  const hold = (t) => {
    const list = document.getAnimations ? document.getAnimations() : []
    for (const a of list) {
      if (typeof CSSTransition !== 'undefined' && a instanceof CSSTransition) {
        a.finish()
        continue
      }
      if (seen.has(a)) continue
      // One the page paused or never started is the page's own to move.
      if (a.playState === 'paused' || a.playState === 'idle') continue
      seen.add(a)
      claimed.push(a)
    }
    for (const a of claimed) {
      try {
        a.pause()
        a.currentTime = t * 1000
      } catch (e) {}
    }
  }

  window.__titanClock = {
    /** Move to a moment: timers that came due, then the frame callbacks. */
    time(t) {
      const to = Math.max(0, t * 1000)
      for (let fired = 0; fired < 2000; fired++) {
        let next = null
        let nextKey = 0
        for (const [id, timer] of timers) {
          if (timer.due > to) continue
          if (!next || timer.due < next.due || (timer.due === next.due && timer.order < next.order)) {
            next = timer
            nextKey = id
          }
        }
        if (!next) break
        now = next.due
        if (next.every) {
          next.due += next.every
          next.order = order++
        } else timers.delete(nextKey)
        run(next.fn, next.args)
      }
      now = to
      seed = (Math.round(t * 1e6) ^ 0x2545f491) | 0
      const due = frames
      frames = []
      for (const f of due) run(f[1], [now])
    },
    hold,
    /** What the page's own callbacks threw since last asked. */
    errors: () => errors.splice(0)
  }
  // What the page's policy refused is said in its check, like anything else it tried to load.
  document.addEventListener('securitypolicyviolation', (e) => {
    const what = String(e.blockedURI || e.violatedDirective || '').slice(0, 120)
    errors.push(what === 'eval' ? 'It tried to run text as code, which is refused' : 'It tried to load ' + what)
  })
  // Animations that start with the page are held before real time moves them.
  document.addEventListener('DOMContentLoaded', () => hold(0))
  window.addEventListener('load', () => hold(0))
})();`

export interface SceneLook {
  primary: string
  onPrimary: string
  accent: string
  dark: string
  light: string
  /** The look's own CSS variables (how things move, corners, heading weight); ours, never a model's. */
  vars?: Record<string, string>
  /** A font's name, or empty for the system's. */
  font: string
  name: string
  /** The logo as a data URL, or empty. */
  logo: string
}

/** What a scene's page is told about itself, as `window.scene`. */
export interface SceneInfo {
  width: number
  height: number
  seconds: number
  fps: number
  /** Its pictures as data URLs, in the order the scene names them. */
  images: string[]
  look: SceneLook
  /**
   * When the beats fall in it, in seconds from its start: the music's, or two
   * a second when the video has none (decisions §114).
   */
  beats: number[]
  /**
   * Drawn with no ground, for laying over footage (decisions §117.3): the page's
   * own ground and a part's are left out; mark a ground of your own `data-ground`.
   */
  clear?: boolean
}

/**
 * Where our own pages say they are. Never reached: every page is handed over
 * by the engine before any request is made. It is this laptop itself, on a
 * port browsers refuse to connect to, for two reasons: a request we somehow
 * missed fails in the browser instead of going anywhere, and Edge takes six
 * seconds to shut down after a page from any other made-up address (measured
 * on 25 Dec 2026: 0.3 s against 6.2 s).
 */
export const OWN_ORIGIN = 'https://localhost:9'
export const SCENE_URL = `${OWN_ORIGIN}/titan117-scene/`
export const TOOLS_URL = `${OWN_ORIGIN}/titan117-tools`

/**
 * What a scene's page may do: run its own inline script and styles, show
 * pictures it was given as data, and nothing else. `sandbox` takes its origin
 * away, so it has no storage and can't open anything.
 */
export const SCENE_POLICY = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data: blob:',
  'media-src data: blob:',
  'font-src data:',
  "connect-src 'none'",
  "frame-src 'none'",
  "child-src 'none'",
  "worker-src 'none'",
  "object-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "webrtc 'block'",
  'sandbox allow-scripts'
].join('; ')

const cssText = (value: string): string => value.replace(/[^#A-Za-z0-9 _.,()%-]/g, '')

/** The whole page for a scene: our base styles and the look's colours, then what the agent wrote. */
export function sceneDocument(html: string, info: SceneInfo): string {
  const look = info.look
  const font = `${look.font ? `"${cssText(look.font)}", ` : ''}Inter, "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`
  const body = html
    .replace(/\{\{\s*image:(\d+)\s*\}\}/g, (_, n: string) => info.images[Number(n)] ?? '')
    .replace(/\{\{\s*logo\s*\}\}/g, look.logo)
  return [
    '<!doctype html><html><head><meta charset="utf-8"><title>Scene</title><style>',
    videoFontCss(),
    `:root{--primary:${cssText(look.primary)};--on-primary:${cssText(look.onPrimary)};--accent:${cssText(look.accent)};--dark:${cssText(look.dark)};--light:${cssText(look.light)};--font:${font}${Object.entries(
      look.vars ?? {}
    )
      .filter(([name]) => /^--[a-z-]+$/.test(name))
      .map(([name, value]) => `;${name}:${cssText(value)}`)
      .join('')}}`,
    '*,*::before,*::after{box-sizing:border-box}',
    'html,body{margin:0;width:100vw;height:100vh;overflow:hidden;background:var(--dark);color:var(--text-colour,#fff);font-family:var(--font)}',
    // The video's pair of type and the colour of its words (decisions §115); a scene may say otherwise.
    'h1,h2,h3{font-family:var(--font-heading,var(--font));color:var(--heading-colour,#fff)}',
    '</style></head><body>',
    body,
    // Last, so it wins: with no ground, only what the scene shows is drawn.
    info.clear
      ? // A part's soft glow behind everything is its ground too.
        '<style>html,body,.stage,.view,[data-ground]{background:transparent!important}.stage::before{display:none!important}</style>'
      : '',
    '</body></html>'
  ].join('')
}

/** Runs in the scene's page: every piece of text it shows now. Self-contained. */
function collectText(): TextBox[] {
  const w = window as unknown as { __titanIds?: WeakMap<Element, number>; __titanNext?: number }
  const ids = (w.__titanIds ??= new WeakMap<Element, number>())
  const idOf = (el: Element): number => {
    let id = ids.get(el)
    if (!id) {
      id = w.__titanNext = (w.__titanNext ?? 0) + 1
      ids.set(el, id)
    }
    return id
  }
  const colourOf = (text: string): [number, number, number, number] | null => {
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(
      text.trim()
    )
    if (!m) return null
    const alpha = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]
    return [+m[1], +m[2], +m[3], alpha]
  }
  const byElement = new Map<Element, Text[]>()
  if (!document.body) return []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue
    const el = node.parentElement
    if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE)$/.test(el.tagName)) continue
    const list = byElement.get(el)
    if (list) list.push(node as Text)
    else byElement.set(el, [node as Text])
  }
  const out: TextBox[] = []
  // Which one each text is among those with the same tag and words, counted over the whole
  // page the way a hand edit finds it again (shown or not).
  const wasOf = (el: Element): string =>
    (el as unknown as { __titanWas?: { text: string } }).__titanWas?.text ?? ''
  const wordsOf = (nodes: Text[]): string =>
    nodes
      .map((n) => n.nodeValue ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
  const counts = new Map<string, number>()
  const nthOf = new Map<Element, number>()
  for (const el of document.body.querySelectorAll('*')) {
    const nodes = byElement.get(el)
    if (!nodes) continue
    const key = `${el.tagName.toLowerCase()}\n${wasOf(el) || wordsOf(nodes)}`
    const n = counts.get(key) ?? 0
    counts.set(key, n + 1)
    nthOf.set(el, n)
  }
  // What is drawn on top of a piece of text. Everything takes the pointer while we look, so
  // the topmost thing at a point is the topmost thing drawn there; the rule is taken out again.
  const hit = document.createElement('style')
  hit.textContent = '*{pointer-events:auto !important}'
  document.documentElement.appendChild(hit)
  const solidOf = new Map<Element, boolean>()
  const solid = (e: Element): boolean => {
    let known = solidOf.get(e)
    if (known !== undefined) return known
    const s = getComputedStyle(e)
    const fill = colourOf(s.backgroundColor)
    known =
      e.closest('[data-decor]') === null &&
      (/^(IMG|VIDEO|CANVAS)$/.test(e.tagName) ||
        (fill !== null && fill[3] >= 0.5) ||
        s.backgroundImage.includes('url('))
    if (known) {
      let opacity = 1
      for (let a: Element | null = e; a && a !== document.documentElement; a = a.parentElement)
        opacity *= parseFloat(getComputedStyle(a).opacity) || 0
      known = opacity > 0.5
    }
    solidOf.set(e, known)
    return known
  }
  const nameOf = (e: Element): string => {
    const cls = typeof e.className === 'string' && e.className.trim().split(/\s+/)[0]
    return `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : cls ? `.${cls}` : ''}`.slice(0, 40)
  }
  // Where a picture has something written or drawn: its edges, read once at a small size, so
  // any ground will do. `share` is how much of the whole is edge: little for a screen capture.
  type Ink = {
    w: number
    h: number
    on: Uint8Array
    share: number
    box: [number, number, number, number]
  }
  const inks = ((
    window as unknown as { __titanInk?: WeakMap<Element, { src: string; ink: Ink | null }> }
  ).__titanInk ??= new WeakMap<Element, { src: string; ink: Ink | null }>())
  const inkOf = (img: HTMLImageElement): Ink | null => {
    const kept = inks.get(img)
    if (kept && kept.src === img.currentSrc) return kept.ink
    let ink: Ink | null
    try {
      const w = 320
      const h = Math.max(2, Math.min(1600, Math.round((img.naturalHeight / img.naturalWidth) * w)))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0, w, h)
      const d = ctx.getImageData(0, 0, w, h).data
      const on = new Uint8Array(w * h)
      let n = 0
      let x0 = w
      let y0 = h
      let x1 = -1
      let y1 = -1
      for (let y = 0; y < h - 1; y++)
        for (let x = 0; x < w - 1; x++) {
          const i = (y * w + x) * 4
          const j = i + 4
          const k = i + w * 4
          if (
            Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]) >
              40 ||
            Math.abs(d[i] - d[k]) + Math.abs(d[i + 1] - d[k + 1]) + Math.abs(d[i + 2] - d[k + 2]) >
              40
          ) {
            on[y * w + x] = 1
            n++
            if (x < x0) x0 = x
            if (x > x1) x1 = x
            if (y < y0) y0 = y
            if (y > y1) y1 = y
          }
        }
      ink = {
        w,
        h,
        on,
        share: n / (w * h),
        box: x1 < 0 ? [0, 0, 0, 0] : [x0 / w, y0 / h, (x1 - x0 + 1) / w, (y1 - y0 + 1) / h]
      }
    } catch {
      ink = null
    }
    inks.set(img, { src: img.currentSrc, ink })
    return ink
  }
  /**
   * A label with a ground of its own that stands on a screen capture: the share of its box
   * under which the capture has something written (the bakery's video of 31 Dec 2026: a
   * label on the page's own headline). A label our own parts placed (`data-placed`) stood
   * on the least written place there was, and is not judged.
   */
  const hidesOf = (el: Element): { hides: number; over: string } | null => {
    if (el.closest('[data-decor],[data-placed]')) return null
    let ground: Element | null = null
    for (
      let a: Element | null = el, n = 0;
      a && a !== document.body && n < 3;
      a = a.parentElement, n++
    ) {
      const fill = colourOf(getComputedStyle(a).backgroundColor)
      if (fill && fill[3] >= 0.5) {
        ground = a
        break
      }
    }
    if (!ground) return null
    const g = ground.getBoundingClientRect()
    if (g.width < 4 || g.height < 4 || g.width * g.height > innerWidth * innerHeight * 0.3)
      return null
    const px = Math.max(0, Math.min(innerWidth - 1, g.left + g.width / 2))
    const py = Math.max(0, Math.min(innerHeight - 1, g.top + g.height / 2))
    const stack = document.elementsFromPoint(px, py)
    const top = stack.findIndex((e) => e === ground || ground!.contains(e))
    if (top < 0) return null
    const img = stack
      .slice(top + 1)
      .find((e) => e.tagName === 'IMG' && !e.closest('[data-decor]')) as
      HTMLImageElement | undefined
    if (!img || !img.naturalWidth || Math.max(img.naturalWidth, img.naturalHeight) < 900)
      return null
    const ink = inkOf(img)
    // A photo is edges all over: only a screen capture has words to hide.
    if (!ink || ink.share > 0.2) return null
    const b = img.getBoundingClientRect()
    if (b.width < 1 || b.height < 1) return null
    const x0 = Math.max(0, Math.floor(((g.left - b.left) / b.width) * ink.w))
    const x1 = Math.min(ink.w, Math.ceil(((g.right - b.left) / b.width) * ink.w))
    const y0 = Math.max(0, Math.floor(((g.top - b.top) / b.height) * ink.h))
    const y1 = Math.min(ink.h, Math.ceil(((g.bottom - b.top) / b.height) * ink.h))
    let n = 0
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) n += ink.on[y * ink.w + x]
    const cells = Math.max(1, (g.width / b.width) * ink.w * ((g.height / b.height) * ink.h))
    const cls = typeof img.className === 'string' && img.className.trim().split(/\s+/)[0]
    return {
      hides: n / cells,
      over: (img.alt.trim() || `img${img.id ? `#${img.id}` : cls ? `.${cls}` : ''}`).slice(0, 60)
    }
  }
  const range = document.createRange()
  for (const [el, nodes] of byElement) {
    if (out.length >= 200) break
    const style = getComputedStyle(el)
    if (style.visibility === 'hidden') continue
    const rects: [number, number, number, number][] = []
    for (const node of nodes) {
      range.selectNodeContents(node)
      for (const r of range.getClientRects())
        if (r.width > 0.5 && r.height > 0.5 && rects.length < 12)
          rects.push([r.left, r.top, r.width, r.height])
    }
    if (!rects.length) continue
    const left = Math.min(...rects.map((r) => r[0]))
    const top = Math.min(...rects.map((r) => r[1]))
    const right = Math.max(...rects.map((r) => r[0] + r[2]))
    const bottom = Math.max(...rects.map((r) => r[1] + r[3]))
    let opacity = 1
    let clipped = false
    const inside: number[] = []
    for (let a: Element | null = el; a && a !== document.documentElement; a = a.parentElement) {
      const s = a === el ? style : getComputedStyle(a)
      opacity *= parseFloat(s.opacity) || 0
      if (a !== el && byElement.has(a)) inside.push(idOf(a))
      if (a === document.body) continue
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
        const b = a.getBoundingClientRect()
        if (left < b.left - 2 || top < b.top - 2 || right > b.right + 2 || bottom > b.bottom + 2)
          clipped = true
      }
    }
    let points = 0
    let hidden = 0
    let under = ''
    for (const [rx, ry, rw, rh] of rects)
      for (const share of [0.25, 0.5, 0.75]) {
        const px = rx + rw * share
        const py = ry + rh / 2
        if (px < 0 || py < 0 || px >= innerWidth || py >= innerHeight) continue
        points++
        for (const e of document.elementsFromPoint(px, py)) {
          if (e === el || el.contains(e) || e.contains(el)) break
          if (!solid(e)) continue
          hidden++
          under ||= nameOf(e)
          break
        }
      }
    const html = el as HTMLElement
    const scale = html.offsetWidth ? el.getBoundingClientRect().width / html.offsetWidth : 1
    const text = nodes
      .map((n) => n.nodeValue ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    const fill = style.getPropertyValue('-webkit-text-fill-color')
    const cls = typeof el.className === 'string' && el.className.trim().split(/\s+/)[0]
    const was = wasOf(el)
    const nth = nthOf.get(el) ?? 0
    out.push({
      nth,
      was,
      id: idOf(el),
      text: text.slice(0, 300),
      words: text.split(' ').filter(Boolean).length,
      rects,
      box: [left, top, right - left, bottom - top],
      size: (parseFloat(style.fontSize) || 0) * (scale || 1),
      bold: (parseInt(style.fontWeight, 10) || 400) >= 600,
      colour: colourOf(fill || style.color),
      opacity,
      clipped,
      covered: points ? hidden / points : 0,
      under,
      ...(opacity > 0.5 ? (hidesOf(el) ?? {}) : {}),
      inside,
      decor: el.closest('[data-decor]') !== null,
      tag: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : cls ? `.${cls}` : ''}`.slice(0, 40)
    })
  }
  hit.remove()
  return out
}

/**
 * Runs in the scene's page: pictures, buttons and named pieces that show no
 * words of their own, so the editor can pick them (decisions §118). Self-contained.
 */
function collectPieces(): TextBox[] {
  if (!document.body) return []
  const seen = new Set<Element>()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeValue?.trim() && node.parentElement) seen.add(node.parentElement)
  }
  const counts = new Map<string, number>()
  const out: TextBox[] = []
  for (const el of document.body.querySelectorAll('img,button,svg,canvas,video,[class]')) {
    if (out.length >= 80) break
    if (seen.has(el) || el.closest('[data-decor]')) continue
    if (/^(SCRIPT|STYLE|HTML|BODY|MAIN)$/.test(el.tagName)) continue
    const style = getComputedStyle(el)
    if (style.visibility === 'hidden' || style.display === 'none') continue
    const box = el.getBoundingClientRect()
    if (box.width < 8 || box.height < 8) continue
    if (box.width * box.height > innerWidth * innerHeight * 0.92) continue
    let opacity = 1
    for (let a: Element | null = el; a && a !== document.documentElement; a = a.parentElement)
      opacity *= parseFloat(getComputedStyle(a).opacity) || 0
    if (opacity < 0.3) continue
    const cls = typeof el.className === 'string' && el.className.trim().split(/\s+/)[0]
    const tag = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : cls ? `.${cls}` : ''}`.slice(
      0,
      40
    )
    const nth = counts.get(tag) ?? 0
    counts.set(tag, nth + 1)
    const name = (
      el.getAttribute('alt') ||
      el.getAttribute('aria-label') ||
      cls ||
      el.tagName.toLowerCase()
    ).slice(0, 80)
    out.push({
      id: 10_000 + out.length,
      text: name,
      words: 0,
      rects: [[box.left, box.top, box.width, box.height]],
      box: [box.left, box.top, box.width, box.height],
      size: 0,
      bold: false,
      colour: null,
      opacity,
      clipped: false,
      inside: [],
      decor: false,
      nth,
      was: name,
      tag
    })
  }
  return out
}

/** Runs in the scene's page: every picture it shows now, and how big. Self-contained. */
function collectPictures(): PictureBox[] {
  const w = window as unknown as {
    __titanIds?: WeakMap<Element, number>
    __titanNext?: number
    __titanFlat?: WeakMap<Element, { src: string; flat: number }>
  }
  const ids = (w.__titanIds ??= new WeakMap<Element, number>())
  const flats = (w.__titanFlat ??= new WeakMap<Element, { src: string; flat: number }>())
  const idOf = (el: Element): number => {
    let id = ids.get(el)
    if (!id) {
      id = w.__titanNext = (w.__titanNext ?? 0) + 1
      ids.set(el, id)
    }
    return id
  }
  // A screen capture is mostly flat colour: the share of points that match the one beside them,
  // in a piece from the middle of the picture at its own size.
  const flatOf = (img: HTMLImageElement): number => {
    const kept = flats.get(img)
    if (kept && kept.src === img.currentSrc) return kept.flat
    let flat: number
    try {
      const side = Math.min(480, img.naturalWidth, img.naturalHeight)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = side
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(
        img,
        (img.naturalWidth - side) / 2,
        (img.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        side,
        side
      )
      const data = ctx.getImageData(0, 0, side, side).data
      let same = 0
      let all = 0
      for (let y = 0; y < side; y += 2)
        for (let x = 0; x < side - 1; x++) {
          const i = (y * side + x) * 4
          all++
          if (
            Math.abs(data[i] - data[i + 4]) <= 1 &&
            Math.abs(data[i + 1] - data[i + 5]) <= 1 &&
            Math.abs(data[i + 2] - data[i + 6]) <= 1
          )
            same++
        }
      flat = all ? same / all : -1
    } catch {
      flat = -1
    }
    flats.set(img, { src: img.currentSrc, flat })
    return flat
  }
  // The box around everything written or drawn in a picture, from its edges at a small size.
  const contents = ((
    w as unknown as {
      __titanContent?: WeakMap<Element, { src: string; box?: [number, number, number, number] }>
    }
  ).__titanContent ??= new WeakMap())
  const contentOf = (img: HTMLImageElement): [number, number, number, number] | undefined => {
    const kept = contents.get(img)
    if (kept && kept.src === img.currentSrc) return kept.box
    let box: [number, number, number, number] | undefined
    try {
      const cw = 240
      const ch = Math.max(
        2,
        Math.min(1200, Math.round((img.naturalHeight / img.naturalWidth) * cw))
      )
      const canvas = document.createElement('canvas')
      canvas.width = cw
      canvas.height = ch
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0, cw, ch)
      const d = ctx.getImageData(0, 0, cw, ch).data
      let x0 = cw
      let y0 = ch
      let x1 = -1
      let y1 = -1
      for (let y = 0; y < ch - 1; y++)
        for (let x = 0; x < cw - 1; x++) {
          const i = (y * cw + x) * 4
          const j = i + 4
          const k = i + cw * 4
          if (
            Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]) >
              40 ||
            Math.abs(d[i] - d[k]) + Math.abs(d[i + 1] - d[k + 1]) + Math.abs(d[i + 2] - d[k + 2]) >
              40
          ) {
            if (x < x0) x0 = x
            if (x > x1) x1 = x
            if (y < y0) y0 = y
            if (y > y1) y1 = y
          }
        }
      box = x1 < 0 ? [0, 0, 0, 0] : [x0 / cw, y0 / ch, (x1 - x0 + 1) / cw, (y1 - y0 + 1) / ch]
    } catch {
      box = undefined
    }
    contents.set(img, { src: img.currentSrc, box })
    return box
  }
  const out: PictureBox[] = []
  for (const img of document.images) {
    if (out.length >= 40) break
    if (!img.complete || !img.naturalWidth || !img.naturalHeight) continue
    const style = getComputedStyle(img)
    if (style.visibility === 'hidden' || style.display === 'none') continue
    const b = img.getBoundingClientRect()
    if (b.width < 1 || b.height < 1) continue
    let opacity = 1
    // What of it can be seen: its box, cut by every box around it that hides what overflows.
    let left = b.left
    let top = b.top
    let right = b.right
    let bottom = b.bottom
    for (let a: Element | null = img; a && a !== document.documentElement; a = a.parentElement) {
      const around = getComputedStyle(a)
      opacity *= parseFloat(around.opacity) || 0
      if (a !== img && around.overflow !== 'visible') {
        const r = a.getBoundingClientRect()
        left = Math.max(left, r.left)
        top = Math.max(top, r.top)
        right = Math.min(right, r.right)
        bottom = Math.min(bottom, r.bottom)
      }
    }
    const sx = b.width / img.naturalWidth
    const sy = b.height / img.naturalHeight
    const fit = style.objectFit
    const scale =
      fit === 'contain' || fit === 'scale-down'
        ? Math.min(sx, sy)
        : fit === 'cover'
          ? Math.max(sx, sy)
          : fit === 'none'
            ? 1
            : Math.sqrt(sx * sy)
    const cls = typeof img.className === 'string' && img.className.trim().split(/\s+/)[0]
    out.push({
      id: idOf(img),
      name: (img.alt.trim() || `img${img.id ? `#${img.id}` : cls ? `.${cls}` : ''}`).slice(0, 60),
      box: [b.left, b.top, b.width, b.height],
      seen: [left, top, Math.max(0, right - left), Math.max(0, bottom - top)],
      natural: [img.naturalWidth, img.naturalHeight],
      scale,
      flat: flatOf(img),
      content: contentOf(img),
      opacity,
      decor: img.closest('[data-decor]') !== null
    })
  }
  return out
}

/** Runs in the scene's page: wait for its fonts, its pictures and what it says it needs. */
async function sceneReady(): Promise<void> {
  await document.fonts.ready
  await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)))
  const scene = (window as unknown as { scene?: { ready?: unknown } }).scene
  if (scene && scene.ready && typeof (scene.ready as Promise<unknown>).then === 'function')
    await (scene.ready as Promise<unknown>)
}

/**
 * Runs in the scene's page: put the user's hand edits on it. What an edit
 * changed last time is put back first, so taking an edit away takes it off
 * the page too, and a page that draws itself again each frame is edited again.
 */
function applyEdits(edits: SceneEdit[]): void {
  type Kept = { text: string; translate: string; scale: string; display: string; origin: string }
  type Edited = HTMLElement & { __titanWas?: Kept }
  const w = window as unknown as { __titanEdited?: Edited[] }
  const directText = (el: Element): Text[] =>
    [...el.childNodes].filter((n): n is Text => n.nodeType === 3 && !!n.nodeValue?.trim())
  const words = (el: Element): string =>
    directText(el)
      .map((n) => n.nodeValue ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
  for (const el of w.__titanEdited ?? []) {
    const kept = el.__titanWas
    if (!kept || !el.isConnected) continue
    const nodes = directText(el)
    if (nodes.length && words(el) !== kept.text) {
      nodes[0].nodeValue = kept.text
      for (const node of nodes.slice(1)) node.nodeValue = ''
    }
    el.style.translate = kept.translate
    el.style.scale = kept.scale
    el.style.display = kept.display
    el.style.transformOrigin = kept.origin
    delete el.__titanWas
  }
  w.__titanEdited = []
  if (!edits.length || !document.body) return
  const found = new Map<string, Edited[]>()
  for (const el of document.body.querySelectorAll<Edited>('*')) {
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE)$/.test(el.tagName)) continue
    const text = words(el)
    if (!text) continue
    const key = `${el.tagName.toLowerCase()}\n${text}`
    const list = found.get(key)
    if (list) list.push(el)
    else found.set(key, [el])
  }
  for (const edit of edits) {
    const el = found.get(`${edit.tag}\n${edit.was}`)?.[edit.nth]
    if (!el || el.__titanWas) continue
    el.__titanWas = {
      text: edit.was,
      translate: el.style.translate,
      scale: el.style.scale,
      display: el.style.display,
      origin: el.style.transformOrigin
    }
    w.__titanEdited.push(el)
    if (edit.text !== undefined) {
      const nodes = directText(el)
      nodes[0].nodeValue = edit.text
      for (const node of nodes.slice(1)) node.nodeValue = ''
    }
    if (edit.dx || edit.dy || edit.scale !== undefined) {
      // A run of text inside a line can't be moved or sized until it is a box of its own.
      if (getComputedStyle(el).display === 'inline') el.style.display = 'inline-block'
      if (edit.dx || edit.dy) el.style.translate = `${edit.dx ?? 0}vw ${edit.dy ?? 0}vh`
      if (edit.scale !== undefined) {
        el.style.scale = String(edit.scale)
        el.style.transformOrigin = 'left top'
      }
    }
  }
}

/** Runs in the scene's page: move it to a moment. Returns what its own code threw. */
function sceneAt(t: number): string[] {
  const w = window as unknown as {
    __titanClock: { time(t: number): void; hold(t: number): void; errors(): string[] }
    scene?: { frame?: unknown }
  }
  const clock = w.__titanClock
  clock.time(t)
  const thrown: string[] = []
  // The scene's timelines first, so scene.frame can still change what they drew.
  const lines = (w as unknown as { __titanTimelines?: { render(t: number): void }[] })
    .__titanTimelines
  for (const line of lines ?? []) {
    try {
      line.render(t)
    } catch (error) {
      thrown.push(
        `The scene's timeline threw at ${t.toFixed(2)}: ${String((error as Error)?.message ?? error).slice(0, 200)}`
      )
    }
  }
  const scene = w.scene
  if (scene && typeof scene.frame === 'function') {
    try {
      ;(scene.frame as (t: number, scene: unknown) => void)(t, scene)
    } catch (error) {
      thrown.push(
        `scene.frame(${t.toFixed(2)}) threw: ${String((error as Error)?.message ?? error).slice(0, 200)}`
      )
    }
  }
  clock.hold(t)
  return [...thrown, ...clock.errors()]
}

export interface StageScene {
  html: string
  seconds: number
  /** Its pictures as data URLs. */
  images: string[]
  /** The user's hand edits, put on the page at every moment drawn. */
  edits?: SceneEdit[]
  /** When the music's beats fall in it; two a second when not given. */
  beats?: number[]
  /** Drawn with no ground, whatever the stage: it lies over footage (decisions §117.4). */
  clear?: boolean
}

export interface SceneStage {
  /**
   * A scene's picture at `t` seconds into it, as a base64 JPEG; `scale` 0.5 gives half the size.
   * With `png` it is a PNG, which keeps what is see-through on a stage opened `clear`.
   */
  shot(index: number, t: number, scale?: number, png?: boolean): Promise<string>
  /** Change a scene's hand edits without opening its page again. */
  setEdits(index: number, edits: SceneEdit[]): void
  /** Move a scene to `t` and read the text it shows there. */
  text(index: number, t: number): Promise<TextBox[]>
  /** Move a scene to `t` and read pictures, buttons and named pieces with no words. */
  pieces(index: number, t: number): Promise<TextBox[]>
  /** Move a scene to `t` and read the pictures it shows there. */
  pictures(index: number, t: number): Promise<PictureBox[]>
  /** What went wrong in a scene's page so far: what its script threw, what it tried to load. */
  problems(index: number): string[]
  /** A page of our own in the same profile, for looking at pictures; no scene can reach it. */
  tools(): Promise<Page>
  close(): Promise<void>
}

const LOAD_MS = 15_000
const STEP_MS = 10_000

async function within<T>(work: Promise<T>, ms: number, late: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new MarketingError(late)), ms)
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

interface OpenScene {
  page: Page
  cdp: CDPSession
  at: number | null
  /** Hand edits are on the page, so they must be taken off when there are none left. */
  edited: boolean
}

/**
 * Open a stage for some of a video's scenes. A scene's page is opened when it
 * is first asked for; asking for another closes the one before, unless `keep`.
 */
export async function openStage(
  browser: Browser,
  scenes: Map<number, StageScene>,
  /** `width` and `height` are the page's own size; `density` 2 draws it twice as large (4K). */
  given: Omit<SceneInfo, 'seconds' | 'images' | 'beats'> & { density?: number },
  options: { keep?: boolean } = {}
): Promise<SceneStage> {
  const { density: asked, ...frame } = given
  const density = asked === 2 ? 2 : 1
  const context: BrowserContext = await browser.newContext({
    viewport: { width: frame.width, height: frame.height },
    deviceScaleFactor: density,
    serviceWorkers: 'block',
    acceptDownloads: false
  })
  const open = new Map<number, OpenScene>()
  const problems = new Map<number, string[]>()
  const pages = new Map<Page, number>()
  let toolsPage: Page | null = null
  /** How many pages we are opening ourselves right now. */
  let ours = 0
  const note = (index: number, what: string): void => {
    const list = problems.get(index) ?? []
    if (list.length < 20 && !list.includes(what)) list.push(what)
    problems.set(index, list)
  }
  const urlOf = (index: number): string => `${SCENE_URL}${index}`

  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = request.url()
    if (url === TOOLS_URL)
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html><head><meta charset="utf-8"><title>Titan117</title></head><body></body></html>'
      })
    let index: number | undefined
    try {
      index = pages.get(request.frame().page())
    } catch {
      index = undefined
    }
    const scene = index === undefined ? undefined : scenes.get(index)
    if (scene && index !== undefined && url === urlOf(index) && request.isNavigationRequest())
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        headers: { 'content-security-policy': SCENE_POLICY, 'cache-control': 'no-store' },
        body: sceneDocument(scene.html, {
          ...frame,
          seconds: scene.seconds,
          images: scene.images,
          beats: scene.beats ?? beatTimes(DEFAULT_BEAT, 0, scene.seconds),
          ...(scene.clear ? { clear: true } : {})
        })
      })
    // Everything else is refused, and the scene is told so in its check.
    if (index !== undefined) note(index, `It tried to load ${url.slice(0, 120)}`)
    return route.abort('blockedbyclient')
  })
  await context.routeWebSocket(/.*/, (socket) => {
    void socket.close()
  })
  // A scene opens nothing: a new window is closed at once.
  context.on('page', (page) => {
    if (ours > 0) ours--
    else void page.close().catch(() => undefined)
  })

  const closeScene = async (index: number): Promise<void> => {
    const scene = open.get(index)
    if (!scene) return
    open.delete(index)
    pages.delete(scene.page)
    await scene.page.close().catch(() => undefined)
  }

  const get = async (index: number): Promise<OpenScene> => {
    const ready = open.get(index)
    if (ready) return ready
    const scene = scenes.get(index)
    if (!scene) throw new MarketingError(`Scene ${index + 1} isn’t a designed scene.`)
    if (!options.keep) for (const other of [...open.keys()]) await closeScene(other)
    ours++
    const page = await context.newPage()
    pages.set(page, index)
    page.on('pageerror', (error) => note(index, `Its script threw: ${error.message.slice(0, 200)}`))
    page.on('dialog', (dialog) => void dialog.dismiss().catch(() => undefined))
    await page.addInitScript(SCENE_CLOCK)
    await page.addInitScript(
      (info) => {
        ;(window as unknown as { scene: unknown }).scene = info
      },
      {
        ...frame,
        seconds: scene.seconds,
        images: scene.images,
        beats: scene.beats ?? beatTimes(DEFAULT_BEAT, 0, scene.seconds),
        ...(scene.clear ? { clear: true } : {})
      } satisfies SceneInfo
    )
    // Our own timeline, offered as scene.timeline() (decisions §112.5).
    await page.addInitScript(SCENE_TIMELINE)
    const name = `Scene ${index + 1}`
    await within(
      page.goto(urlOf(index), { waitUntil: 'load', timeout: LOAD_MS }),
      LOAD_MS + 1000,
      `${name}’s page didn’t load.`
    )
    await within(page.evaluate(sceneReady), STEP_MS, `${name}’s page never got ready.`)
    const cdp = await context.newCDPSession(page)
    // With no ground, the browser's own white behind the page is taken away too.
    if (frame.clear || scene.clear)
      await cdp.send('Emulation.setDefaultBackgroundColorOverride', {
        color: { r: 0, g: 0, b: 0, a: 0 }
      })
    const entry: OpenScene = { page, cdp, at: null, edited: false }
    open.set(index, entry)
    return entry
  }

  const move = async (index: number, t: number): Promise<OpenScene> => {
    const scene = await get(index)
    const thrown = await within(
      scene.page.evaluate(sceneAt, t),
      STEP_MS,
      `Scene ${index + 1}’s script didn’t finish at ${t.toFixed(2)} s.`
    )
    for (const what of thrown) note(index, what)
    const edits = scenes.get(index)?.edits ?? []
    if (edits.length || scene.edited) {
      await within(
        scene.page.evaluate(applyEdits, edits),
        STEP_MS,
        `Scene ${index + 1}’s hand edits couldn’t be put on.`
      )
      scene.edited = edits.length > 0
    }
    // A scene whose own frame code throws would be drawn wrong without anyone knowing.
    const failed = thrown.find((what) => what.startsWith('scene.frame('))
    if (failed) throw new MarketingError(`Scene ${index + 1}: ${failed}`)
    scene.at = t
    return scene
  }

  return {
    setEdits(index, edits) {
      const scene = scenes.get(index)
      if (scene) scene.edits = edits
    },
    async shot(index, t, scale = 1, png = false) {
      const scene = await move(index, t)
      const { data } = await within(
        scene.cdp.send('Page.captureScreenshot', {
          // A PNG is kept, so it is packed well; a JPEG is looked at once, so it is made fast.
          ...(png
            ? { format: 'png' as const }
            : scenes.get(index)?.clear
              ? // Over footage: a PNG keeps what is see-through; it is looked at once, so made fast.
                { format: 'png' as const, optimizeForSpeed: true }
              : {
                  format: 'jpeg' as const,
                  quality: scale === 1 ? 92 : 80,
                  optimizeForSpeed: true
                }),
          ...(scale === 1
            ? {}
            : { clip: { x: 0, y: 0, width: frame.width, height: frame.height, scale } })
        }),
        STEP_MS,
        `Scene ${index + 1} couldn’t be captured.`
      )
      return data
    },
    async text(index, t) {
      const scene = await move(index, t)
      return within(
        scene.page.evaluate(collectText),
        STEP_MS,
        `Scene ${index + 1}’s text couldn’t be read.`
      )
    },
    async pieces(index, t) {
      const scene = await move(index, t)
      return within(
        scene.page.evaluate(collectPieces),
        STEP_MS,
        `Scene ${index + 1}’s pieces couldn’t be read.`
      )
    },
    async pictures(index, t) {
      const scene = await move(index, t)
      return within(
        scene.page.evaluate(collectPictures),
        STEP_MS,
        `Scene ${index + 1}’s pictures couldn’t be read.`
      )
    },
    problems: (index) => [...(problems.get(index) ?? [])],
    async tools() {
      if (toolsPage) return toolsPage
      ours++
      const page = await context.newPage()
      toolsPage = page
      await page.goto(TOOLS_URL)
      return page
    },
    async close() {
      await context.close().catch(() => undefined)
    }
  }
}
