// The overlay of "Ask about the screen" (decisions §80): four calls and
// nothing else. The main process answers them only for the overlay window.
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('overlay', {
  /** The picture of the display, held in memory while the overlay is open. */
  picture: () => ipcRenderer.invoke('overlay:picture'),
  /** The picture is drawn: show the overlay. */
  ready: () => ipcRenderer.invoke('overlay:ready'),
  /** Send this crop to the chat and close. */
  done: (crop: { dataUrl: string; width: number; height: number }) =>
    ipcRenderer.invoke('overlay:done', crop),
  /** Close without sending anything. */
  cancel: () => ipcRenderer.invoke('overlay:cancel'),
  mac: process.platform === 'darwin'
})
