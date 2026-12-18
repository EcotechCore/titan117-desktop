import './screen-overlay.css'
import { drawScene, type PageScene } from './draw'

declare global {
  interface Window {
    screenOverlay?: { onScene(draw: (scene: unknown) => void): void }
  }
}

// The main process has already checked the scene and turned its points into this page's.
window.screenOverlay?.onScene((scene) => drawScene(document, scene as PageScene | null))
