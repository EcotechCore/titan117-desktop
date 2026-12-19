// The Talk button's first use (decisions §100.6): what happens when you talk to Titan, the
// microphone (Windows' own permission), and the offer to turn the talk key on too.
import type { TalkKeyView } from '../../preload/index.d'
import { DEFAULT_TALK_SHORTCUT, shortcutLabel } from '../../shared/shortcut'
import { Icon } from './ui'

export function TalkFirst({
  type,
  keyView,
  onStart,
  onTurnKeyOn,
  onMicrophoneSettings,
  onClose
}: {
  /** Opened with a right-click or a long press: Type instead. */
  type: boolean
  keyView: TalkKeyView | null
  onStart(): void
  onTurnKeyOn(): void
  onMicrophoneSettings(): void
  onClose(): void
}): React.JSX.Element {
  const denied = keyView?.microphone === 'denied'
  const key = shortcutLabel(
    keyView?.shortcut ?? DEFAULT_TALK_SHORTCUT,
    window.titan117.platform === 'darwin'
  )
  return (
    <div
      className="modal-back"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal tf" role="dialog" aria-modal="true" aria-labelledby="tf-title">
        <header className="modal-head">
          <h2 id="tf-title">Talk to Titan</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <div className="modal-body">
          <p>
            A bar opens at the bottom of your screen. Say what Titan should do, in any app; it sends
            when you stop talking, or press <strong>Send now</strong>. Prefer to type? Right-click
            the microphone, or choose <strong>Type instead</strong> on the bar.
          </p>
          <p className="muted">
            Titan listens only while the bar is open. What you say becomes text on this laptop
            (Whisper); the sound is never kept or sent.
          </p>
          {denied ? (
            <p className="tf-mic tf-mic-off">
              <Icon name="mic" />
              <span>
                Windows doesn’t let Titan117 use the microphone yet. Turn on “Let desktop apps
                access your microphone” in Windows’ settings, then come back.
              </span>
              <button className="btn" onClick={onMicrophoneSettings}>
                Open microphone settings
              </button>
            </p>
          ) : (
            <p className="tf-mic">
              <Icon name="mic" />
              <span>
                The first time, Windows may ask whether Titan117 may use the microphone. Say yes
                there; Titan can’t hear you otherwise.
              </span>
            </p>
          )}
          {keyView && !keyView.on && (
            <p className="tf-key">
              <Icon name="keyboard" />
              <span>
                Talk from any app with a key: <kbd>{key}</kbd>. It is off until you turn it on.
              </span>
              <button className="btn" onClick={onTurnKeyOn}>
                Turn the key on too
              </button>
            </p>
          )}
          {keyView?.on && (
            <p className="tf-key muted">
              <Icon name="check" />
              <span>
                The talk key is on: <kbd>{key}</kbd> works in any app.
              </span>
            </p>
          )}
          <div className="row-actions">
            <button className="btn" onClick={onClose}>
              Not now
            </button>
            <button className="btn btn-primary" onClick={onStart}>
              {type ? 'Type to Titan' : 'Start listening'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
