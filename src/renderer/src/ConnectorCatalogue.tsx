// Guided setup (decisions §76): the services small companies use, each through
// its vendor's own server and signed in as the user. Secrets go straight to the
// keychain through the shell. The list itself is the marketplace's Connectors
// shelf (decisions §86.9).
import { useState } from 'react'

import type { CatalogueEntry } from '../../shared/connector-catalogue'
import type { Connector } from '../../shared/protocol'
import type { EngineClient } from './engine'

const SECRET = { token: 'TOKEN', password: 'PASSWORD', address: 'ADDRESS' } as const

function freeName(name: string, taken: Set<string>): string {
  let n = 2
  let free = name
  while (taken.has(free.toLowerCase())) free = `${name} ${n++}`
  return free
}

/** One service's guided setup (decisions §76): its steps, then Connect. */
export function Guide({
  entry,
  taken,
  client,
  onCancel,
  onDone,
  onProblem
}: {
  entry: CatalogueEntry
  taken: Set<string>
  client: EngineClient | null
  onCancel(): void
  onDone(): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [name, setName] = useState(() => freeName(entry.name, taken))
  const [user, setUser] = useState('')
  const [host, setHost] = useState(entry.url ?? '')
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const mail = entry.kind === 'mail'
  const signin = entry.auth === 'signin'
  const ready = name.trim() && (signin || secret.trim()) && (!mail || (user.trim() && host.trim()))

  async function connect(): Promise<void> {
    if (!client || busy) return
    setBusy(true)
    let id: string | null = null
    try {
      const { connector } = await client.send<{ connector: Connector }>('POST', '/v1/connectors', {
        name,
        kind: entry.kind,
        url: mail
          ? `imaps://${encodeURIComponent(user.trim())}@${host.trim()}:993`
          : (entry.url ?? '')
      })
      id = connector.id
      if (entry.auth !== 'signin') {
        // App passwords are shown in groups; the spaces aren't part of them.
        const value = entry.auth === 'password' ? secret.replace(/\s+/g, '') : secret.trim()
        const saved = await window.titan117.connectors.setSecrets(id, {
          [SECRET[entry.auth]]: value
        })
        if (!saved.ok) throw new Error(saved.problem)
      } else await client.send('POST', `/v1/connectors/${id}/signin`, {})
      onDone()
    } catch (error) {
      // Half set up is not left behind; a sign-in can be tried again from the list.
      if (id && !signin) await client.send('DELETE', `/v1/connectors/${id}`).catch(() => undefined)
      if (signin && id) onDone()
      onProblem(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="form guide">
      <ol className="steps-plain">
        {entry.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {entry.needs && <p className="muted">{entry.needs}</p>}
      {entry.link && (
        <p>
          <a href={entry.link} target="_blank" rel="noreferrer">
            Open {new URL(entry.link).hostname}
          </a>
        </p>
      )}
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {mail && (
        <>
          <label>
            Email address
            <input type="email" value={user} onChange={(e) => setUser(e.target.value)} />
          </label>
          {!entry.url && (
            <label>
              IMAP server
              <input
                className="mono"
                placeholder="imap.example.com"
                value={host}
                onChange={(e) => setHost(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      {!signin && (
        <label>
          {{ token: 'Token', password: 'App password', address: 'Private address' }[entry.auth]}
          <input
            type="password"
            autoComplete="off"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
        </label>
      )}
      <p className="muted">
        {mail
          ? 'Titan117 only reads this mailbox: it never marks, moves, sends or deletes mail.'
          : entry.kind === 'calendar'
            ? 'Titan117 only reads this calendar.'
            : 'Reading runs at once; sending, changing and deleting ask first.'}{' '}
        What you sign in with is kept in this laptop&apos;s keychain and only goes to {entry.name}.
      </p>
      <div className="approval-actions">
        <button
          className="btn btn-primary"
          disabled={!ready || busy}
          onClick={() => void connect()}
        >
          {signin ? 'Sign in' : 'Connect'}
        </button>
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}
