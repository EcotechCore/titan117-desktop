// Layout v3 (decisions §86.6): Automations as a calendar. The list panel (a
// small month, which kinds show, and what runs on an event), the Day, Week and
// Month views, the menu on an empty time slot and its short form. What falls
// where is worked out in calendar-lib.ts. Everything here is the user's own
// click on this laptop; a run still asks before it sends, pays or publishes.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import {
  addDays,
  calendarEvents,
  dateText,
  dayChips,
  defaultSlot,
  EVENT_MINUTES,
  fromInputs,
  kindCounts,
  KINDS,
  layoutDay,
  monthDays,
  range,
  rangeTitle,
  repeatLabel,
  sameDay,
  step,
  timeText,
  triggers,
  whenFor,
  type CalEvent,
  type CalView,
  type Kind,
  type Repeat,
  type ScheduleRow
} from './calendar-lib'
import {
  useAutomations,
  useMinute,
  type CalDraft,
  type CalState,
  type Listing,
  type Post,
  type Send
} from './automations-data'
import type { EngineClient } from './engine'
import { Icon } from './ui'

const KIND_ICON: Record<Kind, 'tasks' | 'globe' | 'play'> = {
  task: 'tasks',
  watch: 'globe',
  recording: 'play'
}

const HOUR_PX = 52
const pad = (n: number): string => String(n).padStart(2, '0')
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function whenText(at: number): string {
  return new Date(at).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// ---------- the list panel ----------

export function AutomationsPanel({
  client,
  changed,
  onProblem,
  cal,
  onCal
}: {
  client: EngineClient | null
  changed: number
  onProblem(error: unknown): void
  cal: CalState
  onCal(patch: Partial<CalState>): void
}): React.JSX.Element {
  const { data } = useAutomations(client, changed, onProblem)
  const now = useMinute()
  const schedules = data?.schedules ?? []
  const counts = kindCounts(schedules)
  const onEvent = triggers(schedules)
  // The small month follows the day looked at until its own arrows move it.
  const [moved, setMoved] = useState({ from: cal.cursor, to: cal.cursor })
  const month = moved.from === cal.cursor ? moved.to : cal.cursor
  const shown = range(cal.view === 'list' ? 'week' : cal.view, cal.cursor)
  const inRange = cal.view !== 'month' && cal.view !== 'list'

  return (
    <nav className="side ac-panel" aria-label="Automations">
      <h1 className="panel-title">Automations</h1>
      <button
        className="btn btn-primary ac-new"
        onClick={() => onCal({ draft: { at: defaultSlot(cal.cursor, Date.now()), kind: 'task' } })}
      >
        <Icon name="plus" />
        New automation
      </button>

      <div className="side-scroll ac-panel-scroll">
        <section className="ac-mini" aria-label="Pick a day">
          <div className="ac-mini-head">
            <span>
              {new Date(month).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </span>
            <button
              className="icon-btn"
              aria-label="Previous month"
              onClick={() => setMoved({ from: cal.cursor, to: step('month', month, -1) })}
            >
              <Icon name="back" />
            </button>
            <button
              className="icon-btn"
              aria-label="Next month"
              onClick={() => setMoved({ from: cal.cursor, to: step('month', month, 1) })}
            >
              <Icon name="forward" />
            </button>
          </div>
          <div className="ac-mini-grid">
            {DOW.map((d) => (
              <span key={d} className="ac-mini-dow" aria-hidden="true">
                {d[0]}
              </span>
            ))}
            {monthDays(month).map((d) => (
              <button
                key={d.at}
                className={[
                  'ac-mini-day',
                  d.inMonth ? '' : 'out',
                  inRange && d.at >= shown.from && d.at < shown.to ? 'in' : '',
                  sameDay(d.at, now) ? 'today' : ''
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={new Date(d.at).toLocaleDateString(undefined, { dateStyle: 'full' })}
                aria-current={sameDay(d.at, now) ? 'date' : undefined}
                onClick={() =>
                  onCal({ cursor: d.at, ...(cal.view === 'list' ? { view: 'week' as const } : {}) })
                }
              >
                {new Date(d.at).getDate()}
              </button>
            ))}
          </div>
        </section>

        <section aria-label="Show">
          <h2 className="ac-label">Show</h2>
          {KINDS.map(({ kind, label }) => {
            const on = !cal.hidden.includes(kind)
            return (
              <button
                key={kind}
                role="checkbox"
                aria-checked={on}
                className={`ac-show k-${kind}`}
                onClick={() =>
                  onCal({
                    hidden: on ? [...cal.hidden, kind] : cal.hidden.filter((k) => k !== kind)
                  })
                }
              >
                <span className={on ? 'ac-box on' : 'ac-box'}>
                  <Icon name="check" />
                </span>
                <span className="nav-text">{label}</span>
                <span className="ac-show-n">{counts[kind]}</span>
              </button>
            )
          })}
        </section>

        <section className="ac-events" aria-label="Runs on an event">
          <h2 className="ac-events-title">Runs on an event</h2>
          {onEvent.length === 0 && (
            <p className="hint ac-events-none">
              Nothing yet. A new file in a folder or a new mail can start a task.{' '}
              <button className="link" onClick={() => onCal({ view: 'list' })}>
                Add one
              </button>
            </p>
          )}
          {onEvent.map((s) => (
            <button
              key={s.id}
              className="ac-event-row"
              title={`${s.name}: open the list`}
              onClick={() => onCal({ view: 'list' })}
            >
              <Icon name="bolt" />
              <span className="ac-event-text">
                <span className={s.enabled ? 'ac-event-when' : 'ac-event-when faint'}>
                  {s.whenText}
                </span>
                <span className="ac-event-then">
                  {s.enabled ? s.actionText : `Paused · ${s.actionText}`}
                </span>
              </span>
            </button>
          ))}
        </section>
      </div>
    </nav>
  )
}

// ---------- the bar over the calendar ----------

const VIEWS: { view: CalView; label: string }[] = [
  { view: 'day', label: 'Day' },
  { view: 'week', label: 'Week' },
  { view: 'month', label: 'Month' },
  { view: 'list', label: 'List' }
]

export function CalendarBar({
  cal,
  onCal
}: {
  cal: CalState
  onCal(patch: Partial<CalState>): void
}): React.JSX.Element {
  const list = cal.view === 'list'
  const unit = cal.view === 'day' ? 'day' : cal.view === 'month' ? 'month' : 'week'
  return (
    <div className="ac-bar">
      {!list && (
        <>
          <button className="btn" onClick={() => onCal({ cursor: Date.now() })}>
            Today
          </button>
          <span className="ac-bar-nav">
            <button
              className="icon-btn"
              aria-label={`Previous ${unit}`}
              onClick={() => onCal({ cursor: step(cal.view, cal.cursor, -1) })}
            >
              <Icon name="back" />
            </button>
            <button
              className="icon-btn"
              aria-label={`Next ${unit}`}
              onClick={() => onCal({ cursor: step(cal.view, cal.cursor, 1) })}
            >
              <Icon name="forward" />
            </button>
          </span>
        </>
      )}
      <h2 className="ac-bar-title">
        {list ? 'Everything that runs by itself' : rangeTitle(cal.view, cal.cursor)}
      </h2>
      <span className="toolbar-fill" />
      <div className="ac-tabs" role="tablist" aria-label="Calendar view">
        {VIEWS.map((v) => (
          <button
            key={v.view}
            role="tab"
            aria-selected={cal.view === v.view}
            className={cal.view === v.view ? 'ac-tab on' : 'ac-tab'}
            onClick={() => onCal({ view: v.view })}
          >
            {v.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// ---------- Day, Week and Month ----------

export function CalendarBody({
  cal,
  onCal,
  data,
  post,
  onOpenTask
}: {
  cal: CalState
  onCal(patch: Partial<CalState>): void
  data: Listing
  post: Post
  onOpenTask(id: string): void
}): React.JSX.Element {
  const now = useMinute()
  const { from, to } = range(cal.view, cal.cursor)
  const events = useMemo(
    () =>
      calendarEvents({
        schedules: data.schedules,
        runs: data.runs ?? [],
        from,
        to,
        now,
        hidden: cal.hidden
      }),
    [data.schedules, data.runs, from, to, now, cal.hidden]
  )
  if (cal.view === 'month')
    return <MonthGrid cursor={cal.cursor} events={events} now={now} onCal={onCal} />
  return (
    <TimeGrid
      // A new set of days starts with nothing open.
      key={`${cal.view}:${from}`}
      days={Array.from({ length: cal.view === 'day' ? 1 : 7 }, (_, i) => addDays(from, i))}
      events={events}
      now={now}
      schedules={data.schedules}
      post={post}
      onOpenTask={onOpenTask}
      onCal={onCal}
    />
  )
}

function TimeGrid({
  days,
  events,
  now,
  schedules,
  post,
  onOpenTask,
  onCal
}: {
  days: number[]
  events: CalEvent[]
  now: number
  schedules: ScheduleRow[]
  post: Post
  onOpenTask(id: string): void
  onCal(patch: Partial<CalState>): void
}): React.JSX.Element {
  const body = useRef<HTMLDivElement>(null)
  /** The clicked empty slot's time, or the clicked event's key. */
  const [menu, setMenu] = useState<number | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const popped = menu !== null || open !== null

  // The working day is in view first; the night is a scroll away.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 7 * HOUR_PX - 8
  }, [])

  useEffect(() => {
    if (!popped) return
    const close = (): void => {
      setMenu(null)
      setOpen(null)
    }
    const onDown = (e: MouseEvent): void => {
      if (!(e.target as Element).closest?.('.ac-pop')) close()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [popped])

  const nowDate = new Date(now)
  const nowTop = ((nowDate.getHours() * 60 + nowDate.getMinutes()) / 60) * HOUR_PX
  /** A menu or card stays inside the day, and opens leftwards in the right-hand days. */
  const popStyle = (minute: number, height: number, index: number): React.CSSProperties => ({
    top: Math.max(4, Math.min((minute / 60) * HOUR_PX + 12, 24 * HOUR_PX - height)),
    ...(days.length > 1 && index >= days.length / 2 ? { right: 8 } : { left: 8 })
  })

  return (
    <div className="ac-body" ref={body}>
      <div className="ac-head" style={{ '--days': days.length } as React.CSSProperties}>
        <span />
        {days.map((day) => {
          const d = new Date(day)
          const today = sameDay(day, now)
          return (
            <div key={day} className={today ? 'ac-day today' : 'ac-day'}>
              <span className="ac-dow">{DOW[(d.getDay() + 6) % 7]}</span>
              <button
                className="ac-num"
                aria-label={`${d.toLocaleDateString(undefined, { dateStyle: 'full' })}: show this day`}
                aria-current={today ? 'date' : undefined}
                onClick={() => onCal({ view: 'day', cursor: day })}
              >
                {d.getDate()}
              </button>
            </div>
          )
        })}
      </div>
      <div className="ac-cols" style={{ '--days': days.length } as React.CSSProperties}>
        <div className="ac-hours" aria-hidden="true">
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="ac-hour">
              {h === 0 ? '' : `${pad(h)}:00`}
            </div>
          ))}
        </div>
        {days.map((day, index) => {
          const d = new Date(day)
          const end = addDays(day, 1)
          const placed = layoutDay(events.filter((e) => e.at >= day && e.at < end))
          const weekend = d.getDay() === 0 || d.getDay() === 6
          const opened = placed.find((p) => p.event.key === open)
          const openedSchedule = opened && schedules.find((s) => s.id === opened.event.scheduleId)
          const menuHere = menu !== null && sameDay(menu, day)
          return (
            <div key={day} className={weekend ? 'ac-col weekend' : 'ac-col'}>
              {Array.from({ length: 24 }, (_, h) => {
                const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime()
                return (
                  <button
                    key={h}
                    className={menu === at ? 'ac-slot on' : 'ac-slot'}
                    aria-label={`${whenText(at)}, add an automation`}
                    aria-haspopup="menu"
                    onClick={() => {
                      setOpen(null)
                      setMenu(at)
                    }}
                  />
                )
              })}
              {placed.map(({ event: e, minute, lane, lanes }) => (
                <button
                  key={e.key}
                  className={`ac-ev k-${e.kind} s-${e.state}`}
                  style={{
                    top: (minute / 60) * HOUR_PX + 1,
                    left: `calc(4px + (100% - 8px) * ${lane} / ${lanes})`,
                    width: `calc((100% - 8px) / ${lanes} - 2px)`
                  }}
                  title={`${e.title} · ${timeText(e.at)}`}
                  aria-expanded={open === e.key}
                  onClick={() => {
                    setMenu(null)
                    setOpen(open === e.key ? null : e.key)
                  }}
                >
                  <span className="ac-ev-top">
                    <span className="ac-ev-title">{e.title}</span>
                    {e.state === 'done' && (
                      <span className="ac-mark ok" role="img" aria-label="Ran">
                        <Icon name="check" />
                      </span>
                    )}
                    {e.state === 'failed' && (
                      <span className="ac-mark bad" role="img" aria-label="Didn’t run or failed">
                        <Icon name="x" />
                      </span>
                    )}
                    {e.state === 'running' && (
                      <span className="dot dot-running" role="img" aria-label="Working" />
                    )}
                  </span>
                  <span className="ac-ev-sub">
                    {timeText(e.at)} · {e.sub}
                  </span>
                </button>
              ))}
              {sameDay(day, now) && (
                <div className="ac-now" style={{ top: nowTop }} aria-hidden="true" />
              )}
              {menuHere && (
                <div
                  className="ac-pop ac-menu"
                  role="menu"
                  style={popStyle(new Date(menu).getHours() * 60, 196, index)}
                >
                  <p className="ac-menu-when">{whenText(menu)}</p>
                  {SLOT_OPTIONS.map((o) => (
                    <button
                      key={o.kind}
                      role="menuitem"
                      className="ac-opt"
                      onClick={() => {
                        setMenu(null)
                        onCal({ draft: { at: menu, kind: o.kind } })
                      }}
                    >
                      <span className={`ac-tile k-${o.kind}`}>
                        <Icon name={KIND_ICON[o.kind]} />
                      </span>
                      <span>
                        <span className="ac-opt-title">{o.title}</span>
                        <span className="ac-opt-help">{o.help}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {opened && openedSchedule && (
                <EventCard
                  event={opened.event}
                  schedule={openedSchedule}
                  style={popStyle(opened.minute + EVENT_MINUTES, 230, index)}
                  post={post}
                  onOpenTask={onOpenTask}
                  onClose={() => setOpen(null)}
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const SLOT_OPTIONS: { kind: Kind; title: string; help: string }[] = [
  { kind: 'task', title: 'Run a task', help: 'Ask an agent to do something at this time' },
  { kind: 'watch', title: 'Watch a web page', help: 'Check a page and tell you what changed' },
  { kind: 'recording', title: 'Play a recording', help: 'Repeat steps you recorded' }
]

/** A clicked run: what it is, how it went, and the schedule's own buttons. */
function EventCard({
  event: e,
  schedule: s,
  style,
  post,
  onOpenTask,
  onClose
}: {
  event: CalEvent
  schedule: ScheduleRow
  style: React.CSSProperties
  post: Post
  onOpenTask(id: string): void
  onClose(): void
}): React.JSX.Element {
  const at = whenText(e.at)
  const line =
    e.state === 'next'
      ? `Next: ${at}`
      : e.state === 'paused'
        ? `Paused. It would run ${at}.`
        : e.state === 'running'
          ? `Started ${at}, still working.`
          : e.state === 'done'
            ? `Ran ${at}.`
            : `${at}: ${e.note ?? 'It didn’t run.'}`
  const act = (action: string, body: unknown): void => {
    onClose()
    void post(action, body)
  }
  return (
    <div className="ac-pop ac-card" role="dialog" aria-label={e.title} style={style}>
      <p className="ac-card-title">
        <span className={`ac-dot k-${e.kind}`} aria-hidden="true" />
        {e.title}
      </p>
      <p className="ac-card-when">{s.whenText}</p>
      <p className="ac-card-what">{s.actionText}</p>
      <p className={e.state === 'failed' ? 'ac-card-state bad' : 'ac-card-state'}>{line}</p>
      <div className="ac-card-actions">
        {e.taskId && (
          <button className="btn btn-primary btn-small" onClick={() => onOpenTask(e.taskId!)}>
            Open the run
          </button>
        )}
        <button className="btn btn-small" onClick={() => act('schedule-run', { id: s.id })}>
          Run now
        </button>
        <button
          className="btn btn-small"
          onClick={() => act('schedule-set', { id: s.id, enabled: !s.enabled })}
        >
          {s.enabled ? 'Pause' : 'Resume'}
        </button>
        <button className="btn btn-small" onClick={() => act('schedule-remove', { id: s.id })}>
          Remove
        </button>
      </div>
    </div>
  )
}

const MONTH_CHIPS = 3

function MonthGrid({
  cursor,
  events,
  now,
  onCal
}: {
  cursor: number
  events: CalEvent[]
  now: number
  onCal(patch: Partial<CalState>): void
}): React.JSX.Element {
  const days = monthDays(cursor)
  return (
    <div className="ac-month">
      <div className="ac-month-head" aria-hidden="true">
        {DOW.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div
        className="ac-month-grid"
        style={{ gridTemplateRows: `repeat(${days.length / 7}, minmax(0, 1fr))` }}
      >
        {days.map((d) => {
          const end = addDays(d.at, 1)
          const mine = dayChips(events.filter((e) => e.at >= d.at && e.at < end))
          const date = new Date(d.at)
          const today = sameDay(d.at, now)
          return (
            <button
              key={d.at}
              className={['ac-cell', d.inMonth ? '' : 'out', today ? 'today' : '']
                .filter(Boolean)
                .join(' ')}
              aria-label={`${date.toLocaleDateString(undefined, { dateStyle: 'full' })}, ${mine.length} automation${mine.length === 1 ? '' : 's'}: show this day`}
              aria-current={today ? 'date' : undefined}
              onClick={() => onCal({ view: 'day', cursor: d.at })}
            >
              <span className="ac-cell-n">{date.getDate()}</span>
              {mine.slice(0, MONTH_CHIPS).map(({ event: e, count }) => (
                <span key={e.key} className={`ac-chip k-${e.kind} s-${e.state}`}>
                  <span className="ac-chip-time">{timeText(e.at)}</span>
                  <span className="ac-chip-title">{e.title}</span>
                  {count > 1 && <span className="ac-chip-n">×{count}</span>}
                </span>
              ))}
              {mine.length > MONTH_CHIPS && (
                <span className="ac-more">+{mine.length - MONTH_CHIPS} more</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------- the short form (§86.6: "with the time filled in") ----------

const REPEATS: Repeat[] = ['once', 'daily', 'weekdays', 'weekly', 'monthly']
const NEW_WATCH = ':new'

export function NewAutomation({
  draft,
  data,
  send,
  onClose,
  onRecord
}: {
  draft: CalDraft
  data: Listing
  send: Send
  onClose(): void
  /** No recording yet: go and record one. */
  onRecord(): void
}): React.JSX.Element {
  const [kind, setKind] = useState<Kind>(draft.kind)
  // Opened by Schedule on a recording: that one, named after it (decisions §86.7).
  const preset = data.recordings.find((r) => r.name === draft.recording)
  const [name, setName] = useState(preset?.title ?? '')
  const [date, setDate] = useState(() => dateText(draft.at))
  const [time, setTime] = useState(() => timeText(draft.at))
  // A time already gone can only repeat.
  const [repeat, setRepeat] = useState<Repeat>(() => (draft.at <= Date.now() ? 'weekly' : 'once'))
  const [agent, setAgent] = useState(data.agents.includes('Titan') ? 'Titan' : data.agents[0])
  const [prompt, setPrompt] = useState('')
  const [watch, setWatch] = useState(NEW_WATCH)
  const [url, setUrl] = useState('')
  const [about, setAbout] = useState('')
  const [recording, setRecording] = useState(preset?.name ?? data.recordings[0]?.name ?? '')
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => first.current?.focus(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const now = useMinute()
  const at = fromInputs(date, time)
  const gone = at !== null && repeat === 'once' && at <= now
  const chosen = data.recordings.find((r) => r.name === recording)
  const needs = (chosen?.variables ?? []).filter(
    (v) => !v.default && !(values[v.name] ?? '').trim()
  )
  const ready =
    !!name.trim() &&
    at !== null &&
    !gone &&
    (kind === 'task'
      ? !!prompt.trim() && !!agent
      : kind === 'watch'
        ? watch !== NEW_WATCH || !!url.trim()
        : !!chosen && needs.length === 0)

  async function add(): Promise<void> {
    if (at === null) return
    setBusy(true)
    setProblem(null)
    try {
      let action: Record<string, unknown>
      if (kind === 'task') action = { kind: 'task', agent, prompt }
      else if (kind === 'recording') action = { kind: 'recording', recording, values }
      else {
        let which = watch
        if (which === NEW_WATCH) {
          await send('watch', { name, about, urls: [url.trim()], browser: false })
          // Made: a second try (say the schedule's name was taken) uses it, not another.
          which = name.trim()
          setWatch(which)
        }
        action = { kind: 'watch', watch: which }
      }
      await send('schedule', { name, when: whenFor(repeat, at), action })
      onClose()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That didn’t work.')
      setBusy(false)
    }
  }

  return (
    <div className="modal-back" onMouseDown={onClose}>
      <div
        className="modal ac-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="New automation"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="ac-dialog-head">
          <h2>New automation</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        <div className="ac-form">
          <div className="ac-tabs ac-kinds" role="tablist" aria-label="What runs">
            {SLOT_OPTIONS.map((o) => (
              <button
                key={o.kind}
                role="tab"
                aria-selected={kind === o.kind}
                className={kind === o.kind ? 'ac-tab on' : 'ac-tab'}
                onClick={() => {
                  setKind(o.kind)
                  setProblem(null)
                }}
              >
                <span className={`ac-dot k-${o.kind}`} aria-hidden="true" />
                {o.title}
              </button>
            ))}
          </div>

          <label className="ac-field">
            Name
            <input
              ref={first}
              value={name}
              maxLength={80}
              placeholder={
                kind === 'task'
                  ? 'Morning brief'
                  : kind === 'watch'
                    ? 'Competitor prices'
                    : 'Export invoices'
              }
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          {kind === 'task' && (
            <>
              <label className="ac-field">
                Agent
                <select value={agent} onChange={(e) => setAgent(e.target.value)}>
                  {data.agents.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              <label className="ac-field">
                What should it do each time?
                <textarea
                  rows={3}
                  maxLength={4000}
                  placeholder="Summarise yesterday's new files in the Invoices folder and list anything unpaid."
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </label>
            </>
          )}

          {kind === 'watch' && (
            <>
              <label className="ac-field">
                Which page
                <select value={watch} onChange={(e) => setWatch(e.target.value)}>
                  <option value={NEW_WATCH}>A new page…</option>
                  {data.watches.map((w) => (
                    <option key={w.id} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </label>
              {watch === NEW_WATCH && (
                <>
                  <label className="ac-field">
                    Page or RSS feed address
                    <input
                      value={url}
                      placeholder="https://example.gov/new-acts"
                      onChange={(e) => setUrl(e.target.value)}
                    />
                  </label>
                  <label className="ac-field">
                    What matters to you in it (optional)
                    <input value={about} onChange={(e) => setAbout(e.target.value)} />
                  </label>
                </>
              )}
            </>
          )}

          {kind === 'recording' &&
            (data.recordings.length === 0 ? (
              <p className="ac-none">
                You have no recordings yet. Do something once in the browser and Titan117 can repeat
                it at this time.{' '}
                <button className="link" onClick={onRecord}>
                  Record your steps
                </button>
              </p>
            ) : (
              <>
                <label className="ac-field">
                  Recording
                  <select
                    value={recording}
                    onChange={(e) => {
                      setRecording(e.target.value)
                      setValues({})
                    }}
                  >
                    {data.recordings.map((r) => (
                      <option key={r.name} value={r.name}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </label>
                {chosen?.variables.map((v) => (
                  <label key={v.name} className="ac-field">
                    {v.label}
                    <input
                      value={values[v.name] ?? ''}
                      placeholder={v.default}
                      onChange={(e) => setValues({ ...values, [v.name]: e.target.value })}
                    />
                  </label>
                ))}
              </>
            ))}

          <div className="ac-when">
            <label className="ac-field">
              Date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="ac-field">
              Time
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
            <label className="ac-field ac-repeat">
              Repeat
              <select value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)}>
                {REPEATS.map((r) => (
                  <option key={r} value={r}>
                    {repeatLabel(r, at ?? draft.at)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {gone && (
            <p className="warn">That time has already passed. Pick a later one, or a repeat.</p>
          )}
          {problem && (
            <p className="warn" role="alert">
              {problem}
            </p>
          )}
          <p className="ac-note">
            It runs on this laptop while Titan117 is open, and catches up once after the laptop was
            off. Anything that sends, pays or publishes still waits for you.
          </p>
        </div>
        <div className="ac-dialog-foot">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={!ready || busy} onClick={() => void add()}>
            Add
          </button>
        </div>
      </div>
    </div>
  )
}
