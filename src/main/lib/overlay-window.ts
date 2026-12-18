/**
 * The window Titan draws on (decisions §92.3): see-through, over the whole screen, and
 * nothing but a picture. It never takes the keyboard, never becomes the window in front
 * and lets every click through to what lies under it. It is left out of every picture of
 * the screen, so the model never sees or clicks its own drawings.
 *
 * Kept apart from everything else, with no imports that run: `scripts/check-computer-overlay.mjs`
 * opens a window with exactly these settings and proves each of those points on a real screen.
 *
 * Checked against the vendors' own pages (guardrails §11b, 18 Dec 2026):
 * - Electron, BaseWindow options: `transparent` needs `frame: false` on Windows;
 *   `focusable: false` also sets `skipTaskbar`; `setIgnoreMouseEvents(true)` makes the
 *   window let all mouse events through; `setContentProtection(true)` is
 *   `SetWindowDisplayAffinity` with `WDA_EXCLUDEFROMCAPTURE` on Windows;
 *   `showInactive()` shows without focusing.
 * - Microsoft, SetWindowDisplayAffinity: `WDA_EXCLUDEFROMCAPTURE` is "Introduced in
 *   Windows 10 Version 2004"; older Windows treats it as `WDA_MONITOR` (the window is
 *   black in a picture rather than absent).
 * - Microsoft, Extended Window Styles: a layered window with `WS_EX_TRANSPARENT` is
 *   passed over by the mouse; `WS_EX_NOACTIVATE` is never made the window in front by a click.
 */
import type { BrowserWindow, BrowserWindowConstructorOptions, WebPreferences } from 'electron'

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export const OVERLAY_TITLE = 'Titan117 on screen'

export function overlayWindowOptions(
  bounds: Bounds,
  webPreferences: WebPreferences
): BrowserWindowConstructorOptions {
  return {
    ...bounds,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    // Never the window in front, never in the taskbar or among Alt+Tab's windows.
    focusable: false,
    skipTaskbar: true,
    type: 'toolbar',
    alwaysOnTop: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    roundedCorners: false,
    thickFrame: false,
    enableLargerThanScreen: true,
    title: OVERLAY_TITLE,
    webPreferences: { ...webPreferences, spellcheck: false, backgroundThrottling: false }
  }
}

/** Everything that has to hold before the window is first seen, and again whenever it is shown. */
export function guardOverlayWindow(window: BrowserWindow): void {
  // Every click and every wheel turn goes to what lies under it.
  window.setIgnoreMouseEvents(true)
  // Left out of pictures of the screen, the helper's included.
  window.setContentProtection(true)
  window.setFocusable(false)
  // Over menus and the taskbar, so a mark can point at them too.
  window.setAlwaysOnTop(true, 'screen-saver')
}

export function prepareOverlayWindow(window: BrowserWindow): void {
  guardOverlayWindow(window)
  // Should Windows hand it the focus all the same, it gives it straight back.
  window.on('focus', () => {
    if (!window.isDestroyed()) window.blur()
  })
  // One page that never goes anywhere and opens nothing.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.setMenu(null)
}

/** Shown without ever being made the window in front. */
export function showOverlayWindow(window: BrowserWindow, bounds: Bounds): void {
  if (window.isDestroyed()) return
  // Windows may size a new window by another display's scale: set the bounds again.
  window.setBounds(bounds)
  guardOverlayWindow(window)
  if (!window.isVisible()) window.showInactive()
}
