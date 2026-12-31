/**
 * The promo video as plain data, and the code that draws it (features 5.1,
 * 15.9, 15.15; decisions §62, §63). Shared by the engine, which draws every
 * frame in the laptop's own browser and encodes it, and by the window's
 * timeline editor, which draws the same frames in its preview. Nothing here
 * touches files or the network.
 */
export const VIDEO_FORMATS = {
  landscape: { width: 1920, height: 1080, label: '16:9, for YouTube, LinkedIn, X and Facebook' },
  portrait: { width: 1080, height: 1920, label: '9:16, for TikTok, Reels and Stories' },
  square: { width: 1080, height: 1080, label: '1:1, for feeds' }
} as const
export type VideoFormat = keyof typeof VIDEO_FORMATS

import { beatTimes, cutOnBeat, type Beat } from './music'

export const FPS = 30
/** A video can also be drawn at 60 frames a second, and at twice the size (decisions §117.3). */
export const FPS_CHOICES = [30, 60] as const
export const VIDEO_SIZES = {
  hd: { label: 'HD (1080p)', times: 1 },
  '4k': { label: '4K (2160p)', times: 2 }
} as const
export type VideoSize = keyof typeof VIDEO_SIZES
/** The frames a second of a look: 60 only when it says so. */
export const fpsOf = (look: { fps?: unknown } | null | undefined): 30 | 60 =>
  Number(look?.fps) === 60 ? 60 : 30
/** The size of a look: 4K only when it says so. */
export const sizeOf = (look: { size?: unknown } | null | undefined): VideoSize =>
  String(look?.size ?? '').toLowerCase() === '4k' ? '4k' : 'hd'
/** A GIF of a video: small, short and silent. */
export const GIF_LIMITS = { fps: 15, width: 720, seconds: 30 }
export const AUDIO_RATE = 48_000
export const MAX_SCENES = 24
export const MAX_SECONDS = 180
export const MIN_SCENE = 2
export const MAX_SCENE = 30
/** Silence before a scene's voice starts and after it ends. */
export const VOICE_LEAD = 0.35
export const VOICE_TAIL = 0.5
/** The least a scene stays after its last word: used on the beat, and to fit a length asked for. */
export const VOICE_TIGHT = 0.15

/**
 * A scene, and how it gives way to the next when that is its own ("leave", decisions §117.1):
 * a plan our code writes varies it, so a video is not the same change of scene every time.
 * Without it the video's own transition is used.
 */
export type Scene = SceneBody & {
  leave?: TransitionStyle
  /**
   * What the user chose for this scene by hand in the editor, kept as what stood there
   * before, so "chosen for you" brings it back: its exit ("video" when it had none of its
   * own) and its entrance. An exit named here is the user's: the video's transition leaves it.
   */
  set?: { leave?: TransitionStyle | 'video'; enter?: Entrance }
}

/**
 * How a part arrives (decisions §117.1): one entrance for the whole part, drawn by the
 * shared runtime with our own timeline, so every part has every entrance and two scenes
 * in a row need not arrive the same way. "cut" is no entrance: the part is simply there.
 */
export const ENTRANCES = ['rise', 'drop', 'left', 'right', 'scale', 'push', 'cut'] as const
export type Entrance = (typeof ENTRANCES)[number]
export const entranceOf = (value: unknown): Entrance | null =>
  ENTRANCES.includes(value as Entrance) ? (value as Entrance) : null
export const ENTRANCE_NAMES: Record<Entrance, string> = {
  rise: 'Rises',
  drop: 'Drops in',
  left: 'From the left',
  right: 'From the right',
  scale: 'Grows',
  push: 'Settles back',
  cut: 'Is simply there'
}

/** Where each entrance starts from, as our timeline reads it; the part ends where it stands. */
const ENTER_FROM: Record<Exclude<Entrance, 'cut'>, string> = {
  rise: '{ y: innerHeight * .06, opacity: 0 }',
  drop: '{ y: -innerHeight * .06, opacity: 0 }',
  left: '{ x: -innerWidth * .07, opacity: 0 }',
  right: '{ x: innerWidth * .07, opacity: 0 }',
  scale: '{ scale: .9, opacity: 0 }',
  push: '{ scale: 1.1, opacity: 0 }'
}
const ENTER_OPEN =
  /<div class="tn-enter" data-enter="(\w+)" style="position:absolute;inset:0;transform-origin:50% 50%">/
const ENTER_SCRIPT =
  "<script>(() => {const d = Math.min(.5, scene.seconds * .2);scene.timeline().from('.tn-enter'"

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
  return `${head}<div class="tn-enter" data-enter="${enter}" style="position:absolute;inset:0;transform-origin:50% 50%">${body}</div>${script}${ENTER_SCRIPT}, Object.assign(${ENTER_FROM[enter]}, { duration: d, ease: 'expo.out' }), 0)})()</script>`
}

/** The entrance a page was given by withEntrance: "cut" for a page with none, null for no page of ours. */
export function entranceIn(html: string): Entrance | null {
  if (html.indexOf('</style>') < 0 || html.lastIndexOf('<script>') < html.indexOf('</style>'))
    return null
  return entranceOf(ENTER_OPEN.exec(html)?.[1]) ?? 'cut'
}

/** A page without the entrance withEntrance gave it; any other page as it is. */
export function withoutEntrance(html: string): string {
  const open = ENTER_OPEN.exec(html)
  const tail = html.lastIndexOf(ENTER_SCRIPT)
  if (!open || tail < 0) return html
  const inner = html.slice(open.index + open[0].length, tail)
  const script = inner.lastIndexOf('<script>')
  if (script < 6 || inner.slice(script - 6, script) !== '</div>') return html
  return html.slice(0, open.index) + inner.slice(0, script - 6) + inner.slice(script)
}

/** The same page arriving another way (the editor's choice for one scene). */
export const changeEntrance = (html: string, enter: Entrance): string =>
  withEntrance(withoutEntrance(html), enter)

/** A scene without an empty note of what the user chose. */
const tidySet = (scene: Scene): Scene => {
  if (!scene.set || Object.keys(scene.set).length) return scene
  const { set: _none, ...plain } = scene
  void _none
  return plain as Scene
}

/** The entrance the user chose for a scene in the editor, or "" while it is the one chosen for them. */
export const chosenEnter = (scene: Scene): Entrance | '' =>
  scene.kind === 'page' && scene.set?.enter !== undefined ? (entranceIn(scene.html) ?? '') : ''

/** The exit the user chose for a scene in the editor, or "" while it is the one chosen for them. */
export const chosenLeave = (scene: Scene): TransitionStyle | '' =>
  scene.set?.leave !== undefined ? (scene.leave ?? '') : ''

/**
 * A scene arriving the way the user chose in the editor; "" gives back the entrance it had.
 * Only a page of ours (a ready part) has an entrance to change: any other scene comes back as it is.
 */
export function setSceneEnter(scene: Scene, enter: Entrance | ''): Scene {
  if (scene.kind !== 'page') return scene
  const now = entranceIn(scene.html)
  if (!now) return scene
  const had = scene.set?.enter
  if (enter === '' && had === undefined) return scene
  const next = enter === '' ? had! : enter
  const set = { ...scene.set }
  if (enter === '') delete set.enter
  else set.enter = had ?? now
  return tidySet({
    ...scene,
    html: changeEntrance(scene.html, next),
    ...(scene.upright
      ? { upright: { ...scene.upright, html: changeEntrance(scene.upright.html, next) } }
      : {}),
    set
  })
}

/** A scene leaving the way the user chose in the editor; "" gives back what it had (its own, or the video's). */
export function setSceneLeave(scene: Scene, leave: TransitionStyle | ''): Scene {
  const had = scene.set?.leave
  if (leave === '' && had === undefined) return scene
  const set = { ...scene.set }
  const next = { ...scene }
  if (leave === '') {
    delete set.leave
    if (had === 'video') delete next.leave
    else next.leave = had
  } else {
    set.leave = had ?? scene.leave ?? 'video'
    next.leave = leave
  }
  return tidySet({ ...next, set })
}

/**
 * The scenes once the user chooses the video's transition: it holds for every scene whose
 * exit our plan chose, and leaves alone an exit the user set on a scene by hand.
 */
export const scenesForTransition = (scenes: Scene[]): Scene[] =>
  scenes.map((scene) => {
    if (scene.set?.leave !== undefined || scene.leave === undefined) return scene
    const { leave: _plan, ...plain } = scene
    void _plan
    return plain as Scene
  })

/** Whether a shape shows the phone twin of a desktop capture: an upright frame and a square one. */
export const takesTwin = (format: string): boolean => format === 'portrait' || format === 'square'

type SceneBody =
  | { kind: 'title'; heading: string; text: string; seconds: number; say: string }
  | { kind: 'points'; heading: string; points: string[]; seconds: number; say: string }
  | {
      kind: 'image'
      /** A picture inside the allowed folders (PNG, JPEG or WebP). */
      image: string
      heading: string
      text: string
      frame: 'browser' | 'phone' | 'none'
      /** The picture fills the whole frame, with the heading over it (decisions §111.10). */
      fill?: boolean
      /** Where the camera goes, in order: the picture moves to the part being talked about. */
      focus?: FocusStop[]
      /** What an upright video shows in its place: the capture's phone twin (decisions §117.1). */
      upright?: { image: string; focus?: FocusStop[] }
      seconds: number
      say: string
    }
  | { kind: 'quote'; text: string; by: string; seconds: number; say: string }
  | { kind: 'outro'; heading: string; text: string; url: string; seconds: number; say: string }
  | {
      /**
       * A video clip (15.15): one made with video_create, or the user's own
       * footage, inside the allowed folders. It fills the frame. One file can
       * give several scenes: each starts at its own `from` (decisions §117.4).
       */
      kind: 'clip'
      video: string
      /** Where in the clip to start, in seconds. */
      from: number
      /** Its own sound: kept, quiet under the voice, or off (not given). */
      sound?: ClipSound
      heading: string
      text: string
      seconds: number
      say: string
    }
  | {
      /**
       * A designed scene (decisions §111): a page written for this scene's own
       * content, drawn by the engine in a boxed browser page with a fixed
       * clock. The same moment always draws the same picture.
       */
      kind: 'page'
      /** The page's HTML, CSS and script. It can load nothing. */
      html: string
      /** Pictures inside the allowed folders, given to the page as data. */
      images: string[]
      /** Its name on the timeline; not drawn. */
      heading: string
      seconds: number
      say: string
      /** The ready part it was made from and how many areas it visits: where its clicks fall. */
      cue?: { part: string; n: number }
      /**
       * A clip that plays under this scene (decisions §117.4): the scene is drawn
       * with no ground of its own, as the finishing layer over the footage.
       */
      under?: { video: string; from: number; sound?: ClipSound }
      /** The page an upright video draws in its place: the same part on the capture's phone twin. */
      upright?: { html: string; images: string[] }
      /**
       * What the user changed by hand (decisions §111.7): kept beside the page,
       * not in it, and applied again after every rewrite while the text it
       * names is still there.
       */
      edits?: SceneEdit[]
    }

/** The phone-size twin of a desktop capture, by its name; null for any other picture. */
export function twinOf(path: string): string | null {
  const clean = path.replace(/\\/g, '/')
  return /-desktop\.(png|jpe?g|webp)$/i.test(clean)
    ? clean.replace(/-desktop\.(png|jpe?g|webp)$/i, '-phone.$1')
    : null
}

/**
 * A scene as one shape draws it: the one place the build, the editor's preview and the
 * editor's own render go through (decisions §117.1). An upright video shows what the scene
 * keeps as "upright" (the phone twin of its desktop capture) while the scene still shows
 * that capture; a picture changed since keeps what it names.
 */
export function sceneIn(scene: Scene, format: string): Scene {
  const same = (a: string | null, b: string): boolean => !!a && a === b.replace(/\\/g, '/')
  if (scene.kind === 'image' && scene.upright) {
    const { upright, focus, ...plain } = scene
    return takesTwin(format) && same(twinOf(scene.image), upright.image)
      ? {
          ...plain,
          image: upright.image,
          ...(upright.focus?.length ? { focus: upright.focus } : {})
        }
      : { ...plain, ...(focus ? { focus } : {}) }
  }
  if (scene.kind === 'page' && scene.upright) {
    const { upright, ...plain } = scene
    const twins = scene.images.map((path) => twinOf(path))
    return takesTwin(format) &&
      upright.images.some((path) => twins.some((twin) => same(twin, path)))
      ? { ...plain, html: upright.html, images: upright.images }
      : plain
  }
  return scene
}

/** Every scene of a video as one shape draws it. */
export const scenesIn = (scenes: Scene[], format: string): Scene[] =>
  scenes.map((scene) => sceneIn(scene, format))

/** The picture an upright video shows for a scene in place of the one it names, or null. */
export function uprightPicture(scene: Scene): string | null {
  const drawn = sceneIn(scene, 'portrait')
  if (drawn === scene || (scene.kind !== 'image' && scene.kind !== 'page') || !scene.upright)
    return null
  if (drawn.kind === 'image')
    return scene.kind === 'image' && drawn.image !== scene.image ? drawn.image : null
  if (drawn.kind === 'page' && scene.kind === 'page')
    return drawn.images.find((path) => !scene.images.includes(path)) ?? null
  return null
}

/** What happens to a clip's own sound: kept as it is, quiet under the voice, or left out. */
export type ClipSound = 'keep' | 'quiet' | 'off'
export const CLIP_SOUNDS: ClipSound[] = ['keep', 'quiet', 'off']
export const clipSoundOf = (value: unknown): ClipSound =>
  CLIP_SOUNDS.includes(value as ClipSound) ? (value as ClipSound) : 'off'
/** How loud a clip's sound is in the mix: as recorded, or well under a voice. */
export const CLIP_LEVEL: Record<ClipSound, number> = { keep: 1, quiet: 0.22, off: 0 }

/** The footage a scene plays: a clip scene's own, or the clip under a designed scene. */
export function footageOf(scene: Scene): { video: string; from: number; sound: ClipSound } | null {
  if (scene.kind === 'clip')
    return { video: scene.video, from: scene.from, sound: clipSoundOf(scene.sound) }
  if (scene.kind === 'page' && scene.under)
    return {
      video: scene.under.video,
      from: scene.under.from,
      sound: clipSoundOf(scene.under.sound)
    }
  return null
}

/**
 * Whether the footage of one scene carries on into the next: the same clip, from
 * where the first left it. Such a cut is no cut in the picture, so nothing dips,
 * moves or sounds there (a name appears over a clip that keeps playing).
 */
export function footageCarriesOn(
  a: Pick<TimedScene, 'scene' | 'seconds'> | undefined,
  b: Pick<TimedScene, 'scene'> | undefined
): boolean {
  const from = a && footageOf(a.scene)
  const to = b && footageOf(b.scene)
  return (
    !!from && !!to && from.video === to.video && Math.abs(from.from + a.seconds - to.from) < 0.12
  )
}

/** A hand edit of one piece of text in a designed scene. */
export interface SceneEdit {
  /** The element: its tag, the text it had, and which one when several match (from 0). */
  tag: string
  was: string
  nth: number
  /** Retyped; absent keeps its words. */
  text?: string
  /** Moved, in hundredths of the frame's width and height. */
  dx?: number
  dy?: number
  /** Resized: 1 keeps its size. */
  scale?: number
}
export const MAX_SCENE_EDITS = 30

/** Hand edits as given, kept to what an edit may be. */
export function cleanEdits(input: unknown): SceneEdit[] {
  if (!Array.isArray(input)) return []
  const text = (v: unknown, max: number): string =>
    typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''
  const num = (v: unknown, min: number, max: number): number | undefined =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.round(Math.min(max, Math.max(min, v)) * 100) / 100
      : undefined
  const out: SceneEdit[] = []
  for (const item of input.slice(0, MAX_SCENE_EDITS)) {
    const e = (item ?? {}) as Record<string, unknown>
    const tag = text(e.tag, 40).toLowerCase()
    const was = text(e.was, 300)
    if (!/^[a-z][a-z0-9-]*$/.test(tag) || !was) continue
    const edit: SceneEdit = { tag, was, nth: num(e.nth, 0, 50) ?? 0 }
    if (typeof e.text === 'string' && text(e.text, 300)) edit.text = text(e.text, 300)
    const dx = num(e.dx, -100, 100)
    const dy = num(e.dy, -100, 100)
    const scale = num(e.scale, 0.25, 4)
    if (dx) edit.dx = dx
    if (dy) edit.dy = dy
    if (scale !== undefined && scale !== 1) edit.scale = scale
    if (edit.text === undefined && !edit.dx && !edit.dy && edit.scale === undefined) continue
    out.push(edit)
  }
  return out
}

/** One piece of text a scene shows at a moment, as the page lays it out. */
export interface TextBox {
  /** The same element keeps its number for as long as the page is open. */
  id: number
  text: string
  words: number
  /** Each line of it: x, y, width, height in the frame's pixels. */
  rects: [number, number, number, number][]
  /** Around all its lines. */
  box: [number, number, number, number]
  /** Its letters' size as drawn, in pixels. */
  size: number
  bold: boolean
  /** Its colour (red, green, blue 0-255, alpha 0-1), or null when it has none to compare. */
  colour: [number, number, number, number] | null
  /** 0 to 1, with everything it sits in. */
  opacity: number
  /** Something it sits in cuts part of it off. */
  clipped: boolean
  /** The share of it (0 to 1) that a picture or a filled box on top of it hides. */
  covered?: number
  /** A short name for what hides it, like `img.shot`. */
  under?: string
  /**
   * For a label with a ground of its own drawn over a screen capture: the share of its box
   * (0 to 1) under which the capture has something written. Left out when it stands on none.
   */
  hides?: number
  /** The capture it stands on, by its `alt` or a short name. */
  over?: string
  /** The numbers of the text boxes it sits inside. */
  inside: number[]
  /** Marked `data-decor`: decoration, not checked. */
  decor: boolean
  /** Which one it is among the texts with the same tag and words (from 0), as written. */
  nth: number
  /** The text it had before a hand edit retyped it; empty when it wasn't. */
  was: string
  /** A short name for it, like `h1.title`. */
  tag: string
}

/** A picture a designed scene shows, as its page measures it. */
export interface PictureBox {
  /** The same element keeps its number for as long as the page is open. */
  id: number
  /** Its `alt`, or a short name like `img.shot`. */
  name: string
  /** Where it is drawn: x, y, width, height in the frame's pixels. */
  box: [number, number, number, number]
  /** The part of that box that is not hidden by a box around it; the whole box when left out. */
  seen?: [number, number, number, number]
  /** The picture's own size in pixels. */
  natural: [number, number]
  /** Drawn size over own size: 0.5 is half as big as it was taken. */
  scale: number
  /** The share of it (0 to 1) that is flat colour, as a screen capture is; -1 when it can't be read. */
  flat: number
  /**
   * The box around everything written or drawn in it, as shares of its width and height
   * (left, top, width, height); left out when it can't be read. A section with a heading and
   * a line has a small one.
   */
  content?: [number, number, number, number]
  /** 0 to 1, with everything it sits in. */
  opacity: number
  /** Marked `data-decor`: a backdrop, not checked. */
  decor: boolean
}

/** A scene the user pointed at in the editor, and what an agent hands back (decisions §111.6). */
export interface VideoFix {
  id: string
  /** The saved video's id. */
  video: string
  title: string
  /** Which scene, from 0, when it was asked. */
  scene: number
  /** The scene as it was when the user pointed at it. */
  before: Scene
  /** The moment pointed at, in seconds into the scene, and a stretch when one was marked. */
  at: number
  range: [number, number] | null
  /** The part of the frame pointed at: left, top, width, height, each 0 to 1. */
  box: [number, number, number, number] | null
  /** A stretch of the scene's HTML the user selected in Code (decisions §118). */
  code?: { start: number; end: number; text: string } | null
  /** The element the user picked on the picture, by its tag and words. */
  element?: { tag: string; words: string } | null
  /** What the user said is wrong. */
  words: string
  formats: VideoFormat[]
  look: VideoLook
  status: 'working' | 'proposed' | 'kept' | 'dropped'
  /** The scene the agent hands back. */
  proposal: Scene | null
  /** The agent's line on what it changed. */
  note: string
  /** The chat it is being worked on in. */
  task: string
  createdAt: number
}

/** How many pictures one designed scene may hold. HTML itself has no size cap (decisions §118). */
export const MAX_PAGE_IMAGES = 6

/**
 * What is wrong with a designed scene's HTML before it is ever opened, or
 * null. A scene can load nothing, so an address in it is a mistake the agent
 * should hear about at once (the page's own policy refuses it anyway).
 * The editor's Code view uses the same check (decisions §118).
 */
export function pageHtmlProblem(html: string): string | null {
  if (!html.trim()) return 'a designed scene needs its "html".'
  const loads =
    /\b(?:src|href|action|poster|data)\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]+/i.exec(html) ??
    /url\(\s*["']?\s*(?:https?:)?\/\/[^\s"')]+/i.exec(html) ??
    /@import\b[^;]{0,80}/i.exec(html)
  if (loads)
    return `it loads from the network (${loads[0].slice(0, 80)}). A designed scene can load nothing: no fonts, scripts, styles or pictures from an address. Put pictures in "images" and use {{image:0}}.`
  if (/<\s*(?:iframe|frame|object|embed|portal)\b/i.test(html))
    return 'it has a frame or an embedded object; a designed scene is one page.'
  return null
}

/**
 * The four looks (decisions §111.9), drawn by us: a brand keeps one. A look is
 * how deep the colours go, how heavy the headings are, and how things move.
 */
export type LookStyle = 'clear' | 'bold' | 'calm' | 'lively'

export interface LookRules {
  label: string
  /** One line for the user. */
  about: string
  /** How far the dark and the light backgrounds go from the brand's colour (0 to 1). */
  dark: number
  light: number
  /** The weight of headings. */
  heading: number
  /** How a thing arrives: seconds and the curve; how it leaves; the gap between things arriving. */
  move: number
  out: number
  stagger: number
  ease: string
  /** Corners, in vmin. */
  radius: number
  /** For the agent that writes designed scenes, in a sentence or two. */
  rules: string
}

export const VIDEO_STYLES: Record<LookStyle, LookRules> = {
  clear: {
    label: 'Clear',
    about: 'Plenty of room, steady moves. Fits most products.',
    dark: 0.9,
    light: 0.96,
    heading: 700,
    move: 0.45,
    out: 0.3,
    stagger: 0.09,
    ease: 'cubic-bezier(.2,.7,.2,1)',
    radius: 1.6,
    rules:
      'Clear: one thing in the middle with room around it, sentence case, things rise a little as they fade in. Nothing bounces.'
  },
  bold: {
    label: 'Bold',
    about: 'Big heavy type, quick cuts. For launches and offers.',
    dark: 0.82,
    light: 0.94,
    heading: 900,
    move: 0.3,
    out: 0.2,
    stagger: 0.06,
    ease: 'cubic-bezier(.16,1,.3,1)',
    radius: 0.4,
    rules:
      'Bold: very large heavy headings of a few words that fill the width, blocks of the brand colour, things snap in from the side. Square corners.'
  },
  calm: {
    label: 'Calm',
    about: 'Light type, slow fades. For services and trust.',
    dark: 0.94,
    light: 0.98,
    heading: 500,
    move: 0.6,
    out: 0.4,
    stagger: 0.12,
    ease: 'cubic-bezier(.4,0,.2,1)',
    radius: 0,
    rules:
      'Calm: lighter headings, thin lines, wide margins, things fade in place without moving far. One accent colour, used once a scene.'
  },
  lively: {
    label: 'Lively',
    about: 'Round shapes, a little bounce. For apps and consumer brands.',
    dark: 0.86,
    light: 0.95,
    heading: 800,
    move: 0.4,
    out: 0.25,
    stagger: 0.07,
    ease: 'cubic-bezier(.34,1.56,.64,1)',
    radius: 3,
    rules:
      'Lively: round cards and pills, things pop in with a small overshoot, the accent colour on shapes behind the text. Still one main move a scene.'
  }
}

export const LOOK_STYLES = Object.keys(VIDEO_STYLES) as LookStyle[]

/**
 * Pairs of type for a video (decisions §115, §118): one family for headings, one
 * for the rest. The first name of each pair is an OFL face shipped with the app;
 * the names after it are fonts Windows and macOS already have, if that face is
 * missing. Written without quotes: a family name of plain words needs none.
 */
export const TYPE_PAIRS = {
  plain: {
    label: 'Plain',
    about: 'One clean sans for everything. Fits most products.',
    heading: '',
    body: 'Inter',
    scale: 1
  },
  editorial: {
    label: 'Editorial',
    about: 'Serif headings over a clean sans: a magazine, a studio, a considered brand.',
    heading: 'Source Serif 4, Georgia, Times New Roman, serif',
    body: 'Inter',
    scale: 0.94
  },
  classic: {
    label: 'Classic',
    about: 'A bookish serif for headings and text: law, finance, craft, trust.',
    heading: 'Source Serif 4, Palatino Linotype, Palatino, Book Antiqua, Georgia, serif',
    body: 'Source Serif 4, Georgia, Times New Roman, serif',
    scale: 0.96
  },
  condensed: {
    label: 'Condensed',
    about: 'Tall narrow headings that fit more words large: launches, sport, offers.',
    heading:
      'Barlow Condensed, Bahnschrift Condensed, Bahnschrift, Arial Narrow, Avenir Next Condensed, Impact, sans-serif',
    body: 'Inter',
    scale: 1
  },
  technical: {
    label: 'Technical',
    about: 'Headings in a coding face over a clean sans: developer tools, data, hardware.',
    heading: 'IBM Plex Mono, Cascadia Code, Consolas, SF Mono, Menlo, monospace',
    body: 'Inter',
    scale: 0.8
  }
} as const
export type TypePair = keyof typeof TYPE_PAIRS
export const TYPE_PAIR_IDS = Object.keys(TYPE_PAIRS) as TypePair[]
export const typePairOf = (value: unknown): TypePair =>
  TYPE_PAIR_IDS.includes(value as TypePair) ? (value as TypePair) : 'plain'

/**
 * The colour of a video's words on its dark ground (decisions §115). Every one
 * is light, so nothing a part or a scene shows loses its contrast.
 */
export const TEXT_COLOURS = {
  white: { label: 'White', about: 'White headings and text: the plainest and strongest.' },
  brand: { label: 'Brand', about: 'Headings in a light tint of the brand colour, text in white.' },
  warm: { label: 'Warm', about: 'Cream headings and text: softer, for food, craft and people.' },
  cool: { label: 'Cool', about: 'Ice-grey headings and text: quieter, for tools and data.' }
} as const
export type TextColour = keyof typeof TEXT_COLOURS
export const TEXT_COLOUR_IDS = Object.keys(TEXT_COLOURS) as TextColour[]
export const textColourOf = (value: unknown): TextColour =>
  TEXT_COLOUR_IDS.includes(value as TextColour) ? (value as TextColour) : 'white'

/** The colours of headings and of the rest, for a text colour and a brand colour. */
export function inkOf(colour: unknown, primary: string): { heading: string; text: string } {
  switch (textColourOf(colour)) {
    case 'brand':
      return { heading: mix(primary, '#ffffff', 0.62), text: '#ffffff' }
    case 'warm':
      return { heading: '#fff1d6', text: '#fff7e8' }
    case 'cool':
      return { heading: '#dfe9f7', text: '#eef3fa' }
    default:
      return { heading: '#ffffff', text: '#ffffff' }
  }
}

/** A look by its name; anything else is the first one. */
export function styleOf(value: unknown): LookStyle {
  return LOOK_STYLES.includes(value as LookStyle) ? (value as LookStyle) : 'clear'
}

/** The look's rules as CSS variables for a designed scene. */
export function styleVars(
  style: LookStyle | undefined,
  look?: Pick<VideoLook, 'type' | 'ink' | 'primary' | 'font'>
): Record<string, string> {
  const s = VIDEO_STYLES[styleOf(style)]
  const pair = TYPE_PAIRS[typePairOf(look?.type)]
  const ink = inkOf(look?.ink, look?.primary ?? '#ffffff')
  const own = (look?.font ?? '').replace(/[^A-Za-z0-9 _-]/g, '')
  const system = 'Inter, Segoe UI, system-ui, -apple-system, Helvetica Neue, Arial, sans-serif'
  return {
    // A pair of type other than the plain one wins over the brand's own font for headings.
    '--font-heading': pair.heading
      ? `${pair.heading}, ${system}`
      : `${own ? `${own}, ` : ''}${system}`,
    ...(pair.body ? { '--font': `${pair.body}, ${system}` } : { '--font': system }),
    '--heading-scale': String(pair.scale),
    '--heading-colour': ink.heading,
    '--text-colour': ink.text,
    '--move': `${s.move}s`,
    '--out': `${s.out}s`,
    '--stagger': `${s.stagger}s`,
    '--ease': s.ease,
    '--radius': `${s.radius}vmin`,
    '--heading-weight': String(s.heading)
  }
}

/** A place in a picture the camera moves to. */
export interface FocusStop {
  /** The middle of what is shown, as fractions of the picture (0 to 1 across and down). */
  x: number
  y: number
  /** How close: 1 shows the picture as wide as it goes, 4 is the closest. */
  zoom: number
  /** When the camera arrives, in seconds into the scene; or when this word of "say" is said. */
  at?: number
  when?: string
}

export const MAX_FOCUS = 4
/** How long the camera takes to get to a stop. */
export const FOCUS_MOVE = 0.9

/** A picture scene's stops, checked: at most four, inside the picture, 1 to 4 times close. */
export function cleanFocus(input: unknown): FocusStop[] {
  if (!Array.isArray(input)) return []
  const number = (value: unknown, low: number, high: number, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.round(Math.min(high, Math.max(low, value)) * 1000) / 1000
      : fallback
  return input
    .filter((raw) => raw && typeof raw === 'object')
    .slice(0, MAX_FOCUS)
    .map((raw) => {
      const s = raw as Record<string, unknown>
      const when = typeof s.when === 'string' ? s.when.replace(/\s+/g, ' ').trim().slice(0, 40) : ''
      return {
        x: number(s.x, 0, 1, 0.5),
        y: number(s.y, 0, 1, 0.5),
        zoom: number(s.zoom, 1, 4, 1.6),
        ...(typeof s.at === 'number' && Number.isFinite(s.at)
          ? { at: number(s.at, 0, 60, 0) }
          : {}),
        ...(when ? { when } : {})
      }
    })
}

/** How much of a desktop capture's width an upright frame shows at a time. */
export const WIDE_SHARE = 0.62

/**
 * When the camera arrives at each stop, in seconds into the scene: the time
 * given, or when its word is said, or spread evenly over the scene.
 */
export function focusTimes(
  stops: FocusStop[],
  seconds: number,
  voice: { at: number; words?: WordTime[] } | null,
  start: number
): { x: number; y: number; zoom: number; at: number }[] {
  const plain = (word: string): string => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  let last = 0
  return stops.map((stop, i) => {
    let at = stop.at
    if (at === undefined && stop.when && voice?.words) {
      const want = plain(stop.when.split(' ')[0])
      const word = want ? voice.words.find((w) => plain(w.text).startsWith(want)) : undefined
      if (word) at = voice.at - start + word.from
    }
    if (at === undefined) at = FOCUS_MOVE + 0.3 + (i * Math.max(0, seconds - 2)) / stops.length
    // In order, with time to travel, and arriving before the scene ends.
    at = Math.min(Math.max(at, last + (i ? FOCUS_MOVE : 0.4)), Math.max(0.4, seconds - 0.3))
    last = at
    return { x: stop.x, y: stop.y, zoom: stop.zoom, at }
  })
}

/** How one scene gives way to the next (decisions §111.11); drawn by us on the same canvas. */
export type TransitionStyle =
  'fade' | 'cut' | 'slide' | 'zoom' | 'wipe' | 'push' | 'doors' | 'iris' | 'whip' | 'flash'

export const TRANSITIONS: Record<TransitionStyle, { label: string; about: string }> = {
  fade: { label: 'Fade', about: 'What a scene shows fades out; the next builds up.' },
  cut: { label: 'Cut', about: 'Straight to the next scene.' },
  slide: { label: 'Slide', about: 'A scene moves off to the left as the next comes in.' },
  zoom: { label: 'Zoom', about: 'A scene comes closer and fades; the next settles in.' },
  wipe: { label: 'Wipe', about: 'A panel in the brand colour sweeps across between scenes.' },
  // A matched cut (decisions §112.7): same axis, same direction, same speed, cut in mid-motion.
  push: {
    label: 'Push',
    about:
      'A scene is thrown off and the next lands from the same side at the same speed, like one fast camera move.'
  },
  // Four more (decisions §113.2), each closing on one scene and opening on the next.
  doors: { label: 'Doors', about: 'Two panels close from the sides and open on the next scene.' },
  iris: { label: 'Iris', about: 'A circle closes to the middle and opens on the next scene.' },
  whip: {
    label: 'Whip',
    about: 'The camera whips sideways, streaked, and stops dead on the next scene.'
  },
  flash: { label: 'Flash', about: 'A flash of white at the cut, as a camera’s.' }
}

export const TRANSITION_LIST = Object.keys(TRANSITIONS) as TransitionStyle[]
/** How long a scene takes to leave, and the next to arrive. */
export const TRANSITION_SECONDS = 0.3

const LOOK_TRANSITIONS: Record<LookStyle, TransitionStyle> = {
  clear: 'fade',
  bold: 'push',
  calm: 'fade',
  lively: 'zoom'
}

/** A video's transition: the one chosen, or the one its look comes with. */
export function transitionOf(look: { style?: unknown; transition?: unknown }): TransitionStyle {
  return TRANSITION_LIST.includes(look.transition as TransitionStyle)
    ? (look.transition as TransitionStyle)
    : LOOK_TRANSITIONS[styleOf(look.style)]
}

/**
 * How captions are drawn (decisions §111.8). Each shows one group of three to
 * five words at a time, timed to the voice word by word.
 */
export type CaptionStyle = 'box' | 'follow' | 'pop' | 'plain'

export const CAPTION_STYLES: Record<CaptionStyle, { label: string; about: string }> = {
  box: { label: 'Box', about: 'A dark box; the word being said is in the accent colour.' },
  follow: { label: 'Follow', about: 'Large words with no box; each lights up as it is said.' },
  pop: { label: 'Pop', about: 'Heavy capitals; the word being said sits on the brand colour.' },
  plain: { label: 'Plain', about: 'A dark box with the words, nothing highlighted.' }
}

export const CAPTION_STYLE_LIST = Object.keys(CAPTION_STYLES) as CaptionStyle[]

/** The caption style each look comes with. */
const LOOK_CAPTIONS: Record<LookStyle, CaptionStyle> = {
  clear: 'box',
  bold: 'pop',
  calm: 'plain',
  lively: 'follow'
}

/** A video's caption style: the one chosen, or the one its look comes with. */
export function captionStyleOf(look: { style?: unknown; captions?: unknown }): CaptionStyle {
  return CAPTION_STYLE_LIST.includes(look.captions as CaptionStyle)
    ? (look.captions as CaptionStyle)
    : LOOK_CAPTIONS[styleOf(look.style)]
}

export interface VideoLook {
  /** Which of the four looks; the first when not given. */
  style?: LookStyle
  /** How captions are drawn; the look's own way when not given. */
  captions?: CaptionStyle
  /** How scenes change; the look's own way when not given. */
  transition?: TransitionStyle
  /** `#rrggbb`. */
  primary: string
  accent: string
  /** A font's name, or empty for the system's. */
  font: string
  /** The company's name, shown small when there is no logo. */
  name: string
  /** A logo inside the allowed folders, or empty. */
  logo: string
  /** Who reads the voiceover: one of `VOICES`, or the laptop's own voice (decisions §112.3). */
  voice?: string
  /**
   * The music under the video (decisions §114): one of our beds (`MUSIC_BEDS`
   * in `music.ts`), a sound file in the allowed folders, or none when not given.
   */
  music?: string
  /**
   * The longest the video may be, in seconds, when the user said: scenes with a
   * voice are then cut closer to their last word if that is what it takes to fit.
   */
  fit?: number
  /** Small sounds made by the app: a whoosh on a cut, a click when a cursor clicks. Off when not given. */
  effects?: boolean
  /** The pair of type: one of `TYPE_PAIRS` ('plain' when not given). */
  type?: string
  /** The colour of its words: one of `TEXT_COLOURS` ('white' when not given). */
  ink?: string
  /** Frames a second: 60 when chosen, else 30 (decisions §117.3). */
  fps?: 30 | 60
  /** '4k' draws every shape at twice the size; 'hd' when not given. */
  size?: VideoSize
}

/** A natural voice a video can be read in (decisions §112.3). */
export interface VoiceChoice {
  id: string
  name: string
  /** How it sounds, in a few words. */
  about: string
  /** OpenRouter's speech model and its speaker. */
  model: string
  speaker: string
  /** The looks it is the first choice for. */
  fits: LookStyle[]
}

/** The laptop's own voice: free, works with no internet, less natural. */
export const LAPTOP_VOICE = 'laptop'
/** What a natural voice costs for 1,000 characters read (Eleven v4 through OpenRouter, 26 Dec 2026). */
export const VOICE_USD_PER_1000 = 0.08
const ELEVEN = 'elevenlabs/eleven-v4'
/**
 * The short list. The owner heard Brian, Sarah, George, Jessica and Charlie on
 * 26 Dec 2026; the words about each are ElevenLabs' own, to be checked by ear.
 */
export const VOICES: VoiceChoice[] = [
  {
    id: 'brian',
    name: 'Brian',
    about: 'deep and steady, American',
    model: ELEVEN,
    speaker: 'brian',
    fits: ['clear']
  },
  {
    id: 'liam',
    name: 'Liam',
    about: 'young and energetic, American',
    model: ELEVEN,
    speaker: 'liam',
    fits: ['bold']
  },
  {
    id: 'jessica',
    name: 'Jessica',
    about: 'bright and upbeat, American',
    model: ELEVEN,
    speaker: 'jessica',
    fits: ['lively']
  },
  {
    id: 'sarah',
    name: 'Sarah',
    about: 'warm and professional, American',
    model: ELEVEN,
    speaker: 'sarah',
    fits: ['calm']
  },
  {
    id: 'george',
    name: 'George',
    about: 'warm, British',
    model: ELEVEN,
    speaker: 'george',
    fits: []
  },
  {
    id: 'charlie',
    name: 'Charlie',
    about: 'relaxed, Australian',
    model: ELEVEN,
    speaker: 'charlie',
    fits: []
  },
  {
    id: 'alice',
    name: 'Alice',
    about: 'clear, British',
    model: ELEVEN,
    speaker: 'alice',
    fits: []
  },
  {
    id: 'daniel',
    name: 'Daniel',
    about: 'formal, British, like a news reader',
    model: ELEVEN,
    speaker: 'daniel',
    fits: []
  }
]
export const VOICE_IDS = [LAPTOP_VOICE, ...VOICES.map((v) => v.id)]

export function voiceOf(id: unknown): VoiceChoice | null {
  return VOICES.find((v) => v.id === id) ?? null
}

/** The natural voice a look gets when nobody chose one. */
export function voiceFor(style: LookStyle | undefined): string {
  return (VOICES.find((v) => v.fits.includes(style ?? 'clear')) ?? VOICES[0]).id
}

/** A voice's name as the user reads it. */
export function voiceLabel(id: string | undefined): string {
  const voice = voiceOf(id)
  return voice ? `${voice.name} (${voice.about})` : 'this laptop’s voice'
}

/** What reading `characters` in a natural voice costs, in dollars. */
export function voiceCost(characters: number): number {
  return Math.round(characters * VOICE_USD_PER_1000) / 1000
}

export interface VideoSpec {
  title: string
  format: VideoFormat
  scenes: Scene[]
  /** Read each scene's "say" aloud, in the look's voice. */
  voiceover: boolean
  /** Show what is said as captions (most people watch without sound). */
  captions: boolean
  look: VideoLook
}

/** A video as the timeline editor keeps it: the scenes once, for every shape it is made in. */
export interface VideoProject {
  title: string
  formats: VideoFormat[]
  scenes: Scene[]
  voiceover: boolean
  captions: boolean
  look: VideoLook
  /** Where its MP4 files were saved last, inside the allowed folders; may be empty. */
  folder: string
}

export const SCENE_KINDS: Scene['kind'][] = [
  'title',
  'points',
  'image',
  'clip',
  'quote',
  'outro',
  'page'
]
export const DEFAULT_SECONDS: Record<Scene['kind'], number> = {
  title: 4,
  points: 6,
  image: 5,
  quote: 5,
  outro: 4,
  clip: 5,
  page: 5
}

export interface TimedScene {
  scene: Scene
  start: number
  seconds: number
  /** When the music's beats fall in it, in seconds from its start; none without music. */
  beats?: number[]
  /**
   * When its voice starts, and how long it speaks; null when it says nothing.
   * `words` is when each word is said, counted from the voice's start, when known.
   */
  voice: { at: number; seconds: number; words?: WordTime[] } | null
}

/** One word of what is said, and when: seconds from the start of the voice. */
export interface WordTime {
  text: string
  from: number
  to: number
}

export interface CaptionGroup {
  text: string
  from: number
  to: number
  words: WordTime[]
}

/** A caption shows this many words at a time. */
export const CAPTION_WORDS = { min: 3, max: 5, chars: 30 }

/**
 * When each word is said when nobody measured it: spread over the time by
 * length, with a breath after a comma and a longer one after a sentence.
 */
export function spreadWords(say: string, seconds: number): WordTime[] {
  const words = say.split(/\s+/).filter(Boolean)
  if (!words.length || seconds <= 0) return []
  const pause = (word: string): number =>
    /[.!?]["”’)]*$/.test(word) ? 5 : /[,;:—–]$/.test(word) ? 2 : 0
  const weights = words.map((w) => w.length + 2)
  const total = weights.reduce(
    (sum, w, i) => sum + w + (i < words.length - 1 ? pause(words[i]) : 0),
    0
  )
  let at = 0
  return words.map((text, i) => {
    const from = (at / total) * seconds
    at += weights[i]
    const to = (at / total) * seconds
    at += i < words.length - 1 ? pause(text) : 0
    return { text, from, to }
  })
}

/**
 * What is said as captions: groups of three to five words, one shown at a
 * time, each word with its own moment. `from` is when the voice starts in the
 * video; `words` are measured times, or none to spread them by length.
 */
export function captionGroups(
  say: string,
  from: number,
  seconds: number,
  words?: WordTime[] | null
): CaptionGroup[] {
  const tokens = say.split(/\s+/).filter(Boolean)
  if (!tokens.length || seconds <= 0) return []
  const timed =
    words && words.length === tokens.length && words.every((w, i) => w.text === tokens[i])
      ? words
      : spreadWords(say, seconds)
  const groups: WordTime[][] = []
  let current: WordTime[] = []
  const close = (): void => {
    if (current.length) groups.push(current)
    current = []
  }
  for (const word of timed) {
    const length = current.reduce((sum, w) => sum + w.text.length + 1, 0) + word.text.length
    if (
      current.length >= CAPTION_WORDS.max ||
      (current.length >= 2 && length > CAPTION_WORDS.chars)
    )
      close()
    current.push(word)
    // A sentence ends its caption; a comma does once there are enough words.
    if (
      /[.!?]["”’)]*$/.test(word.text) ||
      (/[,;:—–]$/.test(word.text) && current.length >= CAPTION_WORDS.min)
    )
      close()
  }
  close()
  // One or two words left alone join their neighbour, or share its words.
  for (let i = groups.length - 1; i > 0; i--) {
    const short = groups[i]
    const before = groups[i - 1]
    if (short.length >= CAPTION_WORDS.min || /[.!?]["”’)]*$/.test(before[before.length - 1].text))
      continue
    const all = [...before, ...short]
    if (all.length <= CAPTION_WORDS.max) groups.splice(i - 1, 2, all)
    else {
      const half = Math.ceil(all.length / 2)
      groups.splice(i - 1, 2, all.slice(0, half), all.slice(half))
    }
  }
  return groups.map((group, i) => {
    const next = groups[i + 1]
    const last = group[group.length - 1]
    return {
      text: group.map((w) => w.text).join(' '),
      from: from + group[0].from,
      // It stays until the next one starts, or a moment after its last word.
      to: from + (next ? next[0].from : Math.max(last.to + 0.35, seconds)),
      words: group.map((w) => ({ text: w.text, from: from + w.from, to: from + w.to }))
    }
  })
}

/**
 * When each scene starts. A scene lasts as long as asked, or longer when its
 * voiceover needs the time.
 */
export function timeScenes(
  scenes: Scene[],
  voiceSeconds: (number | null)[],
  /** When each word of each scene's voice is said, where it was measured. */
  voiceWords: (WordTime[] | null | undefined)[] = [],
  /** The music's beat: with one, every cut falls on a beat (decisions §114). */
  beat: Beat | null = null,
  /** The longest the video may be: over it, spoken scenes are cut close to their last word. */
  fit?: number
): TimedScene[] {
  const loose = timeOnce(scenes, voiceSeconds, voiceWords, beat, false)
  const last = loose[loose.length - 1]
  if (!fit || !last || last.start + last.seconds <= fit + 0.05) return loose
  return timeOnce(scenes, voiceSeconds, voiceWords, beat, true)
}

function timeOnce(
  scenes: Scene[],
  voiceSeconds: (number | null)[],
  voiceWords: (WordTime[] | null | undefined)[],
  beat: Beat | null,
  tight: boolean
): TimedScene[] {
  let at = 0
  return scenes.map((scene, i): TimedScene => {
    const spoken = voiceSeconds[i] ?? null
    const seconds =
      spoken === null
        ? scene.seconds
        : tight
          ? VOICE_LEAD + spoken + VOICE_TIGHT
          : Math.min(MAX_SCENE + 30, Math.max(scene.seconds, VOICE_LEAD + spoken + VOICE_TAIL))
    // Whole frames, so scenes never drift from the picture.
    let rounded = Math.round(seconds * FPS) / FPS
    if (beat) {
      // The scene ends on the beat nearest to where it would have, once its voice is done.
      const least = at + (spoken === null ? 0 : VOICE_LEAD + spoken + VOICE_TIGHT)
      rounded = Math.round((cutOnBeat(beat, at, at + rounded, least) - at) * FPS) / FPS
    }
    const entry: TimedScene = {
      scene,
      start: at,
      seconds: rounded,
      ...(beat
        ? {
            beats: beatTimes(beat, at, at + rounded).map((b) => Math.round((b - at) * 1000) / 1000)
          }
        : {}),
      voice:
        spoken === null
          ? null
          : {
              at: at + VOICE_LEAD,
              seconds: spoken,
              ...(voiceWords[i] ? { words: voiceWords[i]! } : {})
            }
    }
    at += rounded
    return entry
  })
}

/** What is said, cut into short captions spread over the time it is spoken. */
export function captionsFor(
  say: string,
  from: number,
  seconds: number
): { text: string; from: number; to: number }[] {
  const words = say.split(/\s+/).filter(Boolean)
  if (!words.length || seconds <= 0) return []
  const chunks: string[] = []
  let current: string[] = []
  for (const word of words) {
    current.push(word)
    const length = current.join(' ').length
    if (length >= 38 || (/[.!?;:]$/.test(word) && length >= 14)) {
      chunks.push(current.join(' '))
      current = []
    }
  }
  if (current.length) chunks.push(current.join(' '))
  const total = chunks.reduce((sum, c) => sum + c.length, 0)
  let at = from
  return chunks.map((text) => {
    const length = (text.length / total) * seconds
    const caption = { text, from: at, to: at + length }
    at += length
    return caption
  })
}

/** A caption file's clock: `00:00:01.250` for WebVTT, `00:00:01,250` for SRT. */
function captionClock(seconds: number, comma: boolean): string {
  const ms = Math.max(0, Math.round(seconds * 1000))
  const pad = (n: number, width = 2): string => String(n).padStart(width, '0')
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${comma ? ',' : '.'}${pad(ms % 1000, 3)}`
}

/**
 * What is said in a video as caption files (decisions §117.3): the same groups
 * of words the video shows, timed the same way. Null when nothing is said or
 * the video has no captions.
 */
export function captionFiles(
  spec: Pick<VideoSpec, 'captions' | 'voiceover'>,
  timed: TimedScene[]
): { vtt: string; srt: string; lines: number } | null {
  if (!spec.captions || !spec.voiceover) return null
  const groups = timed.flatMap(({ scene, voice }) =>
    voice && scene.say ? captionGroups(scene.say, voice.at, voice.seconds, voice.words) : []
  )
  const cues = groups
    .map((g) => ({ text: g.text.replace(/\s+/g, ' ').trim(), from: g.from, to: g.to }))
    .filter((c) => c.text && c.to > c.from)
  if (!cues.length) return null
  // A caption file's text is plain: what would read as a tag or a timing line is taken out.
  const plain = (text: string): string => text.replace(/-->/g, '→').replace(/[<>]/g, '')
  const vtt = `WEBVTT\n\n${cues
    .map(
      (c, i) =>
        `${i + 1}\n${captionClock(c.from, false)} --> ${captionClock(c.to, false)}\n${plain(c.text)}`
    )
    .join('\n\n')}\n`
  const srt = `${cues
    .map(
      (c, i) =>
        `${i + 1}\n${captionClock(c.from, true)} --> ${captionClock(c.to, true)}\n${plain(c.text)}`
    )
    .join('\n\n')}\n`
  return { vtt, srt, lines: cues.length }
}

function rgb(hex: string): { r: number; g: number; b: number } {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim())
  return m
    ? { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) }
    : { r: 0, g: 0, b: 0 }
}

/** White or near-black, whichever reads better on a colour. */
export function textOn(hex: string): string {
  const c = rgb(hex)
  const lum = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255
  return lum > 0.6 ? '#14161a' : '#ffffff'
}

/** A colour moved towards another: `amount` 0 keeps it, 1 gives the other. */
/** A look's colours as every scene gets them: the brand's two, and a dark and a light ground. */
export function lookColours(look: VideoLook): {
  primary: string
  onPrimary: string
  dark: string
  light: string
  accent: string
} {
  const style = VIDEO_STYLES[styleOf(look.style)]
  return {
    primary: look.primary,
    onPrimary: textOn(look.primary),
    dark: mix(look.primary, '#0b0d12', style.dark),
    light: mix(look.primary, '#f8f8f6', style.light),
    accent: look.accent
  }
}

export function mix(hex: string, other: string, amount: number): string {
  const a = rgb(hex)
  const b = rgb(other)
  const m = (x: number, y: number): string =>
    Math.round(x + (y - x) * amount)
      .toString(16)
      .padStart(2, '0')
  return `#${m(a.r, b.r)}${m(a.g, b.g)}${m(a.b, b.b)}`
}

// ---------------------------------------------------------------- the page

export interface PageScene {
  kind: Scene['kind']
  start: number
  seconds: number
  heading: string
  text: string
  points: string[]
  by: string
  url: string
  frame: 'browser' | 'phone' | 'none'
  /** A picture that fills the frame, and where its camera is when (seconds into the scene). */
  fill?: boolean
  focus?: { x: number; y: number; zoom: number; at: number }[]
  /** An index into the job's images, or -1. */
  image: number
  /** An index into the job's clips (a clip scene's, or the clip under a designed scene), or -1, and where in it to start. */
  clip: number
  clipFrom: number
  /** Its footage carries on from the scene before, or into the next: no change of scene is drawn there. */
  joinsPrev?: boolean
  joinsNext?: boolean
  /** Its own way of giving way to the next scene, in place of the video's. */
  leave?: TransitionStyle
  captions: { text: string; from: number; to: number; words?: WordTime[] }[]
}

export interface PageJob {
  width: number
  height: number
  fps: number
  seconds: number
  bitrate: number
  /** The H.264 codec string for this size and rate; level 4.0 when not given. */
  codec?: string
  scenes: PageScene[]
  images: string[]
  /** Video clips as data URLs. */
  clips: string[]
  /** A data URL, or empty. */
  logo: string
  name: string
  font: string
  /** The weight of headings, from the look (700 when not given). */
  headingWeight?: number
  /** The families of headings and of the rest, their size against plain type, and their colours. */
  type?: { heading: string; body: string; scale: number }
  ink?: { heading: string; text: string }
  /** How captions are drawn ('box' when not given). */
  captionStyle?: CaptionStyle
  /** How scenes change ('fade' when not given). */
  transition?: TransitionStyle
  colours: { primary: string; onPrimary: string; dark: string; light: string; accent: string }
  /** 16-bit mono samples as base64, or empty for a silent video. */
  audio: string
  audioRate: number
}

export interface JobMedia {
  /** Each picture a scene names, as a data URL. */
  images: Map<string, string>
  /** Each clip a scene names, as a data URL (or a blob: address in the editor). */
  clips?: Map<string, string>
  /** The logo as a data URL, or empty. */
  logo: string
  /** 16-bit mono samples as base64, or empty for a silent video. */
  audio: string
}

/** What the page is asked to draw: the timed scenes with their pictures and captions. */
export function buildJob(
  spec: VideoSpec,
  timed: TimedScene[],
  media: JobMedia,
  /**
   * The editor's preview draws smaller: 0.5 gives half the width and height.
   * Given, it is the size drawn; left out, the video's own size decides (twice for 4K).
   */
  scale?: number
): PageJob {
  const size = VIDEO_FORMATS[spec.format]
  const fps = fpsOf(spec.look)
  const times = scale ?? VIDEO_SIZES[sizeOf(spec.look)].times
  const last = timed[timed.length - 1]
  const order = [...media.images.keys()]
  const clipOrder = [...(media.clips?.keys() ?? [])]
  return {
    width: Math.round(size.width * times),
    height: Math.round(size.height * times),
    fps,
    seconds: last ? last.start + last.seconds : 0,
    // More pictures a second and more of each: about half as much again for 60, four times for 4K.
    bitrate: Math.round(6_000_000 * (fps === 60 ? 1.5 : 1) * (times >= 2 ? 4 : 1)),
    scenes: timed.map(({ scene, start, seconds, voice }, i): PageScene => ({
      kind: scene.kind,
      ...(footageCarriesOn(timed[i - 1], timed[i]) ? { joinsPrev: true } : {}),
      ...(footageCarriesOn(timed[i], timed[i + 1]) ? { joinsNext: true } : {}),
      ...(scene.leave ? { leave: scene.leave } : {}),
      start,
      seconds,
      heading: 'heading' in scene ? scene.heading : '',
      text: 'text' in scene ? scene.text : '',
      points: scene.kind === 'points' ? scene.points : [],
      by: scene.kind === 'quote' ? scene.by : '',
      url: scene.kind === 'outro' ? scene.url : '',
      frame: scene.kind === 'image' ? scene.frame : 'none',
      fill: scene.kind === 'image' && scene.fill === true,
      focus:
        scene.kind === 'image' && scene.focus?.length
          ? focusTimes(scene.focus, seconds, voice, start)
          : [],
      image: scene.kind === 'image' ? order.indexOf(scene.image) : -1,
      clip: footageOf(scene) ? clipOrder.indexOf(footageOf(scene)!.video) : -1,
      clipFrom: footageOf(scene)?.from ?? 0,
      captions:
        spec.captions && spec.voiceover && voice && scene.say
          ? captionGroups(scene.say, voice.at, voice.seconds, voice.words)
          : []
    })),
    images: order.map((path) => media.images.get(path)!),
    clips: clipOrder.map((path) => media.clips!.get(path)!),
    logo: media.logo,
    name: spec.look.name,
    font: spec.look.font,
    headingWeight: VIDEO_STYLES[styleOf(spec.look.style)].heading,
    type: TYPE_PAIRS[typePairOf(spec.look.type)],
    ink: inkOf(spec.look.ink, spec.look.primary),
    captionStyle: captionStyleOf(spec.look),
    transition: transitionOf(spec.look),
    colours: lookColours(spec.look),
    audio: media.audio,
    audioRate: AUDIO_RATE
  }
}

/** A designed scene's picture at a moment, from whoever can draw its page; null when it can't. */
export type PageShot = (index: number, t: number) => Promise<CanvasImageSource | null>

export interface VideoPainter {
  /** Put a clip scene's footage (or a designed scene's picture) at the right moment; call before `draw`. */
  seek(index: number, t: number): Promise<void>
  /** Draw scene `index` at `t` seconds into it. */
  draw(index: number, t: number): void
}

/**
 * Loads a job's pictures and clips and returns what draws any frame of it on
 * the canvas. Self-contained on purpose: the engine sends this function to
 * its drawing page as text, so it may use nothing from outside its own body.
 */
export async function videoPainter(
  job: PageJob,
  canvas: HTMLCanvasElement,
  /** Draws designed scenes. Without it (the editor's preview) they show as a card. */
  shot?: PageShot
): Promise<VideoPainter> {
  const W = job.width
  const H = job.height
  const u = Math.min(W, H) / 100
  const wide = W > H
  const tall = H > W
  // Kept in step with WIDE_SHARE: this function runs in a page by its own text, so it can name
  // nothing outside itself.
  const wideShare = 0.62
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { alpha: false })!
  const family = `${job.font ? `"${job.font}", ` : ''}"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`
  // Headings take the look's weight; small print and captions keep their own.
  const system = 'Segoe UI, system-ui, -apple-system, Helvetica Neue, Arial, sans-serif'
  const bodyFamily = job.type?.body ? `${job.type.body}, ${system}` : family
  const headFamily = job.type?.heading ? `${job.type.heading}, ${system}` : family
  // Headings (heavy and large) are set in the pair's heading family, a little smaller when it runs wide.
  const font = (size: number, weight: number): string => {
    const heading = weight >= 700 && size >= 4.4 * u
    return `${weight >= 700 ? (job.headingWeight ?? weight) : weight} ${Math.round(size * (heading ? (job.type?.scale ?? 1) : 1))}px ${heading ? headFamily : bodyFamily}`
  }
  const clamp = (x: number): number => Math.max(0, Math.min(1, x))
  const ease = (x: number): number => 1 - Math.pow(1 - clamp(x), 3)

  const load = async (src: string): Promise<HTMLImageElement | null> => {
    if (!src) return null
    const img = new Image()
    img.src = src
    try {
      await img.decode()
      return img
    } catch {
      return null
    }
  }
  const images = await Promise.all(job.images.map(load))
  const logo = await load(job.logo)
  // Clips play from memory (a blob), so every frame can be found by seeking.
  const clips = await Promise.all(
    job.clips.map(async (src) => {
      if (!src) return null
      const video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.preload = 'auto'
      // The editor's preview hands over clips it already holds in memory (blob:).
      video.src = src.startsWith('blob:')
        ? src
        : URL.createObjectURL(await (await fetch(src)).blob())
      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve()
        video.onerror = () =>
          reject(new Error('A clip couldn’t be played (MP4 with H.264, or WebM).'))
      })
      return video
    })
  )
  /** Put a clip at the right moment before the frame is drawn. */
  const seekClip = async (scene: PageScene, t: number): Promise<void> => {
    const video = clips[scene.clip]
    if (!video) return
    const length = video.duration || 1
    const at = (scene.clipFrom + Math.max(0, t)) % length
    if (Math.abs(video.currentTime - at) < 0.5 / job.fps) return
    await new Promise<void>((resolve) => {
      const done = (): void => resolve()
      video.addEventListener('seeked', done, { once: true })
      setTimeout(done, 2000)
      video.currentTime = at
    })
  }
  const sizeOf = (img: HTMLImageElement): { w: number; h: number } => ({
    w: img.naturalWidth || 300,
    h: img.naturalHeight || 150
  })

  const wrap = (text: string, maxWidth: number): string[] => {
    const lines: string[] = []
    let current = ''
    for (const word of text.split(' ')) {
      const next = current ? `${current} ${word}` : word
      if (current && ctx.measureText(next).width > maxWidth) {
        lines.push(current)
        current = word
      } else current = next
    }
    if (current) lines.push(current)
    return lines
  }
  /** The largest size at which the text fits in the lines allowed. */
  const fit = (
    text: string,
    maxWidth: number,
    maxLines: number,
    size: number,
    min: number,
    weight: number
  ): { size: number; lines: string[] } => {
    for (let s = size; s >= min; s -= Math.max(1, size / 24)) {
      ctx.font = font(s, weight)
      const lines = wrap(text, maxWidth)
      if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxWidth))
        return { size: s, lines }
    }
    ctx.font = font(min, weight)
    return { size: min, lines: wrap(text, maxWidth).slice(0, maxLines) }
  }
  const rounded = (x: number, y: number, w: number, h: number, r: number): void => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
  }
  /** Lines of text from `y` down, sliding up into place as `shown` goes 0 to 1. */
  const block = (
    lines: string[],
    x: number,
    y: number,
    size: number,
    weight: number,
    colour: string,
    shown: number,
    align: CanvasTextAlign = 'left'
  ): number => {
    ctx.save()
    ctx.globalAlpha *= ease(shown)
    ctx.font = font(size, weight)
    ctx.fillStyle = colour
    ctx.textAlign = align
    ctx.textBaseline = 'top'
    const shift = (1 - ease(shown)) * 3 * u
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * 1.22 + shift))
    ctx.restore()
    return y + lines.length * size * 1.22
  }

  const c = job.colours
  type Theme = { bg: string; fg: string; sub: string; mark: string; glow: string }
  const themes: Record<'dark' | 'light' | 'brand', Theme> = {
    dark: {
      bg: c.dark,
      fg: job.ink?.heading ?? '#ffffff',
      sub: 'rgba(255,255,255,0.74)',
      mark: c.primary,
      glow: c.primary
    },
    light: { bg: c.light, fg: '#14161a', sub: '#4b5563', mark: c.primary, glow: c.primary },
    brand: {
      bg: c.primary,
      fg: c.onPrimary,
      sub: c.onPrimary === '#ffffff' ? 'rgba(255,255,255,0.82)' : 'rgba(20,22,26,0.74)',
      mark: c.onPrimary,
      glow: c.onPrimary
    }
  }
  const themeOf = (scene: PageScene, index: number): Theme =>
    scene.kind === 'title' || scene.kind === 'outro' || scene.kind === 'page'
      ? themes.dark
      : scene.kind === 'quote'
        ? themes.brand
        : index % 2
          ? themes.light
          : themes.dark

  const margin = (wide ? 9 : 7) * u
  const inner = W - margin * 2

  const background = (theme: Theme, t: number): void => {
    ctx.globalAlpha = 1
    ctx.fillStyle = theme.bg
    ctx.fillRect(0, 0, W, H)
    // A soft light that drifts slowly, so a still scene is never frozen.
    const gx = W * (0.78 + 0.05 * Math.sin(t * 0.35))
    const gy = H * (0.18 + 0.05 * Math.cos(t * 0.3))
    const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(W, H) * 0.7)
    glow.addColorStop(0, theme.glow)
    glow.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.globalAlpha = theme === themes.brand ? 0.12 : 0.2
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, W, H)
    ctx.globalAlpha = 1
  }

  const corner = (theme: Theme): void => {
    const h = 5 * u
    if (logo) {
      const s = sizeOf(logo)
      const w = Math.min((s.w / s.h) * h, 30 * u)
      ctx.globalAlpha = 0.95
      ctx.drawImage(logo, margin, margin * 0.6, w, h)
      ctx.globalAlpha = 1
    } else if (job.name) {
      ctx.font = font(2.6 * u, 700)
      ctx.fillStyle = theme.sub
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillText(job.name, margin, margin * 0.7)
    }
  }

  const picture = (
    scene: PageScene,
    t: number,
    top: number,
    bottom: number,
    shown: number
  ): void => {
    const img = images[scene.image]
    if (!img) return
    const s = sizeOf(img)
    const phone = scene.frame === 'phone'
    const bar = scene.frame === 'browser' ? 4.2 * u : 0
    const pad = phone ? 1.6 * u : 0
    const availW = inner
    const availH = bottom - top
    // The frame keeps a shape that suits it; the picture fills it from its top.
    // In an upright frame a desktop capture is shown three fifths of its width at a time.
    const share = tall && !phone && s.w >= 900 && s.w / s.h > 1.25 ? wideShare : 1
    const shape = phone ? 9 / 19 : Math.max(Math.min((s.w * share) / s.h, 2.2), tall ? 0.7 : 1.3)
    let w = availW
    let h = (w - pad * 2) / shape + bar + pad * 2
    if (h > availH) {
      h = availH
      w = (h - bar - pad * 2) * shape + pad * 2
    }
    const x = (W - w) / 2
    const y = top + (availH - h) / 2 + (1 - ease(shown)) * 6 * u
    const radius = (phone ? 5 : 1.8) * u
    ctx.save()
    ctx.globalAlpha *= ease(shown)
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 6 * u
    ctx.shadowOffsetY = 2 * u
    ctx.fillStyle = phone ? '#111318' : '#ffffff'
    rounded(x, y, w, h, radius)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    if (bar) {
      ctx.fillStyle = '#eceef1'
      rounded(x, y, w, bar + radius, radius)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x, y + bar, w, radius)
      ;['#ff5f57', '#febc2e', '#28c840'].forEach((dot, i) => {
        ctx.fillStyle = dot
        ctx.beginPath()
        ctx.arc(x + 2.6 * u + i * 2.2 * u, y + bar / 2, 0.7 * u, 0, Math.PI * 2)
        ctx.fill()
      })
    }
    const ix = x + pad
    const iy = y + bar + pad
    const iw = w - pad * 2
    const ih = h - bar - pad * 2
    rounded(ix, iy, iw, ih, phone ? radius - pad : 0)
    ctx.clip()
    if (!phone && bar) {
      ctx.beginPath()
      ctx.roundRect(ix, iy, iw, ih, [0, 0, radius, radius])
      ctx.clip()
    }
    if (scene.focus?.length) {
      // The camera goes where the scene says, inside the frame.
      const view = cameraView(scene, t, s, iw, ih, iw / (s.w * share), img)
      ctx.drawImage(img, view.sx, view.sy, view.sw, view.sh, ix, iy, iw, ih)
      ctx.restore()
      return
    }
    // A slow push in, and a slow look down a page that is longer than its frame.
    const zoom = 1 + 0.045 * clamp(t / Math.max(scene.seconds, 1))
    const scale = (iw / (s.w * share)) * zoom
    const drawnH = s.h * scale
    const extra = Math.max(0, drawnH - ih)
    const travel = ease((t - 0.8) / Math.max(scene.seconds - 1.6, 1))
    const scroll = Math.min(extra, ih * 0.5) * travel
    // Shown in part: from its left edge, where its words start, across to its right.
    const across = share < 1 ? travel : 0.5
    ctx.drawImage(img, ix - (s.w * scale - iw) * across, iy - scroll, s.w * scale, drawnH)
    ctx.restore()
  }

  /**
   * The part of a picture shown at a moment, for a box of `bw` by `bh`: the
   * camera starts on the picture's top, as wide as it goes, and travels to
   * each stop in turn. `base` is how large the picture is drawn before any zoom.
   */
  /**
   * Where a picture has ink (letters, lines), on a coarse grid, read once a picture: the
   * camera's stops are put so the frame's edge falls between lines of words, not through one.
   */
  const inks = new Map<CanvasImageSource, { cols: number; rows: number; at: Uint8Array } | null>()
  const inkOf = (
    img: HTMLImageElement,
    s: { w: number; h: number }
  ): { cols: number; rows: number; at: Uint8Array } | null => {
    const known = inks.get(img)
    if (known !== undefined) return known
    let grid: { cols: number; rows: number; at: Uint8Array } | null
    try {
      const cols = 192
      const rows = Math.max(8, Math.min(900, Math.round((cols * s.h) / s.w)))
      const small = document.createElement('canvas')
      small.width = cols
      small.height = rows
      const g = small.getContext('2d', { willReadFrequently: true })!
      g.drawImage(img, 0, 0, cols, rows)
      const px = g.getImageData(0, 0, cols, rows).data
      const lum = (i: number): number => px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1
      const at = new Uint8Array(cols * rows)
      for (let r = 0; r < rows; r++)
        for (let c = 1; c < cols; c++)
          if (Math.abs(lum(r * cols + c) - lum(r * cols + c - 1)) > 18) at[r * cols + c] = 1
      grid = { cols, rows, at }
    } catch {
      grid = null
    }
    inks.set(img, grid)
    return grid
  }
  /**
   * A picture scene's stops as the camera takes them (the videos of 30 Dec 2026): never so
   * close that less than three quarters of a screen capture's width is in the frame, and shifted
   * by up to a tenth of the view so its edges don't cut through a line of words.
   */
  const settled = new Map<string, { x: number; y: number; zoom: number; at: number }[]>()
  const settle = (
    scene: PageScene,
    s: { w: number; h: number },
    bw: number,
    bh: number,
    base: number,
    img?: HTMLImageElement
  ): { x: number; y: number; zoom: number; at: number }[] => {
    const key = `${scene.image}:${JSON.stringify(scene.focus)}:${Math.round(bw)}x${Math.round(bh)}`
    const known = settled.get(key)
    if (known) return known
    const most = s.w >= 900 ? Math.max(1, bw / (0.75 * s.w * base)) : 4
    const grid = img ? inkOf(img, s) : null
    const out = (scene.focus ?? []).map((stop) => {
      const zoom = Math.min(stop.zoom, most)
      const sw = Math.min(s.w, bw / (base * zoom))
      const sh = Math.min(s.h, bh / (base * zoom))
      let sx = Math.min(s.w - sw, Math.max(0, stop.x * s.w - sw / 2))
      let sy = Math.min(s.h - sh, Math.max(0, stop.y * s.h - sh / 2))
      if (grid) {
        const col = (x: number): number => Math.round((x / s.w) * grid.cols)
        const row = (y: number): number => Math.round((y / s.h) * grid.rows)
        const busyRow = (y: number): boolean => {
          const r = row(y)
          if (r <= 0 || r >= grid.rows - 1) return false
          let n = 0
          for (let c = Math.max(0, col(sx)); c < Math.min(grid.cols, col(sx + sw)); c++)
            n += grid.at[r * grid.cols + c]
          return n >= 3
        }
        const busyCol = (x: number): boolean => {
          const c = col(x)
          if (c <= 0 || c >= grid.cols - 1) return false
          let n = 0
          for (let r = Math.max(0, row(sy)); r < Math.min(grid.rows, row(sy + sh)); r++)
            n +=
              grid.at[r * grid.cols + c] | grid.at[r * grid.cols + Math.min(grid.cols - 1, c + 1)]
          return n >= 3
        }
        const search = (
          size: number,
          busy: (d: number) => boolean,
          low: number,
          high: number
        ): number => {
          if (!busy(0)) return 0
          for (let k = 1; k <= 6; k++)
            for (const d of [(-k * size) / 60, (k * size) / 60])
              if (d >= low && d <= high && !busy(d)) return d
          return 0
        }
        sy += search(sh, (d) => busyRow(sy + d) || busyRow(sy + sh + d), -sy, s.h - sh - sy)
        sx += search(sw, (d) => busyCol(sx + d) || busyCol(sx + sw + d), -sx, s.w - sw - sx)
      }
      return { x: (sx + sw / 2) / s.w, y: (sy + sh / 2) / s.h, zoom, at: stop.at }
    })
    settled.set(key, out)
    return out
  }

  const cameraView = (
    scene: PageScene,
    t: number,
    s: { w: number; h: number },
    bw: number,
    bh: number,
    base: number,
    img?: HTMLImageElement
  ): { sx: number; sy: number; sw: number; sh: number } => {
    const stops = settle(scene, s, bw, bh, base, img)
    const smooth = (x: number): number => {
      const k = clamp(x)
      return k * k * (3 - 2 * k)
    }
    // With nowhere to go, a slow push in keeps the picture alive.
    // Shown in part with nowhere to go (a desktop capture in an upright frame): the camera
    // starts on its left edge, where its words start, and crosses to its right.
    const part = Math.min(1, bw / (base * s.w))
    const cross = smooth((t - 0.8) / Math.max(scene.seconds - 1.6, 1))
    let pose = {
      x: part < 0.98 ? part / 2 + (stops.length ? 0 : (1 - part) * cross) : 0.5,
      y: 0,
      zoom: 1 + (stops.length || part < 0.98 ? 0 : 0.06 * clamp(t / Math.max(scene.seconds, 1)))
    }
    for (const stop of stops) {
      const k = smooth((t - (stop.at - 0.9)) / 0.9)
      pose = {
        x: pose.x + (stop.x - pose.x) * k,
        y: pose.y + (stop.y - pose.y) * k,
        zoom: pose.zoom + (stop.zoom - pose.zoom) * k
      }
    }
    const scale = base * pose.zoom
    const sw = Math.min(s.w, bw / scale)
    const sh = Math.min(s.h, bh / scale)
    return {
      sx: Math.min(s.w - sw, Math.max(0, pose.x * s.w - sw / 2)),
      sy: Math.min(s.h - sh, Math.max(0, pose.y * s.h - sh / 2)),
      sw,
      sh
    }
  }

  /** A picture's own ground, read once from its lower left corner; white when it can't be read. */
  const edges = new Map<number, string>()
  const edgeColour = (key: number, img: HTMLImageElement): string => {
    const known = edges.get(key)
    if (known) return known
    let colour = '#ffffff'
    try {
      const s = sizeOf(img)
      const one = document.createElement('canvas')
      one.width = one.height = 1
      const g = one.getContext('2d')!
      const h = Math.max(1, Math.round(s.h * 0.02))
      g.drawImage(img, 0, s.h - h, Math.max(1, Math.round(s.w * 0.02)), h, 0, 0, 1, 1)
      const d = g.getImageData(0, 0, 1, 1).data
      colour = `rgb(${d[0]},${d[1]},${d[2]})`
    } catch {
      // A picture the page may not read back: the card stays white.
    }
    edges.set(key, colour)
    return colour
  }

  /**
   * A picture as large as the frame allows, under its heading (decisions §111.10).
   * A page longer than the frame fills it edge to edge and is looked down. A
   * picture wider than the frame (one section of a page) is never cut at its
   * sides: it is shown whole, as a card, above the captions.
   */
  const filled = (scene: PageScene, t: number, theme: Theme, bottom: number): void => {
    const img = images[scene.image]
    if (!img) return
    const s = sizeOf(img)
    // The heading has its own place on the ground, so it never sits on the picture's own words.
    let top = 0
    if (scene.heading || scene.text) {
      let y = margin
      if (scene.heading) {
        const head = fit(scene.heading, inner, 2, 5.2 * u, 3.4 * u, 800)
        y = block(head.lines, W / 2, y, head.size, 800, theme.fg, t / 0.6, 'center') + 1.2 * u
      }
      if (scene.text) {
        const sub = fit(scene.text, inner * 0.9, 2, 3.2 * u, 2.6 * u, 400)
        y =
          block(sub.lines, W / 2, y, sub.size, 400, theme.sub, (t - 0.2) / 0.6, 'center') + 1.2 * u
      }
      top = y + 1.5 * u
    }
    const whole = s.h * (W / s.w) <= H - top
    // Shown whole: inside the margins and above the captions. Otherwise: to the frame's edges.
    const box = whole
      ? { x: margin, y: top || margin, w: inner, h: bottom - (top || margin) }
      : { x: 0, y: top, w: W, h: H - top }
    const fitW = box.w / s.w
    const fitH = box.h / s.h
    // A phone's screenshot (narrow, and not a long page) in a wide frame would show a sliver at
    // full width: about two frames of it are shown.
    const phone = s.w <= 900 && s.h / s.w > 1.2 && s.h / s.w < 2.6 && s.h * fitW > 2.2 * box.h
    // A desktop capture in an upright frame, whole, is a band of words too small to read (the
    // videos of 30 Dec 2026): about three fifths of its width are shown, and the camera crosses it.
    const band = tall && whole && s.w >= 900 && s.w / s.h > 1.25
    const base = band
      ? Math.min(fitH, fitW / wideShare)
      : whole
        ? Math.min(fitW, fitH)
        : phone
          ? Math.min(fitW, (2.2 * box.h) / s.h)
          : fitW
    const bw = Math.min(box.w, s.w * base)
    const bh = Math.min(box.h, s.h * base)
    const view = cameraView(scene, t, s, bw, bh, base, img)
    const x = box.x + (box.w - bw) / 2
    const card = bw < W - 1
    // A short wide capture alone in a frame leaves bands of the video's ground above and
    // below it (the videos of 30 Dec 2026): its card is made taller, on the page's own
    // colour, and the capture stands in the middle of it like a page with room around it.
    const short = card && whole && bh < box.h * 0.6 && bw > bh * 2
    const ch = short ? Math.min(box.h, bw * 0.5) : bh
    const cy = box.y + (box.h - ch) / 2
    const y = cy + (ch - bh) / 2
    ctx.save()
    ctx.globalAlpha *= ease(t / 0.5)
    if (card) {
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = 6 * u
      ctx.shadowOffsetY = 2 * u
      ctx.fillStyle = short ? edgeColour(scene.image, img) : '#ffffff'
      rounded(x, cy, bw, ch, 1.8 * u)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      rounded(x, cy, bw, ch, 1.8 * u)
      ctx.clip()
    }
    ctx.drawImage(img, view.sx, view.sy, view.sw, view.sh, x, y, bw, bh)
    ctx.restore()
  }

  /** The picture of the designed scene being drawn, and which scene it is of. */
  let pagePicture: { index: number; picture: CanvasImageSource } | null = null
  const drawScene = (scene: PageScene, index: number, at: number, last: boolean): void => {
    // The first frame of a video is its thumbnail and the first thing seen, so the first
    // scene starts part of the way into its arrival and gives that lead back within a second.
    const t = index === 0 && scene.kind !== 'page' ? at + 0.3 * (1 - clamp(at / 1.2)) : at
    const theme = themeOf(scene, index)
    // How this scene gives way to the next, and takes over from the one before (0 to 1).
    // A scene arrives the way the one before leaves, and leaves its own way when it has one.
    const change =
      (at < scene.seconds / 2 ? job.scenes[index - 1]?.leave : scene.leave) ??
      job.transition ??
      'fade'
    const moves = change !== 'fade' && change !== 'cut'
    // A push is quick: the cut falls in the middle of one move. A whip and a flash are quicker still.
    const span =
      change === 'push'
        ? 0.2
        : change === 'whip'
          ? 0.16
          : change === 'flash'
            ? 0.14
            : change === 'doors' || change === 'iris'
              ? 0.26
              : 0.3
    // Footage that carries on over the cut: nothing leaves and nothing arrives there.
    const stays = last || scene.joinsNext === true
    const came = index === 0 || scene.joinsPrev === true
    const out = stays || !moves ? 0 : clamp((t - (scene.seconds - span)) / span)
    const arriving = came || !moves ? 0 : 1 - clamp(t / span)
    if (moves) {
      ctx.fillStyle = c.dark
      ctx.fillRect(0, 0, W, H)
    }
    ctx.save()
    if (change === 'slide') ctx.translate(W * 0.22 * (arriving * arriving - out * out), 0)
    if (change === 'push') {
      // Leaving, it speeds up; arriving, it slows down from that same speed, the same way:
      // across a wide frame, up a tall one (the way a phone is swiped).
      const far = (tall ? H : W) * 0.6 * (arriving * arriving * arriving - out * out * out)
      ctx.translate(tall ? 0 : far, tall ? far : 0)
    }
    if (change === 'whip') {
      // Thrown sideways and stretched along the way, so the picture streaks; it lands dead still.
      const speed = arriving * arriving * arriving - out * out * out
      ctx.translate(W / 2 + W * 0.9 * speed, H / 2)
      ctx.scale(1 + 1.4 * Math.abs(speed), 1)
      ctx.translate(-W / 2, -H / 2)
    }
    if (change === 'zoom') {
      const k = 1 + 0.08 * out * out - 0.06 * arriving * arriving
      ctx.translate(W / 2, H / 2)
      ctx.scale(k, k)
      ctx.translate(-W / 2, -H / 2)
    }
    background(theme, scene.start + t)
    // A designed scene fills the frame itself and decides its own way in and out.
    // With a fade, a designed scene dips to the ground and the next comes up out of it: never a jump.
    const leaving =
      change !== 'fade'
        ? 1
        : scene.kind === 'page'
          ? Math.min(stays ? 1 : clamp((scene.seconds - t) / 0.18), came ? 1 : clamp(t / 0.18))
          : stays
            ? 1
            : clamp((scene.seconds - t) / 0.3)
    ctx.globalAlpha = leaving
    const top = margin + 7 * u
    // Captions get their own band, so they never cover a picture or a point.
    const bottom = H - margin - 4 * u - (scene.captions.length ? (tall ? 14 : 9) * u : 0)
    if (scene.kind !== 'outro' && scene.kind !== 'page') corner(theme)

    if (scene.kind === 'page') {
      // Footage under it (decisions §117.4): the clip fills the frame and the scene is laid over it.
      const under = clips[scene.clip]
      if (under) {
        const vw = under.videoWidth || W
        const vh = under.videoHeight || H
        const scale = Math.max(W / vw, H / vh)
        ctx.drawImage(under, (W - vw * scale) / 2, (H - vh * scale) / 2, vw * scale, vh * scale)
      }
      if (pagePicture && pagePicture.index === index) ctx.drawImage(pagePicture.picture, 0, 0, W, H)
      else {
        // The editor's preview doesn't run a scene's page: it says what will be there.
        const head = fit(scene.heading || 'Designed scene', inner, 2, 6 * u, 3.4 * u, 700)
        ctx.font = font(2.8 * u, 600)
        ctx.fillStyle = theme.mark
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        const y = H / 2 - (head.lines.length * head.size * 1.22) / 2
        ctx.fillText('DESIGNED SCENE', W / 2, y - 5 * u)
        const end = block(head.lines, W / 2, y, head.size, 700, theme.fg, 1, 'center')
        ctx.font = font(2.6 * u, 400)
        ctx.fillStyle = theme.sub
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillText('Drawn when the video is made', W / 2, end + 2 * u)
      }
    } else if (scene.kind === 'title') {
      const head = fit(scene.heading, inner, tall ? 5 : 3, (wide ? 11 : 10) * u, 5 * u, 800)
      const sub = scene.text ? fit(scene.text, inner * 0.9, 4, 4.2 * u, 3 * u, 400) : null
      const height =
        head.lines.length * head.size * 1.22 +
        (sub ? sub.lines.length * sub.size * 1.22 + 3 * u : 0)
      let y = (H - height) / 2
      ctx.fillStyle = theme.mark
      ctx.fillRect(margin, y - 4 * u, 14 * u * ease(t / 0.7), 1 * u)
      y = block(head.lines, margin, y, head.size, 800, theme.fg, t / 0.7)
      if (sub) block(sub.lines, margin, y + 3 * u, sub.size, 400, theme.sub, (t - 0.3) / 0.7)
    } else if (scene.kind === 'points') {
      // Measured first, so the heading and its points sit in the middle together.
      const head = scene.heading
        ? fit(scene.heading, inner, 2, (tall ? 7.4 : 6.4) * u, 4 * u, 800)
        : null
      const headH = head ? head.lines.length * head.size * 1.22 + 5 * u : 0
      const room = bottom - top - headH
      let size = (tall ? 5.6 : 4.8) * u
      let rows: string[][] = []
      for (; size >= 2.8 * u; size -= 0.2 * u) {
        ctx.font = font(size, 500)
        rows = scene.points.map((point) => wrap(point, inner - 5 * u).slice(0, 3))
        const needed = rows.reduce((sum, lines) => sum + lines.length * size * 1.22 + size * 0.9, 0)
        if (needed <= room) break
      }
      const pointsH = rows.reduce((sum, lines) => sum + lines.length * size * 1.22 + size * 0.9, 0)
      let y = Math.max(top, (H - headH - pointsH) / 2)
      if (head) y = block(head.lines, margin, y, head.size, 800, theme.fg, t / 0.6) + 5 * u
      const step = Math.min(0.9, Math.max(0.3, (scene.seconds - 1.6) / scene.points.length))
      rows.forEach((lines, i) => {
        const shown = (t - 0.5 - i * step) / 0.5
        ctx.save()
        ctx.globalAlpha *= ease(shown)
        ctx.fillStyle = theme.mark
        rounded(margin, y + size * 0.38, 1.6 * u, 1.6 * u, 0.4 * u)
        ctx.fill()
        ctx.restore()
        y = block(lines, margin + 5 * u, y, size, 500, theme.fg, shown) + size * 0.9
      })
    } else if (scene.kind === 'clip') {
      const video = clips[scene.clip]
      if (video) {
        // Fill the frame (cover), with a slow push-in; none when its footage carries on over a cut.
        const vw = video.videoWidth || W
        const vh = video.videoHeight || H
        const push = scene.joinsPrev || scene.joinsNext ? 0 : 0.03
        const scale = Math.max(W / vw, H / vh) * (1 + push * clamp(t / Math.max(scene.seconds, 1)))
        ctx.drawImage(video, (W - vw * scale) / 2, (H - vh * scale) / 2, vw * scale, vh * scale)
      }
      if (scene.heading || scene.text) {
        // A dark band at the bottom keeps the words readable over any picture.
        const band = ctx.createLinearGradient(0, H * 0.5, 0, H)
        band.addColorStop(0, 'rgba(0,0,0,0)')
        band.addColorStop(1, 'rgba(0,0,0,0.72)')
        ctx.fillStyle = band
        ctx.fillRect(0, H * 0.5, W, H * 0.5)
        const head = scene.heading ? fit(scene.heading, inner, 2, 6.4 * u, 3.6 * u, 800) : null
        const sub = scene.text ? fit(scene.text, inner, 2, 3.6 * u, 2.6 * u, 400) : null
        const height =
          (head ? head.lines.length * head.size * 1.22 : 0) +
          (sub ? sub.lines.length * sub.size * 1.22 + 1.5 * u : 0)
        let y = H - margin - (tall ? 16 : 9) * u - height - (scene.captions.length ? 8 * u : 0)
        if (head) y = block(head.lines, margin, y, head.size, 800, '#ffffff', t / 0.6)
        if (sub)
          block(
            sub.lines,
            margin,
            y + 1.5 * u,
            sub.size,
            400,
            'rgba(255,255,255,0.86)',
            (t - 0.2) / 0.6
          )
      }
    } else if (scene.kind === 'image' && scene.fill) {
      filled(scene, t, theme, bottom)
    } else if (scene.kind === 'image') {
      let y = top
      if (scene.heading) {
        const head = fit(scene.heading, inner, 2, 5.6 * u, 3.6 * u, 800)
        y = block(head.lines, W / 2, y, head.size, 800, theme.fg, t / 0.6, 'center') + 1.5 * u
      }
      if (scene.text) {
        const sub = fit(scene.text, inner * 0.9, 2, 3.4 * u, 2.6 * u, 400)
        y =
          block(sub.lines, W / 2, y, sub.size, 400, theme.sub, (t - 0.2) / 0.6, 'center') + 1.5 * u
      }
      picture(scene, t, y + 2 * u, bottom, (t - 0.25) / 0.8)
    } else if (scene.kind === 'quote') {
      const quote = fit(scene.text, inner * 0.92, tall ? 9 : 5, 6.4 * u, 3.6 * u, 600)
      const height = quote.lines.length * quote.size * 1.22 + (scene.by ? 7 * u : 0)
      let y = (H - height) / 2
      ctx.save()
      ctx.globalAlpha *= 0.28 * ease(t / 0.6)
      ctx.font = font(26 * u, 800)
      ctx.fillStyle = theme.mark
      ctx.textBaseline = 'top'
      ctx.textAlign = 'left'
      ctx.fillText('“', margin - 1.5 * u, y - 15 * u)
      ctx.restore()
      y = block(quote.lines, margin, y, quote.size, 600, theme.fg, t / 0.7)
      if (scene.by)
        block([`— ${scene.by}`], margin, y + 3 * u, 3.4 * u, 500, theme.sub, (t - 0.4) / 0.6)
    } else {
      const head = fit(scene.heading, inner, tall ? 4 : 2, 8.4 * u, 4.4 * u, 800)
      const sub = scene.text ? fit(scene.text, inner * 0.9, 3, 4 * u, 3 * u, 400) : null
      const logoH = logo ? 16 * u : 0
      const height =
        (logo ? logoH + 6 * u : 0) +
        head.lines.length * head.size * 1.22 +
        (sub ? sub.lines.length * sub.size * 1.22 + 2.5 * u : 0) +
        (scene.url ? 11 * u : 0)
      let y = (H - height) / 2
      if (logo) {
        const s = sizeOf(logo)
        const w = Math.min((s.w / s.h) * logoH, inner * 0.7)
        const h = (w / s.w) * s.h
        const pop = 0.9 + 0.1 * ease(t / 0.6)
        ctx.save()
        ctx.globalAlpha *= ease(t / 0.5)
        ctx.drawImage(logo, W / 2 - (w * pop) / 2, y + (logoH - h * pop) / 2, w * pop, h * pop)
        ctx.restore()
        y += logoH + 6 * u
      }
      y = block(head.lines, W / 2, y, head.size, 800, theme.fg, (t - 0.2) / 0.6, 'center')
      if (sub)
        y = block(
          sub.lines,
          W / 2,
          y + 2.5 * u,
          sub.size,
          400,
          theme.sub,
          (t - 0.4) / 0.6,
          'center'
        )
      if (scene.url) {
        const shown = ease((t - 0.7) / 0.5)
        ctx.save()
        ctx.globalAlpha *= shown
        ctx.font = font(3.6 * u, 700)
        const w = ctx.measureText(scene.url).width + 8 * u
        ctx.fillStyle = c.primary
        rounded(W / 2 - w / 2, y + 4 * u, w, 7 * u, 3.5 * u)
        ctx.fill()
        ctx.fillStyle = c.onPrimary
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(scene.url, W / 2, y + 7.6 * u)
        ctx.restore()
      }
    }
    ctx.globalAlpha = 1
    ctx.restore()
    if (change === 'slide' || change === 'zoom') {
      // Into the ground and out of it, so the change of scene is never a jump.
      ctx.globalAlpha = Math.max(out, arriving)
      ctx.fillStyle = c.dark
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
    if (change === 'doors' && (out > 0 || arriving > 0)) {
      // Two panels meet in the middle, then part: across a wide frame, down a tall one.
      const shut = ease(out > 0 ? out : arriving)
      ctx.fillStyle = c.primary
      if (tall) {
        ctx.fillRect(0, 0, W, (H / 2) * shut)
        ctx.fillRect(0, H - (H / 2) * shut, W, (H / 2) * shut)
      } else {
        ctx.fillRect(0, 0, (W / 2) * shut, H)
        ctx.fillRect(W - (W / 2) * shut, 0, (W / 2) * shut, H)
      }
    }
    if (change === 'iris' && (out > 0 || arriving > 0)) {
      // Everything outside a circle is covered; the circle closes to nothing, then opens.
      const open = 1 - ease(out > 0 ? out : arriving)
      ctx.fillStyle = c.dark
      ctx.beginPath()
      ctx.rect(0, 0, W, H)
      ctx.arc(W / 2, H / 2, Math.hypot(W, H) * 0.5 * open, 0, Math.PI * 2, true)
      ctx.fill('evenodd')
    }
    if (change === 'flash' && (out > 0 || arriving > 0)) {
      const white = out > 0 ? out * out : arriving * arriving
      ctx.globalAlpha = Math.min(1, white)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
    if (change === 'wipe' && (out > 0 || arriving > 0)) {
      // A panel in the brand colour covers the frame from the left, then leaves to the right.
      ctx.fillStyle = c.primary
      if (out > 0) ctx.fillRect(0, 0, W * ease(out), H)
      else ctx.fillRect(W * ease(1 - arriving), 0, W, H)
    }

    // Captions: what is being said, for people watching without sound.
    const now = scene.start + t
    const caption = scene.captions.find((cap) => now >= cap.from && now < cap.to)
    if (caption) {
      const style = job.captionStyle ?? 'box'
      const boxed = style === 'box' || style === 'plain'
      const weight = style === 'pop' ? 800 : style === 'follow' ? 700 : 600
      const shout = style === 'pop'
      // The word being said, in the box: the accent colour when it is light enough to read there.
      const bright = (hex: string): boolean => {
        const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
        return (
          !!m &&
          (0.2126 * parseInt(m[1], 16) +
            0.7152 * parseInt(m[2], 16) +
            0.0722 * parseInt(m[3], 16)) /
            255 >
            0.45
        )
      }
      const highlight = bright(c.accent) ? c.accent : bright(c.primary) ? c.primary : '#ffd54a'
      const words = (
        caption.words ?? [{ text: caption.text, from: caption.from, to: caption.to }]
      ).map((w) => ({ ...w, text: shout ? w.text.toUpperCase() : w.text }))
      // As large as fits on two lines, word by word, so each word can be drawn on its own.
      const widest = inner - (boxed ? 5 * u : 0)
      let size = (boxed ? 3.5 : 4.6) * u
      let lines: { words: typeof words; width: number }[]
      let gap = 0
      for (; ; size -= Math.max(1, size / 24)) {
        ctx.font = font(size, weight)
        gap = ctx.measureText(' ').width * (shout ? 1.5 : 1)
        lines = []
        for (const word of words) {
          const width = ctx.measureText(word.text).width
          const line = lines[lines.length - 1]
          if (line && line.width + gap + width <= widest) {
            line.words.push(word)
            line.width += gap + width
          } else lines.push({ words: [word], width })
        }
        if ((lines.length <= 2 && lines.every((l) => l.width <= widest)) || size <= 2.6 * u) break
      }
      const lineH = size * (shout ? 1.45 : 1.3)
      const boxH = lines.length * lineH + 2.4 * u
      const boxW = Math.max(...lines.map((l) => l.width)) + 5 * u
      const by = H - (tall ? 16 : 9) * u - boxH
      // A style with no box still gets a soft dark plate over a picture, a clip or a designed
      // scene: a screenshot has words of its own, and an edge alone is lost among them.
      const busy = scene.kind === 'page' || scene.kind === 'image' || scene.kind === 'clip'
      if (boxed || busy) {
        ctx.fillStyle = boxed ? 'rgba(10,12,16,0.72)' : 'rgba(10,12,16,0.62)'
        rounded(W / 2 - boxW / 2, by, boxW, boxH, 1.6 * u)
        ctx.fill()
      }
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      lines.forEach((line, row) => {
        let x = W / 2 - line.width / 2
        const y = by + 1.2 * u + row * lineH + lineH / 2
        for (const word of line.words) {
          const width = ctx.measureText(word.text).width
          const said = now >= word.from
          const saying = said && now < word.to
          if (style === 'pop' && saying) {
            ctx.fillStyle = c.primary
            rounded(
              x - 0.9 * u,
              y - lineH / 2 + 0.15 * u,
              width + 1.8 * u,
              lineH - 0.3 * u,
              0.8 * u
            )
            ctx.fill()
          }
          if (!boxed) {
            // No box behind it: a dark edge keeps it readable on any picture.
            ctx.strokeStyle = 'rgba(10,12,16,0.85)'
            ctx.lineWidth = size * 0.16
            ctx.globalAlpha = style === 'follow' && !said ? 0.55 : 1
            if (!(style === 'pop' && saying)) ctx.strokeText(word.text, x, y)
          }
          ctx.fillStyle =
            style === 'box' && saying
              ? highlight
              : style === 'pop' && saying
                ? c.onPrimary
                : '#ffffff'
          ctx.fillText(word.text, x, y)
          ctx.globalAlpha = 1
          x += width + gap
        }
      })
    }

    // How far along the video is.
    ctx.fillStyle = theme === themes.brand ? c.onPrimary : c.primary
    ctx.globalAlpha = 0.9
    ctx.fillRect(0, H - 0.7 * u, W * clamp(now / job.seconds), 0.7 * u)
    ctx.globalAlpha = 1
  }

  return {
    async seek(index, t) {
      const scene = job.scenes[index]
      if (!scene) return
      if (scene.clip >= 0) await seekClip(scene, t)
      if (scene.kind === 'page' && shot) {
        const picture = await shot(index, t)
        const old = pagePicture?.picture
        // The same picture may be handed over again while a newer one is on its way.
        if (old && old !== picture && 'close' in old && typeof old.close === 'function') old.close()
        pagePicture = picture ? { index, picture } : null
      }
    },
    draw(index, t) {
      const scene = job.scenes[index]
      if (scene) drawScene(scene, index, t, index === job.scenes.length - 1)
    }
  }
}
