// The timeline editor's logic (15.15; decisions §63), kept out of React so it
// can be tested: undo and redo, moving, trimming and removing scenes, where a
// dragged block lands, and the ruler. A video is the same plain data the
// engine draws (src/shared/video.ts); nothing here touches the screen.
import {
  DEFAULT_SECONDS,
  SCENE_KINDS,
  FPS,
  MAX_SCENE,
  MAX_SCENES,
  MAX_SECONDS,
  MIN_SCENE,
  scenesIn,
  type Scene,
  type TimedScene,
  type VideoFormat,
  type VideoProject,
  type VideoSpec
} from '../../shared/video'

// ---------------------------------------------------------------- undo

export interface History<T> {
  past: T[]
  present: T
  future: T[]
}

export const HISTORY_LIMIT = 100

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] }
}

/** A change the user can undo. The same value again changes nothing. */
export function commit<T>(history: History<T>, next: T): History<T> {
  if (next === history.present) return history
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: []
  }
}

/**
 * The same change, carried on (typing in one field, dragging one edge): the
 * present is replaced, so one Ctrl Z takes back the whole of it.
 */
export function amend<T>(history: History<T>, next: T): History<T> {
  if (!history.past.length) return commit(history, next)
  return { past: history.past, present: next, future: [] }
}

export function undo<T>(history: History<T>): History<T> {
  if (!history.past.length) return history
  return {
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1],
    future: [history.present, ...history.future]
  }
}

export function redo<T>(history: History<T>): History<T> {
  if (!history.future.length) return history
  return {
    past: [...history.past, history.present],
    present: history.future[0],
    future: history.future.slice(1)
  }
}

// ---------------------------------------------------------------- scenes

export const KIND_LABEL: Record<Scene['kind'], string> = {
  title: 'Title',
  points: 'Points',
  image: 'Picture',
  clip: 'Clip',
  quote: 'Quote',
  outro: 'Outro',
  page: 'Designed'
}

/** The kinds a person adds by hand; a designed scene is written by the Video maker. */
export const HAND_KINDS = SCENE_KINDS.filter((kind) => kind !== 'page')

/** A scene's length, kept to what a video allows, in tenths of a second. */
export function clampSeconds(seconds: number): number {
  const safe = Number.isFinite(seconds) ? seconds : MIN_SCENE
  return Math.min(MAX_SCENE, Math.max(MIN_SCENE, Math.round(safe * 10) / 10))
}

/** Move the scene at `from` so it ends up at `to`. */
export function moveScene(scenes: Scene[], from: number, to: number): Scene[] {
  const target = Math.max(0, Math.min(scenes.length - 1, to))
  if (from === target || from < 0 || from >= scenes.length) return scenes
  const next = [...scenes]
  const [scene] = next.splice(from, 1)
  next.splice(target, 0, scene)
  return next
}

/** Change how long a scene lasts (dragging its right edge). */
export function resizeScene(scenes: Scene[], index: number, seconds: number): Scene[] {
  const scene = scenes[index]
  const clamped = clampSeconds(seconds)
  if (!scene || scene.seconds === clamped) return scenes
  return scenes.map((s, i) => (i === index ? { ...s, seconds: clamped } : s))
}

/**
 * Trim a clip from its start (dragging its left edge): `delta` seconds later
 * in the footage, and that much shorter, so its end stays where it was. A
 * negative `delta` gives footage back. Only clips have a start to trim.
 */
export function trimClipStart(scenes: Scene[], index: number, delta: number): Scene[] {
  const scene = scenes[index]
  if (!scene || scene.kind !== 'clip') return scenes
  const least = Math.max(-scene.from, scene.seconds - MAX_SCENE)
  const most = scene.seconds - MIN_SCENE
  const by = Math.round(Math.min(most, Math.max(least, delta)) * 10) / 10
  if (!by) return scenes
  const from = Math.max(0, Math.round((scene.from + by) * 10) / 10)
  const seconds = clampSeconds(scene.seconds - by)
  return scenes.map((s, i) => (i === index ? { ...scene, from, seconds } : s))
}

export function removeScene(scenes: Scene[], index: number): Scene[] {
  if (index < 0 || index >= scenes.length) return scenes
  return scenes.filter((_, i) => i !== index)
}

export function insertScene(scenes: Scene[], at: number, scene: Scene): Scene[] {
  if (scenes.length >= MAX_SCENES) return scenes
  const index = Math.max(0, Math.min(scenes.length, at))
  return [...scenes.slice(0, index), scene, ...scenes.slice(index)]
}

export function duplicateScene(scenes: Scene[], index: number): Scene[] {
  const scene = scenes[index]
  return scene ? insertScene(scenes, index + 1, { ...scene }) : scenes
}

/**
 * Cut a clip scene in two `at` seconds into it (decisions §117.4): the second
 * half starts in the clip where the first ends, and keeps the clip's sound the
 * same way. The words on it and what is said stay with the first half. Nothing
 * changes when either half would be shorter than a scene may be.
 */
export function splitClip(scenes: Scene[], index: number, at: number): Scene[] {
  const scene = scenes[index]
  if (!scene || scene.kind !== 'clip' || scenes.length >= MAX_SCENES) return scenes
  const first = Math.round(at * 10) / 10
  const rest = Math.round((scene.seconds - first) * 10) / 10
  if (first < MIN_SCENE || rest < MIN_SCENE) return scenes
  return [
    ...scenes.slice(0, index),
    { ...scene, seconds: first },
    {
      ...scene,
      from: Math.round((scene.from + first) * 100) / 100,
      seconds: rest,
      heading: '',
      text: '',
      say: ''
    },
    ...scenes.slice(index + 1)
  ]
}

/** Change a scene's words or settings; its kind stays. */
export function patchScene(scenes: Scene[], index: number, patch: Partial<Scene>): Scene[] {
  const scene = scenes[index]
  if (!scene) return scenes
  const next = { ...scene, ...patch, kind: scene.kind } as Scene
  if (JSON.stringify(next) === JSON.stringify(scene)) return scenes
  return scenes.map((s, i) => (i === index ? next : s))
}

/** A new scene of a kind, with words to replace. */
export function newScene(kind: Scene['kind']): Scene {
  const seconds = DEFAULT_SECONDS[kind]
  switch (kind) {
    case 'title':
      return { kind, heading: 'A new title', text: '', seconds, say: '' }
    case 'points':
      return { kind, heading: '', points: ['First point'], seconds, say: '' }
    case 'image':
      return { kind, image: '', heading: '', text: '', frame: 'browser', seconds, say: '' }
    case 'clip':
      return { kind, video: '', from: 0, heading: '', text: '', seconds, say: '' }
    case 'quote':
      return { kind, text: 'What a customer said', by: '', seconds, say: '' }
    case 'page':
      return {
        kind,
        html: '<main></main>',
        images: [],
        heading: 'Designed scene',
        seconds,
        say: ''
      }
    default:
      return { kind: 'outro', heading: 'Get in touch', text: '', url: '', seconds, say: '' }
  }
}

/** The words that name a scene on its block. */
export function sceneLabel(scene: Scene): string {
  const file = (path: string): string => path.split(/[\\/]/).pop() ?? ''
  switch (scene.kind) {
    case 'points':
      return scene.heading || scene.points[0] || ''
    case 'quote':
      return scene.text
    case 'image':
      return scene.heading || scene.text || file(scene.image)
    case 'clip':
      return scene.heading || scene.text || file(scene.video)
    default:
      return scene.heading
  }
}

/** Why a scene can't be saved yet, or null. The engine checks the same things. */
export function sceneProblem(scene: Scene): string | null {
  switch (scene.kind) {
    case 'title':
      return scene.heading.trim() ? null : 'A title needs a heading.'
    case 'points':
      return scene.points.some((p) => p.trim()) ? null : 'Give one to five points.'
    case 'image':
      return /\.(png|jpe?g|webp)$/i.test(scene.image.trim())
        ? null
        : 'Give a PNG, JPEG or WebP picture in the folders Titan117 may use.'
    case 'clip':
      return /\.(mp4|m4v|webm)$/i.test(scene.video.trim())
        ? null
        : 'Give an MP4 or WebM video in the folders Titan117 may use.'
    case 'quote':
      return scene.text.trim() ? null : 'A quote needs its text.'
    default:
      return scene.heading.trim() ? null : 'An outro needs a heading (the call to action).'
  }
}

/** What stops the whole video from being saved or made, in the order to fix it. */
export function projectProblems(project: VideoProject, timed: TimedScene[]): string[] {
  const out: string[] = []
  if (!project.scenes.length) out.push('A video needs at least one scene.')
  if (project.scenes.length > MAX_SCENES) out.push(`A video has at most ${MAX_SCENES} scenes.`)
  project.scenes.forEach((scene, i) => {
    const problem = sceneProblem(scene)
    if (problem) out.push(`Scene ${i + 1}: ${problem}`)
  })
  const asked = project.scenes.reduce((sum, s) => sum + s.seconds, 0)
  if (asked > MAX_SECONDS)
    out.push(`That is ${Math.round(asked)} seconds; a video is at most ${MAX_SECONDS}.`)
  else if (totalSeconds(timed) > MAX_SECONDS + 60)
    out.push('With its voiceover the video is too long. Shorten what is said.')
  return out
}

/** The words the system voice reads for each scene, or null when it says nothing. */
export function voiceTexts(project: VideoProject): (string | null)[] {
  return project.scenes.map((scene) => {
    const say = scene.say.replace(/\s+/g, ' ').trim().slice(0, 600)
    return project.voiceover && say ? say : null
  })
}

/** The video in one shape, as the engine draws it. */
export function specOf(project: VideoProject, format: VideoFormat): VideoSpec {
  return {
    title: project.title,
    format,
    // An upright video shows a capture's phone twin, as the build does (decisions §117.1).
    scenes: scenesIn(project.scenes, format),
    voiceover: project.voiceover,
    captions: project.captions,
    look: project.look
  }
}

// ---------------------------------------------------------------- the timeline

export function totalSeconds(timed: TimedScene[]): number {
  const last = timed[timed.length - 1]
  return last ? last.start + last.seconds : 0
}

/** The scene showing at `t`, and how far into it. The very end belongs to the last scene. */
export function sceneAt(timed: TimedScene[], t: number): { index: number; t: number } {
  if (!timed.length) return { index: -1, t: 0 }
  let index = timed.length - 1
  for (let i = 0; i < timed.length; i++)
    if (t < timed[i].start + timed[i].seconds - 1e-6) {
      index = i
      break
    }
  const scene = timed[index]
  return { index, t: Math.max(0, Math.min(scene.seconds, t - scene.start)) }
}

/** A time kept inside the video, on a whole frame. */
export function clampTime(t: number, total: number): number {
  const safe = Number.isFinite(t) ? t : 0
  return Math.max(0, Math.min(total, Math.round(safe * FPS) / FPS))
}

export const MIN_ZOOM = 8
export const MAX_ZOOM = 240

/** Pixels per second that show the whole video in `width` pixels. */
export function fitZoom(total: number, width: number): number {
  if (total <= 0 || width <= 0) return 60
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, width / total))
}

export interface Block {
  index: number
  x: number
  width: number
}

export function blocksOf(timed: TimedScene[], zoom: number): Block[] {
  return timed.map((t, index) => ({ index, x: t.start * zoom, width: t.seconds * zoom }))
}

/**
 * Where a dragged scene lands: its place among the others when its middle is
 * at `middle` seconds. The index it will have after the move.
 */
export function dropIndex(timed: TimedScene[], dragged: number, middle: number): number {
  let index = 0
  timed.forEach((t, i) => {
    if (i !== dragged && t.start + t.seconds / 2 < middle) index++
  })
  return index
}

/** Where the line that shows a drop is drawn, in seconds. */
export function dropMark(timed: TimedScene[], dragged: number, target: number): number {
  const others = timed.filter((_, i) => i !== dragged)
  if (!others.length) return 0
  if (target >= others.length) {
    const last = others[others.length - 1]
    return last.start + last.seconds
  }
  return others[target].start
}

/** The ruler's marks: far enough apart to read, on round numbers of seconds. */
export function rulerTicks(total: number, zoom: number): { t: number; label: string }[] {
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60]
  const step = steps.find((s) => s * zoom >= 64) ?? 60
  const ticks: { t: number; label: string }[] = []
  for (let t = 0; t <= total + 1e-6; t += step) ticks.push({ t, label: clock(t) })
  return ticks
}

/** 75.5 seconds as "1:15.5"; whole seconds without the tenth. */
export function clock(t: number): string {
  const tenths = Math.max(0, Math.round(t * 10))
  const minutes = Math.floor(tenths / 600)
  const seconds = Math.floor((tenths % 600) / 10)
  const tenth = tenths % 10
  return `${minutes}:${String(seconds).padStart(2, '0')}${tenth ? `.${tenth}` : ''}`
}

/** "4 s" or "4.5 s", for a block's length. */
export function seconds(value: number): string {
  return `${Math.round(value * 10) / 10} s`
}
