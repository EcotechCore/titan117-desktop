// A designed scene's frames for a painter in this window (decisions §111.6):
// asked of the engine, which draws the scene's page in its boxed browser, and
// shown here as pictures. A scene's own code never runs in this window.
import type { EngineClient } from './engine'
import {
  sceneIn,
  type PageShot,
  type Scene,
  type TextBox,
  type VideoFormat,
  type VideoLook
} from '../../shared/video'

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export interface ShotSource {
  client: EngineClient
  format: VideoFormat
  look: VideoLook
  scenes: Scene[]
  /** How long each scene lasts with its voice. */
  seconds: number[]
  /** The picture's size against the full frame. */
  scale: number
  /** Ask for the scene's text with the picture (for pointing and hand edits). */
  wantText?: () => boolean
  onText?: (index: number, t: number, boxes: TextBox[]) => void
  /** Why a scene couldn't be drawn, or null once it can. */
  onProblem?: (problem: string | null) => void
  /** Draw again: a newer moment was asked for while a picture was on its way. */
  repaint: () => void
}

/**
 * Draws designed scenes for a painter in this window by asking the engine.
 * One picture is on its way at a time; a moment asked for meanwhile gets the
 * last picture now and a fresh one after.
 */
export function engineShot(source: ShotSource): PageShot {
  const state: {
    busy: boolean
    again: boolean
    last: { index: number; picture: ImageBitmap } | null
  } = { busy: false, again: false, last: null }
  return async (index, t) => {
    // The scene as this shape draws it: an upright video shows a capture's phone twin.
    const scene = source.scenes[index] && sceneIn(source.scenes[index], source.format)
    const held = (): ImageBitmap | null => (state.last?.index === index ? state.last.picture : null)
    if (!scene || scene.kind !== 'page') return null
    if (state.busy) {
      state.again = true
      return held()
    }
    state.busy = true
    try {
      const frame = await source.client.send<{ jpeg: string; boxes?: TextBox[] }>(
        'POST',
        '/v1/marketing/video-scene-frame',
        {
          scene,
          format: source.format,
          look: source.look,
          seconds: source.seconds[index],
          t,
          scale: source.scale,
          text: source.wantText?.() ?? false
        }
      )
      const picture = await createImageBitmap(
        // A scene that lies over a clip comes as a PNG, which keeps what is see-through.
        new Blob([bytesOf(frame.jpeg)], {
          type: frame.jpeg.startsWith('iVBOR') ? 'image/png' : 'image/jpeg'
        })
      )
      state.last = { index, picture }
      if (frame.boxes) source.onText?.(index, t, frame.boxes)
      source.onProblem?.(null)
      return picture
    } catch (error) {
      source.onProblem?.(String((error as Error)?.message ?? error).slice(0, 240))
      return held()
    } finally {
      state.busy = false
      if (state.again) {
        state.again = false
        setTimeout(source.repaint, 0)
      }
    }
  }
}
