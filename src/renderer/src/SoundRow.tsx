/**
 * Settings → Sound (decisions §84): sound on actions (off by default), sound when a task
 * finishes or needs you (on, only when Titan117 isn't in front), Soft or Click, volume.
 */
import { useState } from 'react'

import {
  playSound,
  readSoundSettings,
  SOUND_AREAS,
  saveSoundSettings,
  type SoundName,
  type SoundSettings
} from './sound'
import { Icon } from './ui'

const LISTEN: { name: SoundName; label: string }[] = [
  { name: 'tap', label: 'Tap' },
  { name: 'send', label: 'Send' },
  { name: 'success', label: 'Approve' },
  { name: 'done', label: 'Done' },
  { name: 'needs', label: 'Needs you' },
  { name: 'error', label: 'Error' }
]

export function SoundRow(): React.JSX.Element {
  const [sound, setSound] = useState<SoundSettings>(readSoundSettings)

  function change(next: Partial<SoundSettings>, hear?: SoundName): void {
    const merged = { ...sound, ...next }
    setSound(merged)
    saveSoundSettings(merged)
    if (hear) playSound(hear, merged.style)
  }

  return (
    <div className="row">
      <span className="row-icon">
        <Icon name="speaker" />
      </span>
      <div className="row-main">
        <p className="row-title">Sound</p>
        <p className="muted">
          Quiet sounds made on this laptop: a tap on every button, a toggle on a switch. Never on
          hover or on each key you type.
        </p>
        <label className="choice sound-choice" data-sound="none">
          <input
            type="checkbox"
            checked={sound.actions}
            onChange={(e) =>
              change({ actions: e.target.checked }, e.target.checked ? 'toggle' : undefined)
            }
          />{' '}
          Sound on actions (buttons, switches, sending)
        </label>
        {sound.actions && (
          <fieldset className="sound-areas">
            <legend className="muted">Where buttons make a sound</legend>
            {SOUND_AREAS.map((area) => (
              <label
                key={area.id}
                className="choice sound-area"
                data-sound="none"
                title={area.detail}
              >
                <input
                  type="checkbox"
                  checked={sound.areas[area.id]}
                  onChange={(e) =>
                    change(
                      { areas: { ...sound.areas, [area.id]: e.target.checked } },
                      e.target.checked ? 'tap' : undefined
                    )
                  }
                />{' '}
                {area.label}
              </label>
            ))}
          </fieldset>
        )}
        <label className="choice sound-choice" data-sound="none">
          <input
            type="checkbox"
            checked={sound.tasks}
            onChange={(e) =>
              change({ tasks: e.target.checked }, e.target.checked ? 'done' : undefined)
            }
          />{' '}
          Sound when a task finishes or needs you, only when Titan117 isn&apos;t the window in front
        </label>
        <div className="sound-controls">
          <div className="segmented" role="radiogroup" aria-label="Sound style">
            {(['soft', 'click'] as const).map((style) => (
              <button
                key={style}
                role="radio"
                aria-checked={sound.style === style}
                className={sound.style === style ? 'seg on' : 'seg'}
                data-sound="none"
                onClick={() => change({ style }, 'tap')}
              >
                {style === 'soft' ? 'Soft' : 'Click'}
              </button>
            ))}
          </div>
          <label className="choice">
            Volume{' '}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sound.volume}
              onChange={(e) => change({ volume: Number(e.target.value) })}
              onPointerUp={() => playSound('tap')}
            />
          </label>
        </div>
        <div className="sound-listen" aria-label="Listen to each sound">
          {LISTEN.map((s) => (
            <button
              key={s.name}
              className="btn"
              data-sound="none"
              onClick={() => playSound(s.name)}
            >
              <Icon name="play" /> {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
