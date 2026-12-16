/**
 * Settings → Browser profiles (decisions §82): each profile's size, and wipe
 * one. Cookies never come to this page.
 */
import { useCallback, useEffect, useState } from 'react'

import type { BrowserProfileView } from '../../preload/index.d'
import { bytes } from './format'
import { Icon } from './ui'

export function BrowserProfiles(): React.JSX.Element | null {
  const [list, setList] = useState<BrowserProfileView[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(() => {
    void window.titan117.browserProfiles
      .list()
      .then((profiles) => {
        setList(profiles)
        setProblem(null)
      })
      .catch(() => setList(null))
  }, [])

  useEffect(load, [load])

  async function wipe(profile: BrowserProfileView): Promise<void> {
    const who = profile.agents.length ? profile.agents.join(', ') : profile.label
    const ok = window.confirm(
      `Wipe “${profile.label}”? ${who} will be signed out of sites in that profile. Other profiles stay as they are.`
    )
    if (!ok) return
    setBusy(profile.id)
    const result = await window.titan117.browserProfiles.wipe(profile.id).catch(() => null)
    setBusy(null)
    if (!result) return
    if (!result.ok) {
      setProblem(result.problem)
      return
    }
    setProblem(null)
    load()
  }

  if (!list) return null
  return (
    <>
      <h2 className="section">Browser profiles</h2>
      <p className="muted">
        Titan keeps the default profile. Each other agent has its own, or a named one such as
        “client sites”. Sign-ins stay in the profile that saved them. Nothing is copied across.
      </p>
      {problem && (
        <p className="note note-error" role="alert">
          {problem}
        </p>
      )}
      {list.map((profile) => (
        <div key={profile.id} className="row">
          <span className="row-icon">
            <Icon name="panel" />
          </span>
          <div className="row-main">
            <p className="row-title">{profile.label}</p>
            <p className="muted">
              {bytes(profile.bytes)}
              {profile.agents.length ? ` · ${profile.agents.join(', ')}` : ''}
            </p>
          </div>
          <button className="btn" disabled={busy === profile.id} onClick={() => void wipe(profile)}>
            {busy === profile.id ? 'Wiping…' : 'Wipe'}
          </button>
        </div>
      ))}
    </>
  )
}
