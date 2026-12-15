/**
 * The geometry of "Ask about the screen" (decisions §80): the overlay shows
 * a picture of one display at its full pixels, in a window measured in the
 * system's points. These turn a drag in the window into a part of the picture,
 * and say how big the picture sent to the chat is.
 */

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** The longest side of a picture sent to the chat: readable, and a fixed cost for the model. */
export const MAX_CROP_SIDE = 2000
/** A drag smaller than this, in points, is a click, not a choice. */
export const MIN_CROP = 8

/** The rectangle between two points, whichever way the drag went. */
export function rectBetween(a: { x: number; y: number }, b: { x: number; y: number }): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y)
  }
}

/** A rectangle kept inside the window's area. */
export function clampRect(r: Rect, width: number, height: number): Rect {
  const x = Math.max(0, Math.min(r.x, width))
  const y = Math.max(0, Math.min(r.y, height))
  return {
    x,
    y,
    width: Math.max(0, Math.min(r.x + r.width, width) - x),
    height: Math.max(0, Math.min(r.y + r.height, height) - y)
  }
}

/** A rectangle in window points as whole pixels of the picture behind it. */
export function toPicture(r: Rect, scaleX: number, scaleY: number): Rect {
  const x = Math.floor(r.x * scaleX)
  const y = Math.floor(r.y * scaleY)
  return {
    x,
    y,
    width: Math.max(1, Math.round((r.x + r.width) * scaleX) - x),
    height: Math.max(1, Math.round((r.y + r.height) * scaleY) - y)
  }
}

/** The size of the picture sent: the crop's own pixels, scaled down to MAX_CROP_SIDE at most. */
export function outputSize(
  width: number,
  height: number,
  max = MAX_CROP_SIDE
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  }
}
