/**
 * The web library on the Setup page (decisions §79): pages Titan read, kept
 * on this laptop with why, so later tasks use them for free. Search it, see
 * when and why each page was read, delete one, clear it or switch it off.
 */
import { useEffect, useRef, useState } from 'react'

import type { EngineClient } from './engine'

interface LibraryState {
  settings: { on: boolean; freshDays: 1 | 7 | 30; maxMb: number }
  stats: { pages: number; bytes: number }
  pages: { id: string; url: string; title: string; why: string; readAt: number; size: number }[]
}

const FRESH: { days: 1 | 7 | 30; label: string }[] = [
  { days: 1, label: 'A day' },
  { days: 7, label: 'A week' },
  { days: 30, label: 'A month' }
]

function megabytes(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function LibrarySection({
  client,
  onProblem
}: {
  client: EngineClient
  onProblem(error: unknown): void
}): React.JSX.Element | null {
  const [state, setState] = useState<LibraryState | null>(null)
  const [query, setQuery] = useState('')
  // The page may pass a new function each render; the search below shouldn't run again for it.
  const problem = useRef(onProblem)
  useEffect(() => {
    problem.current = onProblem
  })

  useEffect(() => {
    let live = true
    const timer = setTimeout(() => {
      client
        .get<LibraryState>(`/v1/library?q=${encodeURIComponent(query)}`)
        .then((s) => live && setState(s))
        .catch((error: unknown) => problem.current(error))
    }, 250)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [client, query])

  async function act(method: 'PUT' | 'DELETE', path: string, body?: unknown): Promise<void> {
    try {
      setState(
        await client.send<LibraryState>(method, `${path}?q=${encodeURIComponent(query)}`, body)
      )
    } catch (error) {
      onProblem(error)
    }
  }

  if (!state) return null
  const { settings, stats, pages } = state
  return (
    <>
      <h2 className="section">Web library</h2>
      <p className="muted">
        Pages Titan reads are kept on this laptop with why they were read, so later tasks find them
        without paying for a search or reading them again. Never pages from a task that read your
        files, mail or memory, pages on your own network, or search results. Nothing here leaves
        this laptop.
      </p>
      <label className="row choice">
        <input
          type="checkbox"
          checked={settings.on}
          onChange={(e) => void act('PUT', '/v1/library', { on: e.target.checked })}
        />{' '}
        Keep and use pages Titan reads
      </label>
      <div className="row">
        <div className="row-main">
          <p className="row-title">Use a kept page instead of reading it again for</p>
        </div>
        {FRESH.map((f) => (
          <label className="choice" key={f.days}>
            <input
              type="radio"
              name="library-fresh"
              checked={settings.freshDays === f.days}
              onChange={() => void act('PUT', '/v1/library', { freshDays: f.days })}
            />{' '}
            {f.label}
          </label>
        ))}
      </div>
      <p className="muted">
        {stats.pages} page{stats.pages === 1 ? '' : 's'}, {megabytes(stats.bytes)} of{' '}
        {settings.maxMb} MB. When it’s full, the pages unused longest go first.
      </p>
      <div className="row">
        <input
          aria-label="Search the web library"
          placeholder="Search the library"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          className="btn"
          disabled={stats.pages === 0}
          onClick={() => {
            if (window.confirm('Delete every page in the web library? This can’t be undone.'))
              void act('DELETE', '/v1/library')
          }}
        >
          Clear the library
        </button>
      </div>
      {pages.map((p) => (
        <div className="row" key={p.id}>
          <div className="row-main">
            <p className="row-title">{p.title || p.url}</p>
            <p className="muted">
              {p.url} · read {new Date(p.readAt).toLocaleDateString()}
              {p.why ? ` · for: ${p.why}` : ''}
            </p>
          </div>
          <button
            className="btn"
            onClick={() => void act('DELETE', `/v1/library/${encodeURIComponent(p.id)}`)}
          >
            Delete
          </button>
        </div>
      ))}
      {query && pages.length === 0 && <p className="muted">No kept page matches.</p>}
    </>
  )
}
