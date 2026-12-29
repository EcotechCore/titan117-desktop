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
export type PartGroup = 'app' | 'words' | 'product' | 'numbers' | 'opening' | 'ending'

export const PART_GROUPS: Record<PartGroup, string> = {
  app: 'Show the real product from a screenshot',
  words: 'Say something in words that move',
  product: 'Show a piece of the product, rebuilt',
  numbers: 'Show a number, a chart or a comparison',
  opening: 'Open the video',
  ending: 'Close the video'
}

export interface VideoPart {
  id: string
  group: PartGroup
  /** The ShotCraft recipe card the move was rebuilt from (Apache 2.0, SOURCES.md); none for our own. */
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
  `<style>:root{--u:clamp(1vmin,.72vw,1.3vmin)}${sized(BASE + style)}</style>${sized(body)}<script>(() => {const m = scene.motion();const tl = scene.timeline({ defaults: { duration: m.move, ease: m.ease } });${script}})()</script>`

/** For parts that show a picture: a ground with no padding and the picture's stage. */
export const SHOT = `
  .view{position:absolute;inset:0;overflow:hidden;background:var(--dark)}
  .shot{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
  .shot img{display:block;max-width:none}
  .cap{position:absolute;left:0;right:0;top:0;padding:4.5vmin 6vw 7vmin;background:linear-gradient(rgba(0,0,0,.72),rgba(0,0,0,0));color:#fff;font-size:5.2vmin;font-weight:var(--heading-weight);letter-spacing:-.01em;text-wrap:balance;text-shadow:0 .3vmin 1.2vmin rgba(0,0,0,.5)}
`
