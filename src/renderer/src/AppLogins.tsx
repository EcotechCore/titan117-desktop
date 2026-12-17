/**
 * Saved logins → Desktop apps (decisions §89.9, §89.17): the password a recording
 * fills into a desktop app's own password field, one per app. Each app is listed
 * by its name, with add, change and remove. The password goes to the OS keychain
 * through the main process and never comes back: not to this window, not to an
 * agent, not to a model.
 */
import { useEffect, useMemo, useState } from 'react'

import type { RecordingRow, Send } from './automations-data'
import { appLoginChoices, appLoginRows, type AppLoginRow } from './recordings-lib'
import { Icon } from './ui'

export function AppLogins({
  saved,
  recordings,
  wanted,
  send,
  onChanged,
  onProblem
}: {
  saved: { site: string; username: string; profile: string }[]
  recordings: RecordingRow[]
  /** The app a recording sent the user here for, by the name its password is kept under. */
  wanted?: string
  send: Send
  onChanged(): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [open, setOpen] = useState<{ path: string; name: string }[]>([])
  /** The app whose password is being changed, by key. */
  const [changing, setChanging] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [app, setApp] = useState(wanted ?? '')
  const [label, setLabel] = useState('')
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // The apps open now, so one can be chosen by name. Without the helper there are none.
  useEffect(() => {
    let live = true
    send<{ apps: { path: string; name: string }[] }>('record-apps', {})
      .then((r) => live && setOpen(r.apps))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [send])

  const sources = useMemo(() => ({ saved, recordings, open }), [saved, recordings, open])
  const rows = useMemo(() => appLoginRows(sources), [sources])
  const choices = useMemo(() => appLoginChoices(sources), [sources])
  const chosen = choices.find((c) => c.key === app) ?? choices[0]

  async function save(key: string, name: string, secret: string, profile?: string): Promise<void> {
    if (busy) return
    setBusy(true)
    try {
      const result = await window.titan117.logins.save(key, name, secret, profile)
      if (!result.ok) return setProblem(result.problem)
      setProblem(null)
      setChanging(null)
      setNewPassword('')
      setPassword('')
      setLabel('')
      onChanged()
    } catch (error) {
      onProblem(error)
    } finally {
      setBusy(false)
    }
  }

  function row(l: AppLoginRow): React.JSX.Element {
    const editing = changing === l.key
    return (
      <div key={`${l.profile}:${l.key}`} className="rd-login rd-app-login">
        <span className="rd-tile grey" aria-hidden="true">
          <Icon name="shield" />
        </span>
        <span className="rd-row-text">
          <span className="rd-row-title">{l.name}</span>
          <span className="rd-row-sub">
            {l.label && l.label !== l.name ? `${l.label} · ` : ''}
            {l.usedBy.length
              ? `Used by ${l.usedBy.slice(0, 2).join(', ')}${l.usedBy.length > 2 ? ' and more' : ''}`
              : 'No recording uses it yet'}
          </span>
          {editing && (
            <span className="rd-app-change">
              <input
                className="rd-in"
                type="password"
                autoComplete="new-password"
                autoFocus
                placeholder="New password"
                aria-label={`New password for ${l.name}`}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button
                className="btn btn-primary"
                disabled={!newPassword || busy}
                onClick={() => void save(l.key, l.label || l.name, newPassword, l.profile)}
              >
                Save
              </button>
              <button
                className="btn"
                onClick={() => {
                  setChanging(null)
                  setNewPassword('')
                }}
              >
                Cancel
              </button>
            </span>
          )}
        </span>
        {!editing && (
          <>
            <button
              className="btn"
              onClick={() => {
                setChanging(l.key)
                setNewPassword('')
                setProblem(null)
              }}
            >
              Change password
            </button>
            <button
              className="btn"
              onClick={() =>
                void window.titan117.logins
                  .remove(l.key, l.profile)
                  .then(onChanged)
                  .catch(onProblem)
              }
            >
              Remove
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <section className="rd-card" aria-label="Desktop apps">
      <h2>Desktop apps</h2>
      <p className="rd-help">
        The password a recording fills in when it signs in to a desktop app. It goes only into that
        app’s own password field, and no agent or AI model ever sees it.
      </p>
      {rows.length === 0 && <p className="rd-help">No desktop app has a saved password yet.</p>}
      {rows.map(row)}
      <div className="rd-app-add">
        <h3 className="rd-sub-h">Add a password</h3>
        {choices.length === 0 ? (
          <p className="rd-help">
            Open the app, or record your steps in it, and it is listed here to choose.
          </p>
        ) : (
          <>
            <div className="rd-login-grid">
              <label className="rd-field">
                App
                <select value={chosen?.key ?? ''} onChange={(e) => setApp(e.target.value)}>
                  {choices.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.name}
                      {c.needed ? ' · a recording needs it' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rd-field">
                Note for you (optional)
                <input
                  autoComplete="off"
                  placeholder="Which account it is"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
              <label className="rd-field">
                Password
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            </div>
            <div className="rd-actions">
              <button
                className="btn btn-primary"
                disabled={!chosen || !password || busy}
                onClick={() =>
                  chosen && void save(chosen.key, label.trim() || chosen.name, password)
                }
              >
                Save password
              </button>
            </div>
          </>
        )}
      </div>
      {problem && (
        <p className="warn" role="alert">
          {problem}
        </p>
      )}
    </section>
  )
}
