// Layout v3's Automations calendar (decisions §86.6): which runs fall in the
// days on screen, where they sit in a day, and what a clicked time slot turns
// into. Times are the laptop's own local time, like the scheduler's. No React
// here, so the tests can run it in Node.

/** The three kinds the calendar colours and can hide (§86.6). */
export type Kind = 'task' | 'watch' | 'recording'
export type CalView = 'day' | 'week' | 'month' | 'list'

/** When a schedule runs, as the engine sends it (lib/automation/schedule.ts). */
export type When =
  | { kind: 'interval'; minutes: number }
  | { kind: 'daily'; time: string; days?: number[] }
  | { kind: 'monthly'; day: number; time: string }
  | { kind: 'once'; at: number }
  | { kind: 'folder' }
  | { kind: 'event' }

export interface ScheduleRow {
  id: string
  name: string
  enabled: boolean
  nextAt: number | null
  lastAt: number | null
  lastTaskId: string | null
  lastNote: string | null
  whenText: string
  actionText: string
  source: string
  when: When
  action: { kind: string; agent?: string }
}

/** One past run (the engine keeps 90 days of them). */
export interface RunRow {
  scheduleId: string
  at: number
  taskId: string | null
  note: string
  status: 'done' | 'failed' | 'running'
}

export interface CalEvent {
  key: string
  scheduleId: string
  title: string
  sub: string
  kind: Kind
  at: number
  /** `next` and `paused` are still to come; the rest are past runs. */
  state: 'next' | 'paused' | 'done' | 'failed' | 'running'
  /** A past run's task, to open. */
  taskId: string | null
  /** How a past run started ("Started.", "Not run: …"). */
  note: string | null
}

export const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'task', label: 'Tasks' },
  { kind: 'watch', label: 'Web watches' },
  { kind: 'recording', label: 'Recordings' }
]

/** A learned task and a notification count as tasks: they have no colour of their own. */
export function kindOf(action: { kind: string }): Kind {
  return action.kind === 'watch' ? 'watch' : action.kind === 'recording' ? 'recording' : 'task'
}

function who(action: { kind: string; agent?: string }): string {
  switch (action.kind) {
    case 'task':
      return action.agent ?? 'Titan'
    case 'watch':
      return 'Web watch'
    case 'recording':
      return 'Recording'
    case 'recipe':
      return 'Learned task'
    default:
      return 'Notification'
  }
}

// ---------- days ----------

export function startOfDay(at: number): number {
  const d = new Date(at)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** The same clock time `days` later (a day with a clock change is still one day). */
export function addDays(at: number, days: number): number {
  const d = new Date(at)
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() + days,
    d.getHours(),
    d.getMinutes()
  ).getTime()
}

/** The Monday of the week `at` is in. */
export function weekStart(at: number): number {
  const day = startOfDay(at)
  return addDays(day, -((new Date(day).getDay() + 6) % 7))
}

export const sameDay = (a: number, b: number): boolean => startOfDay(a) === startOfDay(b)

/** The days a month view shows: whole weeks, Monday first, around the month `at` is in. */
export function monthDays(at: number): { at: number; inMonth: boolean }[] {
  const d = new Date(at)
  const first = new Date(d.getFullYear(), d.getMonth(), 1).getTime()
  const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  const start = weekStart(first)
  const lead = (new Date(first).getDay() + 6) % 7
  const cells = Math.ceil((lead + days) / 7) * 7
  return Array.from({ length: cells }, (_, i) => {
    const day = addDays(start, i)
    return { at: day, inMonth: new Date(day).getMonth() === d.getMonth() }
  })
}

/** The days on screen for a view: from the first day's start up to (not including) `to`. */
export function range(view: CalView, cursor: number): { from: number; to: number } {
  if (view === 'day') return { from: startOfDay(cursor), to: addDays(startOfDay(cursor), 1) }
  if (view === 'month') {
    const days = monthDays(cursor)
    return { from: days[0].at, to: addDays(days[days.length - 1].at, 1) }
  }
  const from = weekStart(cursor)
  return { from, to: addDays(from, 7) }
}

/** Previous or next day, week or month. */
export function step(view: CalView, cursor: number, dir: 1 | -1): number {
  if (view === 'day') return addDays(startOfDay(cursor), dir)
  if (view === 'month') {
    const d = new Date(cursor)
    return new Date(d.getFullYear(), d.getMonth() + dir, 1).getTime()
  }
  return addDays(weekStart(cursor), 7 * dir)
}

/** "14 – 20 December 2026", "Wednesday 16 December 2026" or "December 2026". */
export function rangeTitle(view: CalView, cursor: number, locale?: string): string {
  const fmt = (at: number, options: Intl.DateTimeFormatOptions): string =>
    new Date(at).toLocaleDateString(locale, options)
  if (view === 'day')
    return fmt(cursor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  if (view === 'month' || view === 'list') return fmt(cursor, { month: 'long', year: 'numeric' })
  const a = weekStart(cursor)
  const b = addDays(a, 6)
  const [da, db] = [new Date(a), new Date(b)]
  if (da.getFullYear() !== db.getFullYear())
    return `${fmt(a, { day: 'numeric', month: 'short', year: 'numeric' })} – ${fmt(b, { day: 'numeric', month: 'short', year: 'numeric' })}`
  if (da.getMonth() !== db.getMonth())
    return `${fmt(a, { day: 'numeric', month: 'short' })} – ${fmt(b, { day: 'numeric', month: 'short' })} ${db.getFullYear()}`
  return `${da.getDate()} – ${db.getDate()} ${fmt(b, { month: 'long' })} ${db.getFullYear()}`
}

// ---------- what runs when ----------

function clock(time: string): { h: number; m: number } {
  const [h, m] = time.split(':').map(Number)
  return { h: h || 0, m: m || 0 }
}

/**
 * The clock times a schedule runs at from `from` up to (not including) `to`.
 * The same rules as the scheduler's `nextRun`: a month without the day (the
 * 31st) runs on its last day. "Every N minutes" and triggers have no clock
 * times of their own.
 */
export function occurrences(when: When, from: number, to: number): number[] {
  const found: number[] = []
  const keep = (at: number): void => {
    if (at >= from && at < to) found.push(at)
  }
  if (when.kind === 'once') keep(when.at)
  else if (when.kind === 'daily') {
    const { h, m } = clock(when.time)
    for (let day = startOfDay(from); day < to; day = addDays(day, 1)) {
      const d = new Date(day)
      if (when.days && !when.days.includes(d.getDay())) continue
      keep(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime())
    }
  } else if (when.kind === 'monthly') {
    const { h, m } = clock(when.time)
    const start = new Date(from)
    for (let add = 0; add < 240; add++) {
      const year = start.getFullYear()
      const month = start.getMonth() + add
      if (new Date(year, month, 1).getTime() >= to) break
      const last = new Date(year, month + 1, 0).getDate()
      keep(new Date(year, month, Math.min(when.day, last), h, m).getTime())
    }
  }
  return found
}

/** The most runs of one "every N hours" schedule drawn at once. */
const MAX_STEPS = 400

/**
 * Everything the calendar draws between `from` and `to`: past runs as they
 * happened (kept by the engine), and what is still to come worked out from
 * each schedule. Nothing is drawn for a time that passed without a run (the
 * laptop was off): the calendar's past is what really ran. Kinds in `hidden`
 * are left out.
 */
export function calendarEvents(input: {
  schedules: ScheduleRow[]
  runs: RunRow[]
  from: number
  to: number
  now: number
  hidden?: Kind[]
}): CalEvent[] {
  const { schedules, runs, from, to, now } = input
  const hidden = new Set(input.hidden ?? [])
  const byId = new Map(schedules.map((s) => [s.id, s]))
  const events: CalEvent[] = []

  runs.forEach((r, i) => {
    const s = byId.get(r.scheduleId)
    if (!s || r.at < from || r.at >= to || hidden.has(kindOf(s.action))) return
    events.push({
      key: `run:${r.scheduleId}:${r.at}:${i}`,
      scheduleId: s.id,
      title: s.name,
      sub: r.status === 'failed' ? r.note : `${who(s.action)} · ${s.whenText}`,
      kind: kindOf(s.action),
      at: r.at,
      state: r.status,
      taskId: r.taskId,
      note: r.note
    })
  })

  for (const s of schedules) {
    if (hidden.has(kindOf(s.action))) continue
    let times: number[]
    if (s.when.kind === 'interval') {
      // Its times count from its last run, so only the engine's next time is known.
      if (!s.enabled || s.nextAt === null) continue
      times = []
      const every = s.when.minutes * 60_000
      // More often than hourly would fill the day: only the next one is drawn.
      const steps = s.when.minutes < 60 ? 1 : MAX_STEPS
      for (let t = s.nextAt, n = 0; t < to && n < steps; t += every, n++)
        if (t >= from) times.push(t)
    } else times = occurrences(s.when, from, to)
    for (const at of times) {
      if (at <= now) continue
      events.push({
        key: `next:${s.id}:${at}`,
        scheduleId: s.id,
        title: s.name,
        sub: `${who(s.action)} · ${s.enabled ? s.whenText : 'Paused'}`,
        kind: kindOf(s.action),
        at,
        state: s.enabled ? 'next' : 'paused',
        taskId: null,
        note: null
      })
    }
  }
  return events.sort((a, b) => a.at - b.at || a.title.localeCompare(b.title))
}

/** Schedules without a clock (§86.6): a file lands in a folder, a mail arrives. */
export function triggers(schedules: ScheduleRow[]): ScheduleRow[] {
  return schedules.filter((s) => s.when.kind === 'folder' || s.when.kind === 'event')
}

/** How many schedules there are of each kind, for the Show list. */
export function kindCounts(schedules: ScheduleRow[]): Record<Kind, number> {
  const counts: Record<Kind, number> = { task: 0, watch: 0, recording: 0 }
  for (const s of schedules) counts[kindOf(s.action)]++
  return counts
}

/**
 * A day's events for the month view, where there is room for a few lines only:
 * one line per schedule, with how many times it runs that day.
 */
export function dayChips(events: CalEvent[]): { event: CalEvent; count: number }[] {
  const chips = new Map<string, { event: CalEvent; count: number }>()
  for (const event of events) {
    const chip = chips.get(event.scheduleId)
    if (chip) chip.count++
    else chips.set(event.scheduleId, { event, count: 1 })
  }
  return [...chips.values()]
}

// ---------- a day's column ----------

/** A run has no length of its own; this many minutes is drawn so its name can be read. */
export const EVENT_MINUTES = 45

export interface Placed {
  event: CalEvent
  /** Minutes after midnight where it is drawn. */
  minute: number
  /** Its column among the events it overlaps, and how many columns there are. */
  lane: number
  lanes: number
}

/** Where a day's events sit: ones that overlap share the width side by side. */
export function layoutDay(events: CalEvent[]): Placed[] {
  const placed: Placed[] = []
  let cluster: Placed[] = []
  let ends: number[] = []
  let clusterEnd = -1
  const flush = (): void => {
    for (const p of cluster) p.lanes = ends.length
    placed.push(...cluster)
    cluster = []
    ends = []
  }
  for (const event of [...events].sort((a, b) => a.at - b.at)) {
    const d = new Date(event.at)
    // The last ones of the day stay inside it.
    const minute = Math.min(d.getHours() * 60 + d.getMinutes(), 24 * 60 - EVENT_MINUTES)
    if (cluster.length && minute >= clusterEnd) flush()
    let lane = ends.findIndex((end) => end <= minute)
    if (lane === -1) lane = ends.push(0) - 1
    ends[lane] = minute + EVENT_MINUTES
    clusterEnd = Math.max(clusterEnd, minute + EVENT_MINUTES)
    cluster.push({ event, minute, lane, lanes: 1 })
  }
  flush()
  return placed
}

// ---------- a clicked time slot ----------

export type Repeat = 'once' | 'daily' | 'weekdays' | 'weekly' | 'monthly'

const pad = (n: number): string => String(n).padStart(2, '0')

/** "08:00" for a time input. */
export function timeText(at: number): string {
  const d = new Date(at)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "2026-12-16" for a date input. */
export function dateText(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** A date input's and a time input's values as a local time, or null when either is unfinished. */
export function fromInputs(date: string, time: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const t = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!d || !t) return null
  const at = new Date(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]).getTime()
  return Number.isFinite(at) ? at : null
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** The repeat choices for a slot, in words that name its day. */
export function repeatLabel(repeat: Repeat, at: number): string {
  const d = new Date(at)
  switch (repeat) {
    case 'once':
      return 'Once'
    case 'daily':
      return 'Every day'
    case 'weekdays':
      return 'Every weekday'
    case 'weekly':
      return `Every week on ${WEEKDAYS[d.getDay()]}`
    case 'monthly':
      return `Every month on day ${d.getDate()}`
  }
}

/** The schedule's "when" for a slot and a repeat, as the engine checks it. */
export function whenFor(repeat: Repeat, at: number): Record<string, unknown> {
  const d = new Date(at)
  const time = timeText(at)
  switch (repeat) {
    case 'once':
      return { kind: 'once', at }
    case 'daily':
      return { kind: 'daily', time }
    case 'weekdays':
      return { kind: 'daily', time, days: [1, 2, 3, 4, 5] }
    case 'weekly':
      return { kind: 'daily', time, days: [d.getDay()] }
    case 'monthly':
      return { kind: 'monthly', day: d.getDate(), time }
  }
}

/**
 * The time New automation starts with: the next full hour when today is on
 * screen, else 09:00 on the day being looked at (never a time already gone).
 */
export function defaultSlot(cursor: number, now: number): number {
  const n = new Date(now)
  const nextHour = new Date(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours() + 1).getTime()
  if (sameDay(cursor, now)) return nextHour
  const c = new Date(cursor)
  const nine = new Date(c.getFullYear(), c.getMonth(), c.getDate(), 9).getTime()
  return nine > now ? nine : nextHour
}
