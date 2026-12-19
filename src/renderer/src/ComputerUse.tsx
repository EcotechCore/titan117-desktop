/**
 * Settings → Computer use (decisions §89.4, §89.8). What Titan may do in each
 * desktop app, changed here on the laptop only:
 *
 *   - a view-only app (a browser, a banking app) may be raised to full, after its warning;
 *   - any app may be put on the Never list; our own Never list can't be changed;
 *   - what one computer-use task may spend before it stops and asks;
 *   - the model a computer-use task runs on: the default is shown, and any pick wins (§89.7).
 */
import { useEffect, useState } from 'react'

import {
  CLOUD_MODEL_PREFIX,
  COMPUTER_MODEL_OF_TASK,
  LOCAL_MODEL_PREFIX,
  type CloudModel,
  type ComputerAppView,
  type ComputerSettingsState,
  type ComputerUseSettings,
  type EngineState,
  type OwnKeyModel
} from '../../shared/protocol'
import type { EngineClient } from './engine'
import { TalkKeyRow } from './TalkKeyRow'
import { modelName } from './format'

const LEVEL: Record<ComputerAppView['level'], string> = {
  full: 'Full: click, type and shortcuts',
  click: 'Click only: no typing',
  view: 'View only: seen, never clicked',
  never: 'Never used'
}

const fileOf = (path: string): string => path.split(/[\\/]/).pop() ?? path

function Signer({ signer }: { signer: string }): React.JSX.Element {
  return <>{signer ? `Signed by ${signer}` : 'Not signed'}</>
}

export function ComputerUse({
  client,
  engine,
  cloud,
  own,
  onProblem
}: {
  client: EngineClient | null
  engine: EngineState
  /** The models to pick from: through credits, and with the user's own keys. */
  cloud: CloudModel[]
  own: OwnKeyModel[]
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [state, setState] = useState<ComputerSettingsState | null>(null)
  /** The app whose warning is open, by path. */
  const [raising, setRaising] = useState<string | null>(null)
  const [limit, setLimit] = useState('')
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)

  /** Counts up after a change, so the lists are read again. */
  const [reads, setReads] = useState(0)

  useEffect(() => {
    if (!client) return
    client
      .get<ComputerSettingsState>('/v1/computer-settings')
      .then((next) => {
        setState(next)
        setLimit(String(next.settings.taskLimitUsd))
      })
      .catch(onProblem)
  }, [client, onProblem, reads])

  async function change(body: Record<string, unknown>): Promise<void> {
    if (!client || busy) return
    setBusy(true)
    setRefused(null)
    try {
      const { settings } = await client.send<{ settings: ComputerUseSettings }>(
        'PUT',
        '/v1/computer-settings',
        body
      )
      setRaising(null)
      setState((s) => (s ? { ...s, settings } : s))
      setReads((n) => n + 1)
    } catch (error) {
      setRefused((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!state) return <p className="hint">Reading…</p>
  const { settings, apps, problem, stale } = state
  const typed = Number(limit)
  const limitChanged = Number.isFinite(typed) && typed !== settings.taskLimitUsd
  const byDefault = state.defaultModel
  const localReady = engine.localModels.filter((m) => m.state === 'ready')
  const picked = settings.model ?? ''
  const listed =
    picked === '' ||
    picked === COMPUTER_MODEL_OF_TASK ||
    localReady.some((m) => LOCAL_MODEL_PREFIX + m.id === picked) ||
    own.some((m) => m.id === picked) ||
    cloud.some((m) => CLOUD_MODEL_PREFIX + m.id === picked)

  return (
    <>
      {refused && (
        <p className="note note-error" role="alert">
          {refused}
        </p>
      )}

      <section className="set-section">
        <h2 className="set-h">Model</h2>
        <div className="set-card">
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">Model for desktop apps</div>
              <div className="set-help">
                {byDefault
                  ? `A task on your own Anthropic key goes on with ${byDefault.name} once you approve its plan: desktop work is many small steps, and it does them for less. Pick any model here and it is used instead, whichever provider it is from.`
                  : 'A task keeps the model it was started with. With your own Anthropic key, the default is Claude Sonnet 5.5. Pick any model here and it is used instead, whichever provider it is from.'}
              </div>
            </div>
            <select
              className="cu-model"
              value={picked}
              disabled={busy}
              aria-label="Model for desktop apps"
              onChange={(e) => void change({ action: 'model', model: e.target.value || null })}
            >
              <option value="">
                Default: {byDefault ? byDefault.name : 'the model of the task'}
              </option>
              {(byDefault || picked === COMPUTER_MODEL_OF_TASK) && (
                <option value={COMPUTER_MODEL_OF_TASK}>The model of the task</option>
              )}
              {!listed && (
                <option value={picked}>
                  {picked.startsWith(LOCAL_MODEL_PREFIX) || picked.startsWith(CLOUD_MODEL_PREFIX)
                    ? modelName(picked, engine)
                    : picked.slice(picked.indexOf(':') + 1)}
                </option>
              )}
              {own.length > 0 && (
                <optgroup label="Your own keys">
                  {own.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {localReady.length > 0 && (
                <optgroup label="On this laptop">
                  {localReady.map((m) => (
                    <option key={m.id} value={LOCAL_MODEL_PREFIX + m.id}>
                      {m.name} · local
                    </option>
                  ))}
                </optgroup>
              )}
              {cloud.length > 0 && (
                <optgroup label="Through credits">
                  {cloud.map((m) => (
                    <option key={m.id} value={CLOUD_MODEL_PREFIX + m.id}>
                      {m.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">How it acts in desktop apps</div>
              <div className="set-help">
                With short lines, each click or key runs the moment the model has written it, which
                is faster. Every line passes the same checks as before, and buttons that send, pay,
                delete or publish still ask. By default Claude on your own Anthropic key keeps
                Claude’s own computer tools, and every other model writes lines.
              </div>
            </div>
            <select
              className="cu-model"
              value={settings.lines}
              disabled={busy}
              aria-label="How it acts in desktop apps"
              onChange={(e) =>
                void change({
                  action: 'lines',
                  lines: e.target.value as 'auto' | 'lines' | 'tools'
                })
              }
            >
              <option value="auto">Default</option>
              <option value="lines">Short lines, with every model</option>
              <option value="tools">Tool calls only</option>
            </select>
          </div>
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">Go on after I say yes</div>
              <div className="set-help">
                Off: after you approve a step, Titan looks at the screen again before it does
                anything more. On: the rest of what it had written runs straight after your yes,
                which is faster. Each step still passes the same checks, and each further button
                that sends, pays, deletes or publishes still asks.
              </div>
            </div>
            <button
              className="btn"
              disabled={busy}
              aria-pressed={settings.goOn}
              onClick={() => void change({ action: 'goOn', on: !settings.goOn })}
            >
              {settings.goOn ? 'Turn off' : 'Turn on'}
            </button>
          </div>
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">Quick checks by a small model</div>
              <div className="set-help">
                A small, cheap model looks over Titan’s shoulder: is the step done, does the plan
                still fit the screen, does this look risky? It can only stop, ask you, or make Titan
                look again; it never skips a question you would be asked. By default it is Claude
                Haiku 5.5 on your own Anthropic key, or a cheap model through credits when the task
                runs on credits (counted in the task’s limit).
              </div>
            </div>
            <select
              className="cu-model"
              value={settings.checks}
              disabled={busy}
              aria-label="Quick checks by a small model"
              onChange={(e) =>
                void change({ action: 'checks', checks: e.target.value as 'auto' | 'off' })
              }
            >
              <option value="auto">Default</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">Titan on the screen</div>
              <div className="set-help">
                A small Titan mark on your screen shows what Titan is doing while it uses your apps:
                thinking, working (it moves to the spot just before it acts there), waiting for you,
                done. “Show me how” and “Show me first” draw there too. It is only a drawing: it
                takes no click and no key, and it is left out of the pictures Titan takes of your
                screen. Off: nothing is drawn. The bar with Stop, and Esc twice, always stay.
              </div>
            </div>
            <select
              className="cu-model"
              value={settings.overlay}
              disabled={busy}
              aria-label="Titan on the screen"
              onChange={(e) =>
                void change({
                  action: 'overlay',
                  overlay: e.target.value as 'tasks' | 'always' | 'off'
                })
              }
            >
              <option value="tasks">While a task uses your apps</option>
              <option value="always">Always</option>
              <option value="off">Off</option>
            </select>
          </div>
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">Pointer tolerance</div>
              <div className="set-help">
                Standard: moving your mouse pauses Titan. Assistive is for a head pointer, eye
                tracker or gamepad, which drift by themselves: small drift doesn’t pause Titan,
                while a deliberate move, a click or a key still does. Esc twice always stops it.
              </div>
            </div>
            <select
              className="cu-model"
              value={settings.pointer}
              disabled={busy}
              aria-label="Pointer tolerance"
              onChange={(e) =>
                void change({
                  action: 'pointer',
                  pointer: e.target.value as 'standard' | 'assistive'
                })
              }
            >
              <option value="standard">Standard</option>
              <option value="assistive">Assistive</option>
            </select>
          </div>
          <TalkKeyRow />
        </div>
      </section>

      <section className="set-section">
        <h2 className="set-h">Cost</h2>
        <div className="set-card">
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">Limit for one task</div>
              <div className="set-help">
                A task that uses your desktop apps stops and asks when it has spent this much.
                Screenshots are what cost: each one counts as about 6,000 tokens.
              </div>
            </div>
            <span className="set-btns">
              <label className="cu-money">
                $
                <input
                  type="number"
                  min={0.1}
                  max={50}
                  step={0.5}
                  value={limit}
                  aria-label="Limit for one task, in dollars"
                  onChange={(e) => setLimit(e.target.value)}
                />
              </label>
              <button
                className="btn"
                disabled={!limitChanged || busy}
                onClick={() => void change({ action: 'limit', usd: typed })}
              >
                Save
              </button>
            </span>
          </div>
        </div>
      </section>

      <section className="set-section">
        <h2 className="set-h">Open apps</h2>
        {problem ? (
          <p className="note" role="status">
            {problem.replace(/ Tell the user; do not try again\.$/, '')} Your lists below still
            apply.
          </p>
        ) : (
          <div className="set-card">
            {apps.length === 0 && (
              <div className="set-row">
                <div className="set-main">
                  <div className="set-help">
                    No app windows are open. Open the app you want to change, then come back.
                  </div>
                </div>
              </div>
            )}
            {apps.map((app) => (
              <div key={app.path} className="set-row cu-app">
                <div className="set-main">
                  <div className="set-title">{app.name}</div>
                  <div className="set-help">
                    {LEVEL[app.level]}
                    {app.level !== app.builtIn && ' (your change)'} · <Signer signer={app.signer} />
                  </div>
                  <div className="set-help mono cu-path" title={app.path}>
                    {app.path}
                  </div>
                  {raising === app.path && app.raiseWarning && (
                    <div className="cu-warn" role="alertdialog" aria-label={`Raise ${app.name}`}>
                      <p>
                        <strong>Let Titan click and type in {app.name}?</strong> {app.raiseWarning}{' '}
                        Buttons that send, pay or delete still ask you each time.
                      </p>
                      <span className="set-btns">
                        <button
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() =>
                            void change({ action: 'raise', path: app.path, confirmed: true })
                          }
                        >
                          Allow full use
                        </button>
                        <button className="btn" onClick={() => setRaising(null)}>
                          Keep view only
                        </button>
                      </span>
                    </div>
                  )}
                </div>
                {app.builtIn === 'never' ? (
                  <span className="set-value">Can’t be changed</span>
                ) : (
                  <span className="set-btns">
                    {app.level === 'view' && app.raiseWarning && raising !== app.path && (
                      <button className="btn" onClick={() => setRaising(app.path)}>
                        Allow full use…
                      </button>
                    )}
                    {app.level !== 'never' && (
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() => void change({ action: 'never', path: app.path })}
                      >
                        Never use
                      </button>
                    )}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="set-section">
        <h2 className="set-h">Never use</h2>
        <div className="set-card">
          {settings.never.length === 0 && (
            <div className="set-row">
              <div className="set-main">
                <div className="set-help">
                  Apps you put here are never clicked, typed in or shown in a screenshot.
                </div>
              </div>
            </div>
          )}
          {settings.never.map((app) => (
            <div key={app.path} className="set-row cu-app">
              <div className="set-main">
                <div className="set-title">{app.name || fileOf(app.path)}</div>
                <div className="set-help mono cu-path" title={app.path}>
                  {app.path}
                </div>
              </div>
              <button
                className="btn"
                disabled={busy}
                onClick={() => void change({ action: 'allow', path: app.path })}
              >
                Take off the list
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="set-section">
        <h2 className="set-h">Raised to full use</h2>
        <div className="set-card">
          {settings.raised.length === 0 && (
            <div className="set-row">
              <div className="set-main">
                <div className="set-help">
                  Browsers and banking, trading and crypto apps are view only. You can raise one
                  from Open apps, on this computer only.
                </div>
              </div>
            </div>
          )}
          {settings.raised.map((app) => (
            <div key={app.path} className="set-row cu-app">
              <div className="set-main">
                <div className="set-title">{app.name || fileOf(app.path)}</div>
                <div className="set-help">
                  {stale.includes(app.path) ? (
                    <strong>
                      This program has changed since you raised it, so it is view only again.
                    </strong>
                  ) : (
                    <Signer signer={app.signer} />
                  )}
                </div>
                <div className="set-help mono cu-path" title={app.path}>
                  {app.path}
                </div>
              </div>
              <button
                className="btn"
                disabled={busy}
                onClick={() => void change({ action: 'lower', path: app.path })}
              >
                Back to view only
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="set-section">
        <h2 className="set-h">What never changes</h2>
        <div className="set-card">
          <div className="set-row">
            <div className="set-main">
              <div className="set-help">
                Terminals, admin tools (Task Manager, Registry Editor, Windows Security), password
                managers, anything running as administrator and Titan117 itself are never used. Code
                editors are click only. An agent can’t change this page, and neither can your phone
                or a chat: only you, here.
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
