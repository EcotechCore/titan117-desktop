/**
 * The laptop's screens and one picture of a screen (decisions §78), through
 * Electron's own `screen` and `desktopCapturer` in the main process. Only
 * remote-screen.ts uses it, for a paired device's request with a proof.
 */
import { desktopCapturer, powerMonitor, screen } from 'electron'

import { PICTURE_MAX_WIDTH, type RemoteScreen } from '../../shared/remote-protocol'

/** A JPEG that fits in the parts remote-screen.ts sends. */
const MAX_JPEG_BYTES = 3_500_000

function pixels(d: Electron.Display): { width: number; height: number } {
  return {
    width: Math.round(d.size.width * d.scaleFactor),
    height: Math.round(d.size.height * d.scaleFactor)
  }
}

/** The screens now, as "1", "2"… in the system's order. */
export function laptopScreens(): RemoteScreen[] {
  const main = screen.getPrimaryDisplay().id
  return screen.getAllDisplays().map((d, i) => ({
    id: String(i + 1),
    name: (d.label || `Screen ${i + 1}`).slice(0, 60),
    ...pixels(d),
    main: d.id === main
  }))
}

/** A JPEG of one screen, scaled to at most PICTURE_MAX_WIDTH wide. */
export async function captureScreen(
  id: string
): Promise<{ jpeg: Buffer; width: number; height: number } | null> {
  const display = screen.getAllDisplays()[Number(id) - 1]
  if (!display) return null
  const full = pixels(display)
  const scale = Math.min(1, PICTURE_MAX_WIDTH / full.width)
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(full.width * scale),
      height: Math.round(full.height * scale)
    }
  })
  const source =
    sources.find((s) => s.display_id === String(display.id)) ??
    (sources.length === 1 ? sources[0] : undefined)
  if (!source || source.thumbnail.isEmpty()) return null
  let jpeg = source.thumbnail.toJPEG(80)
  if (jpeg.length > MAX_JPEG_BYTES) jpeg = source.thumbnail.toJPEG(55)
  const size = source.thumbnail.getSize()
  return { jpeg, width: size.width, height: size.height }
}

/** Windows and macOS say when the session is locked; elsewhere this is "unknown". */
export function laptopLocked(): boolean {
  return powerMonitor.getSystemIdleState(60) === 'locked'
}
