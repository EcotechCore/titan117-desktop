/**
 * Settings → Ask about the screen (decisions §80): the shortcut on or off,
 * and its keys, recorded from the next key press.
 */
import { useEffect, useState } from 'react'

import type { ScreenAskView } from '../../preload/index.d'
import { shortcutFromKeys, shortcutLabel } from '../../shared/shortcut'
import { Icon } from './ui'

const mac = (): boolean => window.titan117.platform === 'darwin'

export function ScreenAskRow(): React.JSX.Element | null {
  const [view, setView] = useState<ScreenAskView | null>(null)
  const [recording, setRecording] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    void window.titan117.screenAsk
      .status()
      .then(setView)
      .catch(() => setView(null))
    window.titan117.screenAsk.onChange(setView)
  }, [])

  async function change(next: { on?: boolean; shortcut?: string }): Promise<void> {
    const result = await window.titan117.screenAsk.set(next).catch(() => null)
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
    <div className="row">
      <span className="row-icon">
        <Icon name="screen" />
      </span>
      <div className="row-main">
        <p className="row-title">Ask about the screen</p>
        <p className="muted">
          {recording
            ? 'Press the new keys (Ctrl, Alt or ⌘ and one more key). Esc keeps the old ones.'
            : view.on
              ? view.registered
                ? `Press ${keys}, drag over part of the screen, mark or hide parts, and only that picture goes into your message.`
                : `Another app is using ${keys}. Choose other keys.`
              : 'Off. You can still use “Ask about the screen” from the + menu in the message box.'}
        </p>
        {problem && (
          <p className="note note-error" role="alert">
            {problem}
          </p>
        )}
      </div>
      <label className="choice">
        <input
          type="checkbox"
          checked={view.on}
          onChange={(e) => void change({ on: e.target.checked })}
        />{' '}
        Shortcut
      </label>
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
    </div>
  )
}
