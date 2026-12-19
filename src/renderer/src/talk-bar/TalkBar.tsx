// The talk bar (decisions §100.5): Titan's mark and a live level, what it heard so far, and
// Send now, Stop (Esc) and Type instead; Type instead turns it into a text field (Enter
// sends, Esc closes). The main process says what to show; the buttons go back to it.
import { useEffect, useRef, useState } from 'react'

import { readTalkBarView, type TalkBarAction, type TalkBarView } from '../../../shared/talk-bar'
import { Eyes, Icon } from '../ui'

declare global {
  interface Window {
    talkBar?: {
      onView(show: (view: unknown) => void): void
      act(action: TalkBarAction): void
    }
  }
}

const act = (action: TalkBarAction): void => window.talkBar?.act(action)

/** Five bars that follow the microphone, so the user sees it hears them. */
function Level({ level }: { level: number }): React.JSX.Element {
  const shape = [0.55, 0.8, 1, 0.8, 0.55]
  return (
    <span className="tb-level" aria-hidden="true">
      {shape.map((k, i) => (
        <span
          key={i}
          className="tb-level-bar"
          style={{ transform: `scaleY(${Math.max(0.18, Math.min(1, level * 1.6 * k))})` }}
        />
      ))}
    </span>
  )
}

function TypeInstead({ shortcut }: { shortcut: string }): React.JSX.Element {
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    field.current?.focus()
    const refocus = (): void => field.current?.focus()
    window.addEventListener('focus', refocus)
    return () => window.removeEventListener('focus', refocus)
  }, [])
  const send = (): void => {
    if (text.trim()) act({ kind: 'typed', text: text.trim() })
  }
  return (
    <div className="tb-bar tb-typing" role="dialog" aria-label="Type to Titan">
      <Eyes state="awake" size="chip" color="#ff6347" />
      <input
        ref={field}
        className="tb-field"
        aria-label="What should Titan do?"
        placeholder={
          shortcut
            ? `What should Titan do? (or press ${shortcut} to talk)`
            : 'What should Titan do?'
        }
        value={text}
        maxLength={2000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') send()
          if (e.key === 'Escape') act({ kind: 'close' })
        }}
      />
      <button className="tb-btn tb-primary" disabled={!text.trim()} onClick={send}>
        <Icon name="send" /> Send
      </button>
      <button
        className="tb-btn tb-icon"
        aria-label="Close (Esc)"
        title="Close (Esc)"
        onClick={() => act({ kind: 'close' })}
      >
        <Icon name="x" />
      </button>
    </div>
  )
}

function Bar({ view }: { view: TalkBarView }): React.JSX.Element {
  if (view.state === 'typing') return <TypeInstead shortcut={view.shortcut} />
  if (view.state === 'speaking')
    return (
      <div className="tb-bar" role="status" aria-live="polite">
        <Eyes state="working" size="chip" color="#ff6347" />
        <Icon name="speaker" />
        <p className="tb-text">{view.note || 'Reading the answer aloud'}</p>
        <button className="tb-btn" onClick={() => act({ kind: 'stop' })}>
          <Icon name="stop" /> Stop <kbd>Esc</kbd>
        </button>
      </div>
    )
  if (view.state === 'note')
    return (
      <div className="tb-bar" role="status" aria-live="polite">
        <Eyes state="idle" size="chip" color="#ff6347" />
        <p className="tb-text">{view.note}</p>
        <button
          className="tb-btn tb-icon"
          aria-label="Close"
          title="Close"
          onClick={() => act({ kind: 'close' })}
        >
          <Icon name="x" />
        </button>
      </div>
    )
  const listening = view.state === 'listening'
  return (
    <div className="tb-bar" role="status" aria-live="polite">
      <Eyes state={listening ? 'awake' : 'working'} size="chip" color="#ff6347" />
      {listening ? <Level level={view.level} /> : <Icon name="loader" />}
      <p className={view.heard ? (view.draft ? 'tb-text tb-draft' : 'tb-text') : 'tb-text tb-hint'}>
        {view.heard ||
          (listening ? 'Listening… say what Titan should do' : 'Turning what you said into text…')}
      </p>
      {listening && (
        <>
          <button className="tb-btn tb-primary" onClick={() => act({ kind: 'send' })}>
            <Icon name="send" /> Send now
          </button>
          <button className="tb-btn" onClick={() => act({ kind: 'stop' })} title="Stop (Esc)">
            <Icon name="stop" /> Stop <kbd>Esc</kbd>
          </button>
          <button
            className="tb-btn tb-icon"
            aria-label="Type instead"
            title="Type instead"
            onClick={() => act({ kind: 'type' })}
          >
            <Icon name="keyboard" />
          </button>
        </>
      )}
    </div>
  )
}

export function TalkBar(): React.JSX.Element | null {
  const [view, setView] = useState<TalkBarView | null>(null)
  useEffect(() => {
    window.talkBar?.onView((raw) => setView(readTalkBarView(raw)))
  }, [])
  if (!view) return null
  return (
    <main className="tb">
      <Bar view={view} />
    </main>
  )
}
