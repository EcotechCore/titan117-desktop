/**
 * Settings → Computer use (decisions §89.4, §89.8). What Titan may do in each
 * desktop app, changed here on the laptop only:
 *
 *   - a view-only app (a browser, a banking app) may be raised to full, after its warning;
 *   - any app may be put on the Never list; our own Never list can't be changed;
 *   - what one computer-use task may spend before it stops and asks.
 */
import { useEffect, useState } from 'react'

import type {
  ComputerAppView,
  ComputerSettingsState,
  ComputerUseSettings
} from '../../shared/protocol'
import type { EngineClient } from './engine'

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
  onProblem
}: {
  client: EngineClient | null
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

  return (
    <>
      {refused && (
        <p className="note note-error" role="alert">
          {refused}
        </p>
      )}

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
