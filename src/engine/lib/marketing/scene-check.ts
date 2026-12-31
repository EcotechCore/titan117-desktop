/**
 * The check a designed scene must pass (decisions §111.5). The scene's page
 * is drawn at several moments in the boxed browser and looked at two ways: by
 * what the page says its text is doing (cut off, on top of other text, too
 * small, shown too briefly) and by the pictures themselves (an empty frame,
 * nothing moving, text that can't be read against what is behind it, and the
 * same moment drawing differently the second time).
 *
 * The findings are plain sentences an agent can act on, each with what to
 * change. Nothing here calls a model.
 */
import type { Browser, Page } from 'playwright-core'

import { MarketingError, launchLocalBrowser } from './brand'
import {
  openStage,
  type PictureBox,
  type SceneLook,
  type StageScene,
  type TextBox
} from './scene-host'
import { FPS } from '../../../shared/video'

export interface SceneFinding {
  code:
    | 'script_error'
    | 'loads'
    | 'not_repeatable'
    | 'empty_frame'
    | 'nothing_moves'
    | 'text_cut_off'
    | 'text_off_frame'
    | 'text_overlap'
    | 'text_covered'
    | 'label_covers'
    | 'picture_too_small'
    | 'picture_cut_off'
    | 'picture_leaves_empty'
    | 'low_contrast'
    | 'small_text'
    | 'too_brief'
  /** An error must be fixed before the video is made; a warning is advice. */
  level: 'error' | 'warning'
  message: string
  /** What to change. */
  fix: string
  /** The moments it was seen at, in seconds into the scene. */
  at: number[]
}

export interface SceneCheck {
  ok: boolean
  findings: SceneFinding[]
  /** The moments drawn, in seconds. */
  moments: number[]
  /** The frames side by side, to look at; null when nothing could be drawn. */
  sheet: { jpeg: Buffer; width: number; height: number } | null
}

export interface Sample {
  t: number
  /** A moment in the middle of the scene, where things should have arrived. */
  held: boolean
  boxes: TextBox[]
  /** The pictures shown at that moment; left out by callers that only look at text. */
  pictures?: PictureBox[]
}

export interface Frame {
  width: number
  height: number
}

const VISIBLE = 0.3
/** Text under 28 px at 1080p is too small to read on a phone. */
const SMALL = 28 / 1080
/** A quarter of a text's width under something is enough to lose a word. */
const COVERED = 0.25
/** A label with this share of its box on a capture's writing hides words of the page. */
const LABEL_HIDES = 0.05
/** A capture whose writing takes up less of the frame than this leaves the frame empty. */
const CONTENT_SHARE = 0.1
/** A screen capture drawn under this share of its own size can't be read. */
const PICTURE_SCALE = 0.7
/** A sharp capture (twice the page's size) drawn over this share of its own size is too close. */
const CLOSE_SCALE = 1.7
/** Mostly flat colour: a screen capture, not a photo. */
const CAPTURE_FLAT = 0.7
/** Letters in an app or a web page are about this high, in the capture's own pixels. */
const CAPTURE_LETTERS = 14
const quote = (text: string): string => `“${text.length > 60 ? `${text.slice(0, 57)}…` : text}”`
const secs = (t: number): string => `${t.toFixed(1)} s`

function overlapArea(a: TextBox, b: TextBox): number {
  let area = 0
  for (const [ax, ay, aw, ah] of a.rects)
    for (const [bx, by, bw, bh] of b.rects) {
      const w = Math.min(ax + aw, bx + bw) - Math.max(ax, bx)
      const h = Math.min(ay + ah, by + bh) - Math.max(ay, by)
      if (w > 0 && h > 0) area += w * h
    }
  return area
}
const areaOf = (box: TextBox): number => box.rects.reduce((sum, r) => sum + r[2] * r[3], 0)

/** Gathers the same finding seen at several moments into one. */
function gather(
  found: Map<string, SceneFinding>,
  key: string,
  t: number,
  make: () => Omit<SceneFinding, 'at'>
): void {
  const existing = found.get(key)
  if (existing) {
    if (!existing.at.includes(t)) existing.at.push(t)
  } else found.set(key, { ...make(), at: [t] })
}

/** What the text's layout says is wrong, at the moments where things should have arrived. */
export function layoutFindings(samples: Sample[], frame: Frame): SceneFinding[] {
  const found = new Map<string, SceneFinding>()
  const short = Math.min(frame.width, frame.height)
  const edge = Math.max(2, short * 0.003)
  for (const sample of samples) {
    if (!sample.held) continue
    // Wholly outside the frame is something on its way in or out, not a mistake.
    const shown = sample.boxes.filter(
      ({ box: [x, y, w, h], opacity, decor }) =>
        opacity > VISIBLE && !decor && x + w > 0 && y + h > 0 && x < frame.width && y < frame.height
    )
    for (const box of shown) {
      const [x, y, w, h] = box.box
      const sides = [
        x < -edge && 'left',
        x + w > frame.width + edge && 'right',
        y < -edge && 'top',
        y + h > frame.height + edge && 'bottom'
      ].filter(Boolean)
      if (sides.length)
        gather(found, `off:${box.id}`, sample.t, () => ({
          code: 'text_off_frame',
          level: 'error',
          message: `${quote(box.text)} (${box.tag}) runs off the ${sides.join(' and ')} of the frame.`,
          fix: `Give it max-width: 84vw and overflow-wrap: anywhere, and a font-size a quarter smaller (it is ${Math.round(box.size)} px now); keep it away from that edge with a margin of 8vmin. If it is decoration that bleeds off on purpose, add the attribute data-decor to it.`
        }))
      if (box.clipped)
        gather(found, `cut:${box.id}`, sample.t, () => ({
          code: 'text_cut_off',
          level: 'error',
          message: `${quote(box.text)} (${box.tag}) is cut off by the box it sits in.`,
          fix: `Take overflow: hidden off the box around it, or give that box more height and width; else set its font-size a quarter smaller (it is ${Math.round(box.size)} px now) or use fewer words.`
        }))
      if ((box.covered ?? 0) >= COVERED)
        gather(found, `covered:${box.id}`, sample.t, () => ({
          code: 'text_covered',
          level: 'error',
          message: `${quote(box.text)} (${box.tag}) is ${(box.covered ?? 0) >= 0.9 ? 'hidden' : 'partly hidden'} behind ${box.under ? `${box.under}, which is drawn on top of it` : 'something drawn on top of it'}.`,
          fix: `Give the text position: relative and z-index: 2 so it is drawn on top${box.under ? ` of ${box.under}` : ''}, or move it to where that thing isn’t. If the thing on top is meant to cover it, add the attribute data-decor to that thing.`
        }))
      if ((box.hides ?? 0) >= LABEL_HIDES)
        gather(found, `hides:${box.id}`, sample.t, () => ({
          code: 'label_covers',
          level: 'error',
          message: `The label ${quote(box.text)} (${box.tag}) covers the page’s own words: it stands on what is written in the screen capture ${quote(box.over ?? 'under it')}.`,
          fix: `Move it beside the thing it names, to a side of it where the capture has nothing written (above, below, right or left), and ring that thing. A ready part from the group "app" places its label that way by itself: {"part":"punch-in","fill":{"picture": the capture's path,"area": from picture_areas,"label": ${JSON.stringify(box.text.slice(0, 30))}}}.`
        }))
      if (box.size > 0 && box.size < short * SMALL)
        gather(found, `small:${box.id}`, sample.t, () => ({
          code: 'small_text',
          level: 'warning',
          message: `${quote(box.text)} is ${Math.round(box.size)} px; under ${Math.round(short * SMALL)} px is hard to read on a phone.`,
          fix: `Set its font-size to ${(SMALL * 100).toFixed(1)}vmin or more, or take it out.`
        }))
    }
    for (let i = 0; i < shown.length; i++)
      for (let j = i + 1; j < shown.length; j++) {
        const a = shown[i]
        const b = shown[j]
        if (a.inside.includes(b.id) || b.inside.includes(a.id)) continue
        const smaller = Math.min(areaOf(a), areaOf(b))
        if (smaller <= 0 || overlapArea(a, b) / smaller < 0.2) continue
        gather(found, `over:${Math.min(a.id, b.id)}:${Math.max(a.id, b.id)}`, sample.t, () => ({
          code: 'text_overlap',
          level: 'error',
          message: `${quote(a.text)} and ${quote(b.text)} are on top of each other.`,
          fix: 'Put both in one column (their parent: display: flex; flex-direction: column; gap: 3vmin), or if one replaces the other, let the first reach opacity 0 before the second starts.'
        }))
      }
  }
  return [...found.values()]
}

/**
 * A screen capture shown so small that nothing in it can be read. Judged at its
 * biggest among the moments where things have arrived, so a capture that zooms
 * in is not blamed for where it started.
 */
export function pictureFindings(samples: Sample[], frame: Frame): SceneFinding[] {
  const best = new Map<number, { picture: PictureBox; at: number[] }>()
  for (const sample of samples) {
    if (!sample.held) continue
    for (const picture of sample.pictures ?? []) {
      const [x, y, w, h] = picture.box
      const inFrame = x + w > 0 && y + h > 0 && x < frame.width && y < frame.height
      if (picture.decor || picture.opacity <= VISIBLE || !inFrame) continue
      const entry = best.get(picture.id)
      if (!entry) best.set(picture.id, { picture, at: [sample.t] })
      else {
        entry.at.push(sample.t)
        if (picture.scale > entry.picture.scale) entry.picture = picture
      }
    }
  }
  const findings: SceneFinding[] = []
  // How many screen captures the scene shows: one alone is the scene's subject.
  const captures = [...best.values()].filter(
    ({ picture }) => Math.max(...picture.natural) >= 900 && picture.flat >= CAPTURE_FLAT
  ).length
  for (const { picture, at } of best.values()) {
    const [nw, nh] = picture.natural
    if (Math.max(nw, nh) < 900 || picture.flat < CAPTURE_FLAT) continue
    const [bx, , bw] = picture.box
    const [vx, vy, vw, vh] = picture.seen ?? picture.box
    // Seen in the videos of 30 Dec 2026 (decisions §117.1): a capture so close that the frame
    // cuts through its headline, and a phone's capture standing in a wide frame with empty sides.
    // Any screen capture: a part is now saved cut to its content, 900 to 2,000 points wide.
    if (picture.scale > CLOSE_SCALE && bx < 0 && bx + bw > frame.width && frame.width / bw < 0.5)
      findings.push({
        code: 'picture_cut_off',
        level: 'warning',
        message: `The screen capture ${quote(picture.name)} is drawn at ${Math.round(picture.scale * 100)}% of its size: the frame shows ${Math.round((frame.width / bw) * 100)}% of its width, so its larger words are cut off at the frame’s edge.`,
        fix: `Show at least three quarters of its width: draw it at ${Math.round(Math.min(CLOSE_SCALE, frame.width / (0.75 * nw)) * 100)}% of its size or less, with the words the line names whole inside the frame. A ready part from the group "app" does this by itself: {"part":"punch-in","fill":{"picture": its path,"area": from picture_areas,"label": two or three words}}.`,
        at
      })
    if (
      frame.width > frame.height * 1.2 &&
      nh > nw * 1.2 &&
      // Seen from the frame's top to its bottom: not a capture set in a drawn phone.
      vy <= frame.height * 0.02 &&
      vy + vh >= frame.height * 0.98 &&
      vx >= 0 &&
      vw <= frame.width * 0.6
    )
      findings.push({
        code: 'picture_leaves_empty',
        level: 'warning',
        message: `The screen capture ${quote(picture.name)} is a phone’s, tall and narrow: in this wide frame it fills ${Math.round((vw / frame.width) * 100)}% of the width and the rest is empty.`,
        fix: 'In a wide video show the desktop capture of the same page (page_capture with "size": "desktop"; brand_from_site saves both), or set this one in a phone beside a few words: {"part":"phone-frame","fill":{"picture": its path,"title":"<a heading beside the phone, up to 28 characters>"}}.',
        at
      })
    // A section with a heading and a line, shown as it is: small words in an empty frame, in
    // any shape (the presentation of 31 Dec 2026, "How it works" in a white frame).
    if (captures === 1 && picture.content && picture.content[2] > 0) {
      const [cl, ct, cw, ch] = picture.content
      const [px, py, pw, ph] = picture.box
      const left = Math.max(0, vx, px + cl * pw)
      const top = Math.max(0, vy, py + ct * ph)
      const right = Math.min(frame.width, vx + vw, px + (cl + cw) * pw)
      const bottom = Math.min(frame.height, vy + vh, py + (ct + ch) * ph)
      const share =
        (Math.max(0, right - left) * Math.max(0, bottom - top)) / (frame.width * frame.height)
      if (share < CONTENT_SHARE)
        findings.push({
          code: 'picture_leaves_empty',
          level: 'warning',
          message: `The screen capture ${quote(picture.name)} has little in it: what is written in it takes up ${Math.round(share * 100)}% of the frame and the rest is empty.`,
          fix: 'Say its words in our own type, large, with the capture small beside them: {"part":"words-and-shot","fill":{"picture": its path,"title":"<its heading, up to 34 characters>","text":"<its line, up to 80 characters>"}}. Or show a capture that has more in it.',
          at
        })
    }
    if (picture.scale >= PICTURE_SCALE) continue
    findings.push({
      code: 'picture_too_small',
      level: 'error',
      message: `The screen capture ${quote(picture.name)} (${nw} × ${nh}) is drawn at ${Math.round(picture.scale * 100)}% of its size, so what is written in it is about ${Math.round(CAPTURE_LETTERS * picture.scale)} px high and can’t be read.`,
      fix: `Show less of it, bigger: at ${Math.round(PICTURE_SCALE * 100)}% of its size or more. Crop to the part that matters (a box with overflow:hidden and the picture inside it at its full size, moved into place), or start whole and zoom in to that part and hold there. Mark a picture that is only a backdrop with data-decor.`,
      at
    })
  }
  return findings
}

/** How long each piece of text can be read, from moments `step` seconds apart. */
export function readingFindings(track: Sample[], step: number, frame: Frame): SceneFinding[] {
  const seen = new Map<number, { box: TextBox; shown: number; first: number }>()
  for (const sample of track)
    for (const box of sample.boxes) {
      const [x, y, w, h] = box.box
      const inFrame = x + w > 0 && y + h > 0 && x < frame.width && y < frame.height
      if (box.decor || box.opacity < 0.6 || !inFrame) continue
      const entry = seen.get(box.id)
      if (entry) entry.shown += step
      else seen.set(box.id, { box, shown: step, first: sample.t })
    }
  const findings: SceneFinding[] = []
  for (const { box, shown, first } of seen.values()) {
    if (box.words < 2) continue
    // Half a second to find it, then 0.3 s a word.
    const needs = 0.5 + 0.3 * box.words
    if (shown + step >= needs) continue
    findings.push({
      code: 'too_brief',
      level: 'warning',
      message: `${quote(box.text)} can be read for about ${secs(shown)}; ${box.words} words need about ${secs(needs)}.`,
      fix: `Take the animation-delay off it so it is there from ${secs(Math.max(0, first - (needs - shown)))}, or cut it to ${Math.max(1, Math.floor((shown - 0.5) / 0.3))} word(s), or give the scene ${secs(needs - shown)} more.`,
      at: [first]
    })
  }
  return findings
}

const channel = (v: number): number => {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
const luminance = ([r, g, b]: readonly number[]): number =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

/** The WCAG contrast of two colours: 1 (the same) to 21 (black on white). */
export function contrast(a: readonly number[], b: readonly number[]): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export interface Behind {
  /** Which sample. */
  sample: number
  id: number
  /** The colour around the text in the picture. */
  rgb: [number, number, number]
  /** The lightest and the darkest sixth of what is around it: a picture behind text is not one colour. */
  light?: [number, number, number]
  dark?: [number, number, number]
}

/** Text that can't be read against what is behind it (WCAG AA: 4.5, or 3 for large text). */
export function contrastFindings(
  samples: Sample[],
  behind: Behind[],
  frame: Frame,
  /** The scene has a picture in it: only then can words lie on a busy ground. */
  pictures = true
): SceneFinding[] {
  const found = new Map<string, SceneFinding>()
  const short = Math.min(frame.width, frame.height)
  for (const { sample, id, rgb, light, dark } of behind) {
    const moment = samples[sample]
    const box = moment?.boxes.find((b) => b.id === id)
    // Text that is still fading isn't judged, nor text with no plain colour (a gradient fill).
    if (!moment?.held || !box || box.decor || box.opacity < 0.9) continue
    if (!box.colour || box.colour[3] < 0.9) continue
    const ratio = contrast(box.colour, rgb)
    const large = box.size >= short * 0.044 || (box.bold && box.size >= short * 0.034)
    const needs = large ? 3 : 4.5
    if (ratio >= needs) {
      // Readable against most of what is behind it, but a picture is not one colour: the part of
      // the text that lies on the picture's lightest (or darkest) sixth must still stand out.
      // Only a title: a wide line of large type. A number in a badge or a word on a button has
      // its own ground, and what is around that is not behind the text.
      const title = pictures && large && box.box[2] > frame.width * 0.2
      const side = luminance(box.colour) > 0.4 ? light : dark
      const worst = side && title ? contrast(box.colour, side) : needs
      if (worst >= (large ? 1.7 : 2.4)) continue
      gather(found, `busy:${id}`, moment.t, () => ({
        code: 'low_contrast',
        level: 'error',
        message: `Part of ${quote(box.text)} lies on a part of the picture that is nearly its own colour (a contrast of ${worst.toFixed(1)} there).`,
        fix: 'Put the text on a plain panel (background: rgba(0,0,0,.72); padding: 1.2vmin 2.4vmin; border-radius: var(--radius)), or lay one even dark layer over the whole picture (a div with position: absolute; inset: 0; background: rgba(0,0,0,.55) and data-decor). For a last scene, use the ready part "cta-close" instead.'
      }))
      continue
    }
    const lightText = luminance(box.colour) > 0.4
    gather(found, `contrast:${id}`, moment.t, () => ({
      code: 'low_contrast',
      level: 'error',
      message: `${quote(box.text)} has a contrast of ${ratio.toFixed(1)} against what is behind it; it needs ${needs}.`,
      fix: `Set its colour to ${lightText ? 'var(--dark)' : '#fff'}, or put it on a plain panel (background: ${lightText ? 'rgba(0,0,0,.72)' : 'rgba(255,255,255,.9)'}; padding: 1.2vmin 2.4vmin).`
    }))
  }
  return [...found.values()]
}

/** The moments a scene is drawn at: near its start, three in the middle, near its end. */
export function checkMoments(seconds: number, fps = FPS): { t: number; held: boolean }[] {
  const snap = (t: number): number =>
    Math.min(Math.max(0, Math.round(t * fps) / fps), Math.max(0, seconds - 1 / fps))
  return [
    { t: snap(Math.min(0.1, seconds * 0.04)), held: false },
    { t: snap(seconds * 0.3), held: true },
    { t: snap(seconds * 0.5), held: true },
    { t: snap(seconds * 0.75), held: true },
    { t: snap(seconds - Math.min(0.1, seconds * 0.04)), held: false }
  ]
}

// ---------------------------------------------------------------- the pictures

interface LookJob {
  /** Base64 JPEGs. */
  shots: string[]
  labels: string[]
  /** Two shots of the same moment, taken with other moments drawn in between. */
  repeat: [number, number]
  /** Which shots go on the sheet. */
  sheet: number[]
  /** The longer side of each small frame. */
  tile: number
  rings: { shot: number; sample: number; boxes: { id: number; box: number[] }[] }[]
}

interface LookResult {
  /** A shot that is one flat colour. */
  flat: boolean[]
  /** How different each sheet frame is from the one before it, 0 to 255. */
  motion: number[]
  /** The share of the picture that differs between the two shots of the same moment. */
  repeatDiff: number
  behind: Behind[]
  sheet: { data: string; width: number; height: number } | null
}

/** Runs in a page of our own: looks at the pictures. Self-contained. */
async function lookInPage(job: LookJob): Promise<LookResult> {
  const decode = async (data: string): Promise<ImageBitmap> => {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return createImageBitmap(
      new Blob([bytes], { type: data.startsWith('iVBOR') ? 'image/png' : 'image/jpeg' })
    )
  }
  const pictures = await Promise.all(job.shots.map(decode))
  if (!pictures.length) return { flat: [], motion: [], repeatDiff: 0, behind: [], sheet: null }
  const W = pictures[0].width
  const H = pictures[0].height

  // Small copies, for comparing whole pictures.
  const sw = 160
  const sh = Math.max(1, Math.round((H / W) * sw))
  const small = pictures.map((picture) => {
    const c = new OffscreenCanvas(sw, sh)
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(picture, 0, 0, sw, sh)
    return ctx.getImageData(0, 0, sw, sh).data
  })
  const flat = small.map((data) => {
    let min = 255
    let max = 0
    for (let i = 0; i < data.length; i += 4) {
      const l = (data[i] * 2126 + data[i + 1] * 7152 + data[i + 2] * 722) / 10000
      if (l < min) min = l
      if (l > max) max = l
    }
    return max - min < 6
  })
  const meanDiff = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
    let sum = 0
    for (let i = 0; i < a.length; i += 4)
      sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
    return sum / ((a.length / 4) * 3)
  }
  const share = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
    let differs = 0
    for (let i = 0; i < a.length; i += 4)
      if (
        Math.abs(a[i] - b[i]) > 24 ||
        Math.abs(a[i + 1] - b[i + 1]) > 24 ||
        Math.abs(a[i + 2] - b[i + 2]) > 24
      )
        differs++
    return differs / (a.length / 4)
  }
  const motion = job.sheet.slice(1).map((shot, i) => meanDiff(small[job.sheet[i]], small[shot]))
  const repeatDiff = share(small[job.repeat[0]], small[job.repeat[1]])

  // What is around each piece of text: the middle colour of a thin band just outside it.
  const behind: Behind[] = []
  for (const ring of job.rings) {
    const full = new OffscreenCanvas(W, H)
    const ctx = full.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(pictures[ring.shot], 0, 0)
    for (const { id, box } of ring.boxes) {
      const pad = 6
      const x0 = Math.max(0, Math.floor(box[0] - pad))
      const y0 = Math.max(0, Math.floor(box[1] - pad))
      const x1 = Math.min(W, Math.ceil(box[0] + box[2] + pad))
      const y1 = Math.min(H, Math.ceil(box[1] + box[3] + pad))
      if (x1 - x0 < 4 || y1 - y0 < 4) continue
      const data = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data
      const w = x1 - x0
      const h = y1 - y0
      const r: number[] = []
      const g: number[] = []
      const b: number[] = []
      const stepX = Math.max(1, Math.floor(w / 80))
      const stepY = Math.max(1, Math.floor(h / 40))
      for (let y = 0; y < h; y += stepY)
        for (let x = 0; x < w; x += stepX) {
          const inner = x >= pad - 2 && x < w - pad + 2 && y >= pad - 2 && y < h - pad + 2
          if (inner) continue
          const i = (y * w + x) * 4
          r.push(data[i])
          g.push(data[i + 1])
          b.push(data[i + 2])
        }
      if (r.length < 8) continue
      const mid = (list: number[]): number => list.sort((p, q) => p - q)[list.length >> 1]
      // The real pixels a sixth of the way in from the lightest and from the darkest.
      const byLight = r
        .map((red, k) => [red, g[k], b[k]] as [number, number, number])
        .sort(
          (p, q) =>
            p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11 - (q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11)
        )
      const at = (share: number): [number, number, number] =>
        byLight[Math.floor((byLight.length - 1) * share)]
      const light = at(0.84)
      const dark = at(0.16)
      behind.push({ sample: ring.sample, id, rgb: [mid(r), mid(g), mid(b)], light, dark })
    }
  }

  // The sheet: the frames in a row, each with its moment.
  const scale = job.tile / Math.max(W, H)
  const tw = Math.round(W * scale)
  const th = Math.round(H * scale)
  const gap = 6
  const sheet = new OffscreenCanvas(job.sheet.length * tw + (job.sheet.length - 1) * gap, th)
  const sctx = sheet.getContext('2d')!
  sctx.fillStyle = '#ffffff'
  sctx.fillRect(0, 0, sheet.width, sheet.height)
  job.sheet.forEach((shot, i) => {
    const x = i * (tw + gap)
    sctx.drawImage(pictures[shot], x, 0, tw, th)
    const label = job.labels[shot] ?? ''
    sctx.font = '600 15px "Segoe UI", system-ui, sans-serif'
    const lw = sctx.measureText(label).width + 12
    sctx.fillStyle = 'rgba(0,0,0,0.72)'
    sctx.fillRect(x, 0, lw, 24)
    sctx.fillStyle = '#ffffff'
    sctx.textBaseline = 'middle'
    sctx.fillText(label, x + 6, 12)
  })
  const blob = await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.86 })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  for (const picture of pictures) picture.close()
  return {
    flat,
    motion,
    repeatDiff,
    behind,
    sheet: { data: btoa(binary), width: sheet.width, height: sheet.height }
  }
}

// ---------------------------------------------------------------- the check

export interface CheckDeps {
  signal?: AbortSignal
  /** Tests pass a fake; the default launches the laptop's Edge or Chrome. */
  launch?: () => Promise<Browser>
}

const ORDER: Record<SceneFinding['level'], number> = { error: 0, warning: 1 }

/** Draw a designed scene at several moments and say what is wrong with it. */
export async function checkScenePage(
  scene: StageScene,
  frame: Frame & { look: SceneLook },
  deps: CheckDeps = {}
): Promise<SceneCheck> {
  const browser = await (deps.launch ?? launchLocalBrowser)()
  const stop = (): void => void browser.close().catch(() => undefined)
  deps.signal?.addEventListener('abort', stop, { once: true })
  const moments = checkMoments(scene.seconds)
  const findings: SceneFinding[] = []
  let sheet: SceneCheck['sheet'] = null
  try {
    const stage = await openStage(
      browser,
      new Map([[0, scene]]),
      { width: frame.width, height: frame.height, fps: FPS, look: frame.look },
      { keep: true }
    )
    try {
      // The middle moment first, then the others out of order, then the middle again:
      // a scene that keeps anything from one frame to the next shows it here.
      const middle = moments[2]
      const first = await stage.shot(0, middle.t)
      const samples: Sample[] = []
      const shots: string[] = []
      for (const i of [0, 3, 1, 4, 2]) {
        const moment = moments[i]
        const boxes = await stage.text(0, moment.t)
        const pictures = moment.held ? await stage.pictures(0, moment.t) : []
        shots[i] = await stage.shot(0, moment.t)
        samples[i] = { ...moment, boxes, pictures }
      }
      // Every piece of text, a few times a second, for how long it can be read.
      const step = Math.max(0.2, scene.seconds / 40)
      const track: Sample[] = []
      for (let t = 0; t < scene.seconds - 1e-6; t += step)
        track.push({ t, held: true, boxes: await stage.text(0, t) })
      if (deps.signal?.aborted) throw new MarketingError('The check was stopped.')

      const tools: Page = await stage.tools()
      const job: LookJob = {
        shots: [...shots, first],
        labels: moments.map((m) => secs(m.t)),
        repeat: [2, shots.length],
        sheet: [0, 1, 2, 3, 4],
        tile: 384,
        rings: samples
          .map((sample, i) => ({
            shot: i,
            sample: i,
            boxes: sample.boxes
              .filter((b) => sample.held && b.opacity >= 0.9 && !b.decor && b.colour)
              .slice(0, 40)
              .map((b) => ({ id: b.id, box: b.box }))
          }))
          .filter((ring) => ring.boxes.length)
      }
      const looked = await tools.evaluate(lookInPage, job)
      if (looked.sheet)
        sheet = {
          jpeg: Buffer.from(looked.sheet.data, 'base64'),
          width: looked.sheet.width,
          height: looked.sheet.height
        }

      for (const what of stage.problems(0))
        findings.push(
          what.startsWith('It tried to load')
            ? {
                code: 'loads',
                level: 'error',
                message: `${what}, which was refused.`,
                fix: 'A designed scene can load nothing. Put pictures in "images" and use {{image:0}}; use the fonts on the laptop.',
                at: []
              }
            : {
                code: 'script_error',
                level: 'error',
                message: what,
                fix: 'Read the error: it names what failed. Use only scene.timeline(), scene.frame, scene.onFrame, scene.split, scene.camera and plain DOM calls; no library is loaded. A ready part from video_parts needs no script.',
                at: []
              }
        )
      if (looked.repeatDiff > 0.002)
        findings.push({
          code: 'not_repeatable',
          level: 'error',
          message: `The moment ${secs(middle.t)} drew differently the second time (${(looked.repeatDiff * 100).toFixed(1)}% of the picture changed).`,
          fix: 'Draw from t alone: no state kept between frames, no timers that change the page. Use CSS animations with delays, or set everything from t in scene.frame(t).',
          at: [middle.t]
        })
      const empty = moments.filter((m, i) => m.held && looked.flat[i]).map((m) => m.t)
      if (empty.length)
        findings.push({
          code: 'empty_frame',
          level: 'error',
          message: `The frame is one flat colour at ${empty.map(secs).join(', ')}.`,
          fix: 'Give the body a ground (background: var(--dark)) and make the main thing visible at those moments: opacity 1, inside the frame, with animation-fill-mode: both so it stays after it arrives.',
          at: empty
        })
      else if (looked.motion.every((d) => d < 0.4))
        findings.push({
          code: 'nothing_moves',
          level: 'warning',
          message: 'Nothing moves from the start of the scene to its end.',
          fix: 'Add one move to the main thing, for example: animation: in var(--move) var(--ease) both; with @keyframes in{from{opacity:0;transform:translateY(4vmin)}}.',
          at: []
        })
      findings.push(
        ...layoutFindings(samples, frame),
        ...pictureFindings(samples, frame),
        ...contrastFindings(samples, looked.behind, frame, /<img\b|url\(/i.test(scene.html)),
        ...readingFindings(track, step, frame)
      )
    } finally {
      await stage.close()
    }
  } catch (error) {
    if (deps.signal?.aborted) throw new MarketingError('The check was stopped.')
    // A scene that can't be opened or drawn at all is a finding too, not a crash.
    if (!(error instanceof MarketingError)) throw error
    findings.unshift({
      code: 'script_error',
      level: 'error',
      message: error.message,
      fix: 'The page didn’t load or draw: check that every tag is closed and the script has no error, or use a ready part from video_parts instead.',
      at: []
    })
  } finally {
    deps.signal?.removeEventListener('abort', stop)
    await browser.close().catch(() => undefined)
  }
  findings.sort((a, b) => ORDER[a.level] - ORDER[b.level])
  const kept = findings.slice(0, 16)
  return {
    ok: !kept.some((f) => f.level === 'error'),
    findings: kept,
    moments: moments.map((m) => m.t),
    sheet
  }
}

/** The check as an agent reads it. */
export function describeCheck(check: SceneCheck, name = 'The scene'): string {
  const errors = check.findings.filter((f) => f.level === 'error').length
  const warnings = check.findings.length - errors
  const head = !check.findings.length
    ? `${name} passed the check: nothing was found at ${check.moments.map(secs).join(', ')}.`
    : errors
      ? `${name} did not pass: ${errors} thing(s) to fix${warnings ? `, ${warnings} advice` : ''}.`
      : `${name} passed the check, with ${warnings} advice.`
  const lines = check.findings.map(
    (f) =>
      `- [${f.level === 'error' ? 'fix' : 'advice'}] ${f.code}${f.at.length ? ` at ${f.at.map(secs).join(', ')}` : ''}: ${f.message} ${f.fix}`
  )
  return [head, ...lines].join('\n')
}
