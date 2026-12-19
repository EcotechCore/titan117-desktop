/**
 * Titan on the screen (decisions §92.4): a small panel with Titan's own mark, the one the
 * app's toolbar wears (the bloub engine, MIT, see SOURCES.md), the state in words with a
 * cue of its own shape, one line on what it is doing, and while a task runs "Esc twice to
 * stop". It is a drawing: nothing here listens to the mouse or the keyboard, so it holds no
 * button. Stop is the bar's, and Esc twice.
 */
import { BotEngine } from '../avatar/bloub/engine'
import type { StateId } from '../avatar/bloub/states'
import { faceOf } from '../avatar/look'
import { mountFrame } from '../avatar/paint'
import { canStop, SCREEN_DOING, STATE_WORDS } from '../computer-panel-lib'
import type { Companion, CompanionState, ScreenPoint } from '../../../shared/screen-overlay'

/**
 * Titan's mark on the screen: the Azure accent's solid (docs/notes/design.md §2.2), as the
 * gradient replaced tomato where Titan acts. The painter fills a flat colour, not a gradient.
 */
const AZURE = '#2f7cf6'
const SVG = 'http://www.w3.org/2000/svg'

/** What the mark does in each state: the engine's own states. */
const MARK: Record<CompanionState, StateId> = {
  idle: 'idle',
  listening: 'wide',
  thinking: 'thinking',
  working: 'idle',
  paused: 'notify',
  error: 'alert',
  done: 'wink'
}

/** A state always has words as well as a look (design.md §1.6). */
export const SAYS = STATE_WORDS

/** How far from the spot the mark sits, so it never covers what it points at. */
const OFFSET = 16
const MARK_SIZE = 40
/** Out of the way: the corner over the taskbar's clock. */
const DOCK = { right: 28, bottom: 96 }

export interface CompanionView {
  show(companion: Companion | null, pointer: ScreenPoint): void
  /** The pointer moved: a companion with no spot of its own stays near it. */
  pointer(at: ScreenPoint): void
  destroy(): void
}

export function mountCompanion(document: Document, root: HTMLElement): CompanionView {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  const spot = document.createElement('div')
  spot.className = 'spot'
  spot.hidden = true
  const box = document.createElement('div')
  box.className = 'companion'
  box.hidden = true
  const card = document.createElement('div')
  card.className = 'companion-card'
  const mark = document.createElementNS(SVG, 'svg')
  mark.setAttribute('class', 'companion-mark')
  const rings = document.createElement('div')
  rings.className = 'companion-rings'
  const tick = document.createElementNS(SVG, 'svg')
  tick.setAttribute('class', 'companion-tick')
  tick.setAttribute('viewBox', '0 0 16 16')
  tick.setAttribute('width', '16')
  tick.setAttribute('height', '16')
  const disc = document.createElementNS(SVG, 'circle')
  disc.setAttribute('cx', '8')
  disc.setAttribute('cy', '8')
  disc.setAttribute('r', '8')
  const stroke = document.createElementNS(SVG, 'path')
  stroke.setAttribute('d', 'M4.4 8.3l2.3 2.3 4.9-5')
  tick.append(disc, stroke)
  const face = document.createElement('div')
  face.className = 'companion-face'
  face.append(rings, mark, tick)
  // The state: a cue of its own shape for each (bars, dots, a turning ring, a pause, a
  // tick, a "!"), then its words, so it never rests on colour alone.
  const cue = document.createElement('span')
  cue.className = 'companion-cue'
  cue.append(document.createElement('i'), document.createElement('i'), document.createElement('i'))
  const word = document.createElement('span')
  word.className = 'companion-state'
  const head = document.createElement('div')
  head.className = 'companion-head'
  head.append(cue, word)
  const say = document.createElement('div')
  say.className = 'companion-say'
  // What the talk key heard (decisions §99): under the line, for as long as the task runs.
  const heard = document.createElement('div')
  heard.className = 'companion-heard'
  heard.hidden = true
  const body = document.createElement('div')
  body.className = 'companion-body'
  body.append(head, say, heard)
  const foot = document.createElement('div')
  foot.className = 'companion-foot'
  const esc = document.createElement('kbd')
  esc.textContent = 'Esc'
  foot.append(esc, document.createTextNode(' twice to stop'))
  card.append(face, body, foot)
  box.append(card)
  root.append(spot, box)

  const titan = faceOf('Titan')
  const engine = new BotEngine(100, 'idle', titan.radii, titan.expression)
  const painter = mountFrame(mark)
  let clock = still ? 0.35 : 0
  let last = 0
  let raf = 0
  let shown: Companion | null = null
  let near: ScreenPoint = { x: 0, y: 0 }
  let state: CompanionState | null = null

  const paint = (): void => painter.paint(engine.sample(clock), AZURE, 'flat')
  const tickOn = (now: number): void => {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0
    last = now
    clock += dt
    paint()
    raf = requestAnimationFrame(tickOn)
  }
  const run = (on: boolean): void => {
    if (still) return
    if (on && !raf) {
      last = 0
      raf = requestAnimationFrame(tickOn)
    } else if (!on && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  function place(): void {
    if (!shown) return
    const wide = document.documentElement.clientWidth
    const high = document.documentElement.clientHeight
    const size = box.getBoundingClientRect()
    let x: number
    let y: number
    if (shown.state === 'idle' && !shown.at) {
      x = wide - DOCK.right - MARK_SIZE
      y = high - DOCK.bottom - MARK_SIZE
    } else {
      const at = shown.at ?? near
      // Below and to the right of the spot; on the other side when the screen ends there.
      x = at.x + OFFSET + size.width > wide ? at.x - OFFSET - size.width : at.x + OFFSET
      y = at.y + OFFSET + size.height > high ? at.y - OFFSET - size.height : at.y + OFFSET
    }
    x = Math.max(4, Math.min(x, wide - size.width - 4))
    y = Math.max(4, Math.min(y, high - size.height - 4))
    box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
  }

  return {
    show(companion, pointer) {
      near = pointer
      shown = companion
      if (!companion) {
        box.hidden = true
        spot.hidden = true
        state = null
        run(false)
        return
      }
      if (companion.state !== state) {
        state = companion.state
        engine.setState(MARK[state], clock)
        box.className = `companion is-${state}`
      }
      word.textContent = STATE_WORDS[companion.state]
      const doing = companion.text ?? SCREEN_DOING[companion.state]
      say.textContent = doing
      say.hidden = !doing
      heard.textContent = companion.heard ? `Titan heard: “${companion.heard}”` : ''
      heard.hidden = !companion.heard
      foot.hidden = !canStop(companion.state)
      // The exact spot, while it is about to act there.
      const here = companion.state === 'working' && companion.at ? companion.at : null
      spot.hidden = !here
      if (here) {
        spot.style.left = `${Math.round(here.x)}px`
        spot.style.top = `${Math.round(here.y)}px`
      }
      const first = box.hidden
      box.hidden = false
      // First seen: put where it belongs at once; after that it glides.
      if (first) box.classList.add('is-placed-now')
      place()
      if (first) {
        void box.offsetWidth
        box.classList.remove('is-placed-now')
      }
      if (still) paint()
      else run(true)
    },
    pointer(at) {
      near = at
      if (shown && !shown.at && shown.state !== 'idle') place()
    },
    destroy() {
      run(false)
      box.remove()
      spot.remove()
    }
  }
}
