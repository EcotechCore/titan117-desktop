// The context meter beside Send (decisions §98): a small ring; it opens a card with how full
// the model's context is, what fills it, and two ways to start lighter. Read-only: it asks the
// engine for sizes it measured, and never calls a model.
import { useEffect, useRef, useState } from 'react'

import type { StoredMessage } from '../../shared/protocol'
import { contextView, tokenCount, type ContextPart } from './context-lib'
import { useContextParts } from './useContextParts'
import type { EngineClient } from './engine'
import { Icon } from './ui'

/** Each part's colour in the bar and the list (decisions §98). */
const PART_COLOR: Record<ContextPart, string> = {
  system: 'var(--dim)',
  memory: '#8b5cf6',
  tools: '#f6a825',
  skills: '#14a37f',
  calls: '#0db5ed',
  messages: 'var(--grad-solid)'
}

export function ContextMeter({
  client,
  taskId,
  changed,
  messages,
  limit,
  onCompact,
  onNewChat
}: {
  client: EngineClient | null
  /** The open chat; none on the start screen. */
  taskId: string | null
  /** Changes when the task changes, to measure again. */
  changed: number
  messages: StoredMessage[]
  limit: number | null
  onCompact(): void
  onNewChat(): void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const parts = useContextParts(client, taskId, changed)
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent): void => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const view = contextView(messages, parts, limit)
  const share = view.percent ?? 0
  const r = 7
  const round = 2 * Math.PI * r
  const label =
    view.percent === null
      ? `Context: about ${tokenCount(view.used)} tokens`
      : `Context ${view.percent}% full`

  return (
    <div className="ctx" ref={wrap}>
      <button
        className={`chip chip-icon ctx-btn ctx-${view.level}`}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
      >
        <svg className="ctx-ring" viewBox="0 0 18 18" aria-hidden="true">
          <circle className="ctx-ring-track" cx="9" cy="9" r={r} />
          <circle
            className="ctx-ring-fill"
            cx="9"
            cy="9"
            r={r}
            strokeDasharray={round}
            strokeDashoffset={round * (1 - (view.percent === null ? 0.08 : share / 100))}
          />
        </svg>
      </button>
      {open && (
        <div className="ctx-card" role="dialog" aria-label="Context">
          <div className="ctx-head">
            <p className="ctx-title">
              {view.percent === null ? 'Context' : `Context ${view.percent}% full`}
            </p>
            <p className="ctx-sub mono">
              {view.limit
                ? `${view.used.toLocaleString()} of ${view.limit.toLocaleString()} tokens`
                : `about ${view.used.toLocaleString()} tokens · this model's limit isn't known`}
            </p>
          </div>
          <div
            className="ctx-bar"
            role="img"
            aria-label={view.percent === null ? label : `${view.percent}% of the context is used`}
          >
            {view.parts.map((p) =>
              p.tokens ? (
                <span
                  key={p.id}
                  style={{
                    width: `${(p.tokens / Math.max(view.limit ?? view.used, 1)) * 100}%`,
                    background: PART_COLOR[p.id]
                  }}
                />
              ) : null
            )}
          </div>
          <ul className="ctx-parts">
            {view.parts.map((p) => (
              <li key={p.id}>
                <span className="ctx-dot" style={{ background: PART_COLOR[p.id] }} />
                <span className="grow">{p.label}</span>
                <span className="mono">{tokenCount(p.tokens)}</span>
              </li>
            ))}
            {view.limit !== null && (
              <li className="ctx-free">
                <span className="ctx-dot ctx-dot-free" />
                <span className="grow">Free space</span>
                <span className="mono">{tokenCount(Math.max(0, view.limit - view.used))}</span>
              </li>
            )}
          </ul>
          {!view.measured && taskId && (
            <p className="ctx-note">
              System prompt, memory, tools and skills are measured on the next step.
            </p>
          )}
          <div className="ctx-actions">
            <button
              className="btn"
              disabled={!taskId}
              title="A new chat that starts from your request and the latest answer only"
              onClick={() => {
                setOpen(false)
                onCompact()
              }}
            >
              <Icon name="sparkles" /> Compact now
            </button>
            <button
              className="btn"
              onClick={() => {
                setOpen(false)
                onNewChat()
              }}
            >
              <Icon name="plus" /> New chat
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
