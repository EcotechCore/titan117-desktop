// The overlay Titan draws on (decisions §92.3): the page is told what to draw and can say
// nothing back. No call here reaches the engine, the files or the network.
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('screenOverlay', {
  /** Called with each scene to draw, or null for nothing. */
  onScene: (draw: (scene: unknown) => void): void => {
    ipcRenderer.on('screenOverlay:scene', (_event, scene: unknown) => draw(scene))
  },
  /** Called when the pointer moved while the companion stays near it. */
  onPointer: (move: (at: unknown) => void): void => {
    ipcRenderer.on('screenOverlay:pointer', (_event, at: unknown) => move(at))
  }
})
