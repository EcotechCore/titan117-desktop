/**
 * Settings → Voice (decisions §100.8): read answers aloud (off by default, Windows' own
 * voices, on this laptop; Esc, Stop or the talk key stops it) and the language you speak
 * (Automatic, or one chosen; it goes to Whisper and the task, so Titan answers in it).
 * The talk key itself stays in Settings → Computer use, and is shown here too.
 */
import { useState } from 'react'

import { SPOKEN_LANGUAGES } from '../../shared/languages'
import { TalkKeyRow } from './TalkKeyRow'
import { readVoiceSettings, saveVoiceSettings, type VoiceSettings } from './voice-settings-lib'

export function VoiceRows(): React.JSX.Element {
  const [voice, setVoice] = useState<VoiceSettings>(() => readVoiceSettings())
  const change = (next: Partial<VoiceSettings>): void => {
    const merged = { ...voice, ...next }
    setVoice(merged)
    saveVoiceSettings(merged)
  }
  return (
    <>
      <section className="set-section">
        <h2 className="set-h">Talking to Titan</h2>
        <div className="set-card">
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">The language you speak</div>
              <div className="set-help">
                Automatic lets the speech model guess. Choose yours when it guesses wrong: your
                words are turned into text in it, and Titan answers in it. Titan117 itself stays in
                English.
              </div>
            </div>
            <select
              className="cu-model"
              aria-label="The language you speak"
              value={voice.language}
              onChange={(e) => change({ language: e.target.value })}
            >
              <option value="auto">Automatic</option>
              {SPOKEN_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.own === l.name ? l.name : `${l.name} · ${l.own}`}
                </option>
              ))}
            </select>
          </div>
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">Read answers aloud</div>
              <div className="set-help">
                When you talk to Titan, its short answers and questions are read to you with
                Windows’ own voices, on this laptop. Esc, Stop or the talk key stops it at once.
              </div>
            </div>
            <select
              className="cu-model"
              aria-label="Read answers aloud"
              value={voice.readAloud ? 'on' : 'off'}
              onChange={(e) => change({ readAloud: e.target.value === 'on' })}
            >
              <option value="off">Off</option>
              <option value="on">On</option>
            </select>
          </div>
          <TalkKeyRow />
        </div>
      </section>
    </>
  )
}
