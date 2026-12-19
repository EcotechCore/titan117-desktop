// The talk bar (decisions §100.5): the page is told what to show and can send back only its
// own buttons. No call here reaches the engine, the files or the network.
import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('talkBar', {
  /** Called with each view to show, or null for none. */
  onView: (show: (view: unknown) => void): void => {
    ipcRenderer.on('talkBar:view', (_event, view: unknown) => show(view))
  },
  /** A button: send now, stop, type instead, the typed words, close. Checked in the main process. */
  act: (action: unknown): void => ipcRenderer.send('talkBar:act', action)
})
