/**
 * Each replay of a recording, step by step (decisions §86.7): the Recordings
 * screen marks every step with how the last run went. Only what the replay
 * itself saw is kept: which step it reached, how long after the start each
 * step began, how it ended and where the browser was. No pictures of pages.
 * Local only: the last 20 runs per recording, for 90 days, removed with the
 * recording.
 */
import type { Db } from '../db'
import { RUN_HISTORY_DAYS } from './schedule'

/** `running` and `waiting` are while it goes; the other three are how it ended. */
export type ReplayStatus = 'running' | 'waiting' | 'passed' | 'stopped' | 'failed'

export interface ReplayRun {
  id: number
  recording: string
  taskId: string | null
  startedAt: number
  endedAt: number | null
  status: ReplayStatus
  /** The step it is on, or stopped at (1-based); 0 while the first page opens. */
  step: number
  /** How many steps ran to the end. */
  done: number
  /** How many steps the recording had when it ran. */
  total: number
  /** Milliseconds from the start to when each step began, in order. */
  marks: number[]
  error: string | null
  /** Where the browser was when it ended. */
  url: string | null
}

/** What a replay writes as it goes. */
export interface ReplayNote {
  step(index: number): void
  end(result: {
    status: 'passed' | 'stopped' | 'failed'
    step: number | null
    done: number
    error: string | null
    url?: string | null
  }): void
}

export const RUNS_KEPT = 20

interface Row {
  id: number
  recording: string
  task_id: string | null
  started_at: number
  ended_at: number | null
  status: string
  step: number
  done: number
  total: number
  marks: string
  error: string | null
  url: string | null
}

const toRun = (r: Row): ReplayRun => {
  let marks: number[] = []
  try {
    const parsed = JSON.parse(r.marks) as unknown
    if (Array.isArray(parsed)) marks = parsed.map(Number).filter((n) => Number.isFinite(n))
  } catch {
    marks = []
  }
  return {
    id: r.id,
    recording: r.recording,
    taskId: r.task_id,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    status: (['running', 'passed', 'stopped', 'failed'].includes(r.status)
      ? r.status
      : 'failed') as ReplayStatus,
    step: r.step,
    done: r.done,
    total: r.total,
    marks,
    error: r.error,
    url: r.url
  }
}

export interface ReplayStore {
  /** A replay starts: returns what it writes as it goes. */
  start(recording: string, taskId: string | null, total: number): ReplayNote
  /** The newest runs of a recording first. */
  list(recording: string, limit?: number): ReplayRun[]
  /** Forget a recording's runs (it was removed). */
  forget(recording: string): void
}

export function createReplayStore(deps: {
  db: Db
  now?: () => number
  onChange?: () => void
}): ReplayStore {
  const { db } = deps
  const now = deps.now ?? Date.now
  const changed = deps.onChange ?? (() => undefined)

  function prune(recording: string): void {
    db.prepare('delete from recording_runs where started_at < ?').run(
      now() - RUN_HISTORY_DAYS * 86_400_000
    )
    db.prepare(
      `delete from recording_runs where recording = ? and id not in
        (select id from recording_runs where recording = ? order by started_at desc, id desc limit ?)`
    ).run(recording, recording, RUNS_KEPT)
  }

  return {
    start(recording, taskId, total) {
      const started = now()
      const { lastInsertRowid } = db
        .prepare(
          `insert into recording_runs (recording, task_id, started_at, status, total)
           values (?, ?, ?, 'running', ?)`
        )
        .run(recording, taskId, started, total)
      const id = Number(lastInsertRowid)
      prune(recording)
      changed()
      const marks: number[] = []
      let ended = false
      return {
        step(index) {
          if (ended) return
          marks[index - 1] = now() - started
          db.prepare('update recording_runs set step = ?, done = ?, marks = ? where id = ?').run(
            index,
            Math.max(0, index - 1),
            JSON.stringify(Array.from(marks, (m) => m ?? 0)),
            id
          )
          changed()
        },
        end(result) {
          if (ended) return
          ended = true
          db.prepare(
            `update recording_runs set status = ?, step = ?, done = ?, error = ?, url = ?, ended_at = ?
             where id = ?`
          ).run(
            result.status,
            result.step ?? result.done,
            result.done,
            result.error ? result.error.slice(0, 300) : null,
            result.url ? result.url.slice(0, 2000) : null,
            now(),
            id
          )
          changed()
        }
      }
    },

    list(recording, limit = RUNS_KEPT) {
      return (
        db
          .prepare(
            'select * from recording_runs where recording = ? order by started_at desc, id desc limit ?'
          )
          .all(recording, limit) as unknown as Row[]
      ).map(toRun)
    },

    forget(recording) {
      db.prepare('delete from recording_runs where recording = ?').run(recording)
      changed()
    }
  }
}
