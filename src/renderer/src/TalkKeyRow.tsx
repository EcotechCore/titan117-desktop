/**
 * Settings → Computer use → the talk key (decisions §92.7): off until turned
 * on here, and its keys, recorded from the next key press.
 */
import { useEffect, useState } from 'react'

import type { TalkKeyView } from '../../preload/index.d'
import { shortcutFromKeys, shortcutLabel } from '../../shared/shortcut'

const mac = (): boolean => window.titan117.platform === 'darwin'

export function TalkKeyRow(): React.JSX.Element | null {
  const [view, setView] = useState<TalkKeyView | null>(null)
  const [recording, setRecording] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    void window.titan117.talkKey
      .status()
      .then(setView)
      .catch(() => setView(null))
    return window.titan117.talkKey.onChange(setView)
  }, [])

  async function change(next: { on?: boolean; shortcut?: string }): Promise<void> {
    const result = await window.titan117.talkKey.set(next).catch(() => null)
    if (!result) return
    setView(result)
    setProblem(result.error ?? null)
  }

  useEffect(() => {
    if (!recording) return
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') return setRecording(false)
      const shortcut = shortcutFromKeys(e, mac())
      if (!shortcut) return
      setRecording(false)
      void change({ shortcut })
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [recording])

  if (!view) return null
  const keys = shortcutLabel(view.shortcut, mac())
  return (
    <div className="set-row">
      <div className="set-main">
        <div className="set-title">Talk key</div>
        <div className="set-help">
          {recording
            ? 'Press the new keys (Ctrl, Alt or ⌘ and one more key). Esc keeps the old ones.'
            : `Press ${keys} in any app and say what you want done. A sound plays and the talk bar opens at the bottom of the screen, with what Titan hears. Press again, or stay quiet for 4 seconds, to stop. Your words become text on this laptop, and the task shows what Titan heard for as long as it runs. Titan does it in your own desktop apps. Say “show me how…” and Titan only points. The microphone is used only after the key, and the sound is never kept.`}
        </div>
        {view.on && !view.registered && !recording && (
          <p className="note note-error" role="alert">
            Another app is using {keys}. Choose other keys.
          </p>
        )}
        {view.on && view.microphone === 'denied' && (
          <p className="note note-error" role="alert">
            Windows doesn’t let desktop apps use the microphone. Turn it on in Windows Settings →
            Privacy &amp; security → Microphone.
          </p>
        )}
        {problem && (
          <p className="note note-error" role="alert">
            {problem}
          </p>
        )}
      </div>
      <span className="set-btns">
        {view.on && (
          <button
            className="btn"
            aria-pressed={recording}
            onClick={() => {
              setProblem(null)
              setRecording(!recording)
            }}
          >
            {recording ? 'Press keys…' : 'Change keys'}
          </button>
        )}
        <select
          className="cu-model"
          value={view.on ? 'on' : 'off'}
          aria-label="Talk key"
          onChange={(e) => void change({ on: e.target.value === 'on' })}
        >
          <option value="off">Off</option>
          <option value="on">On</option>
        </select>
      </span>
    </div>
  )
}
