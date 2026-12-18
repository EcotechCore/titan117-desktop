/**
 * The overlay Titan draws on while a task uses desktop apps (decisions §92.3): one
 * see-through window over the screen for the companion, the drawings of "Show me how" and
 * the marks of "Show me first".
 *
 * The engine sends scenes; this checks each one, picks the screen it belongs on, turns its
 * points into the page's and hands it to the page. The window is made when there is first
 * something to draw and hidden when there is nothing. It is only ever shown without focus:
 * the window's own settings are in overlay-window.ts, proven by `pnpm check:overlay`.
 */
import type { BrowserWindow, BrowserWindowConstructorOptions, WebPreferences } from 'electron'

import {
  isEmptyScene,
  mapScene,
  readScene,
  sceneAnchor,
  type OverlayScene,
  type ScreenPoint
} from '../../shared/screen-overlay'
import {
  overlayWindowOptions,
  prepareOverlayWindow,
  showOverlayWindow,
  type Bounds
} from './overlay-window'

export interface OverlayDisplay {
  id: number
  /** In the points Electron counts windows in. */
  bounds: Bounds
}

export interface ComputerOverlayDeps {
  webPreferences: WebPreferences
  url: string
  create(options: BrowserWindowConstructorOptions): BrowserWindow
  /** A point in the screen's own pixels, in Electron's points. */
  toPoints(pixel: ScreenPoint): ScreenPoint
  displayAt(point: ScreenPoint): OverlayDisplay
  /** Where the pointer is, in Electron's points. */
  pointer(): ScreenPoint
  /** Tests: the clock that follows the pointer. */
  every?(run: () => void, ms: number): () => void
}

/** How often the pointer is looked at while the companion stays near it. */
export const POINTER_MS = 60

export interface ComputerOverlay {
  /** Draw this and nothing else; an empty scene hides the overlay. */
  show(raw: unknown): void
  /** The overlay's window, for the code that must leave it alone. */
  window(): BrowserWindow | null
  stop(): void
}

/** What the page is given: a scene in its own points, and where the pointer is on it. */
export interface PageScene extends OverlayScene {
  pointer: ScreenPoint
}

export function startComputerOverlay(deps: ComputerOverlayDeps): ComputerOverlay {
  let window: BrowserWindow | null = null
  /** The page has loaded and can be sent scenes. */
  let ready = false
  let display: OverlayDisplay | null = null
  let scene: OverlayScene = { companion: null, marks: [] }
  let stopped = false
  const every =
    deps.every ??
    ((run, ms) => {
      const timer = setInterval(run, ms)
      return () => clearInterval(timer)
    })
  let unfollow: (() => void) | null = null
  let pointerWas = ''

  /** The companion has no spot of its own: it stays near the pointer, also on another screen. */
  function follow(): void {
    const near =
      !!scene.companion && !scene.companion.at && scene.companion.state !== 'idle' && !stopped
    if (!near) {
      unfollow?.()
      unfollow = null
      return
    }
    if (unfollow) return
    unfollow = every(() => {
      if (!window || window.isDestroyed() || !ready || !display || !window.isVisible()) return
      const at = deps.pointer()
      const key = `${at.x},${at.y}`
      if (key === pointerWas) return
      pointerWas = key
      const on = deps.displayAt(at)
      if (on.id !== display.id && !sceneAnchor(scene)) {
        display = on
        showOverlayWindow(window, display.bounds)
        send()
        return
      }
      window.webContents.send('screenOverlay:pointer', {
        x: at.x - display.bounds.x,
        y: at.y - display.bounds.y
      })
    }, POINTER_MS)
  }

  function send(): void {
    if (!window || window.isDestroyed() || !ready || !display) return
    const origin = display.bounds
    const onPage = (p: ScreenPoint): ScreenPoint => ({ x: p.x - origin.x, y: p.y - origin.y })
    const page: PageScene = {
      ...mapScene(scene, (pixel) => onPage(deps.toPoints(pixel))),
      pointer: onPage(deps.pointer())
    }
    window.webContents.send('screenOverlay:scene', page)
  }

  function open(on: OverlayDisplay): BrowserWindow {
    const made = deps.create(overlayWindowOptions(on.bounds, deps.webPreferences))
    prepareOverlayWindow(made)
    ready = false
    made.webContents.once('did-finish-load', () => {
      if (window !== made) return
      ready = true
      if (isEmptyScene(scene) || !display) return
      showOverlayWindow(made, display.bounds)
      send()
    })
    made.on('closed', () => {
      if (window === made) {
        window = null
        ready = false
      }
    })
    void made.loadURL(deps.url).catch(() => undefined)
    return made
  }

  function hide(): void {
    if (window && !window.isDestroyed() && window.isVisible()) {
      // The page forgets what it drew, so nothing old flashes when it is next shown.
      if (ready) window.webContents.send('screenOverlay:scene', null)
      window.hide()
    }
  }

  return {
    show(raw) {
      if (stopped) return
      scene = readScene(raw)
      follow()
      if (isEmptyScene(scene)) {
        hide()
        return
      }
      // On the screen the scene is about; a scene about no spot stays where the pointer is.
      const anchor = sceneAnchor(scene)
      display = deps.displayAt(anchor ? deps.toPoints(anchor) : deps.pointer())
      if (!window || window.isDestroyed()) window = open(display)
      if (!ready) return
      showOverlayWindow(window, display.bounds)
      send()
    },
    window: () => (window && !window.isDestroyed() ? window : null),
    stop() {
      stopped = true
      follow()
      if (window && !window.isDestroyed()) window.destroy()
      window = null
    }
  }
}
