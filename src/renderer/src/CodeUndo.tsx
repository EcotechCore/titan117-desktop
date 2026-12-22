/**
 * Undo for a coding job (decisions §109, batch 4): the files the last job
 * changed go back to how they were before it, and "Put back" returns the
 * job's work. Shown under the chat a job ran in, and on the Code screen for
 * the project. Only the last job in a project can be undone.
 */
import { useEffect, useState } from 'react'

import { undoLine } from './code-lib'
import type { EngineClient } from './engine'

interface CheckpointState {
  id: string
  files: { path: string; status: 'added' | 'changed' | 'deleted' }[]
  undone: boolean
  current: boolean
}

export function CodeUndo({
  client,
  query,
  refresh,
  onDone,
  onProblem
}: {
  client: EngineClient | null
  /** `task=<id>` or `folder=<path>`, already encoded. */
  query: string
  /** Changes when there may be a new job to show. */
  refresh: unknown
  onDone?(): void
  onProblem?(error: unknown): void
}): React.JSX.Element | null {
  const [checkpoint, setCheckpoint] = useState<CheckpointState | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    if (!client) return
    let live = true
    client
      .get<{ checkpoint: CheckpointState | null }>(`/v1/code/checkpoint?${query}`)
      .then((r) => live && setCheckpoint(r.checkpoint))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [client, query, refresh])

  if (!client || !checkpoint || !checkpoint.current) return null

  function act(): void {
    if (!client || !checkpoint) return
    setBusy(true)
    setProblem('')
    client
      .send<{ checkpoint: CheckpointState }>(
        'POST',
        `/v1/code/${checkpoint.undone ? 'redo' : 'undo'}`,
        { id: checkpoint.id }
      )
      .then((r) => {
        setCheckpoint(r.checkpoint)
        onDone?.()
      })
      .catch((error: unknown) => {
        setProblem(error instanceof Error ? error.message : 'That didn’t work.')
        onProblem?.(error)
      })
      .finally(() => setBusy(false))
  }

  return (
    <div className="code-undo" role="group" aria-label="Undo the last coding job">
      <p className="code-undo-text" title={checkpoint.files.map((f) => f.path).join('\n')}>
        {undoLine(checkpoint)}
        {problem && <span className="code-undo-problem"> {problem}</span>}
      </p>
      <button className="btn" disabled={busy} onClick={act}>
        {checkpoint.undone ? 'Put back' : 'Undo'}
      </button>
    </div>
  )
}
