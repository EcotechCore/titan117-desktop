/**
 * The timing log (decisions §100.9): for each action of a computer-use task, six times
 * in milliseconds, as freefall's clocks have them:
 *
 *   picture       how old the newest picture was when the request went out
 *   sending       the request going out until the provider answered (its headers)
 *   first word    from there until the first character of this action's line
 *   running       the line complete until the action was done: our checks, the
 *                 permission layer, any card, and the helper's own time
 *   app           the action done until the screen was first seen to change after it
 *   next picture  that change until the next request that shows it
 *
 * Only times and the command's name are kept: never a picture, typed text, a window's
 * title, a control's name or anything else the action was given. Kept on the laptop for
 * 14 days, in the same database as the activity log; nothing of it is synced.
 *
 * The clocks are translated from freefall's `src/freefall/clock.py` (MIT; see SOURCES.md).
 */
import type { ComputerClock, ComputerTiming } from '../../../shared/protocol'
import type { Db } from '../db'

/** How long the timing log keeps an action. */
export const TIMING_KEEP_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

export const CLOCKS: readonly ComputerClock[] = [
  'picture',
  'sending',
  'firstWord',
  'running',
  'app',
  'nextPicture'
]
export type Clock = ComputerClock
/** One action's times. A clock that couldn't be read is null. */
export type ActionTiming = ComputerTiming

/** A command's name as it is kept: the tool's name without `computer_`, letters only. */
export function commandName(tool: string): string | null {
  const name = tool.startsWith('computer_') ? tool.slice('computer_'.length) : ''
  return /^[a-z_]{1,24}$/.test(name) ? name : null
}

const span = (from: number | null | undefined, to: number | null | undefined): number | null =>
  typeof from === 'number' && typeof to === 'number' && to >= from
    ? Math.round((to - from) * 10) / 10
    : null

interface Marks {
  n: number
  command: string
  /** The line's first character arrived; the line was complete; the action was done. */
  start: number
  done: number
  ran: number | null
}

/**
 * The marks of one model turn. The runtime tells it when the request went out, what
 * arrived when, which line was complete, and when each action was done; at the next
 * request (or the end of the task) it gives each action's six clocks.
 */
export class TurnClock {
  private headersAt: number | null = null
  /** When the line now being written got its first character. */
  private pending: number | null = null
  private readonly actions: Marks[] = []

  constructor(
    readonly turn: number,
    /** When the newest picture the model sees was taken; null when it sees none. */
    readonly pictureAt: number | null,
    readonly requestAt: number
  ) {}

  /** The provider answered: its headers arrived. */
  headers(now: number): void {
    this.headersAt ??= now
  }

  /** A piece of the reply, before its complete lines are read. */
  textIn(chunk: string, now: number): void {
    this.headers(now)
    const first = chunk.split('\n', 1)[0]
    if (this.pending === null && /\S/.test(first)) this.pending = now
  }

  /** After the piece's complete lines were read: a line it began and didn't end started now. */
  textDone(chunk: string, now: number): void {
    const cut = chunk.lastIndexOf('\n')
    if (cut >= 0 && /\S/.test(chunk.slice(cut + 1))) this.pending = now
  }

  /** A line is complete and is about to run. Untimed when it isn't a computer command. */
  line(n: number, tool: string | undefined, now: number): void {
    const start = this.pending ?? now
    this.pending = null
    const command = tool ? commandName(tool) : null
    if (command) this.actions.push({ n, command, start, done: now, ran: null })
  }

  /** A tool call of a reply that wasn't written as lines: it is complete when the reply is. */
  call(n: number, tool: string, now: number): void {
    const command = commandName(tool)
    if (command) this.actions.push({ n, command, start: now, done: now, ran: null })
  }

  /** The action was done (or refused): `running` ends here. */
  ran(n: number, now: number): void {
    const a = this.actions.find((each) => each.n === n && each.ran === null)
    if (a) a.ran = now
  }

  /**
   * Each action's clocks. `nextRequestAt`: when the next request went out, null at the end
   * of the task. `changes`: when the screen was seen to change, on this laptop's clock.
   */
  finish(taskId: string, nextRequestAt: number | null, changes: number[]): ActionTiming[] {
    const sorted = [...changes].sort((a, b) => a - b)
    const answered = this.headersAt ?? this.requestAt
    return this.actions
      .filter((a) => a.ran !== null)
      .map((a) => {
        const app = sorted.find((t) => t > a.ran!) ?? null
        return {
          taskId,
          at: a.ran!,
          turn: this.turn,
          n: a.n,
          command: a.command,
          ms: {
            picture: span(this.pictureAt, this.requestAt),
            sending: span(this.requestAt, this.headersAt),
            firstWord: span(answered, a.start),
            running: span(a.done, a.ran),
            app: span(a.ran, app),
            nextPicture: span(app, app === null ? null : nextRequestAt)
          }
        }
      })
  }
}

/** The timing log in the database (a table of numbers and command names). */
export interface TimingLog {
  add(rows: ActionTiming[]): void
  /** The latest task's actions, oldest first; none when no task was timed. */
  latest(): { taskId: string; rows: ActionTiming[] } | null
  /** Every action of the last 14 days, oldest first, for `pnpm bench:computer --real`. */
  all(): ActionTiming[]
  /** Forgets what is older than 14 days. */
  prune(now: number): void
}

const COLUMNS: Record<Clock, string> = {
  picture: 'picture_ms',
  sending: 'sending_ms',
  firstWord: 'first_word_ms',
  running: 'running_ms',
  app: 'app_ms',
  nextPicture: 'next_picture_ms'
}

type Row = Record<string, unknown>

function fromRow(r: Row): ActionTiming {
  const ms = {} as Record<Clock, number | null>
  for (const c of CLOCKS) {
    const v = r[COLUMNS[c]]
    ms[c] = typeof v === 'number' ? v : null
  }
  return {
    taskId: String(r['task_id']),
    at: Number(r['at']),
    turn: Number(r['turn']),
    n: Number(r['n']),
    command: String(r['command']),
    ms
  }
}

export function createTimingLog(db: Db, now: () => number = Date.now): TimingLog {
  const log: TimingLog = {
    add(rows) {
      const insert = db.prepare(
        `insert into computer_timings (task_id, at, turn, n, command, ${CLOCKS.map((c) => COLUMNS[c]).join(', ')})
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      for (const r of rows) {
        // Only a command's name, checked again here: nothing the action was given.
        const command = commandName(`computer_${r.command}`)
        if (!command) continue
        insert.run(r.taskId, r.at, r.turn, r.n, command, ...CLOCKS.map((c) => r.ms[c]))
      }
      log.prune(now())
    },
    latest() {
      const last = db
        .prepare('select task_id from computer_timings order by at desc, id desc limit 1')
        .get() as Row | undefined
      if (!last) return null
      const taskId = String(last['task_id'])
      const rows = db
        .prepare('select * from computer_timings where task_id = ? order by at, id')
        .all(taskId) as Row[]
      return { taskId, rows: rows.map(fromRow) }
    },
    all() {
      return (db.prepare('select * from computer_timings order by at, id').all() as Row[]).map(
        fromRow
      )
    },
    prune(at) {
      db.prepare('delete from computer_timings where at < ?').run(at - TIMING_KEEP_DAYS * DAY_MS)
    }
  }
  return log
}

/** The middle value of each clock over some actions, for the bench and the panel's last line. */
export function medians(rows: ActionTiming[]): Record<Clock, number | null> {
  const out = {} as Record<Clock, number | null>
  for (const c of CLOCKS) {
    const v = rows
      .map((r) => r.ms[c])
      .filter((x): x is number => typeof x === 'number')
      .sort((a, b) => a - b)
    out[c] = v.length ? v[Math.floor(v.length / 2)] : null
  }
  return out
}
