import './screen-overlay.css'
import { mountCompanion } from './companion'
import { drawScene, type PageScene } from './draw'
import type { ScreenPoint } from '../../../shared/screen-overlay'

declare global {
  interface Window {
    screenOverlay?: {
      onScene(draw: (scene: unknown) => void): void
      onPointer(move: (at: unknown) => void): void
    }
  }
}

const companion = mountCompanion(document, document.body)

// The main process has already checked the scene and turned its points into this page's.
window.screenOverlay?.onScene((told) => {
  const scene = told as PageScene | null
  drawScene(document, scene)
  companion.show(scene?.companion ?? null, scene?.pointer ?? { x: 0, y: 0 })
})
window.screenOverlay?.onPointer((at) => companion.pointer(at as ScreenPoint))
