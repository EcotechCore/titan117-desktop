/**
 * What Titan shows on the screen while a task uses desktop apps (decisions §92.3, §92.4):
 * the companion's state and the drawings, kept as one scene and handed to the overlay.
 *
 * Nothing here can act, and nothing here reads the screen. It only says what to draw. The
 * main process checks every scene again before it reaches the overlay's page.
 */
import {
  MAX_MARKS,
  type Companion,
  type CompanionState,
  type OverlayMark,
  type OverlayScene,
  type ScreenPoint
} from '../../../shared/screen-overlay'
import type { ComputerOverlayMode } from '../../../shared/protocol'

/** How long the tick stays where a task ended, and how long an error's sentence stays. */
export const DONE_SHOWS_MS = 2500
export const ERROR_SHOWS_MS = 6000

export const PAUSED_FOR_CARD = 'Waiting for your answer in Titan117'
export const PAUSED_TOOK_OVER = 'Paused: you took over. Answer on the bar or in Titan117'
/** Said instead while the task goes on by itself once the user's hands are off (decisions §99). */
export const PAUSED_CONTINUING = 'Paused, continuing in 1.5 s… (Esc twice to stop)'
export const ENDED_IN_ERROR = 'Something went wrong, so Titan stopped. The task says what.'

export interface CompanionShow {
  /** A task started using desktop apps (true) or let go of them (false). */
  task(on: boolean): void
  /** The model is reading or planning. */
  thinking(): void
  /** About to act at this spot of the screen (the screen's own pixels); without one, where it last was. */
  working(at?: ScreenPoint): void
  /** Waiting for the user: a card, or they took over. Counted, so two cards at once need two answers. */
  paused(on: boolean, text?: string): void
  /** The user took over the mouse or keyboard (true) or let Titan go on (false). `text`: what it says meanwhile. */
  tookOver(on: boolean, text?: string): void
  /** What the talk key heard for the task that is running (decisions §99), shown until it ends. */
  heard(words: string | null): void
  /** The talk key is recording (decisions §92.7). */
  listening(on: boolean): void
  /** The task ended: a tick where it ended, one plain sentence for an error, nothing when the user stopped it. */
  ended(how: 'done' | 'error' | 'stopped'): void
  /** The drawings of "Show me how" and the marks of "Show me first": all of them, each time. */
  draw(marks: OverlayMark[]): void
  /** What is on the screen now. */
  scene(): OverlayScene
  /** Whether anything may be drawn at all (Settings → Computer use). */
  allowed(): boolean
  /** The setting changed. */
  refresh(): void
  close(): void
}

export function createCompanion(deps: {
  emit(scene: OverlayScene): void
  mode(): ComputerOverlayMode
  /** Tests: the clock's timers. */
  later?(run: () => void, ms: number): () => void
}): CompanionShow {
  const later =
    deps.later ??
    ((run, ms) => {
      const timer = setTimeout(run, ms)
      timer.unref?.()
      return () => clearTimeout(timer)
    })
  let inTask = false
  let state: CompanionState | null = null
  let at: ScreenPoint | null = null
  let text: string | null = null
  let waits = 0
  let took = false
  let tookText: string | null = null
  let heardWords: string | null = null
  let listens = false
  let cardText: string | null = null
  let marks: OverlayMark[] = []
  let cancel: (() => void) | null = null
  /** Nothing is on the screen until something is said. */
  let last = JSON.stringify({ companion: null, marks: [] })

  function scene(): OverlayScene {
    const mode = deps.mode()
    if (mode === 'off') return { companion: null, marks: [] }
    let companion: Companion | null = null
    if (listens) companion = { state: 'listening' }
    else if (state && inTask && (took || waits > 0))
      companion = {
        state: 'paused',
        ...(at ? { at } : {}),
        text: waits > 0 ? (cardText ?? PAUSED_FOR_CARD) : (tookText ?? PAUSED_TOOK_OVER)
      }
    else if (state) companion = { state, ...(at ? { at } : {}), ...(text ? { text } : {}) }
    // No task: out of the way, and only when the user asked to always see it.
    else if (mode === 'always') companion = { state: 'idle' }
    // What Titan heard stays for as long as the task runs.
    if (companion && inTask && heardWords && companion.state !== 'listening')
      companion.heard = heardWords
    return { companion, marks }
  }

  function show(): void {
    const next = scene()
    const key = JSON.stringify(next)
    if (key === last) return
    last = key
    deps.emit(next)
  }

  function settle(next: CompanionState | null, words: string | null = null): void {
    cancel?.()
    cancel = null
    state = next
    text = words
    show()
  }

  return {
    task(on) {
      if (on === inTask) return
      inTask = on
      waits = 0
      took = false
      tookText = null
      if (!on) heardWords = null
      if (on) {
        at = null
        settle('thinking')
      } else if (state !== 'done' && state !== 'error') settle(null)
    },
    thinking() {
      if (inTask) settle('thinking')
    },
    working(spot) {
      if (!inTask) return
      if (spot) at = { x: Math.round(spot.x), y: Math.round(spot.y) }
      settle('working')
    },
    paused(on, words) {
      if (!inTask) return
      if (on) {
        waits++
        cardText = words ?? null
      } else if (waits > 0) waits--
      show()
    },
    tookOver(on, words) {
      if (!inTask) return
      took = on
      tookText = on ? (words ?? null) : null
      show()
    },
    heard(words) {
      heardWords = words?.trim() ? words.trim() : null
      show()
    },
    listening(on) {
      listens = on
      show()
    },
    ended(how) {
      inTask = false
      waits = 0
      took = false
      tookText = null
      heardWords = null
      if (how === 'stopped') {
        settle(null)
        at = null
        return
      }
      settle(how, how === 'error' ? ENDED_IN_ERROR : null)
      cancel = later(
        () => {
          cancel = null
          if (inTask) return
          state = null
          text = null
          at = null
          show()
        },
        how === 'error' ? ERROR_SHOWS_MS : DONE_SHOWS_MS
      )
    },
    draw(next) {
      marks = next.slice(0, MAX_MARKS)
      show()
    },
    scene,
    allowed: () => deps.mode() !== 'off',
    refresh: show,
    close() {
      cancel?.()
      cancel = null
    }
  }
}
