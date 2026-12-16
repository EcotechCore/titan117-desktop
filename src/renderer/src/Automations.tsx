// Automations (phase 13; decisions §61): what runs by itself. Schedules in
// plain words (8.10) and web watches (5.5). Recordings and the saved logins they
// use have their own screen (Recordings.tsx, decisions §86.7); here they are
// only timed. Everything here is on this laptop; a schedule runs while Titan117
// is open and catches up afterwards.
import { useEffect, useState } from 'react'

import { CalendarBar, CalendarBody, NewAutomation } from './AutomationsCalendar'
import { useAutomations, type CalState, type Listing, type Post } from './automations-data'
import type { EngineClient } from './engine'
import {
  draftConditions,
  draftSource,
  EMPTY_EVENT,
  type ConditionDraft,
  type EventKind
} from './event-draft'
import { Conditions, EventFields } from './EventFields'
import { LearnedSection } from './Learned'
import { Icon } from './ui'

/** Ready-made schedules (8.10): one click, then yours to pause, change or remove. */
const EXAMPLES: {
  id: string
  name: string
  what: string
  /** What the user fills in first, if anything. */
  ask?: { label: string; placeholder: string }
  when: Record<string, unknown>
  whenText: string
  agent: string
  prompt(value: string): string
}[] = [
  {
    id: 'briefing',
    name: 'Morning briefing',
    what: 'What needs you today: approvals waiting, what changed in your folders since yesterday, and what your web watches saw.',
    when: { kind: 'daily', time: '08:00', days: [1, 2, 3, 4, 5] },
    whenText: 'Every weekday at 08:00',
    agent: 'Titan',
    prompt: () =>
      'Give me a short morning briefing, most important first: (1) what my web watches saw since yesterday (watch_list, then the latest changes of each); (2) files added or changed in my folders since yesterday, by folder; (3) how yesterday’s scheduled runs went (schedule_list). Keep it under 15 lines and say plainly when there is nothing new.'
  },
  {
    id: 'seo',
    name: 'Weekly SEO re-audit',
    what: 'The SEO agent audits your site again and says what was fixed and what is new.',
    ask: { label: 'Your site', placeholder: 'https://your-site.com' },
    when: { kind: 'daily', time: '09:00', days: [1] },
    whenText: 'Every Monday at 09:00',
    agent: 'SEO agent',
    prompt: (site) =>
      `Audit ${site} with site_audit and tell me, in a few points, what was fixed since the last audit, what is new, and the three things most worth fixing now.`
  },
  {
    id: 'backup',
    name: 'Weekly backup',
    what: 'A dated ZIP copy of one folder, kept in a "backups" folder beside it. It asks before it writes.',
    ask: { label: 'Folder to back up', placeholder: 'Documents' },
    when: { kind: 'daily', time: '17:00', days: [5] },
    whenText: 'Every Friday at 17:00',
    agent: 'Titan',
    prompt: (folder) =>
      `Make a backup of the folder "${folder}": a ZIP file named after the folder and today's date, saved in a "backups" folder inside the allowed folders (make it if it's missing, and never put the backup inside the folder being backed up). Then say where the file is and how big it is. If older backups of this folder exist, list them and ask before removing any.`
  }
]

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function time(at: number | null): string {
  return at
    ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : 'never'
}

export function AutomationsView({
  client,
  changed,
  onProblem,
  onOpenTask,
  onAskTitan,
  agent,
  cal,
  onCal,
  onRecordings
}: {
  client: EngineClient | null
  changed: number
  onProblem(error: unknown): void
  onOpenTask(id: string): void
  /** Start a task for Titan with these words (a schedule in plain words, 8.10). */
  onAskTitan(text: string): void
  /** Opened from an agent's page: the form starts with that agent (a trigger, 4.1). */
  agent?: string | null
  /** The calendar's view and day, shared with the list panel (decisions §86.6). */
  cal: CalState
  onCal(patch: Partial<CalState>): void
  /** Open Recordings, where recordings are made and edited (decisions §86.7). */
  onRecordings(): void
}): React.JSX.Element {
  const [words, setWords] = useState('')
  // How a past run ended can change without the schedules changing: look again each minute.
  const [minute, setMinute] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setMinute((n) => n + 1), 60_000)
    return () => clearInterval(timer)
  }, [])
  const { data, post, send } = useAutomations(client, `${changed}:${minute}`, onProblem)
  const list = cal.view === 'list'

  return (
    <div className="ac-screen">
      <CalendarBar cal={cal} onCal={onCal} />
      {data && !list && (
        <CalendarBody cal={cal} onCal={onCal} data={data} post={post} onOpenTask={onOpenTask} />
      )}
      {data && list && (
        <div className="ac-list">
          <div className="list-view">
            <p className="muted">
              What runs by itself: schedules, pages watched for changes, and the recordings you put
              on a schedule. Everything runs on this laptop while Titan117 is open, and catches up
              once after the laptop was off. Anything that sends, pays or publishes still waits for
              you.
            </p>

            <h2 className="section">Say it in plain words</h2>
            <div className="add-row">
              <input
                className="search"
                aria-label="A schedule in plain words"
                placeholder="Every weekday at 8, brief me on what changed in …"
                value={words}
                onChange={(e) => setWords(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && words.trim()) {
                    onAskTitan(words.trim())
                    setWords('')
                  }
                }}
              />
              <button
                className="btn btn-primary"
                disabled={!words.trim()}
                onClick={() => {
                  onAskTitan(words.trim())
                  setWords('')
                }}
              >
                Make it with Titan
              </button>
            </div>
            <p className="muted">
              Titan turns the sentence into a schedule and shows it to you before it is saved.
            </p>

            <Schedules data={data} post={post} onOpenTask={onOpenTask} agent={agent ?? null} />
            <Watches data={data} post={post} onOpenTask={onOpenTask} />
            <h2 className="section">Recordings</h2>
            <p className="muted">
              Browser steps you recorded are made, edited and run on their own screen; here they
              only get a time.{' '}
              <button className="link" onClick={onRecordings}>
                Open Recordings
              </button>
            </p>
            <LearnedSection
              client={client}
              changed={changed}
              onProblem={onProblem}
              onOpenTask={onOpenTask}
            />
          </div>
        </div>
      )}
      {data && cal.draft && (
        <NewAutomation
          key={`${cal.draft.at}:${cal.draft.kind}:${cal.draft.recording ?? ''}`}
          draft={cal.draft}
          data={data}
          send={send}
          onClose={() => onCal({ draft: null })}
          onRecord={() => {
            onCal({ draft: null })
            onRecordings()
          }}
        />
      )}
    </div>
  )
}

function Schedules({
  data,
  post,
  onOpenTask,
  agent: preset
}: {
  data: Listing
  post: Post
  onOpenTask(id: string): void
  agent: string | null
}): React.JSX.Element {
  const [name, setName] = useState('')
  const [what, setWhat] = useState<'task' | 'recording' | 'watch' | 'recipe' | 'notify'>('task')
  const [agent, setAgent] = useState(preset ?? 'Titan')
  const [folder, setFolder] = useState('')
  const [match, setMatch] = useState('')
  const [asked, setAsked] = useState<Record<string, string>>({})
  const [prompt, setPrompt] = useState('')
  const [target, setTarget] = useState('')
  const [every, setEvery] = useState<
    'day' | 'weekday' | 'week' | 'month' | 'hours' | 'folder' | EventKind
  >('weekday')
  const [event, setEvent] = useState(EMPTY_EVENT)
  const [conditions, setConditions] = useState<ConditionDraft[]>([])
  const [at, setAt] = useState('08:00')
  const [day, setDay] = useState(1)
  const [hours, setHours] = useState(2)

  const kind: EventKind | null =
    every === 'mail' || every === 'calendar' || every === 'connector' || every === 'repository'
      ? every
      : null
  const trigger = every === 'folder' || kind !== null
  const source = kind && draftSource(kind, event, data.sources)
  const rules = draftConditions(conditions)
  const when = kind
    ? { kind: 'event', source, if: rules }
    : every === 'folder'
      ? { kind: 'folder', folder: folder || data.folders[0] || '', match, if: rules }
      : every === 'hours'
        ? { kind: 'interval', minutes: Math.max(1, hours) * 60 }
        : every === 'month'
          ? { kind: 'monthly', day, time: at }
          : {
              kind: 'daily',
              time: at,
              ...(every === 'weekday'
                ? { days: [1, 2, 3, 4, 5] }
                : every === 'week'
                  ? { days: [day] }
                  : {})
            }
  const action =
    what === 'task'
      ? { kind: 'task', agent, prompt }
      : what === 'recording'
        ? { kind: 'recording', recording: target }
        : what === 'notify'
          ? { kind: 'notify' }
          : what === 'recipe'
            ? { kind: 'recipe', recipe: target }
            : { kind: 'watch', watch: target }
  const options =
    what === 'recording'
      ? data.recordings.map((r) => r.name)
      : what === 'recipe'
        ? data.recipes
        : data.watches.map((w) => w.name)
  const ready =
    name.trim() &&
    (what === 'task' ? prompt.trim() : what === 'notify' ? trigger : target) &&
    (!kind || source) &&
    (!trigger || what !== 'watch') &&
    (every !== 'folder' || data.folders.length > 0)
  const taken = new Set(data.schedules.map((s) => s.name.toLowerCase()))

  return (
    <>
      <h2 className="section">Schedules</h2>
      {data.schedules.length === 0 && <p className="empty">Nothing is scheduled yet.</p>}
      {data.schedules.map((s) => (
        <div key={s.id} className="row">
          <span className="row-icon">
            <Icon name="calendar" />
          </span>
          <div className="row-main">
            <p className={s.enabled ? 'row-title' : 'row-title faint'}>{s.name}</p>
            <p className="muted">
              {s.whenText} · {s.actionText}
            </p>
            <p className="muted">
              {s.enabled ? (
                <>
                  {s.when.kind === 'event' ? 'Next look' : 'Next'}:{' '}
                  <span className="mono">{time(s.nextAt)}</span>
                </>
              ) : (
                'Paused'
              )}
              {!s.lastAt && s.lastNote && <> · {s.lastNote}</>}
              {s.lastAt && (
                <>
                  {' '}
                  · Last: <span className="mono">{time(s.lastAt)}</span> {s.lastNote}{' '}
                  {s.lastTaskId && (
                    <button className="link" onClick={() => onOpenTask(s.lastTaskId!)}>
                      Open the run
                    </button>
                  )}
                </>
              )}
            </p>
          </div>
          <button className="btn" onClick={() => void post('schedule-run', { id: s.id })}>
            {s.when.kind === 'event' || s.when.kind === 'folder' ? 'Check now' : 'Run now'}
          </button>
          <button
            className="btn"
            onClick={() => void post('schedule-set', { id: s.id, enabled: !s.enabled })}
          >
            {s.enabled ? 'Pause' : 'Resume'}
          </button>
          <button className="btn" onClick={() => void post('schedule-remove', { id: s.id })}>
            Remove
          </button>
        </div>
      ))}
      <details className="fold">
        <summary>Ready-made schedules</summary>
        {EXAMPLES.filter((e) => !taken.has(e.name.toLowerCase())).map((e) => (
          <div key={e.id} className="row">
            <div className="row-main">
              <p className="row-title">{e.name}</p>
              <p className="muted">
                {e.whenText} · {e.agent}. {e.what}
              </p>
            </div>
            {e.ask && (
              <input
                className="search"
                aria-label={e.ask.label}
                placeholder={e.ask.placeholder}
                value={asked[e.id] ?? ''}
                onChange={(ev) => setAsked({ ...asked, [e.id]: ev.target.value })}
              />
            )}
            <button
              className="btn"
              disabled={!!e.ask && !(asked[e.id] ?? '').trim()}
              onClick={() =>
                void post('schedule', {
                  name: e.name,
                  when: e.when,
                  action: {
                    kind: 'task',
                    agent: e.agent,
                    prompt: e.prompt((asked[e.id] ?? '').trim())
                  }
                })
              }
            >
              Add
            </button>
          </div>
        ))}
        {EXAMPLES.every((e) => taken.has(e.name.toLowerCase())) && (
          <p className="muted">You have added them all.</p>
        )}
      </details>
      <details className="fold" open={!!preset}>
        <summary>Add a schedule or a trigger yourself</summary>
        <div className="add-row">
          <input
            className="search"
            placeholder="Name (e.g. Morning briefing)"
            aria-label="Schedule name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select
            aria-label="What runs"
            value={what}
            onChange={(e) => {
              setWhat(e.target.value as typeof what)
              setTarget('')
            }}
          >
            <option value="task">A task for an agent</option>
            <option value="recording">A recording</option>
            <option value="recipe">A learned task</option>
            {!trigger && <option value="watch">A web watch</option>}
            {(trigger || what === 'notify') && (
              <option value="notify">Only notify me (no AI)</option>
            )}
          </select>
          {what === 'notify' ? null : what === 'task' ? (
            <select aria-label="Agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
              {data.agents.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Which one"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">Choose…</option>
              {options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          )}
        </div>
        {what === 'task' && (
          <label className="field">
            What should it do each time?
            <textarea
              rows={3}
              placeholder="Summarise yesterday's new files in the Invoices folder and list anything unpaid."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </label>
        )}
        <div className="add-row">
          <select
            aria-label="How often"
            value={every}
            onChange={(e) => {
              setEvery(e.target.value as typeof every)
              setConditions([])
            }}
          >
            <option value="weekday">Every weekday</option>
            <option value="day">Every day</option>
            <option value="week">Every week</option>
            <option value="month">Every month</option>
            <option value="hours">Every few hours</option>
            <option value="folder">When a new file arrives in a folder</option>
            <option value="mail">When a mail arrives</option>
            <option value="calendar">When something is in the calendar</option>
            <option value="connector">When a connected service has something new</option>
            <option value="repository">When a GitHub repository changes</option>
          </select>
          {kind && (
            <EventFields kind={kind} draft={event} sources={data.sources} onChange={setEvent} />
          )}
          {every === 'folder' && (
            <>
              <select
                aria-label="Folder"
                value={folder || data.folders[0] || ''}
                onChange={(e) => setFolder(e.target.value)}
              >
                {data.folders.length === 0 && <option value="">Allow a folder first</option>}
                {data.folders.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <input
                className="search short"
                aria-label="File kinds"
                placeholder="pdf, xlsx"
                value={match}
                onChange={(e) => setMatch(e.target.value)}
              />
            </>
          )}
          {every === 'week' && (
            <select
              aria-label="Day of the week"
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
            >
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
          )}
          {every === 'month' && (
            <input
              className="search short"
              type="number"
              min={1}
              max={31}
              aria-label="Day of the month"
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
            />
          )}
          {trigger ? null : every === 'hours' ? (
            <input
              className="search short"
              type="number"
              min={1}
              max={720}
              aria-label="Hours between runs"
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
            />
          ) : (
            <input
              className="search short"
              type="time"
              aria-label="Time"
              value={at}
              onChange={(e) => setAt(e.target.value)}
            />
          )}
          <button
            className="btn btn-primary"
            disabled={!ready}
            onClick={() =>
              void post('schedule', { name, when, action }).then((ok) => {
                if (!ok) return
                setName('')
                setPrompt('')
                setTarget('')
                setConditions([])
              })
            }
          >
            Add
          </button>
        </div>
        {trigger && (
          <Conditions list={conditions} fileOnly={every === 'folder'} onChange={setConditions} />
        )}
      </details>
    </>
  )
}

function Watches({
  data,
  post,
  onOpenTask
}: {
  data: Listing
  post: Post
  onOpenTask(id: string): void
}): React.JSX.Element {
  const [name, setName] = useState('')
  const [urls, setUrls] = useState('')
  const [about, setAbout] = useState('')
  const [browser, setBrowser] = useState(false)
  return (
    <>
      <h2 className="section">Web watches</h2>
      <p className="muted">
        Pages Titan117 reads again to see what changed: an official page listing new laws, a price
        list, a competitor’s news. It reads politely and only what a site allows automated readers
        to read. To check one regularly, add a schedule for it.
      </p>
      {data.watches.map((w) => (
        <div key={w.id} className="row row-stack">
          <div className="row-line">
            <span className="row-icon">
              <Icon name="globe" />
            </span>
            <div className="row-main">
              <p className="row-title">{w.name}</p>
              <p className="muted">{w.urls.join(' · ')}</p>
              <p className="muted">
                {w.about && <>Cares about: {w.about} · </>}
                Checked: <span className="mono">{time(w.lastCheckedAt)}</span> · Last change:{' '}
                <span className="mono">{time(w.lastChangedAt)}</span>
              </p>
            </div>
            <button
              className="btn"
              onClick={() =>
                void post<{ task?: { id: string } }>('watch-check', { id: w.id }).then(
                  (r) => r?.task && onOpenTask(r.task.id)
                )
              }
            >
              Check now
            </button>
            <button className="btn" onClick={() => void post('watch-remove', { id: w.id })}>
              Remove
            </button>
          </div>
          {w.changes.length > 0 && (
            <details className="fold">
              <summary>Latest changes</summary>
              {w.changes.map((c, i) => (
                <div key={i} className="change">
                  <p className="muted">
                    <span className="mono">{time(c.at)}</span> · {c.url}
                  </p>
                  {c.added.slice(0, 12).map((l, j) => (
                    <p key={`a${j}`} className="diff-add">
                      + {l}
                    </p>
                  ))}
                  {c.removed.slice(0, 12).map((l, j) => (
                    <p key={`r${j}`} className="diff-del">
                      − {l}
                    </p>
                  ))}
                </div>
              ))}
            </details>
          )}
        </div>
      ))}
      <details className="fold">
        <summary>Add a web watch</summary>
        <div className="add-row">
          <input
            className="search"
            placeholder="Name (e.g. Environmental law)"
            aria-label="Watch name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="search"
            placeholder="What matters to you in these pages (optional)"
            aria-label="What matters to you"
            value={about}
            onChange={(e) => setAbout(e.target.value)}
          />
        </div>
        <label className="field">
          Pages or RSS feeds to watch, one address per line (up to 10). A site’s feed of what is new
          works best.
          <textarea
            rows={3}
            placeholder="https://example.gov/new-acts"
            value={urls}
            onChange={(e) => setUrls(e.target.value)}
          />
        </label>
        <label className="row choice">
          <input type="checkbox" checked={browser} onChange={(e) => setBrowser(e.target.checked)} />
          <span className="row-main">
            <span className="row-title">Read these pages in the browser</span>
            <span className="muted">
              For a site that turns automated readers away. Titan117 opens the page as you would, in
              its browser window; a CAPTCHA is yours to answer.
            </span>
          </span>
        </label>
        <div className="row-actions">
          <button
            className="btn btn-primary"
            disabled={!name.trim() || !urls.trim()}
            onClick={() =>
              void post('watch', {
                name,
                about,
                browser,
                urls: urls
                  .split(/\s+/)
                  .map((u) => u.trim())
                  .filter(Boolean)
              }).then((ok) => {
                if (!ok) return
                setName('')
                setUrls('')
                setAbout('')
                setBrowser(false)
              })
            }
          >
            Add
          </button>
        </div>
      </details>
    </>
  )
}
