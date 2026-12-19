// The computer-use panel in the chat (decisions §92.4): while a task uses the computer,
// the same state the companion shows on the screen, with what Titan is doing, Stop and
// the Esc-twice hint. It reads only what the window already has (see computer-panel-lib).
import { useEffect, useState } from 'react'

import type { TaskDetail } from '../../shared/protocol'
import type { EyesState } from './ui'
import { Eyes, Icon } from './ui'
import type { EngineClient } from './engine'
import { computerPanel, type ComputerPanelView } from './computer-panel-lib'
import './assets/computer-panel.css'

const FACE: Record<ComputerPanelView['state'], EyesState> = {
  listening: 'working',
  thinking: 'working',
  working: 'working',
  paused: 'needs-you',
  done: 'done',
  error: 'error'
}

export function ComputerUsePanel({
  detail,
  client,
  onError
}: {
  detail: TaskDetail
  /** The engine's local API, for Stop; without one there is no Stop button. */
  client?: EngineClient | null
  /** A Stop that failed. */
  onError?(error: unknown): void
}): React.JSX.Element | null {
  // Done and errors go after a while: worked out again when that time comes.
  const [now, setNow] = useState(() => Date.now())
  const view = computerPanel(detail, now)
  const until = view?.until ?? null
  const taskId = detail.task.id
  // Stop pressed for this task and turn: kept off until the engine answers.
  const turn = `${taskId}:${detail.messages.length}`
  const [stoppingTurn, setStoppingTurn] = useState<string | null>(null)
  const stopping = stoppingTurn === turn

  useEffect(() => {
    if (until === null) return
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 50)
    return () => clearTimeout(timer)
  }, [until])

  if (!view) return null

  const stop = (): void => {
    if (!client || stopping) return
    setStoppingTurn(turn)
    client.send('POST', `/v1/tasks/${taskId}/cancel`).catch((error: unknown) => {
      setStoppingTurn(null)
      onError?.(error)
    })
  }

  return (
    <section className={`cu-panel is-${view.state}`} aria-label="Titan is using your computer">
      <span className="cu-face">
        <Eyes state={FACE[view.state]} size="chip" />
      </span>
      <div className="cu-body">
        <div className="cu-head">
          <span className="cu-cue" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="cu-state" role="status">
            {view.words}
          </span>
          <span className="cu-tag">Using your computer</span>
        </div>
        {view.doing && (
          <div className="cu-doing" title={view.doing}>
            {view.doing}
          </div>
        )}
        {view.heard && (
          <div className="cu-heard" title={view.heard}>
            Titan heard: “{view.heard}”
          </div>
        )}
      </div>
      {view.stoppable && (
        <div className="cu-side">
          <span className="cu-hint">
            <kbd>Esc</kbd> twice to stop
          </span>
          {client && (
            <button
              type="button"
              className="cu-stop"
              onClick={stop}
              disabled={stopping}
              aria-label="Stop this task"
            >
              <Icon name="stop" />
              {stopping ? 'Stopping…' : 'Stop'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
