// Memory you can see, edit and delete (features 3.2-3.4, 3.13): what Titan remembers and
// how past tasks went, as two tabs of the Learning screen (decisions §100.1). All on this laptop.
import { useCallback, useEffect, useState } from 'react'

import type { Memory, MemoryKind, TaskRecord } from '../../shared/protocol'
import type { EngineClient } from './engine'
import { Icon } from './ui'

const KINDS: { kind: MemoryKind; label: string }[] = [
  { kind: 'profile', label: 'Company' },
  { kind: 'preference', label: 'Preference' },
  { kind: 'fact', label: 'Fact' },
  { kind: 'note', label: 'Note' }
]

function scopeLabel(scope: string): string {
  if (scope === 'shared') return 'All agents'
  // Project memory (13.8): the project's folder name.
  if (scope.startsWith('project:'))
    return `Project ${scope.slice('project:'.length).split(/[\\/]/).filter(Boolean).pop() ?? ''}`
  return `Only ${scope.replace(/^agent:/, '')}`
}

function day(at: number): string {
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function Memories({
  client,
  changed,
  onProblem
}: {
  client: EngineClient | null
  changed: number
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [items, setItems] = useState<Memory[]>([])
  const [query, setQuery] = useState('')
  const [text, setText] = useState('')
  const [kind, setKind] = useState<MemoryKind>('fact')
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)

  const load = useCallback(() => {
    client
      ?.get<{ memories: Memory[] }>(
        `/v1/memory${query.trim() ? `?q=${encodeURIComponent(query)}` : ''}`
      )
      .then((r) => setItems(r.memories))
      .catch(onProblem)
  }, [client, query, onProblem])
  useEffect(load, [load, changed])

  async function add(): Promise<void> {
    if (!client || !text.trim()) return
    try {
      await client.send('POST', '/v1/memory', { text, kind, scope: 'shared' })
      setText('')
      load()
    } catch (error) {
      onProblem(error)
    }
  }

  return (
    <>
      <div className="add-row">
        <input
          className="search"
          placeholder="Tell Titan something to remember"
          aria-label="Something to remember"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void add()}
        />
        <select
          value={kind}
          aria-label="Kind"
          onChange={(e) => setKind(e.target.value as MemoryKind)}
        >
          {KINDS.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
        <button className="btn btn-primary" disabled={!text.trim()} onClick={() => void add()}>
          Remember
        </button>
      </div>
      <input
        className="search"
        type="search"
        placeholder="Search memory"
        aria-label="Search memory"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {items.length === 0 && (
        <p className="empty">
          {query
            ? 'Nothing matches.'
            : 'Nothing yet. Titan saves what you tell it about you and your company.'}
        </p>
      )}
      {items.map((m) => (
        <div key={m.id} className="row">
          <span className="row-icon">
            <Icon name="brain" />
          </span>
          <div className="row-main">
            {editing?.id === m.id ? (
              <textarea
                className="edit"
                aria-label="Edit memory"
                value={editing.text}
                onChange={(e) => setEditing({ id: m.id, text: e.target.value })}
              />
            ) : (
              <p className="row-title">{m.text}</p>
            )}
            <p className="muted">
              {KINDS.find((k) => k.kind === m.kind)?.label} · {scopeLabel(m.scope)} · from{' '}
              {m.source} · {day(m.updatedAt)}
              {m.replacedBy && (
                <>
                  {' '}
                  · <span className="learn-replaced">Replaced by a newer one; not used</span>
                </>
              )}
            </p>
          </div>
          {editing?.id === m.id ? (
            <>
              <button
                className="btn btn-primary"
                onClick={() =>
                  client
                    ?.send('PUT', `/v1/memory/${m.id}`, { text: editing.text })
                    .then(() => {
                      setEditing(null)
                      load()
                    })
                    .catch(onProblem)
                }
              >
                Save
              </button>
              <button className="btn" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button className="btn" onClick={() => setEditing({ id: m.id, text: m.text })}>
                Edit
              </button>
              <button
                className="btn"
                onClick={() =>
                  client?.send('DELETE', `/v1/memory/${m.id}`).then(load).catch(onProblem)
                }
              >
                {m.replacedBy ? 'Clear' : 'Forget'}
              </button>
            </>
          )}
        </div>
      ))}
    </>
  )
}

export function Records({
  client,
  changed,
  onProblem
}: {
  client: EngineClient | null
  changed: number
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [items, setItems] = useState<TaskRecord[]>([])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const load = useCallback(() => {
    client
      ?.get<{ records: TaskRecord[] }>(
        `/v1/records${query.trim() ? `?q=${encodeURIComponent(query)}` : ''}`
      )
      .then((r) => setItems(r.records))
      .catch(onProblem)
  }, [client, query, onProblem])
  useEffect(load, [load, changed])

  return (
    <>
      <p className="muted">
        A short record of each finished task that used tools. Titan reads similar ones before new
        work, to reuse what worked.
      </p>
      <input
        className="search"
        type="search"
        placeholder="Search past tasks"
        aria-label="Search past tasks"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {items.length === 0 && (
        <p className="empty">{query ? 'Nothing matches.' : 'No records yet.'}</p>
      )}
      {items.map((r) => (
        <div key={r.id} className="row row-stack">
          <div className="row-line">
            <span className="row-icon">
              <Icon name="tasks" />
            </span>
            <div className="row-main">
              <p className="row-title">{r.goal}</p>
              <p className="muted">
                {r.agent} · {r.outcome} · {day(r.createdAt)}
              </p>
            </div>
            <button className="btn" onClick={() => setOpen(open === r.id ? null : r.id)}>
              {open === r.id ? 'Close' : 'Details'}
            </button>
            <button
              className="btn"
              onClick={() =>
                client?.send('DELETE', `/v1/records/${r.id}`).then(load).catch(onProblem)
              }
            >
              Delete
            </button>
          </div>
          {open === r.id && (
            <dl className="record">
              {r.steps && (
                <>
                  <dt>Steps</dt>
                  <dd>{r.steps}</dd>
                </>
              )}
              {r.failed && (
                <>
                  <dt>What failed</dt>
                  <dd>{r.failed}</dd>
                </>
              )}
              {r.worked && (
                <>
                  <dt>Result</dt>
                  <dd>{r.worked}</dd>
                </>
              )}
              {r.places && (
                <>
                  <dt>Files and sites</dt>
                  <dd className="mono">{r.places}</dd>
                </>
              )}
            </dl>
          )}
        </div>
      ))}
    </>
  )
}
