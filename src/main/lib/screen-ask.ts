/**
 * Ask about the screen (decisions §80): the user, at the laptop, presses a
 * shortcut, drags over part of the screen, marks or hides parts of it, and
 * only that crop goes into the open chat, as a picture the model sees.
 *
 * Separate from the paired phone's screen pictures (§78, remote-screen.ts):
 * nothing here is reachable from a phone, a chat channel or an agent. The
 * picture of the display is held in memory for the overlay and dropped when
 * it closes; nothing is written or sent until the user presses Send.
 */
import {
  BrowserWindow,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  screen,
  type IpcMainInvokeEvent
} from 'electron'

import {
  changeScreenAsk,
  isCropDataUrl,
  readScreenAsk,
  writeScreenAsk,
  type ScreenAskSettings
} from './screen-ask-settings'
import { windowWebPreferences } from '../window'

export interface ScreenAskView extends ScreenAskSettings {
  /** False when another app holds the keys, so pressing them does nothing here. */
  registered: boolean
}

export interface ScreenAskDeps {
  dataDir: string
  /** The app's main window, where the picture goes. */
  mainWindow(): BrowserWindow | null
  /** The overlay's preload script and page. */
  overlayPreload: string
  overlayUrl: string
  /** Only the app's own page may change the settings. */
  fromOurPage(event: IpcMainInvokeEvent): boolean
  /** Tell the user something went wrong (no screen recording permission on a Mac). */
  notice(title: string, body: string): void
}

/** The picture of the display under the pointer, at its full pixels. */
async function captureDisplay(
  display: Electron.Display
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  const width = Math.round(display.size.width * display.scaleFactor)
  const height = Math.round(display.size.height * display.scaleFactor)
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width, height }
  })
  const source =
    sources.find((s) => s.display_id === String(display.id)) ??
    (sources.length === 1 ? sources[0] : undefined)
  if (!source || source.thumbnail.isEmpty()) return null
  const size = source.thumbnail.getSize()
  return { dataUrl: source.thumbnail.toDataURL(), ...size }
}

export function startScreenAsk(deps: ScreenAskDeps): { stop(): void } {
  let settings = readScreenAsk(deps.dataDir)
  let registered = false
  let overlay: BrowserWindow | null = null
  /** The display's picture while the overlay is open; dropped when it closes. */
  let shot: Promise<{ dataUrl: string; width: number; height: number } | null> | null = null
  /** The main window was minimized to take the picture: brought back when the overlay closes. */
  let bringBack = false

  function view(): ScreenAskView {
    return { ...settings, registered }
  }

  function changed(): void {
    deps.mainWindow()?.webContents.send('screenAsk:changed', view())
  }

  function register(): void {
    if (registered) globalShortcut.unregister(settings.shortcut)
    registered = false
    if (!settings.on) return
    try {
      registered = globalShortcut.register(settings.shortcut, () => void open())
    } catch {
      registered = false
    }
  }

  function showMain(): BrowserWindow | null {
    bringBack = false
    const main = deps.mainWindow()
    if (!main) return null
    if (main.isMinimized()) main.restore()
    main.show()
    main.focus()
    return main
  }

  function close(): void {
    shot = null
    if (overlay && !overlay.isDestroyed()) overlay.destroy()
    overlay = null
    if (bringBack) showMain()
  }

  async function open(hideMain = false): Promise<void> {
    if (overlay) {
      overlay.focus()
      return
    }
    const main = deps.mainWindow()
    if (hideMain && main && !main.isMinimized()) {
      // Started from Titan's own window: take the picture of what is behind it.
      bringBack = true
      main.minimize()
      await new Promise((r) => setTimeout(r, 350))
    }
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const window = new BrowserWindow({
      ...display.bounds,
      show: false,
      frame: false,
      transparent: false,
      backgroundColor: '#000000',
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      enableLargerThanScreen: true,
      hasShadow: false,
      title: 'Ask about the screen',
      webPreferences: windowWebPreferences(deps.overlayPreload)
    })
    overlay = window
    // Windows may size a new window by another display's scale: set the display's bounds again.
    window.setBounds(display.bounds)
    window.setAlwaysOnTop(true, 'screen-saver')
    window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    // The overlay is one page that never navigates or opens windows.
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (event) => event.preventDefault())
    // In case the page never says it has drawn: show it anyway, so Esc can close it.
    setTimeout(() => show(window), 6000).unref()
    window.on('closed', () => {
      if (overlay === window) {
        overlay = null
        shot = null
        if (bringBack) showMain()
      }
    })
    const loaded = window.loadURL(deps.overlayUrl).catch(() => {
      if (overlay === window) close()
    })
    // The picture is taken while the hidden overlay loads; it shows once it has drawn it.
    const picture = captureDisplay(display).catch(() => null)
    shot = picture
    if (!(await picture)) {
      if (overlay === window) close()
      deps.notice(
        'Couldn’t see the screen',
        process.platform === 'darwin'
          ? 'Allow Titan117 under System Settings → Privacy & Security → Screen Recording, then try again.'
          : 'The screen couldn’t be captured. Try again.'
      )
      return
    }
    await loaded
  }

  function show(window: BrowserWindow): void {
    if (window.isDestroyed() || window.isVisible() || overlay !== window) return
    window.show()
    window.focus()
  }

  /** Only the overlay window may ask for the picture or answer. */
  function fromOverlay(event: IpcMainInvokeEvent): boolean {
    return !!overlay && event.sender === overlay.webContents
  }

  ipcMain.handle('overlay:picture', async (event) => {
    if (!fromOverlay(event) || !shot) throw new Error('Refused.')
    const picture = await shot
    if (!picture) throw new Error('No picture.')
    return picture
  })

  // The page has drawn the picture: now it can be seen.
  ipcMain.handle('overlay:ready', (event) => {
    if (!fromOverlay(event)) throw new Error('Refused.')
    show(overlay!)
    return true
  })

  ipcMain.handle('overlay:done', (event, crop: unknown) => {
    if (!fromOverlay(event)) throw new Error('Refused.')
    const { dataUrl, width, height } = (crop ?? {}) as Record<string, unknown>
    close()
    if (!isCropDataUrl(dataUrl) || !Number.isInteger(width) || !Number.isInteger(height))
      return false
    const main = showMain()
    if (!main) return false
    main.webContents.send('screenAsk:picture', { dataUrl, width, height })
    return true
  })

  ipcMain.handle('overlay:cancel', (event) => {
    if (!fromOverlay(event)) throw new Error('Refused.')
    close()
    return true
  })

  ipcMain.handle('screenAsk:status', (event) => {
    if (!deps.fromOurPage(event)) throw new Error('Refused.')
    return view()
  })

  ipcMain.handle('screenAsk:set', (event, next: unknown) => {
    if (!deps.fromOurPage(event)) throw new Error('Refused.')
    const result = changeScreenAsk(settings, next)
    if ('error' in result) return { ...view(), error: result.error }
    if (registered) globalShortcut.unregister(settings.shortcut)
    registered = false
    settings = result
    writeScreenAsk(deps.dataDir, settings)
    register()
    changed()
    return view()
  })

  // From the message box's menu, for anyone who doesn't use the shortcut.
  ipcMain.handle('screenAsk:start', async (event) => {
    if (!deps.fromOurPage(event)) throw new Error('Refused.')
    await open(true)
    return true
  })

  register()

  return {
    stop() {
      close()
      globalShortcut.unregisterAll()
    }
  }
}
