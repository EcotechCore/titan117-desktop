/**
 * Step records (decisions §101.2): every finished task keeps its steps on this laptop.
 *
 * - Kept: the request, each step's tool and input, for a desktop step the app and the
 *   control's id, name and kind, the order, how long it took and what it cost.
 * - Never kept: screenshots, what a password field held, and anything that looks like a key,
 *   a password or a card number.
 * - On the laptop only (§95): no sync, no team package, no remote command.
 * - 30 days, and nothing is deleted by itself: after that the Learning screen says how many
 *   are older, with Keep, Learn and Delete. Until the user answers, they stay.
 */
import type { ChatMessage, RecordedStep, StepControl, StepRecordsView } from '../../shared/protocol'
import { looksLikeSecret } from '../app-notes'
import type { Db } from '../lib/db'
import { redact, REDACTED } from '../redact'
import type { Store } from '../store'
import { doneCalls } from './from-task'

export const RECORD_DAYS = 30
const DAY_MS = 86_400_000
const MAX_STEPS = 400
const MAX_TEXT = 20_000
/** A card number: 13 to 19 digits, with spaces or dashes between. */
const CARD = /\b(?:\d[ -]?){12,18}\d\b/g
/** A schedule's own words before the request. */
const SCHEDULED = /^Scheduled run of "[^"]*" \([^)]*\)\.\s*/

/** The app windows a desktop task ended with, in front first: for the replay's check (§101.6). */
export interface EndWindow {
  path: string
  title: string
}

export interface StepRecord {
  taskId: string
  request: string
  steps: RecordedStep[]
  end: EndWindow[]
  ms: number
  costUsd: number
  createdAt: number
  /** The user chose Keep: it is no longer asked about. */
  keptAt: number | null
  /** Why it couldn't be learned, in one line; null when it was, or wasn't tried. */
  reason: string | null
}

export interface StepRecords {
  /** The control a desktop step used, noted as the step ran. */
  note(taskId: string, callId: string, control: StepControl): void
  /** A task ended: a finished one keeps its steps; any other only loses its notes. */
  capture(taskId: string, end?: EndWindow[]): StepRecord | null
  get(taskId: string): StepRecord | null
  /** Why a finished task couldn't be learned, or null once it was. */
  setReason(taskId: string, reason: string | null): void
  /** The records older than 30 days that the user hasn't answered about. */
  older(): StepRecord[]
  view(): StepRecordsView
  /** The user's answer for the older ones: keep them, or delete them. Nothing else deletes. */
  keepOlder(): number
  deleteOlder(): number
}

/** A text as the record may hold it: nothing that looks like a key or a card number. */
export function scrub(text: string): string {
  return redact(text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text).replace(
    CARD,
    REDACTED
  )
}

function scrubDeep<T>(value: T): T {
  if (typeof value === 'string') return scrub(value) as T
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v)) as T
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        // A picture is never kept, whatever a tool was given.
        .filter(([k]) => !/^(picture|pictures|image|images|screenshot|jpeg|png)$/i.test(k))
        .map(([k, v]) => [k, scrubDeep(v)])
    ) as T
  return value
}

/** What is typed into an app: text that names a password or a key is not kept at all. */
function typed(input: Record<string, unknown>): Record<string, unknown> {
  const text = input.text
  return typeof text === 'string' && looksLikeSecret(text) ? { ...input, text: REDACTED } : input
}

type Row = Record<string, unknown>

export function createStepRecords(deps: {
  db: Db
  store: Store
  onChange?: () => void
  now?: () => number
}): StepRecords {
  const { db, store } = deps
  const now = deps.now ?? Date.now
  const changed = deps.onChange ?? (() => undefined)

  const parse = <T>(text: unknown, fallback: T): T => {
    try {
      return JSON.parse(String(text)) as T
    } catch {
      return fallback
    }
  }
  const toRecord = (r: Row): StepRecord => ({
    taskId: r.task_id as string,
    request: r.request as string,
    steps: parse<RecordedStep[]>(r.steps_json, []),
    end: parse<EndWindow[]>(r.end_json, []),
    ms: r.ms as number,
    costUsd: r.cost_usd as number,
    createdAt: r.created_at as number,
    keptAt: (r.kept_at as number | null) ?? null,
    reason: (r.reason as string | null) ?? null
  })
  const cutoff = (): number => now() - RECORD_DAYS * DAY_MS
  const olderRows = (): Row[] =>
    db
      .prepare(
        'select * from step_records where created_at < ? and kept_at is null order by created_at'
      )
      .all(cutoff()) as Row[]

  const records: StepRecords = {
    note(taskId, callId, control) {
      // A password field is never part of a record, not even by its name.
      const kept: StepControl = {
        app: { path: control.app.path, name: scrub(control.app.name).slice(0, 80) },
        ...(control.id ? { id: scrub(control.id).slice(0, 200) } : {}),
        ...(control.name ? { name: scrub(control.name).slice(0, 200) } : {}),
        kind: control.kind.slice(0, 40),
        ...(control.index === undefined ? {} : { index: control.index }),
        ...(control.window ? { window: scrub(control.window).slice(0, 200) } : {})
      }
      db.prepare(
        'insert or replace into step_notes (task_id, call_id, control_json) values (?, ?, ?)'
      ).run(taskId, callId, JSON.stringify(kept))
    },

    capture(taskId, end = []) {
      const notes = new Map(
        (
          db
            .prepare('select call_id, control_json from step_notes where task_id = ?')
            .all(taskId) as Row[]
        ).map((r) => [r.call_id as string, parse<StepControl | null>(r.control_json, null)])
      )
      db.prepare('delete from step_notes where task_id = ?').run(taskId)
      const task = store.getTask(taskId)
      // Only a finished task of the user's own; a part of another task is in that task's record.
      if (!task || task.status !== 'done' || task.parentId) return null
      const messages: ChatMessage[] = store.listMessages(taskId).map((m) => m.message)
      const first = messages.find((m) => m.role === 'user')
      const request = (first?.role === 'user' ? first.text : task.title).replace(SCHEDULED, '')
      const steps: RecordedStep[] = doneCalls(messages)
        .slice(0, MAX_STEPS)
        .map(({ call }) => {
          const control = notes.get(call.id)
          const input = call.name === 'computer_type' ? typed(call.input) : call.input
          return {
            tool: call.name,
            input: scrubDeep(input),
            ...(control ? { control } : {})
          }
        })
      if (!steps.length) return null
      const before = records.get(taskId)
      db.prepare(
        `insert or replace into step_records
           (task_id, request, steps_json, end_json, ms, cost_usd, created_at, kept_at, reason)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        taskId,
        scrub(request.trim()).slice(0, 4000),
        JSON.stringify(steps),
        JSON.stringify(
          end.slice(0, 10).map((w) => ({ path: w.path, title: scrub(w.title).slice(0, 200) }))
        ),
        Math.max(0, now() - task.createdAt),
        task.costUsd,
        before?.createdAt ?? now(),
        before?.keptAt ?? null,
        before?.reason ?? null
      )
      changed()
      return records.get(taskId)
    },

    get(taskId) {
      const row = db.prepare('select * from step_records where task_id = ?').get(taskId) as
        Row | undefined
      return row ? toRecord(row) : null
    },

    setReason(taskId, reason) {
      db.prepare('update step_records set reason = ? where task_id = ?').run(
        reason ? reason.replace(/\s+/g, ' ').trim().slice(0, 200) : null,
        taskId
      )
      changed()
    },

    older: () => olderRows().map(toRecord),

    view() {
      const count = (db.prepare('select count(*) as n from step_records').get() as { n: number }).n
      const notLearned = (
        db
          .prepare(
            'select task_id, request, reason, created_at from step_records where reason is not null order by created_at desc limit 20'
          )
          .all() as Row[]
      ).map((r) => ({
        taskId: r.task_id as string,
        request: (r.request as string).split('\n')[0].slice(0, 160),
        reason: r.reason as string,
        at: r.created_at as number
      }))
      return { count, older: olderRows().length, days: RECORD_DAYS, notLearned }
    },

    keepOlder() {
      const { changes } = db
        .prepare('update step_records set kept_at = ? where created_at < ? and kept_at is null')
        .run(now(), cutoff())
      changed()
      return Number(changes)
    },

    deleteOlder() {
      const { changes } = db
        .prepare('delete from step_records where created_at < ? and kept_at is null')
        .run(cutoff())
      changed()
      return Number(changes)
    }
  }
  return records
}
