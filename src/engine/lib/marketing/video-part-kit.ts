/**
 * What every ready part is made from (decisions §112.4, §113): the shape of a
 * part and its slots, the type and ground they share, and the page they are
 * wrapped in. The parts themselves are in `video-parts*.ts`.
 */
export interface PartSlot {
  name: string
  about: string
  example: string | string[]
  /** A list of short lines where true; one line of text otherwise. */
  list?: true
  optional?: true
  /** The most characters a line may have, so the design holds. */
  max: number
  /** For a list: how many lines it takes. */
  count?: [number, number]
  /** A picture in the allowed folders (PNG, JPEG or WebP), by its path. */
  picture?: true
  /** An area of a picture: "left top width height" in percent of it, like "10 20 40 25". */
  area?: true
}

/** What a part is for: how an agent finds one among many (decisions §113.6). */
export type PartGroup =
  'app' | 'words' | 'product' | 'numbers' | 'proof' | 'steps' | 'overlay' | 'opening' | 'ending'

export const PART_GROUPS: Record<PartGroup, string> = {
  app: 'Show the real product from a screenshot',
  words: 'Say something in words that move',
  product: 'Show a piece of the product, rebuilt',
  numbers: 'Show a number, a chart or a comparison',
  proof: 'Show what customers say: a review, a message, a rating',
  steps: 'Show steps, a plan, a date or a choice',
  overlay: 'Lie over your own clip (with "under"): a name, a note, a badge, a box',
  opening: 'Open the video',
  ending: 'Close the video'
}

export interface VideoPart {
  id: string
  group: PartGroup
  /** The recipe card or catalogue block the idea came from (Apache 2.0, SOURCES.md); none for our own. */
  from?: string
  name: string
  /** What it shows. */
  about: string
  /** When to reach for it. */
  use: string
  /** Words a search may use for it. */
  tags: string[]
  /** How long it wants, in seconds. */
  seconds: number
  /** Its lists may have different numbers of lines. */
  uneven?: true
  slots: PartSlot[]
  html(fill: Filled): string
}

export interface Filled {
  /** A slot's text, safe to put in HTML; '' when it was left out. */
  text(name: string): string
  list(name: string): string[]
  /** A slot's text as a script string, quotes and all. */
  js(name: string): string
  /** A picture slot as what goes in src="…"; '' when it was left out. */
  image(name: string): string
  /** An area slot (or a list of them) as [left, top, width, height] in percent. */
  areas(name: string): number[][]
  /** Any value as a script literal that can't get out of its script. */
  json(value: unknown): string
}

export const escape = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** What every part starts from: the frame, the type and a soft light behind. */
export const BASE = `
  .stage{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:3.2vmin;padding:9vmin 9vw;background:var(--dark);overflow:hidden}
  .stage::before{content:"";position:absolute;width:120vmax;height:120vmax;left:50%;top:50%;margin:-60vmax;border-radius:50%;background:radial-gradient(closest-side,var(--primary),transparent);opacity:.2;animation:drift 12s linear both}
  @keyframes drift{from{transform:translate(18vw,-22vh) scale(.9)}to{transform:translate(4vw,-6vh) scale(1.1)}}
  .stage>*{position:relative}
  h1{margin:0;font-size:calc(13vmin * var(--heading-scale,1));line-height:1.12;font-weight:var(--heading-weight);letter-spacing:-.02em;color:var(--heading-colour,#fff);text-wrap:balance}
  h2{margin:0;font-size:calc(9vmin * var(--heading-scale,1));line-height:1.16;font-weight:var(--heading-weight);letter-spacing:-.015em;color:var(--heading-colour,#fff);text-wrap:balance}
  p{margin:0;font-size:4.2vmin;line-height:1.3;color:rgba(255,255,255,.88)}
  .kicker{font-size:3.4vmin;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#fff}
  .hit{background:var(--primary);color:var(--on-primary);padding:0 .22em;border-radius:calc(var(--radius) * .6)}
  .centre{align-items:center;text-align:center;gap:4.6vmin}
`

/**
 * Sizes are written in vmin and drawn in a unit of our own: a wide frame has room to spare
 * beside a layout sized by its short side, so there everything is up to 1.3 times larger.
 */
export const sized = (css: string): string =>
  css.replace(/(-?\d*\.?\d+)vmin/g, (_, n: string) => `calc(${n} * var(--u))`)

export const page = (style: string, body: string, script: string): string =>
  `<style>:root{--fit:1;--u:calc(clamp(1vmin,.72vw,1.3vmin) * var(--fit))}${sized(BASE + style)}</style>${sized(body)}<script>(() => {const m = scene.motion();const tl = scene.timeline({ defaults: { duration: m.move, ease: m.ease } });${script}})()</script>`

/** For parts that show a picture: a ground with no padding and the picture's stage. */
export const SHOT = `
  .view{position:absolute;inset:0;overflow:hidden;background:var(--dark)}
  .shot{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
  .shot img{display:block;max-width:none}
  .cap{position:absolute;left:0;right:0;top:0;padding:4.5vmin 6vw 7vmin;background:linear-gradient(rgba(0,0,0,.72),rgba(0,0,0,0));color:#fff;font-size:5.2vmin;font-weight:var(--heading-weight);letter-spacing:-.01em;text-wrap:balance;text-shadow:0 .3vmin 1.2vmin rgba(0,0,0,.5)}
`

/**
 * Small sums the scripts of the later parts share (decisions §117.7): the frame's unit in
 * pixels (as `--u` in the page), the scene's length, whether the frame is not wide, and
 * three curves. Everything is worked out from the moment alone.
 */
export const SUMS = `const vm = Math.min(scene.width, scene.height) / 100;const u = Math.min(Math.max(vm, scene.width * .0072), vm * 1.3) * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fit')) || 1);const S = scene.seconds;const narrow = scene.width < scene.height * 1.1;
  const cl = (v) => Math.max(0, Math.min(1, v));const o3 = (p) => 1 - Math.pow(1 - cl(p), 3);const io = (p) => {p = cl(p);return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2};
  const r2 = (v) => Math.round(v * 100) / 100;const $ = (s) => document.querySelector(s);const $$ = (s) => Array.from(document.querySelectorAll(s));`

/** The look's two colours, read from the page, for a thing that takes the brand's colour as it moves. */
export const COLOURS = `const look = getComputedStyle(document.documentElement);const primary = look.getPropertyValue('--primary').trim();const onPrimary = look.getPropertyValue('--on-primary').trim();`

/** The colour of words on a light card. */
export const INK = '#101828'

/**
 * When one thing gives way to the next, as shares of the scene, for two to five things in
 * turn: each change falls clear of the moments the scene check looks at (30%, 50% and 75%).
 */
export const TURNS = `const TURNS = { 1: [], 2: [.4], 3: [.38, .62], 4: [.22, .42, .63], 5: [.2, .36, .56, .8] };
  const turnOf = (n, t) => {const b = TURNS[n] || [];let i = 0;for (const k of b) if (t >= k * scene.seconds) i++;return i};
  const startOf = (n, i) => i <= 0 ? 0 : (TURNS[n] || [])[i - 1] * scene.seconds;`

/**
 * In a wide frame a short headline sized by the short side leaves most of the frame empty
 * (seen in the videos of 30 Dec 2026, decisions §117.1). `grow(el, most)` makes it larger,
 * up to `most` times, while it keeps its number of lines, stays inside its stage and stays
 * clear of the captions. Worked out once from the layout, so every moment draws the same.
 */
export const GROW = `const grow = (el, most) => {if (!el || innerWidth < innerHeight * 1.1) return;
  const rows = () => {const r = document.createRange();r.selectNodeContents(el);const tops = new Set();for (const q of r.getClientRects()) if (q.width > 1) tops.add(Math.round(q.top));return tops.size || 1};
  const stage = el.closest('.stage') || el.parentElement;const base = parseFloat(getComputedStyle(el).fontSize);const was = rows();
  const low = () => Math.max(...Array.from(stage.children).map((c) => c.getBoundingClientRect().bottom));
  const fits = () => rows() <= was && el.scrollWidth <= el.clientWidth + 1 && stage.scrollHeight <= stage.clientHeight + 1 && low() <= innerHeight * .76;
  let size = base;
  for (let i = 0; i < 24; i++) {const next = size * 1.04;if (next > base * most) break;el.style.fontSize = next + 'px';if (!fits()) {el.style.fontSize = size + 'px';break}size = next}};`

/**
 * How a part arrives (decisions §117.1): one entrance for the whole part, drawn by the
 * shared runtime with our own timeline, so every part has every entrance and two scenes
 * in a row need not arrive the same way. "cut" is no entrance: the part is simply there.
 */
export const ENTRANCES = ['rise', 'drop', 'left', 'right', 'scale', 'push', 'cut'] as const
export type Entrance = (typeof ENTRANCES)[number]
export const entranceOf = (value: unknown): Entrance | null =>
  ENTRANCES.includes(value as Entrance) ? (value as Entrance) : null

/** Where each entrance starts from, as our timeline reads it; the part ends where it stands. */
const ENTER_FROM: Record<Exclude<Entrance, 'cut'>, string> = {
  rise: '{ y: innerHeight * .06, opacity: 0 }',
  drop: '{ y: -innerHeight * .06, opacity: 0 }',
  left: '{ x: -innerWidth * .07, opacity: 0 }',
  right: '{ x: innerWidth * .07, opacity: 0 }',
  scale: '{ scale: .9, opacity: 0 }',
  push: '{ scale: 1.1, opacity: 0 }'
}

/**
 * A part's page with an entrance: everything it draws is put in one box, and the box
 * arrives. It is over within a fifth of the scene and never later than half a second, so
 * the moments the scene check looks at (30%, 50%, 75%) show the part as it stands.
 */
export function withEntrance(html: string, enter: Entrance | null): string {
  if (!enter || enter === 'cut') return html
  const open = html.indexOf('</style>')
  const close = html.lastIndexOf('<script>')
  if (open < 0 || close < open) return html
  const head = html.slice(0, open + 8)
  const body = html.slice(open + 8, close)
  const script = html.slice(close)
  return `${head}<div class="tn-enter" data-enter="${enter}" style="position:absolute;inset:0;transform-origin:50% 50%">${body}</div>${script}<script>(() => {const d = Math.min(.5, scene.seconds * .2);scene.timeline().from('.tn-enter', Object.assign(${ENTER_FROM[enter]}, { duration: d, ease: 'expo.out' }), 0)})()</script>`
}
