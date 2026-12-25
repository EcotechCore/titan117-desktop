/**
 * "Fix this scene" and hand edits in the timeline editor (decisions §111.6,
 * §111.7), out of React: where the picture sits in its box, the part of the
 * frame a drag marks, which text a click lands on, the hand edits of a
 * designed scene, and putting a proposed scene in the video.
 */
import type { Scene, SceneEdit, TextBox, VideoFix } from '../../shared/video'

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}
/** A part of the frame: left, top, width, height, each 0 to 1. */
export type Part = [number, number, number, number]

/** Where the picture is drawn inside its box: as large as fits, in the middle. */
export function pictureRect(
  box: { width: number; height: number },
  frame: { width: number; height: number },
  inset = 12
): Rect {
  const w = Math.max(0, box.width - inset * 2)
  const h = Math.max(0, box.height - inset * 2)
  const scale = Math.min(w / frame.width, h / frame.height) || 0
  const width = frame.width * scale
  const height = frame.height * scale
  return { left: inset + (w - width) / 2, top: inset + (h - height) / 2, width, height }
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v))

/** The part of the frame between two points of a drag; null when it is only a click. */
export function dragPart(
  from: { x: number; y: number },
  to: { x: number; y: number },
  picture: Rect
): Part | null {
  if (picture.width <= 0 || picture.height <= 0) return null
  const fx = (x: number): number => clamp((x - picture.left) / picture.width)
  const fy = (y: number): number => clamp((y - picture.top) / picture.height)
  const left = Math.min(fx(from.x), fx(to.x))
  const top = Math.min(fy(from.y), fy(to.y))
  const width = Math.abs(fx(to.x) - fx(from.x))
  const height = Math.abs(fy(to.y) - fy(from.y))
  // A few pixels of movement is a click with an unsteady hand.
  if (width * picture.width < 6 || height * picture.height < 6) return null
  const round = (v: number): number => Math.round(v * 1000) / 1000
  return [round(left), round(top), round(width), round(height)]
}

/** The text under a point of the frame (each 0 to 1): the smallest piece there. */
export function textAt(
  boxes: TextBox[],
  x: number,
  y: number,
  frame: { width: number; height: number }
): TextBox | null {
  const px = x * frame.width
  const py = y * frame.height
  const pad = frame.width * 0.006
  return (
    boxes
      .filter(
        ({ box: [bx, by, bw, bh], opacity }) =>
          opacity > 0.3 &&
          px >= bx - pad &&
          px <= bx + bw + pad &&
          py >= by - pad &&
          py <= by + bh + pad
      )
      .sort((a, b) => a.box[2] * a.box[3] - b.box[2] * b.box[3])[0] ?? null
  )
}

/** What names a piece of text for a hand edit: its tag, the words it was written with, which one. */
export interface EditTarget {
  tag: string
  was: string
  nth: number
}

export function targetOf(box: TextBox): EditTarget {
  return { tag: box.tag.split(/[.#]/)[0], was: box.was || box.text, nth: box.nth }
}

const same = (a: EditTarget, b: EditTarget): boolean =>
  a.tag === b.tag && a.was === b.was && a.nth === b.nth

export function editOf(edits: SceneEdit[] | undefined, target: EditTarget): SceneEdit | null {
  return edits?.find((e) => same(e, target)) ?? null
}

/** The scene's hand edits with one piece of text changed. An edit that changes nothing is left out. */
export function setEdit(
  edits: SceneEdit[] | undefined,
  target: EditTarget,
  patch: Partial<Pick<SceneEdit, 'text' | 'dx' | 'dy' | 'scale'>> | null
): SceneEdit[] {
  const rest = (edits ?? []).filter((e) => !same(e, target))
  if (!patch) return rest
  const next: SceneEdit = { ...(editOf(edits, target) ?? target), ...patch }
  if (next.text !== undefined && (!next.text.trim() || next.text.trim() === target.was))
    delete next.text
  const round = (v: number): number => Math.round(v * 100) / 100
  if (next.dx !== undefined) next.dx = round(Math.min(100, Math.max(-100, next.dx)))
  if (next.dy !== undefined) next.dy = round(Math.min(100, Math.max(-100, next.dy)))
  if (next.scale !== undefined) next.scale = round(Math.min(4, Math.max(0.25, next.scale)))
  if (!next.dx) delete next.dx
  if (!next.dy) delete next.dy
  if (next.scale === 1) delete next.scale
  const changes =
    next.text !== undefined ||
    next.dx !== undefined ||
    next.dy !== undefined ||
    next.scale !== undefined
  return changes ? [...rest, next] : rest
}

/** Hand edits whose text the scene no longer shows anywhere (after a rewrite). */
export function lostEdits(edits: SceneEdit[] | undefined, boxes: TextBox[]): SceneEdit[] {
  return (edits ?? []).filter((e) => !boxes.some((b) => same(targetOf(b), e)))
}

/**
 * Put a proposed scene in the video: where the scene the user pointed at is
 * now (it may have been moved since), or null when it is no longer there.
 */
export function applyFix(
  scenes: Scene[],
  fix: VideoFix
): { scenes: Scene[]; index: number } | null {
  if (!fix.proposal) return null
  const before = JSON.stringify(fix.before)
  let index = scenes.findIndex((s) => JSON.stringify(s) === before)
  // Reworded since by hand: still the same scene if it sits where it did and is of the same kind.
  if (index < 0 && scenes[fix.scene]?.kind === fix.before.kind) index = fix.scene
  if (index < 0) return null
  const proposal = fix.proposal
  // Hand edits made while the agent worked stay with the scene.
  const now = scenes[index]
  const kept =
    proposal.kind === 'page' && now.kind === 'page' && now.edits?.length
      ? { ...proposal, edits: now.edits }
      : proposal
  return { scenes: scenes.map((s, i) => (i === index ? kept : s)), index }
}

/** A moment as the fix form says it: "2.4 s". */
export function momentLabel(t: number): string {
  return `${(Math.round(t * 10) / 10).toFixed(1)} s`
}
