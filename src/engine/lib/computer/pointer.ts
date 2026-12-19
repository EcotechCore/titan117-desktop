/**
 * Pointer tolerance (decisions §100.12): when the user's own hand on the mouse pauses a
 * task. The helper decides it in its mouse hook (`helper/computer/Program.cs`, `Moved`);
 * this is the same rule, kept here so it is tested and so the two never drift apart.
 *
 * Standard: the pointer travelled more than 30 pixels (across plus down) within 0.6 s, so
 * a bumped desk doesn't pause a task but a real move does.
 * Assistive: at least three moves within 0.5 s that travel 72 pixels in a straight line, so
 * a head pointer's, an eye tracker's or a gamepad's drift never pauses a task while a
 * deliberate move does. Translated from freefall's PointerTolerance (MIT; see SOURCES.md).
 *
 * A click, the wheel or a key takes over in both.
 */
import type { ComputerPointer } from '../../../shared/protocol'

export const STANDARD_WINDOW_MS = 600
export const STANDARD_TRAVEL = 30
export const ASSISTIVE_WINDOW_MS = 500
export const ASSISTIVE_MOVES = 3
export const ASSISTIVE_TRAVEL = 72

export type PointerEvent =
  | { kind: 'move'; x: number; y: number; at: number }
  | { kind: 'click' | 'wheel' | 'key'; at: number }

export class PointerWatch {
  private start: { x: number; y: number; at: number } | null = null
  private moves = 0

  constructor(readonly tolerance: ComputerPointer) {}

  /** Whether this event of the user's own is taking over (the task pauses). */
  see(e: PointerEvent): boolean {
    if (e.kind !== 'move') return true
    const window = this.tolerance === 'assistive' ? ASSISTIVE_WINDOW_MS : STANDARD_WINDOW_MS
    if (!this.start || e.at - this.start.at > window) {
      this.start = { x: e.x, y: e.y, at: e.at }
      this.moves = 1
      return false
    }
    this.moves++
    const dx = e.x - this.start.x
    const dy = e.y - this.start.y
    if (this.tolerance === 'standard') return Math.abs(dx) + Math.abs(dy) > STANDARD_TRAVEL
    return this.moves >= ASSISTIVE_MOVES && Math.hypot(dx, dy) >= ASSISTIVE_TRAVEL
  }
}
