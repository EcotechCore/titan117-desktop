/**
 * The talk bar (decisions §100.5): a small bar at the bottom of the screen, above other
 * windows, while Titan listens, while the user types instead, and while an answer is read
 * aloud. The window that records (the app's) says what to show; the bar's buttons come back
 * here and go on to that window.
 *
 * The rules, each enforced here (test/talk-bar.test.ts):
 * - it is left out of every picture of the screen (`setContentProtection`, as the overlay,
 *   §92.3), so no picture sent to a model has it;
 * - it never opens while a task acts on the desktop, and it closes the moment one starts;
 * - it takes the keyboard only for Type instead, which only happens before a task starts;
 *   otherwise it is shown without focus and can't become the window in front (§91.6).
 *
 * No Electron at run time here: the window is made through `deps.create`, so the rules can
 * be tested with a fake one.
 */
import type { BrowserWindow, BrowserWindowConstructorOptions, WebPreferences } from 'electron'

import { readTalkBarAction, readTalkBarView, type TalkBarAction } from '../../shared/talk-bar'
import type { Bounds } from './overlay-window'

export const TALK_BAR_TITLE = 'Titan117 talk bar'
export const TALK_BAR_WIDTH = 600
export const TALK_BAR_HEIGHT = 96
/** How far above the bottom of the work area (above the taskbar) it sits. */
const BOTTOM_GAP = 18

export function talkBarBounds(workArea: Bounds): Bounds {
  const width = Math.min(TALK_BAR_WIDTH, workArea.width - 24)
  return {
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + workArea.height - TALK_BAR_HEIGHT - BOTTOM_GAP),
    width,
    height: TALK_BAR_HEIGHT
  }
}

export function talkBarWindowOptions(
  bounds: Bounds,
  webPreferences: WebPreferences
): BrowserWindowConstructorOptions {
  return {
    ...bounds,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    // Not the window in front unless the user types instead (set again on each show).
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    title: TALK_BAR_TITLE,
    webPreferences: { ...webPreferences, spellcheck: false, backgroundThrottling: false }
  }
}

export interface TalkBarDeps {
  webPreferences: WebPreferences
  url: string
  create(options: BrowserWindowConstructorOptions): BrowserWindow
  /** The work area of the screen the pointer is on, in Electron's points. */
  workArea(): Bounds
  /** A task is using the desktop now (decisions §89.5). */
  desktopInUse(): boolean
  /** A button of the bar: to the app's window, which records and starts tasks. */
  act(action: TalkBarAction): void
}

export interface TalkBar {
  /** Show this view, or hide the bar with null. False when it may not open now. */
  show(raw: unknown): boolean
  /** A task started or stopped using the desktop: the bar closes when one starts. */
  desktop(using: boolean): void
  /** A message from the bar's page; anything not one of its actions is dropped. */
  fromPage(raw: unknown): void
  window(): BrowserWindow | null
  /** Whether the bar shows something now. */
  open(): boolean
  stop(): void
}

export function createTalkBar(deps: TalkBarDeps): TalkBar {
  let window: BrowserWindow | null = null
  let ready = false
  let shown: ReturnType<typeof readTalkBarView> = null
  let stopped = false

  function guard(win: BrowserWindow, typing: boolean): void {
    // Never in a picture of the screen, whatever it shows (§92.3).
    win.setContentProtection(true)
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setFocusable(typing)
  }

  function make(): BrowserWindow {
    const win = deps.create(
      talkBarWindowOptions(talkBarBounds(deps.workArea()), deps.webPreferences)
    )
    guard(win, false)
    win.setMenu(null)
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (event) => event.preventDefault())
    // Should Windows hand it the focus when it isn't for typing, it gives it straight back.
    win.on('focus', () => {
      if (!win.isDestroyed() && shown?.state !== 'typing') win.blur()
    })
    win.webContents.on('did-finish-load', () => {
      ready = true
      if (shown && !win.isDestroyed()) win.webContents.send('talkBar:view', shown)
    })
    win.on('closed', () => {
      if (window === win) {
        window = null
        ready = false
      }
    })
    void win.loadURL(deps.url)
    return win
  }

  function hide(): void {
    shown = null
    if (window && !window.isDestroyed()) {
      window.setFocusable(false)
      if (window.isVisible()) window.hide()
      if (ready) window.webContents.send('talkBar:view', null)
    }
  }

  return {
    show(raw) {
      if (stopped) return false
      const view = readTalkBarView(raw)
      if (!view) {
        hide()
        return true
      }
      // Never while a task acts: nothing of ours is ever the window in front then (§91.6).
      if (deps.desktopInUse()) {
        hide()
        return false
      }
      const opening = !shown
      shown = view
      if (!window || window.isDestroyed()) {
        window = make()
        ready = false
      }
      const typing = view.state === 'typing'
      guard(window, typing)
      if (opening) window.setBounds(talkBarBounds(deps.workArea()))
      if (ready) window.webContents.send('talkBar:view', view)
      if (typing) {
        // Type instead: the one time the bar takes the keyboard, before any task starts.
        window.show()
        window.focus()
      } else if (!window.isVisible()) {
        window.showInactive()
      }
      return true
    },

    desktop(using) {
      if (using) hide()
    },

    fromPage(raw) {
      const action = readTalkBarAction(raw)
      if (!action || !shown) return
      // What the user typed goes as it is; the bar closes before the task can act.
      if (action.kind === 'typed' && shown.state !== 'typing') return
      deps.act(action)
    },

    window: () => window,
    open: () => shown !== null,

    stop() {
      stopped = true
      shown = null
      if (window && !window.isDestroyed()) window.destroy()
      window = null
    }
  }
}
