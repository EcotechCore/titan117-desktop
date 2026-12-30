/**
 * The brand kit (feature 15.1; decisions §62): who the company is and how it
 * looks and talks, kept on the laptop and used by every marketing agent, the
 * app builder (6.8) and the promo video.
 *
 * It is the app builder's kit (two colours, a font style, a tone, a logo)
 * plus what marketing needs: the name, a tagline, the website, what the
 * company sells and to whom. `readSite` proposes one from the company's own
 * website, read in the laptop's Edge or Chrome in a fresh profile with every
 * request through the task's network policy; the user or an agent then saves
 * what is right.
 */
import type { Browser, BrowserContext, Page } from 'playwright-core'

import { VOICE_IDS, styleOf, type LookStyle } from '../../../shared/video'
import { cleanBrand, type BrandKit } from '../apps/starters'
import { findBrowserChannel } from '../browser'
import { PermissionError } from '../folders'
import type { TaskNet } from '../web'

export class MarketingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MarketingError'
  }
}

export interface MarketingBrand extends BrandKit {
  /** The company or product name. */
  name: string
  /** One line under the name. */
  tagline: string
  /** The company's own site, `https://…`, or empty. */
  website: string
  /** What the company does, in two or three sentences. */
  description: string
  /** Who it sells to. */
  audience: string
  /** What it sells: up to 12 short names. */
  products: string[]
  /** The typeface the site's headings use, by name (shown in videos when the laptop has it). */
  headingFont: string
  /** Which of the four video looks the brand keeps (decisions §111.9). */
  videoLook: LookStyle
  /** Who reads the brand's videos: one of the video voices, or empty for the look's own (decisions §112.3). */
  videoVoice: string
  updatedAt: number
}

export const MAX_PRODUCTS = 12

function line(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

/** A web address a company could have, or empty. */
export function cleanWebsite(value: unknown): string {
  const text = line(value, 300)
  if (!text) return ''
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    if (!url.hostname.includes('.')) return ''
    url.hash = ''
    url.username = ''
    url.password = ''
    return url.toString()
  } catch {
    return ''
  }
}

/** A brand kit with every field checked; anything odd is dropped or falls back to the default. */
export function cleanMarketingBrand(input: unknown, now = Date.now()): MarketingBrand {
  const value = (input ?? {}) as Partial<Record<keyof MarketingBrand, unknown>>
  const products = Array.isArray(value.products)
    ? value.products
    : typeof value.products === 'string'
      ? value.products.split(/[,\n]/)
      : []
  return {
    ...cleanBrand(value),
    name: line(value.name, 80),
    tagline: line(value.tagline, 160),
    website: cleanWebsite(value.website),
    description: line(value.description, 600),
    audience: line(value.audience, 300),
    products: [...new Set(products.map((p) => line(p, 60)).filter(Boolean))].slice(0, MAX_PRODUCTS),
    // A font's name only: letters, numbers, spaces and dashes, so it is safe in a stylesheet.
    headingFont: line(value.headingFont, 60).replace(/[^A-Za-z0-9 _-]/g, ''),
    videoLook: styleOf(value.videoLook),
    videoVoice: VOICE_IDS.includes(String(value.videoVoice)) ? String(value.videoVoice) : '',
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : now
  }
}

/** Whether there is anything in the kit beyond the defaults. */
export function hasBrand(brand: MarketingBrand | null): brand is MarketingBrand {
  return !!brand && !!(brand.name || brand.website || brand.description || brand.tone)
}

/** The kit as a few lines for an agent or for memory. */
export function describeBrand(brand: MarketingBrand): string {
  return [
    brand.name ? `Name: ${brand.name}` : '',
    brand.tagline ? `Tagline: ${brand.tagline}` : '',
    brand.website ? `Website: ${brand.website}` : '',
    brand.description ? `What it does: ${brand.description}` : '',
    brand.audience ? `Audience: ${brand.audience}` : '',
    brand.products.length ? `Products and services: ${brand.products.join(', ')}` : '',
    brand.tone ? `Tone of voice: ${brand.tone}` : '',
    `Colours: main ${brand.primary}, second ${brand.accent}`,
    brand.headingFont ? `Heading font: ${brand.headingFont}` : '',
    brand.logo ? `Logo file: ${brand.logo}` : ''
  ]
    .filter(Boolean)
    .join('\n')
}

// ---------------------------------------------------------------- colours

export interface ColourSample {
  /** As the browser computes it: `rgb(…)` or `rgba(…)`. */
  color: string
  /** How much it should count: the area it covers, more for buttons. */
  weight: number
  kind: 'button' | 'link' | 'heading' | 'background' | 'theme'
}

export function parseColour(text: string): { r: number; g: number; b: number; a: number } | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(text.trim())
  if (hex) {
    const n = parseInt(hex[1], 16)
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255, a: 1 }
  }
  const short = /^#([0-9a-f]{3})$/i.exec(text.trim())
  if (short) {
    const [r, g, b] = [...short[1]].map((c) => parseInt(c + c, 16))
    return { r, g, b, a: 1 }
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(
    text.trim()
  )
  if (!m) return null
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])
  return { r: Math.round(+m[1]), g: Math.round(+m[2]), b: Math.round(+m[3]), a }
}

export function toHex(c: { r: number; g: number; b: number }): string {
  return `#${[c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`
}

function saturation(c: { r: number; g: number; b: number }): number {
  const max = Math.max(c.r, c.g, c.b)
  const min = Math.min(c.r, c.g, c.b)
  return max === 0 ? 0 : (max - min) / max
}

function distance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number }
): number {
  return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b)
}

/**
 * The brand's two colours from what a page shows: the most used colourful
 * one (buttons count most), and the next that is clearly different. Greys,
 * white and black are never a brand colour; null when the page has none.
 */
export function pickColours(samples: ColourSample[]): {
  primary: string | null
  accent: string | null
} {
  const KIND = { theme: 3, button: 4, link: 1.5, heading: 1, background: 0.6 } as const
  const groups: { colour: { r: number; g: number; b: number }; score: number }[] = []
  for (const sample of samples) {
    const c = parseColour(sample.color)
    if (!c || c.a < 0.5 || saturation(c) < 0.25 || Math.max(c.r, c.g, c.b) < 40) continue
    const score = Math.max(1, sample.weight) * KIND[sample.kind]
    const near = groups.find((g) => distance(g.colour, c) < 36)
    if (near) near.score += score
    else groups.push({ colour: c, score })
  }
  groups.sort((a, b) => b.score - a.score)
  const primary = groups[0]?.colour ?? null
  const accent = primary
    ? (groups.slice(1).find((g) => distance(g.colour, primary) > 120)?.colour ?? null)
    : null
  return { primary: primary ? toHex(primary) : null, accent: accent ? toHex(accent) : null }
}

/** The first family in a CSS font list, without quotes; empty for generic or system fonts. */
export function fontName(family: string): string {
  const first = (family.split(',')[0] ?? '').trim().replace(/^["']|["']$/g, '')
  if (
    /^(system-ui|ui-sans-serif|ui-serif|ui-monospace|sans-serif|serif|monospace|-apple-system|BlinkMacSystemFont|inherit|initial)$/i.test(
      first
    )
  )
    return ''
  return first.replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 60)
}

// ---------------------------------------------------------------- reading a site

export interface SiteShot {
  url: string
  size: 'desktop' | 'phone'
  /** PNG. */
  image: Buffer
}

/** One of the site's own pictures, as its page shows it. */
export interface SitePhoto {
  /** The page it is on. */
  url: string
  /** What the site says it shows (its alt text); empty when it says nothing. */
  alt: string
  /** PNG. */
  image: Buffer
  width: number
  height: number
}
/** How many of a site's pictures are kept. */
export const MAX_SITE_PHOTOS = 5

/**
 * The larger pictures a page shows, each as the page draws it. Nothing more is
 * loaded: they are cut from the page that is already open.
 */
async function pagePhotos(
  page: Page,
  most: number,
  seen: Set<string>
): Promise<Omit<SitePhoto, 'url'>[]> {
  const found = await page.evaluate(
    ({ most, seen }) => {
      const out: { alt: string; src: string; width: number; height: number }[] = []
      for (const img of Array.from(document.images)) {
        if (out.length >= most) break
        const rect = img.getBoundingClientRect()
        const style = getComputedStyle(img)
        const hint =
          `${img.alt} ${img.className} ${img.id} ${img.currentSrc.slice(0, 200)}`.toLowerCase()
        if (
          rect.width < 280 ||
          rect.height < 180 ||
          img.naturalWidth < 400 ||
          style.visibility === 'hidden' ||
          style.display === 'none' ||
          +style.opacity < 0.5 ||
          /logo|icon|avatar|sprite|badge/.test(hint) ||
          seen.includes(img.currentSrc)
        )
          continue
        img.setAttribute('data-titan-photo', String(out.length))
        out.push({
          alt: img.alt.replace(/\s+/g, ' ').trim().slice(0, 120),
          src: img.currentSrc,
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        })
      }
      return out
    },
    { most, seen: [...seen] }
  )
  const photos: Omit<SitePhoto, 'url'>[] = []
  for (const [i, one] of found.entries()) {
    try {
      const image = await page
        .locator(`[data-titan-photo="${i}"]`)
        .screenshot({ type: 'png', animations: 'disabled', timeout: 8000 })
      seen.add(one.src)
      photos.push({ alt: one.alt, image, width: one.width, height: one.height })
    } catch {
      // A picture that can't be shot (it left the page) is left out.
    }
  }
  return photos
}

export interface SiteBrand {
  url: string
  name: string
  tagline: string
  description: string
  lang: string
  primary: string | null
  accent: string | null
  headingFont: string
  /** The page's main headings and first paragraphs, as data for the agent. */
  headings: string[]
  paragraphs: string[]
  logo: { bytes: Buffer; mediaType: string; ext: string } | null
  shots: SiteShot[]
  /** The site's own larger pictures, as shown on its pages (decisions §117.1): what a video can show beside screens. */
  photos: SitePhoto[]
  /** Pages that could not be opened, with why. */
  problems: string[]
}

export interface SiteReadDeps {
  net: TaskNet
  signal?: AbortSignal
  /** Tests pass a fake; the default launches the laptop's Edge or Chrome. */
  launch?: () => Promise<Browser>
}

export const MAX_SHOT_PAGES = 6
const DESKTOP = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
const LOGO_MEDIA: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg'
}
const MAX_LOGO_BYTES = 2_000_000

export async function launchLocalBrowser(): Promise<Browser> {
  const channel = findBrowserChannel()
  if (!channel)
    throw new PermissionError(
      'No Edge or Chrome was found on this laptop. Install one of them to read a site’s look or make a video.'
    )
  const { chromium } = await import('playwright-core')
  return chromium.launch({ channel, headless: true })
}

export async function gate(context: BrowserContext, net: TaskNet): Promise<void> {
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = request.url()
    if (url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
    const page = request.frame().page()
    const kind =
      request.isNavigationRequest() && request.frame() === page.mainFrame()
        ? 'navigate'
        : 'resource'
    try {
      await net.check(url, request.postData(), kind)
      await route.continue()
    } catch {
      await route.abort('blockedbyclient')
    }
  })
}

interface PageFacts {
  title: string
  siteName: string
  description: string
  lang: string
  themeColor: string
  headingFont: string
  headings: string[]
  paragraphs: string[]
  samples: ColourSample[]
  logoUrl: string
}

/** Runs in the page: what it says about itself and the colours it shows. */
function collectFacts(): PageFacts {
  const meta = (selector: string): string =>
    (document.querySelector(selector)?.getAttribute('content') ?? '').trim()
  const visible = (el: Element): DOMRect | null => {
    const rect = el.getBoundingClientRect()
    if (rect.width < 4 || rect.height < 4 || rect.bottom < 0 || rect.top > 4000) return null
    const style = getComputedStyle(el)
    if (style.visibility === 'hidden' || style.display === 'none' || +style.opacity < 0.1)
      return null
    return rect
  }
  const samples: ColourSample[] = []
  const push = (color: string, weight: number, kind: ColourSample['kind']): void => {
    if (color && samples.length < 600) samples.push({ color, weight, kind })
  }
  for (const el of Array.from(
    document.querySelectorAll('button, [role="button"], a, input[type="submit"]')
  ).slice(0, 400)) {
    const rect = visible(el)
    if (!rect) continue
    const style = getComputedStyle(el)
    const area = Math.min(rect.width * rect.height, 40_000)
    const filled =
      style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent'
    if (filled) push(style.backgroundColor, area, 'button')
    else if (el.tagName === 'A') push(style.color, Math.min(area, 4000), 'link')
  }
  for (const el of Array.from(document.querySelectorAll('h1, h2, h3')).slice(0, 60)) {
    const rect = visible(el)
    if (rect)
      push(getComputedStyle(el).color, Math.min(rect.width * rect.height, 20_000), 'heading')
  }
  for (const el of Array.from(
    document.querySelectorAll('header, nav, section, footer, main > div, body > div')
  ).slice(0, 200)) {
    const rect = visible(el)
    if (rect)
      push(
        getComputedStyle(el).backgroundColor,
        Math.min(rect.width * rect.height, 200_000) / 10,
        'background'
      )
  }
  const text = (el: Element): string => (el.textContent ?? '').replace(/\s+/g, ' ').trim()
  const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
    .filter((el) => visible(el))
    .map((el) => text(el).slice(0, 160))
    .filter((t) => t.length > 2)
    .slice(0, 20)
  const paragraphs = Array.from(document.querySelectorAll('main p, article p, section p, p'))
    .filter((el) => visible(el))
    .map((el) => text(el).slice(0, 400))
    .filter((t) => t.length > 40)
    .slice(0, 12)
  const h1 = document.querySelector('h1, h2')
  // The logo: an image in the header that says "logo", else the site's largest icon.
  const logoImage = Array.from(
    document.querySelectorAll('header img, nav img, a[href="/"] img, img')
  ).find((el) => {
    const img = el as HTMLImageElement
    const hint = `${img.alt} ${img.className} ${img.id} ${img.src}`.toLowerCase()
    return hint.includes('logo') && !!visible(img) && !!img.currentSrc
  }) as HTMLImageElement | undefined
  const icons = Array.from(
    document.querySelectorAll('link[rel~="apple-touch-icon"], link[rel~="icon"]')
  ) as HTMLLinkElement[]
  const sizeOf = (l: HTMLLinkElement): number =>
    parseInt((l.getAttribute('sizes') ?? '0').split('x')[0], 10) || 0
  icons.sort((a, b) => sizeOf(b) - sizeOf(a))
  return {
    title: document.title.trim().slice(0, 200),
    siteName: meta('meta[property="og:site_name"]') || meta('meta[name="application-name"]'),
    description: (
      meta('meta[name="description"]') || meta('meta[property="og:description"]')
    ).slice(0, 600),
    lang: (document.documentElement.lang || '').slice(0, 12),
    themeColor: meta('meta[name="theme-color"]'),
    headingFont: h1 ? getComputedStyle(h1).fontFamily : '',
    headings,
    paragraphs,
    samples,
    logoUrl: logoImage?.currentSrc || icons[0]?.href || ''
  }
}

/** "Acme: fast invoices | Home" → "Acme". */
export function nameFromTitle(title: string, host: string): string {
  const parts = title
    .split(/\s[|\-–—·:]\s|\s*\|\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
  const stem = host
    .replace(/^www\./, '')
    .split('.')[0]
    .toLowerCase()
  const match = parts.find((p) =>
    p
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .includes(stem)
  )
  if (match && match.length <= 40) return match
  const shortest = [...parts].sort((a, b) => a.length - b.length)[0]
  if (shortest && shortest.length <= 40) return shortest
  return stem ? stem[0].toUpperCase() + stem.slice(1) : ''
}

/**
 * Read a company's site for its brand: name, description, colours, heading
 * font and logo from the first page, and a screenshot of each page asked for
 * at a desktop and a phone size (the promo video uses them).
 */
export async function readSite(
  urls: string[],
  options: { screenshots?: boolean },
  deps: SiteReadDeps
): Promise<SiteBrand> {
  const list = [...new Set(urls)].slice(0, MAX_SHOT_PAGES)
  if (!list.length) throw new MarketingError('Give the site’s address.')
  for (const url of list) await deps.net.check(url, null, 'navigate')
  const browser = await (deps.launch ?? launchLocalBrowser)()
  const first = new URL(list[0])
  const result: SiteBrand = {
    url: list[0],
    name: '',
    tagline: '',
    description: '',
    lang: '',
    primary: null,
    accent: null,
    headingFont: '',
    headings: [],
    paragraphs: [],
    logo: null,
    shots: [],
    photos: [],
    problems: []
  }
  const seenPhotos = new Set<string>()
  try {
    for (const size of ['desktop', 'phone'] as const) {
      if (size === 'phone' && options.screenshots === false) break
      const context = await browser.newContext({
        viewport: size === 'desktop' ? DESKTOP : PHONE,
        ...(size === 'phone' ? { isMobile: true, deviceScaleFactor: 2 } : {})
      })
      await gate(context, deps.net)
      for (const url of list) {
        if (deps.signal?.aborted) break
        const page = await context.newPage()
        try {
          const response = await page.goto(url, { waitUntil: 'load', timeout: 45_000 })
          if (response && response.status() >= 400)
            throw new Error(`the site answered ${response.status()}`)
          await page.waitForTimeout(1200)
          if (size === 'desktop' && url === list[0]) {
            const facts = await page.evaluate(collectFacts)
            const colours = pickColours([
              ...(facts.themeColor
                ? [{ color: facts.themeColor, weight: 30_000, kind: 'theme' as const }]
                : []),
              ...facts.samples
            ])
            result.name = (facts.siteName || nameFromTitle(facts.title, first.hostname)).slice(
              0,
              80
            )
            result.description = facts.description
            result.tagline = (facts.headings[0] ?? '').slice(0, 160)
            result.lang = facts.lang
            result.primary = colours.primary
            result.accent = colours.accent
            result.headingFont = fontName(facts.headingFont)
            result.headings = facts.headings
            result.paragraphs = facts.paragraphs
            if (facts.logoUrl) result.logo = await fetchLogo(context, facts.logoUrl, deps.net)
          }
          if (options.screenshots !== false)
            result.shots.push({
              url,
              size,
              image: await page.screenshot({ type: 'png', animations: 'disabled' })
            })
          if (
            size === 'desktop' &&
            options.screenshots !== false &&
            result.photos.length < MAX_SITE_PHOTOS
          )
            try {
              const photos = await pagePhotos(
                page,
                MAX_SITE_PHOTOS - result.photos.length,
                seenPhotos
              )
              for (const photo of photos) result.photos.push({ url, ...photo })
            } catch {
              // The pictures are extra: a page that won't give them still gives its screenshot.
            }
        } catch (error) {
          if (size === 'desktop')
            result.problems.push(`${url}: ${(error as Error).message.split('\n')[0].slice(0, 160)}`)
        } finally {
          await page.close().catch(() => undefined)
        }
      }
      await context.close().catch(() => undefined)
    }
  } finally {
    await browser.close().catch(() => undefined)
  }
  if (result.problems.length === list.length)
    throw new MarketingError(`The site couldn’t be opened. ${result.problems[0]}`)
  return result
}

/** A named part of a page as a picture (decisions §111.10), or the whole page with where its parts are. */
export interface PartShot {
  url: string
  size: 'desktop' | 'phone'
  image: Buffer
  /** The picture's size in pixels. */
  width: number
  height: number
  /** What was captured, in the page's own words (its first line of text). */
  found: string
  /** The section taken for a loose ask, when the words asked for were not on the page. */
  took?: string
  /** The page's sections, by their headings, for naming another part. */
  headings: string[]
  /**
   * For a whole page: where each heading is in the picture, as fractions, to
   * point a picture scene's camera at.
   */
  parts: { text: string; x: number; y: number }[]
}

export interface PartFound {
  /** In the page's own pixels, from its top. */
  x: number
  y: number
  width: number
  height: number
  text: string
}

/**
 * Runs in the page: the part named by a CSS selector or by words it shows,
 * grown to the section around it, and the page's headings. Self-contained.
 */
export function findPart(part: string): {
  found: PartFound | null
  /** The heading taken when the words asked for were not on the page as they stand. */
  took?: string
  headings: { text: string; x: number; y: number }[]
  page: { width: number; height: number }
} {
  const clean = (value: string | null | undefined): string =>
    (value ?? '').replace(/\s+/g, ' ').trim()
  const view = { w: window.innerWidth, h: window.innerHeight }
  const page = {
    width: Math.max(document.documentElement.scrollWidth, view.w),
    height: Math.max(document.documentElement.scrollHeight, view.h)
  }
  const shown = (el: Element): boolean => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return r.width > 4 && r.height > 4 && s.visibility !== 'hidden' && s.display !== 'none'
  }
  const headings = [...document.querySelectorAll('h1,h2,h3')]
    .filter(shown)
    .map((el) => {
      const r = el.getBoundingClientRect()
      return {
        text: clean(el.textContent).slice(0, 100),
        x: (r.left + window.scrollX + r.width / 2) / page.width,
        y: (r.top + window.scrollY + r.height / 2) / page.height
      }
    })
    .filter((h) => h.text)
    .slice(0, 40)
  // Words are compared with no punctuation, quotes or case: “A family bakery since 2012.”
  // names the heading “A family bakery since 2012”.
  const plain = (value: string | null | undefined): string =>
    clean(value)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
  const want = plain(part)
  if (!clean(part)) return { found: null, headings, page }
  let el: Element | null = null
  let took: string | undefined
  try {
    // Something that reads as a selector is tried as one first.
    if (/^[#.[]|^[a-z][a-z0-9-]*([#.[:]|$)/i.test(part.trim())) {
      const picked = document.querySelector(part.trim())
      if (picked && shown(picked)) el = picked
    }
  } catch {
    // Not a selector: it is words.
  }
  if (!el) {
    // The words: a heading that says them, or else the smallest thing that does.
    const says = (e: Element): boolean => want !== '' && plain(e.textContent).includes(want)
    const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(
      (e) => shown(e) && says(e)
    )
    if (heads.length) el = heads[0]
    else {
      let best: Element | null = null
      let size = Infinity
      for (const e of document.body.querySelectorAll('*')) {
        if (!shown(e) || !says(e)) continue
        const r = e.getBoundingClientRect()
        if (r.width * r.height < size) {
          size = r.width * r.height
          best = e
        }
      }
      el = best
    }
    if (!el && want) {
      // A loose ask (“the pricing plans and cards”): the section that shares the most
      // words with it, taken only when one clearly wins.
      const small = new Set([
        'the',
        'a',
        'an',
        'and',
        'or',
        'of',
        'to',
        'in',
        'on',
        'for',
        'with',
        'is',
        'are',
        'our',
        'your',
        'its',
        'page',
        'part',
        'section'
      ])
      const stem = (w: string): string => (w.length > 3 ? w.replace(/(es|s)$/, '') : w)
      const words = (text: string): Set<string> =>
        new Set(
          plain(text)
            .split(' ')
            .filter((w) => w.length > 1 && !small.has(w))
            .map(stem)
        )
      const asked = words(part)
      const scored = [...document.querySelectorAll('h1,h2,h3,h4')]
        .filter(shown)
        .map((head) => {
          const own = words(head.textContent ?? '')
          const around = words((head.parentElement ?? head).textContent?.slice(0, 2000) ?? '')
          let score = 0
          for (const w of asked) score += own.has(w) ? 2 : around.has(w) ? 1 : 0
          return { head, score }
        })
        .sort((x, y) => y.score - x.score)
      const first = scored[0]
      const second = scored[1]
      if (first && first.score >= 2 && (!second || first.score >= second.score * 2)) {
        el = first.head
        took = clean(first.head.textContent).slice(0, 100)
      }
    }
    // A line of text alone is not a part: grow to the block around it, up to about a screen.
    while (el && el.parentElement && el.parentElement !== document.body) {
      const r = el.getBoundingClientRect()
      const up = el.parentElement.getBoundingClientRect()
      if (r.height >= view.h * 0.45 && r.width >= view.w * 0.5) break
      if (up.height > view.h * 1.6) break
      el = el.parentElement
    }
  }
  if (!el) return { found: null, headings, page }
  const whole = el.getBoundingClientRect()
  // The part is cut to what it shows (the videos of 30 Dec 2026 had a heading and one line in
  // a card that was mostly blank): its words as they are inked, its pictures and buttons, and
  // the boxes drawn around them, with a margin. The empty ground of the section is left out.
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  const take = (b: DOMRect): void => {
    if (b.width < 2 || b.height < 2) return
    left = Math.min(left, Math.max(b.left, whole.left))
    top = Math.min(top, Math.max(b.top, whole.top))
    right = Math.max(right, Math.min(b.right, whole.right))
    bottom = Math.max(bottom, Math.min(b.bottom, whole.bottom))
  }
  const clear = (colour: string): boolean =>
    !colour || colour === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(colour)
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(), n = 0; node && n < 4000; node = walker.nextNode(), n++) {
    if (!node.nodeValue?.trim() || !node.parentElement || !shown(node.parentElement)) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    for (const b of range.getClientRects()) take(b)
  }
  for (const e of [el, ...el.querySelectorAll('*')].slice(0, 4000)) {
    if (!shown(e)) continue
    const b = e.getBoundingClientRect()
    if (/^(IMG|SVG|VIDEO|CANVAS|BUTTON|INPUT|SELECT|TEXTAREA|PICTURE)$/i.test(e.tagName)) take(b)
    else if (e !== el && b.width < whole.width * 0.98) {
      // A card: something smaller than the section with its own ground or line around it.
      const st = getComputedStyle(e)
      if (
        !clear(st.backgroundColor) ||
        parseFloat(st.borderTopWidth) > 0 ||
        st.boxShadow !== 'none'
      )
        take(b)
    }
  }
  let r = { left: whole.left, top: whole.top, width: whole.width, height: whole.height }
  if (right > left && bottom > top) {
    const margin = Math.max(24, Math.min(64, (right - left) * 0.07))
    const x0 = Math.max(whole.left, left - margin)
    const x1 = Math.min(whole.right, right + margin)
    let y0 = Math.max(whole.top, top - margin)
    let y1 = Math.min(whole.bottom, bottom + margin)
    // Never a thin strip: a picture up to about three times as wide as high.
    const least = (x1 - x0) / 3
    if (y1 - y0 < least) {
      const grow = (least - (y1 - y0)) / 2
      y0 = Math.max(whole.top, y0 - grow)
      y1 = Math.min(whole.bottom, y1 + grow)
    }
    // Cut only when it leaves out a fair share of blank ground.
    if ((x1 - x0) * (y1 - y0) < whole.width * whole.height * 0.85)
      r = { left: x0, top: y0, width: x1 - x0, height: y1 - y0 }
  }
  return {
    found: {
      x: r.left + window.scrollX,
      y: r.top + window.scrollY,
      width: r.width,
      height: r.height,
      text: clean(el.textContent).slice(0, 120)
    },
    ...(took ? { took } : {}),
    headings,
    page
  }
}

/** The widest picture of a part taken at twice its size. */
const MAX_PART_WIDTH = 2000

/** The tallest picture of a page that is kept: about six screens. */
const MAX_PAGE_HEIGHT = 6000

/**
 * A picture of one named part of a page, sharp enough to read in a video, or
 * of the whole page with where its headings are.
 */
export async function capturePart(
  url: string,
  options: { part?: string; size?: 'desktop' | 'phone' },
  deps: SiteReadDeps
): Promise<PartShot> {
  await deps.net.check(url, null, 'navigate')
  const size = options.size === 'phone' ? 'phone' : 'desktop'
  const part = (options.part ?? '').trim().slice(0, 200)
  const viewport = size === 'desktop' ? DESKTOP : PHONE
  // A part is drawn at twice the size, so its text can be read when it fills the frame.
  const density = part || size === 'phone' ? 2 : 1
  const browser = await (deps.launch ?? launchLocalBrowser)()
  try {
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: density,
      ...(size === 'phone' ? { isMobile: true } : {})
    })
    await gate(context, deps.net)
    const page = await context.newPage()
    const response = await page.goto(url, { waitUntil: 'load', timeout: 45_000 })
    if (response && response.status() >= 400)
      throw new MarketingError(
        `The page couldn’t be opened: the site answered ${response.status()}.`
      )
    await page.waitForTimeout(1200)
    // Pages that load as they are scrolled: go down once and back, so every part is there.
    await page.evaluate(async () => {
      const step = window.innerHeight
      for (let y = 0; y < Math.min(document.documentElement.scrollHeight, 12_000); y += step) {
        window.scrollTo(0, y)
        await new Promise((resolve) => setTimeout(resolve, 60))
      }
      window.scrollTo(0, 0)
    })
    await page.waitForTimeout(300)
    const look = await page.evaluate(findPart, part)
    // A page that is wider than a phone's screen was not made for one: its picture at that
    // size is cut at the side by the page itself, and is worse than the desktop one.
    if (size === 'phone' && look.page.width > viewport.width * 1.05)
      throw new MarketingError(
        `The page is not laid out for a phone: at ${viewport.width} points wide it is ${Math.round(look.page.width)} wide and runs off the side. Use its desktop picture.`
      )
    const headings = look.headings.map((h) => h.text)
    if (part && !look.found)
      throw new MarketingError(
        `Nothing on ${url} says “${part.slice(0, 60)}”. ${
          headings.length
            ? `Name one of its sections as "part", by the words between the quotes: ${headings
                .slice(0, 15)
                .map((h) => `“${h}”`)
                .join(', ')}`
            : 'It has no headings to name a part by. Leave "part" out for the whole page'
        }`
      )
    // The part's own box and nothing of what stands around it: its margin is inside it.
    const pad = 0
    const clip = look.found
      ? {
          x: Math.max(0, look.found.x - pad),
          y: Math.max(0, look.found.y - pad),
          width: Math.min(look.page.width, look.found.width + pad * 2),
          height: Math.min(viewport.height * 2, look.found.height + pad * 2)
        }
      : { x: 0, y: 0, width: look.page.width, height: Math.min(look.page.height, MAX_PAGE_HEIGHT) }
    clip.width = Math.max(40, Math.min(clip.width, look.page.width - clip.x))
    clip.height = Math.max(40, Math.min(clip.height, look.page.height - clip.y))
    // A wide part at twice the size is wider than any frame, and a picture must be drawn near
    // its own size to be read: past about 2,000 points it is taken at the page's own size.
    const sharp = clip.width * density <= MAX_PART_WIDTH ? density : 1
    const image = await page.screenshot({
      type: 'png',
      fullPage: true,
      clip,
      animations: 'disabled',
      scale: sharp === density ? 'device' : 'css'
    })
    return {
      url,
      size,
      image,
      width: Math.round(clip.width * sharp),
      height: Math.round(clip.height * sharp),
      found: look.found?.text ?? '',
      ...(look.took ? { took: look.took } : {}),
      headings,
      parts: look.found
        ? []
        : look.headings
            .map((h) => ({
              text: h.text,
              x: Math.round(h.x * 1000) / 1000,
              y: Math.round(((h.y * look.page.height) / clip.height) * 1000) / 1000
            }))
            .filter((h) => h.y <= 1)
    }
  } finally {
    await browser.close().catch(() => undefined)
  }
}

/** One thing done on a page while it is walked through. */
export interface WalkStep {
  does: 'click' | 'hover' | 'scroll' | 'type'
  /** Words the thing shows; for typing, the field's label or the words shown in it while empty. */
  words: string
  /** What is typed into the field (decisions §116). */
  text?: string
}
export interface PageWalk {
  url: string
  /** The size of every picture, in pixels. */
  width: number
  height: number
  /** The page before each click or hover, and after the last one. */
  shots: Buffer[]
  /** What was clicked or hovered, each with where it is in its picture (percent: left top width height). */
  steps: {
    does: 'click' | 'hover' | 'type'
    words: string
    found: string
    area: [number, number, number, number]
  }[]
}
export const MAX_WALK_STEPS = 5

/**
 * Runs in the page: mark the thing that shows these words, or say what there is
 * to choose from. A button that would send a form with a password in it is
 * never marked.
 */
export function findTarget({
  words,
  any,
  mark,
  field
}: {
  words: string
  any: boolean
  mark: string
  field?: boolean
}): {
  found: string | null
  refused: boolean
  choices: string[]
} {
  const clean = (value: string | null | undefined): string =>
    (value ?? '').replace(/\s+/g, ' ').trim()
  const shown = (el: Element): boolean => {
    const box = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    return (
      box.width > 4 && box.height > 4 && style.visibility !== 'hidden' && style.display !== 'none'
    )
  }
  const text = (el: Element): string =>
    clean(el.getAttribute('aria-label')) ||
    clean((el as HTMLElement).innerText) ||
    clean((el as HTMLInputElement).value)
  if (field) {
    // A field to type into, named by its label, by the words it shows while empty, or by its name.
    const fields = [
      ...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        'input:not([type]),input[type="text"],input[type="search"],input[type="email"],input[type="url"],input[type="tel"],input[type="number"],input[type="password"],textarea,[contenteditable="true"],[role="textbox"],[role="searchbox"],[role="combobox"]'
      )
    ].filter(shown)
    const nameOf = (el: Element): string =>
      [
        el.getAttribute('aria-label'),
        (el as HTMLInputElement).labels?.[0]?.innerText,
        el.getAttribute('placeholder'),
        el.getAttribute('name'),
        el.id
      ]
        .map(clean)
        .filter(Boolean)
        .join(' · ')
    const wanted = clean(words).toLowerCase()
    const names = fields.map((el) => ({ el, said: nameOf(el) }))
    const hit =
      names.find(({ said }) => said.toLowerCase().includes(wanted)) ??
      (fields.length === 1 ? names[0] : undefined)
    const list = [...new Set(names.map((n) => n.said.split(' · ')[0]).filter(Boolean))].slice(0, 24)
    if (!hit) return { found: null, refused: false, choices: list }
    // Never a password, a card or a one-time code, and never a field of a form that signs in.
    const secret = (el: Element): boolean =>
      (el as HTMLInputElement).type === 'password' ||
      /password|cc-|one-time-code/.test(el.getAttribute('autocomplete') ?? '')
    const inForm = hit.el.closest('form')
    if (secret(hit.el) || (inForm && [...inForm.querySelectorAll('input')].some(secret)))
      return { found: hit.said, refused: true, choices: list }
    document.querySelectorAll(`[${mark}]`).forEach((el) => el.removeAttribute(mark))
    hit.el.setAttribute(mark, '1')
    return { found: hit.said.split(' · ')[0] || 'the field', refused: false, choices: list }
  }
  const pool = [
    ...document.querySelectorAll(
      any
        ? 'h1,h2,h3,h4,section,[id],a,button'
        : 'a,button,summary,[role="button"],[role="tab"],[role="menuitem"],[role="link"],input[type="button"],label'
    )
  ].filter(shown)
  const want = clean(words).toLowerCase()
  const scored = pool
    .map((el) => ({ el, said: text(el) }))
    .filter(({ said }) => said && said.length < 160 && said.toLowerCase().includes(want))
    // The one that says just this, before one that says it among much else.
    .sort((a, b) => a.said.length - b.said.length)
  const choices = [...new Set(pool.map(text).filter((said) => said && said.length < 50))].slice(
    0,
    24
  )
  const best = scored[0]
  if (!best) return { found: null, refused: false, choices }
  const form = best.el.closest('form')
  if (!any && form && form.querySelector('input[type="password"]'))
    return { found: best.said, refused: true, choices }
  document.querySelectorAll(`[${mark}]`).forEach((el) => el.removeAttribute(mark))
  best.el.setAttribute(mark, '1')
  return { found: best.said, refused: false, choices }
}

const WALK_MARK = 'data-titan117-walk'

/**
 * The steps of a walk on a page that is already open: a picture before each
 * click, hover or thing typed, and one after the last. Shared by the walk of a
 * page anyone can open and the walk of an app the user signed in to.
 */
export async function walkOn(
  page: Page,
  steps: WalkStep[],
  deps: { net: TaskNet; signal?: AbortSignal },
  size: { width: number; height: number } = DESKTOP
): Promise<Pick<PageWalk, 'shots' | 'steps'>> {
  const MARK = WALK_MARK
  const shot = (): Promise<Buffer> => page.screenshot({ type: 'png', animations: 'disabled' })
  const shots: Buffer[] = []
  const done: PageWalk['steps'] = []
  for (const step of steps.slice(0, MAX_WALK_STEPS)) {
    if (deps.signal?.aborted) throw new MarketingError('The walk was stopped.')
    const words = step.words.trim().slice(0, 120)
    const target = await page.evaluate(findTarget, {
      words,
      any: step.does === 'scroll',
      mark: MARK,
      field: step.does === 'type'
    })
    if (target.refused)
      throw new MarketingError(
        `“${words.slice(0, 60)}” is ${step.does === 'type' ? 'a password, a card number or a sign-in field; a walk never types there' : 'in a form that asks for a password; a walk never clicks there'}.`
      )
    if (!target.found)
      throw new MarketingError(
        `Nothing to ${step.does} on the page says “${words.slice(0, 60)}” at this point of the walk. ${target.choices.length ? `What there is: ${target.choices.join(' · ')}.` : ''}`
      )
    const thing = page.locator(`[${MARK}]`).first()
    await thing.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => undefined)
    if (step.does === 'scroll') {
      await thing.evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await page.waitForTimeout(500)
      continue
    }
    await page.waitForTimeout(350)
    const box = await thing.boundingBox()
    if (!box) throw new MarketingError(`“${words.slice(0, 60)}” isn’t on screen to ${step.does}.`)
    shots.push(await shot())
    // A little room around it, so the cursor and the glow land on the thing itself.
    const w = Math.min(size.width, Math.max(box.width * 1.25, size.width * 0.06))
    const h = Math.min(size.height, Math.max(box.height * 1.5, size.height * 0.05))
    const left = Math.min(Math.max(0, box.x + box.width / 2 - w / 2), size.width - w)
    const top = Math.min(Math.max(0, box.y + box.height / 2 - h / 2), size.height - h)
    const pct = (value: number, of: number): number => Math.round((value / of) * 1000) / 10
    done.push({
      does: step.does,
      words,
      found: target.found,
      area: [pct(left, size.width), pct(top, size.height), pct(w, size.width), pct(h, size.height)]
    })
    if (step.does === 'hover') await thing.hover({ timeout: 5000 })
    else if (step.does === 'type') {
      const typed = (step.text ?? '').slice(0, 200)
      // What is typed goes to the site: it passes the task's network policy first, as a
      // request carrying it would (a private task's content never leaves).
      await deps.net.check(page.url(), typed, 'resource')
      await thing.click({ timeout: 5000 })
      await thing.pressSequentially(typed, { delay: 12, timeout: 15_000 })
    } else await thing.click({ timeout: 5000 })
    await page.waitForLoadState('load', { timeout: 8000 }).catch(() => undefined)
    await page.waitForTimeout(800)
  }
  if (!done.length)
    throw new MarketingError(
      'A walk needs at least one click, hover or thing typed. For a page with nothing to click, use page_capture.'
    )
  shots.push(await shot())
  return { shots, steps: done }
}

/**
 * Walk through a page the way a visitor would (decisions §115.7): click or
 * hover what is named, and keep a picture of the page before each and after
 * the last, with where each thing was. A video part then moves a cursor to it
 * and shows what the click did. It may type into an ordinary field (a search
 * box, a name), never into a password, a card or a sign-in form (decisions
 * §116). It is opened signed out, in a browser of its own; every request passes
 * the task's network policy, and nothing but a GET may load a page, so no form
 * is ever sent by a page load.
 */
export async function walkPage(
  url: string,
  steps: WalkStep[],
  deps: SiteReadDeps
): Promise<PageWalk> {
  await deps.net.check(url, null, 'navigate')
  const browser = await (deps.launch ?? launchLocalBrowser)()
  try {
    const context = await browser.newContext({ viewport: DESKTOP, deviceScaleFactor: 2 })
    await gate(context, deps.net)
    // On top of the policy: a page may be opened, never posted to.
    await context.route('**/*', async (route) => {
      const request = route.request()
      if (request.isNavigationRequest() && request.method() !== 'GET')
        return route.abort('blockedbyclient')
      return route.fallback()
    })
    const page = await context.newPage()
    const response = await page.goto(url, { waitUntil: 'load', timeout: 45_000 })
    if (response && response.status() >= 400)
      throw new MarketingError(
        `The page couldn’t be opened: the site answered ${response.status()}.`
      )
    await page.waitForTimeout(1200)
    const { shots, steps: done } = await walkOn(page, steps, deps)
    return { url, width: DESKTOP.width * 2, height: DESKTOP.height * 2, shots, steps: done }
  } finally {
    await browser.close().catch(() => undefined)
  }
}

/**
 * The logo's bytes. A context's own requests don't pass its routes, so the
 * address is checked against the network policy here, and redirects aren't
 * followed. Null when it isn't an image we keep.
 */
async function fetchLogo(
  context: BrowserContext,
  url: string,
  net: TaskNet
): Promise<SiteBrand['logo']> {
  try {
    if (url.startsWith('data:')) {
      const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(url)
      const ext = m ? LOGO_MEDIA[m[1].toLowerCase()] : undefined
      if (!m || !ext) return null
      const bytes = Buffer.from(m[2], 'base64')
      return bytes.length <= MAX_LOGO_BYTES ? { bytes, mediaType: m[1].toLowerCase(), ext } : null
    }
    await net.check(url, null, 'resource')
    const response = await context.request.get(url, { timeout: 20_000, maxRedirects: 0 })
    if (!response.ok()) return null
    const mediaType = (response.headers()['content-type'] ?? '').split(';')[0].trim().toLowerCase()
    const ext = LOGO_MEDIA[mediaType]
    const bytes = await response.body()
    if (!ext || bytes.length > MAX_LOGO_BYTES || bytes.length < 64) return null
    return { bytes, mediaType, ext }
  } catch {
    return null
  }
}
