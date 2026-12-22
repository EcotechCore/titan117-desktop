// The computer-use panel in the chat (decisions §92.4): while a task uses the computer,
// the same state the companion shows on the screen, with what Titan is doing, Stop and
// the Esc-twice hint. It reads only what the window already has (see computer-panel-lib),
// and, when asked, the timing of each action (decisions §100.9): times only.
import { useEffect, useState } from 'react'

import type { ComputerTiming, TaskDetail } from '../../shared/protocol'
import type { EyesState } from './ui'
import { Eyes, Icon } from './ui'
import type { EngineClient } from './engine'
import {
  computerPanel,
  STEPS_SHOWN,
  TIMING_COLUMNS,
  timingTable,
  type ComputerPanelView,
  type TimingTable
} from './computer-panel-lib'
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
  // The timing table (§100.9): fetched when opened; while it is open the panel stays.
  const [times, setTimes] = useState<{ taskId: string; table: TimingTable | null } | null>(null)
  const timesOpen = times?.taskId === taskId
  // All of this turn's steps, or the latest few; and an error's whole text (decisions §105.10, §105.11).
  const [allSteps, setAllSteps] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const running = !!view?.stoppable

  // The time since the request counts up while the task runs.
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [running])

  useEffect(() => {
    if (until === null || timesOpen) return
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 50)
    return () => clearTimeout(timer)
  }, [until, timesOpen])

  if (!view) return null

  const showTimes = (): void => {
    if (timesOpen || !client) return setTimes(null)
    client
      .get<{ latest: { taskId: string; rows: ComputerTiming[] } | null }>('/v1/computer-timings')
      .then(({ latest }) =>
        setTimes({
          taskId,
          table: latest && latest.taskId === taskId ? timingTable(latest.rows) : null
        })
      )
      .catch((error: unknown) => onError?.(error))
  }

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
          {view.meter && <span className="cu-meter">{view.meter}</span>}
        </div>
        {view.doing && (
          <div className="cu-doing" title={view.doing}>
            {view.doing}
          </div>
        )}
        {view.detail && (
          <div className="cu-detail">
            <button
              type="button"
              className="cu-more"
              onClick={() => setDetailOpen(!detailOpen)}
              aria-expanded={detailOpen}
            >
              {detailOpen ? 'Hide details' : 'Details'}
            </button>
            {detailOpen && <p>{view.detail}</p>}
          </div>
        )}
        {view.steps.length > 0 && (
          <ol className="cu-steps" aria-label="What Titan did so far">
            {(allSteps ? view.steps : view.steps.slice(-STEPS_SHOWN)).map((step) => (
              <li key={step.n} className={step.failed ? 'is-failed' : undefined} title={step.words}>
                <span className="cu-step-n">{step.n}</span>
                <span className="cu-step-words">
                  {step.failed ? 'Not done: ' : ''}
                  {step.words}
                </span>
              </li>
            ))}
            {view.steps.length > STEPS_SHOWN && (
              <li className="cu-steps-all">
                <button
                  type="button"
                  className="cu-more"
                  onClick={() => setAllSteps(!allSteps)}
                  aria-expanded={allSteps}
                >
                  {allSteps ? 'Latest steps only' : `All ${view.steps.length} steps`}
                </button>
              </li>
            )}
          </ol>
        )}
        {view.heard && (
          <div className="cu-heard" title={view.heard}>
            Titan heard: “{view.heard}”
          </div>
        )}
        {timesOpen && <Times table={times.table} />}
      </div>
      {client && (
        <button
          type="button"
          className="cu-times-toggle"
          onClick={showTimes}
          aria-expanded={timesOpen}
          title="How long each action took"
        >
          {timesOpen ? 'Hide times' : 'Times'}
        </button>
      )}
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

/** Each action's six times, and their middle values (decisions §100.9). */
function Times({ table }: { table: TimingTable | null }): React.JSX.Element {
  if (!table) return <div className="cu-times-none">No actions timed in this task yet.</div>
  return (
    <div className="cu-times">
      <table>
        <thead>
          <tr>
            <th scope="col">Action</th>
            {TIMING_COLUMNS.map((c) => (
              <th scope="col" key={c.clock}>
                {c.words}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{r.command}</th>
              {r.cells.map((cell, i) => (
                <td key={TIMING_COLUMNS[i].clock}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Middle</th>
            {table.middle.map((cell, i) => (
              <td key={TIMING_COLUMNS[i].clock}>{cell}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
