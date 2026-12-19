// Recordings (layout v3, decisions §86.7): the library of recorded browser steps.
// Record your steps at the top; each recording has its replay with a mark per
// step (from what the last run saw: no pictures of pages are kept), its steps as
// lines you edit with the parts that change each run marked, Run now and
// Schedule (which opens Automations' short form). The browser profile it uses is
// named (§82). The saved logins recordings sign in with live here too. Nothing
// here changes the ask before sending, paying or deleting (§29).
import { useCallback, useEffect, useMemo, useState } from 'react'

import { useAutomations, type Listing, type RecordingRow, type Send } from './automations-data'
import { isAppLogin } from '../../shared/app-logins'
import { AppLogins } from './AppLogins'
import type { EngineClient } from './engine'
import {
  addStep,
  canMark,
  changeStep,
  changeVariable,
  clock,
  draftOf,
  hasTarget,
  hostOf,
  KEYS,
  markPositions,
  markVariable,
  missingValues,
  moveStep,
  recordingName,
  recordingSub,
  removeStep,
  runWords,
  sameDraft,
  segments,
  stepParts,
  stepStates,
  suggestLabel,
  targetWords,
  unmarkVariable,
  valueField,
  valueOf,
  variablesIn,
  withTargetWords,
  withValue,
  type Draft,
  type ReplayRun,
  type Step,
  type StepState
} from './recordings-lib'
import type { View } from './state'
import { Icon } from './ui'

type RecView = Extract<View, { kind: 'recordings' }>

const TITAN_PROFILE = { id: 'default', label: 'Titan' }

/** The browser profiles Titan117 keeps (decisions §82), by id and name. */
function useProfiles(): { id: string; label: string }[] {
  const [profiles, setProfiles] = useState<{ id: string; label: string }[]>([TITAN_PROFILE])
  useEffect(() => {
    window.titan117.browserProfiles
      .list()
      .then((list) =>
        setProfiles(
          list.length
            ? list
                .map((p) => ({ id: p.id, label: p.id === 'default' ? 'Titan' : p.label }))
                // Titan's own profile first: it is where recordings go unless you choose.
                .sort((a, b) => Number(b.id === 'default') - Number(a.id === 'default'))
            : [TITAN_PROFILE]
        )
      )
      .catch(() => setProfiles([TITAN_PROFILE]))
  }, [])
  return profiles
}

const profileLabel = (profiles: { id: string; label: string }[], id: string): string =>
  profiles.find((p) => p.id === id)?.label ?? (id === 'default' ? 'Titan' : id)

const day = (at: number): string =>
  new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

const when = (at: number): string =>
  new Date(at).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })

/** The recording the sheet shows: the one named, else the first. */
function openName(view: RecView, data: Listing | null): string | null {
  if (view.page) return null
  if (view.name) return view.name
  if (data?.session) return null
  return data?.recordings[0]?.name ?? null
}

// ---------- the list panel ----------

export function RecordingsPanel({
  client,
  changed,
  onProblem,
  view,
  onView
}: {
  client: EngineClient | null
  changed: number
  onProblem(error: unknown): void
  view: RecView
  onView(next: RecView): void
}): React.JSX.Element {
  const { data } = useAutomations(client, changed, onProblem)
  const open = openName(view, data)
  const appSession = data?.appSession ?? null
  const session = data?.session ?? appSession

  return (
    <nav className="side rd-panel" aria-label="Recordings">
      <h1 className="panel-title">Recordings</h1>
      <button
        className={session ? 'rd-record rd-recording' : 'rd-record'}
        aria-current={view.page === 'record' ? 'page' : undefined}
        onClick={() => onView({ kind: 'recordings', page: 'record' })}
      >
        <span className="rd-record-badge" aria-hidden="true">
          {session ? <span className="rd-rec-dot" /> : <span className="rd-record-dot" />}
        </span>
        <span className="rd-record-text">
          <span className="rd-record-title">
            {appSession?.stopped
              ? 'Stopped: name it to save'
              : session
                ? 'Recording…'
                : 'Record your steps'}
          </span>
          <span className="rd-record-sub">
            {appSession?.stopped
              ? 'Open it to finish'
              : session
                ? `${session.events} ${session.events === 1 ? 'step' : 'steps'} seen so far`
                : 'Do it once. Titan repeats it later.'}
          </span>
        </span>
        <span className="rd-record-go" aria-hidden="true">
          <Icon name="chevron" />
        </span>
      </button>

      <div className="side-scroll rd-panel-scroll">
        {data && data.recordings.length === 0 && (
          <p className="rd-panel-empty">No recordings yet.</p>
        )}
        {data?.recordings.map((r) => {
          const last = r.runs[0]
          const live = last?.status === 'running' || last?.status === 'waiting'
          return (
            <button
              key={r.name}
              className={r.name === open ? 'rd-row sel' : 'rd-row'}
              aria-current={r.name === open ? 'page' : undefined}
              onClick={() => onView({ kind: 'recordings', name: r.name })}
            >
              <span className={live ? 'rd-tile live' : 'rd-tile'} aria-hidden="true">
                <Icon name="play" />
              </span>
              <span className="rd-row-text">
                <span className="rd-row-title">{r.title}</span>
                <span
                  className={
                    last?.status === 'failed' || last?.status === 'stopped'
                      ? 'rd-row-sub bad'
                      : 'rd-row-sub'
                  }
                >
                  {recordingSub(r)}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <button
        className={view.page === 'logins' ? 'rd-row rd-logins sel' : 'rd-row rd-logins'}
        aria-current={view.page === 'logins' ? 'page' : undefined}
        onClick={() => onView({ kind: 'recordings', page: 'logins' })}
      >
        <span className="rd-tile grey" aria-hidden="true">
          <Icon name="shield" />
        </span>
        <span className="rd-row-text">
          <span className="rd-row-title">Saved logins</span>
          <span className="rd-row-sub">For recordings that sign in</span>
        </span>
      </button>
    </nav>
  )
}

// ---------- the sheet ----------

export function RecordingsView({
  client,
  changed,
  onProblem,
  view,
  onView,
  onOpenTask,
  onSchedule
}: {
  client: EngineClient | null
  changed: number
  onProblem(error: unknown): void
  view: RecView
  onView(next: RecView): void
  onOpenTask(id: string): void
  /** Open Automations' short form with this recording chosen and a time filled in. */
  onSchedule(name: string): void
}): React.JSX.Element {
  const { data, load, post, send } = useAutomations(client, changed, onProblem)
  const profiles = useProfiles()
  // While recording, the count of actions seen keeps up.
  const recording = !!data?.session || !!data?.appSession
  useEffect(() => {
    if (!recording) return
    const timer = setInterval(load, 2000)
    return () => clearInterval(timer)
  }, [recording, load])

  if (!data) return <div className="rd-screen" />
  if (view.page === 'logins')
    return (
      <div className="rd-screen">
        <Logins
          site={view.site}
          profile={view.profile}
          onProblem={onProblem}
          changed={changed}
          profiles={profiles}
          recordings={data.recordings}
          send={send}
        />
      </div>
    )
  const name = openName(view, data)
  const chosen = name ? data.recordings.find((r) => r.name === name) : null
  if (view.page === 'record' || data.session || data.appSession || !chosen)
    return (
      <div className="rd-screen">
        <RecordPage
          data={data}
          send={send}
          profiles={profiles}
          gone={!!name && !chosen}
          onSaved={(saved) => onView({ kind: 'recordings', name: saved })}
        />
      </div>
    )
  return (
    <div className="rd-screen">
      <RecordingSheet
        key={chosen.name}
        r={chosen}
        profiles={profiles}
        post={post}
        send={send}
        onOpenTask={onOpenTask}
        onSchedule={() => onSchedule(chosen.name)}
        onLogins={(site) =>
          onView({ kind: 'recordings', page: 'logins', site, profile: chosen.profile })
        }
        onRemoved={() => onView({ kind: 'recordings' })}
      />
    </div>
  )
}

/** Record your steps: where to start and in which profile, then Stop and save. */
function RecordPage({
  data,
  send,
  profiles,
  gone,
  onSaved
}: {
  data: Listing
  send: ReturnType<typeof useAutomations>['send']
  profiles: { id: string; label: string }[]
  /** The recording asked for isn't there (it was removed). */
  gone: boolean
  onSaved(name: string): void
}): React.JSX.Element {
  const [url, setUrl] = useState('')
  const [profile, setProfile] = useState('default')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // In the browser, or in a desktop app that is open (decisions §89.9).
  const [where, setWhere] = useState<'browser' | 'app'>('browser')
  const [apps, setApps] = useState<{ path: string; name: string }[] | null>(null)
  const [appPath, setAppPath] = useState('')
  const chosenApp = apps?.some((a) => a.path === appPath) ? appPath : (apps?.[0]?.path ?? '')
  const lookForApps = (): void => {
    setApps(null)
    send<{ apps: { path: string; name: string }[] }>('record-apps', {})
      .then((result) => setApps(result.apps))
      .catch((error: unknown) => {
        setApps([])
        setProblem(error instanceof Error ? error.message : 'That didn’t work.')
      })
  }
  const name = recordingName(
    title,
    data.recordings.map((r) => r.name)
  )

  async function act(
    action: string,
    body: unknown,
    then?: (result: unknown) => void
  ): Promise<void> {
    setBusy(true)
    setProblem(null)
    try {
      const result = await send(action, body)
      then?.(result)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That didn’t work.')
    } finally {
      setBusy(false)
    }
  }

  const session = data.session
  const appSession = data.appSession
  const seen = session?.events ?? appSession?.events ?? 0
  return (
    <div className="rd-page">
      <h1 className="rd-title">Record your steps</h1>
      {gone && <p className="rd-note">That recording isn’t here any more.</p>}
      {session || appSession ? (
        <section className="rd-card rd-live" aria-live="polite">
          <p className="rd-live-head">
            {!appSession?.stopped && <span className="rd-rec-dot" aria-hidden="true" />}
            {appSession?.stopped ? 'Stopped.' : 'Recording…'} {seen} action{seen === 1 ? '' : 's'}{' '}
            seen
          </p>
          {session ? (
            <p className="rd-help">
              Do your steps in the browser window that opened ({hostOf(session.url)}), then come
              back here. Stop before a final button (send, pay, delete) if you only want it
              prepared: a replay asks you before those anyway. A password is never recorded.
            </p>
          ) : appSession?.stopped ? (
            <p className="rd-help">
              Nothing more is recorded in {appSession?.app}. Say what it does and save it, or
              discard it.
            </p>
          ) : (
            <p className="rd-help">
              Do your steps in {appSession?.app}, then come back here or press “Stop and save” on
              the bar. Only what you do in {appSession?.app} is recorded: clicks on its buttons and
              fields by their names, what you type, Enter and Escape. Stop before a final button
              (send, pay, delete) if you only want it prepared: a replay asks you before those
              anyway. A password is never recorded.
            </p>
          )}
          <label className="rd-field">
            What it does
            <input
              autoFocus
              value={title}
              maxLength={120}
              placeholder="Download the monthly statement"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          {title.trim() && (
            <p className="rd-help">
              Saved as <span className="mono">{name}</span>
            </p>
          )}
          {problem && (
            <p className="warn" role="alert">
              {problem}
            </p>
          )}
          <div className="rd-actions">
            <button
              className="btn"
              disabled={busy}
              onClick={() => void act('record-stop', { discard: true })}
            >
              Discard
            </button>
            <button
              className="btn btn-primary"
              disabled={busy || !title.trim()}
              onClick={() =>
                void act('record-stop', { name, title: title.trim() }, (result) => {
                  const saved = (result as { recording?: { name: string } | null }).recording
                  setTitle('')
                  if (saved) onSaved(saved.name)
                })
              }
            >
              {appSession?.stopped ? 'Save' : 'Stop and save'}
            </button>
          </div>
        </section>
      ) : (
        <section className="rd-card">
          <div className="segmented" role="radiogroup" aria-label="Where to record">
            {(
              [
                ['browser', 'In the browser'],
                ['app', 'In a desktop app']
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="radio"
                aria-checked={where === id}
                className={where === id ? 'seg on' : 'seg'}
                onClick={() => {
                  setWhere(id)
                  setProblem(null)
                  if (id === 'app') lookForApps()
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {where === 'app' ? (
            <>
              <p className="rd-help">
                Titan117 watches what you do in one app that is open: each click on a button or
                field, what you type and Enter become a step you can read and edit. A replay finds
                those buttons and fields again by their names, without AI. A password is never
                recorded: the step says “the saved password for this app”, and the password comes
                from Saved logins when it runs.
              </p>
              <label className="rd-field">
                The app
                <select
                  value={chosenApp}
                  disabled={!apps || apps.length === 0}
                  onChange={(e) => setAppPath(e.target.value)}
                >
                  {!apps && <option value="">Looking…</option>}
                  {apps?.length === 0 && <option value="">No app to record in</option>}
                  {apps?.map((a) => (
                    <option key={a.path} value={a.path}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <p className="rd-help">
                Open the app first. Only apps Titan may click and type in are listed; choose those
                under Settings, Computer use. Browsers are view only: record a site with “In the
                browser”.{' '}
                <button className="link" disabled={busy} onClick={lookForApps}>
                  Look again
                </button>
              </p>
              {problem && (
                <p className="warn" role="alert">
                  {problem}
                </p>
              )}
              <div className="rd-actions">
                <button
                  className="btn btn-primary"
                  disabled={busy || !chosenApp}
                  onClick={() => void act('record-start', { app: chosenApp })}
                >
                  <span className="rd-rec-dot still" aria-hidden="true" />
                  Start recording
                </button>
              </div>
            </>
          ) : (
            <BrowserStart
              url={url}
              setUrl={setUrl}
              profile={profile}
              setProfile={setProfile}
              profiles={profiles}
              problem={problem}
              busy={busy}
              onStart={() => void act('record-start', { url, profile })}
            />
          )}
        </section>
      )}
    </div>
  )
}

/** Where a browser recording starts, and in which profile. */
function BrowserStart({
  url,
  setUrl,
  profile,
  setProfile,
  profiles,
  problem,
  busy,
  onStart
}: {
  url: string
  setUrl(next: string): void
  profile: string
  setProfile(next: string): void
  profiles: { id: string; label: string }[]
  problem: string | null
  busy: boolean
  onStart(): void
}): React.JSX.Element {
  return (
    <>
      <p className="rd-help">
        Titan117 opens a browser window at the address you give. Click and type there as you always
        do; each click, what you type, each choice and Enter become a step you can read and edit.
        Sites you signed into in that profile stay signed in. A password is never recorded: the step
        says “the saved password for this site”, and the password comes from Saved logins when it
        runs.
      </p>
      <label className="rd-field">
        Where it starts
        <input
          autoFocus
          value={url}
          placeholder="https://portal.example.com"
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && url.trim()) onStart()
          }}
        />
      </label>
      <label className="rd-field">
        Browser profile
        <select value={profile} onChange={(e) => setProfile(e.target.value)}>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <p className="rd-help">
        The recording stays on this profile, with its sign-ins and saved logins.
      </p>
      {problem && (
        <p className="warn" role="alert">
          {problem}
        </p>
      )}
      <div className="rd-actions">
        <button className="btn btn-primary" disabled={busy || !url.trim()} onClick={onStart}>
          <span className="rd-rec-dot still" aria-hidden="true" />
          Start recording
        </button>
      </div>
    </>
  )
}

const STATE_WORDS: Record<StepState, string> = {
  done: 'done',
  current: 'running now',
  waiting: 'waiting for you',
  failed: 'stopped here',
  stopped: 'stopped here',
  todo: 'not reached',
  none: 'not run yet'
}

function RecordingSheet({
  r,
  profiles,
  post,
  send,
  onOpenTask,
  onSchedule,
  onLogins,
  onRemoved
}: {
  r: RecordingRow
  profiles: { id: string; label: string }[]
  post: ReturnType<typeof useAutomations>['post']
  send: ReturnType<typeof useAutomations>['send']
  onOpenTask(id: string): void
  onSchedule(): void
  onLogins(site: string): void
  onRemoved(): void
}): React.JSX.Element {
  const saved = useMemo(() => draftOf(r), [r])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const [picked, setPicked] = useState<number | null>(null)
  const [removing, setRemoving] = useState(false)

  const run: ReplayRun | null = r.runs[0] ?? null
  const live = run?.status === 'running' || run?.status === 'waiting'
  // A run's marks describe the steps as they were then; after an edit they may not line up.
  const runFits = !!run && run.total === r.steps.length
  const states = stepStates(runFits ? run : null, r.steps.length)
  const positions = markPositions(runFits ? run : null, r.steps.length)
  const missing = missingValues(r.variables, values)
  const editing = draft !== null
  const shown = draft ?? saved
  const dirty = editing && !sameDraft(draft, saved)
  const nextRun = r.scheduled
    .filter((s) => s.enabled && s.nextAt)
    .sort((a, b) => (a.nextAt ?? 0) - (b.nextAt ?? 0))[0]

  async function runNow(): Promise<void> {
    setBusy(true)
    await post('recording-run', { name: r.name, values })
    setBusy(false)
  }

  /** With AI or without, for Run now (decisions §89.9). Saved at once. */
  async function setAi(ai: boolean): Promise<void> {
    setBusy(true)
    setProblem(null)
    try {
      await send('recording-save', { recording: { ...draftOf(r), ai } })
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That didn’t save.')
    } finally {
      setBusy(false)
    }
  }

  async function save(): Promise<void> {
    if (!draft) return
    setBusy(true)
    setProblem(null)
    try {
      await send('recording-save', { recording: { ...draft, title: draft.title.trim() } })
      setDraft(null)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That didn’t save.')
    } finally {
      setBusy(false)
    }
  }

  const meta = [
    `${r.source.startsWith('you (recorded)') ? 'Recorded' : 'Saved'} ${day(r.updatedAt)}`,
    r.app ? `in ${r.app.name}` : `starts at ${hostOf(r.url)}`,
    nextRun
      ? `${nextRun.whenText.replace(/^./, (c) => c.toLowerCase())}`
      : r.scheduled.length
        ? 'no run planned'
        : 'not scheduled'
  ].join(' · ')

  return (
    <div className="rd-page">
      <header className="rd-head">
        <div className="rd-head-text">
          {editing ? (
            <input
              className="rd-title-input"
              aria-label="What it does"
              value={draft.title}
              maxLength={120}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          ) : (
            <h1 className="rd-title">{r.title}</h1>
          )}
          <p className="rd-meta">{meta}</p>
        </div>
        <button className="btn rd-schedule" onClick={onSchedule}>
          <Icon name="calendar" />
          Schedule
        </button>
        <button
          className="btn btn-primary rd-run"
          disabled={busy || live || editing || missing.length > 0 || r.missingLogins.length > 0}
          title={
            live
              ? 'It is running'
              : editing
                ? 'Save or cancel the edit first'
                : missing.length
                  ? `Give a value for ${missing.map((v) => v.label).join(', ')}`
                  : r.missingLogins.length
                    ? 'Add the saved login first'
                    : undefined
          }
          onClick={() => void runNow()}
        >
          <Icon name="play" />
          Run now
        </button>
      </header>

      {r.missingLogins.length > 0 && (
        <p className="rd-warn" role="status">
          {r.app
            ? 'It fills in a saved password that isn’t here yet: '
            : 'It signs in with a saved login that isn’t here yet: '}
          {r.missingLogins.map((site, i) => (
            <span key={site}>
              {i > 0 && ', '}
              <button className="link" onClick={() => onLogins(site)}>
                {r.app ? `add the password for ${r.app.name}` : `add the login for ${site}`}
              </button>
            </span>
          ))}
          .
        </p>
      )}

      {r.variables.length > 0 && !editing && (
        <section className="rd-values" aria-label="Values for this run">
          {r.variables.map((v) => (
            <label key={v.name} className="rd-field rd-value">
              {v.label}
              <input
                value={values[v.name] ?? ''}
                placeholder={v.default || 'needed'}
                onChange={(e) => setValues({ ...values, [v.name]: e.target.value })}
              />
            </label>
          ))}
          <p className="rd-help">For Run now; empty uses what’s shown in grey.</p>
        </section>
      )}

      {/* The replay: a mark per step, from what the last run saw. */}
      <section className="rd-card rd-replay" aria-label="The last run">
        <div className="rd-bar">
          <span className="rd-bar-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="rd-bar-url">{r.app ? r.app.name : (runFits && run?.url) || r.url}</span>
        </div>
        <div className="rd-track" role="group" aria-label="Steps of the last run">
          <span className="rd-track-line" aria-hidden="true" />
          {positions.map((left, i) => (
            <button
              key={i}
              className={`rd-mark s-${states[i]}${picked === i ? ' picked' : ''}`}
              style={{ left: `${left}%` }}
              aria-label={`Step ${i + 1}: ${r.stepsText[i] ?? ''}, ${STATE_WORDS[states[i]]}`}
              title={`${i + 1}. ${r.stepsText[i] ?? ''}`}
              onClick={() => {
                setPicked(i)
                document.getElementById(`rd-step-${i}`)?.scrollIntoView({ block: 'nearest' })
              }}
            />
          ))}
        </div>
        <div className="rd-replay-foot">
          <span className="rd-replay-at">
            {picked !== null
              ? `Step ${picked + 1} of ${r.steps.length}${
                  runFits && run && run.marks[picked] !== undefined
                    ? ` · ${clock(run.marks[picked])}`
                    : ''
                }`
              : run && runFits
                ? `Started ${when(run.startedAt)}`
                : `${r.steps.length} steps`}
          </span>
          <span
            className={
              run?.status === 'failed' || run?.status === 'stopped'
                ? 'rd-replay-words bad'
                : 'rd-replay-words'
            }
          >
            {run
              ? runFits
                ? runWords(run)
                : 'The steps changed since the last run.'
              : 'Not run yet: Run now marks each step here as it goes.'}
          </span>
          {run?.taskId && (
            <button className="link" onClick={() => onOpenTask(run.taskId!)}>
              Open the run
            </button>
          )}
        </div>
      </section>

      <section className="rd-card rd-steps" aria-label="Steps">
        <div className="rd-steps-head">
          <div>
            <h2>Steps</h2>
            <p className="rd-help">Edit a step’s words, or mark what changes each time.</p>
          </div>
          {editing ? (
            <>
              <button
                className="btn"
                disabled={busy}
                onClick={() => {
                  setDraft(null)
                  setProblem(null)
                }}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={busy || !dirty}
                onClick={() => void save()}
              >
                Save
              </button>
            </>
          ) : (
            <button className="btn" disabled={live} onClick={() => setDraft(draftOf(r))}>
              Edit steps
            </button>
          )}
        </div>
        {problem && (
          <p className="warn rd-problem" role="alert">
            {problem}
          </p>
        )}
        <ol className="rd-lines">
          {shown.steps.map((step, i) =>
            editing ? (
              <EditLine
                key={i}
                i={i}
                step={step}
                draft={draft}
                count={draft.steps.length}
                onDraft={setDraft}
              />
            ) : (
              <li
                key={i}
                id={`rd-step-${i}`}
                className={`rd-line${picked === i ? ' picked' : ''}${
                  states[i] === 'current' || states[i] === 'waiting' ? ' now' : ''
                }`}
                onClick={() => setPicked(i)}
              >
                <span className={`rd-n s-${states[i]}`} aria-label={STATE_WORDS[states[i]]}>
                  {states[i] === 'failed' || states[i] === 'stopped' ? '!' : i + 1}
                </span>
                <span className="rd-words">
                  <StepWords step={step} variables={shown.variables} />
                </span>
                {r.asks[i] === 'final' && <span className="rd-tag ask">Asks you first</span>}
                {r.asks[i] === 'pause' && <span className="rd-tag ask">Hands over to you</span>}
                {states[i] === 'waiting' && <span className="rd-tag wait">Waiting for you</span>}
                <span className="rd-time">
                  {runFits && run && run.marks[i] !== undefined ? clock(run.marks[i]) : ''}
                </span>
              </li>
            )
          )}
        </ol>
        {editing && (
          <>
            <div className="rd-add">
              <button className="btn" onClick={() => setDraft(addStep(draft, 'pause'))}>
                <Icon name="plus" />
                Pause for you
              </button>
              {!draft.app && (
                <button className="btn" onClick={() => setDraft(addStep(draft, 'wait_text'))}>
                  <Icon name="plus" />
                  Wait for a text
                </button>
              )}
            </div>
            {draft.variables.length > 0 && (
              <div className="rd-vars">
                <h3>What changes each run</h3>
                {draft.variables.map((v) => (
                  <div key={v.name} className="rd-var-row">
                    <span className="rd-chip" aria-hidden="true">
                      {v.label || v.name}
                    </span>
                    <label className="rd-field">
                      Label
                      <input
                        value={v.label}
                        maxLength={80}
                        onChange={(e) =>
                          setDraft(changeVariable(draft, v.name, { label: e.target.value }))
                        }
                      />
                    </label>
                    <label className="rd-field">
                      Usually
                      <input
                        value={v.default}
                        onChange={(e) =>
                          setDraft(changeVariable(draft, v.name, { default: e.target.value }))
                        }
                      />
                    </label>
                    <button className="btn" onClick={() => setDraft(unmarkVariable(draft, v.name))}>
                      Unmark
                    </button>
                  </div>
                ))}
                <p className="rd-help">
                  “Usually” is used when a run gives no value. A schedule can give its own.
                </p>
              </div>
            )}
          </>
        )}
      </section>

      <footer className="rd-foot">
        {r.app ? (
          <>
            <p>
              Recorded in <strong>{r.app.name}</strong>. It replays there by the names of the
              buttons and fields, while {r.app.name} is an app Titan may click and type in. On a
              schedule, a notice with Cancel shows for ten seconds first. Nothing is sent, paid or
              deleted without asking.
            </p>
            <label className="choice rd-ai">
              <input
                type="checkbox"
                checked={r.ai === true}
                disabled={busy || live || editing}
                onChange={(e) => void setAi(e.target.checked)}
              />
              Run now replays with AI
            </label>
            <p>
              With AI, computer use follows the steps: it can get past a button that moved or was
              renamed, asks you for its plan first, and uses your model. Without AI is quicker and
              costs nothing; a schedule always replays without AI.
            </p>
          </>
        ) : (
          <p>
            Recorded in the browser profile <strong>{profileLabel(profiles, r.profile)}</strong>.
            Saved sign-ins stay in that profile. Nothing is sent, paid or deleted without asking.
          </p>
        )}
        {r.scheduled.length > 0 && (
          <p>
            On the calendar:{' '}
            {r.scheduled
              .map(
                (s) =>
                  `${s.name} (${s.whenText.replace(/^./, (c) => c.toLowerCase())}${
                    !s.enabled ? ', paused' : s.nextAt ? '' : ', already ran'
                  })`
              )
              .join('; ')}
            .
          </p>
        )}
        {removing ? (
          <p className="rd-remove">
            Remove “{r.title}”? Its steps and its run history go; schedules that play it stop
            finding it.{' '}
            <button
              className="btn rd-danger"
              onClick={() =>
                void post('recording-remove', { name: r.name }).then((ok) => ok && onRemoved())
              }
            >
              Remove
            </button>{' '}
            <button className="btn" onClick={() => setRemoving(false)}>
              Keep it
            </button>
          </p>
        ) : (
          <button className="link rd-remove-link" onClick={() => setRemoving(true)}>
            Remove this recording
          </button>
        )}
      </footer>
    </div>
  )
}

/** A step in plain words, with what changes each run as chips. */
function StepWords({
  step,
  variables
}: {
  step: Step
  variables: Draft['variables']
}): React.JSX.Element {
  const parts = stepParts(step)
  const field = valueField(step)
  const value = valueOf(step)
  const chips = (text: string): React.JSX.Element[] =>
    segments(text, variables).map((s, k) =>
      s.kind === 'text' ? (
        <span key={k}>{s.text}</span>
      ) : (
        <span key={k} className="rd-chip" title={`${s.label}: changes each run`}>
          {s.value || s.label}
        </span>
      )
    )
  const quoted =
    field &&
    field !== 'key' &&
    (step.action === 'fill' || step.action === 'select') &&
    // A value that is wholly one variable is its chip, without quotes.
    !segments(value, variables).every((x) => x.kind === 'var') ? (
      <>“{chips(value)}”</>
    ) : field ? (
      <>{chips(value)}</>
    ) : null
  const element = hasTarget(step) ? <strong>{targetWords(step.target)}</strong> : null
  return parts.valueFirst ? (
    <>
      {parts.verb} {quoted} {parts.join} {element}
    </>
  ) : (
    <>
      {parts.verb} {element}
      {parts.join && ` ${parts.join} `}
      {quoted}
      {parts.after && ` ${parts.after}`}
    </>
  )
}

/** One step being edited: its element's words, its value, marking it, moving it. */
function EditLine({
  i,
  step,
  draft,
  count,
  onDraft
}: {
  i: number
  step: Step
  draft: Draft
  count: number
  onDraft(next: Draft): void
}): React.JSX.Element {
  const parts = stepParts(step)
  const field = valueField(step)
  const value = valueOf(step)
  const used = variablesIn(step)
  const set = (next: Step): void => onDraft(changeStep(draft, i, next))
  const element = (
    <>
      {hasTarget(step) && step.action !== 'fill_login' && (
        <input
          className="rd-in"
          aria-label={`Step ${i + 1}: which element`}
          value={targetWords(step.target)}
          onChange={(e) =>
            set({ ...step, target: withTargetWords(step.target, e.target.value) } as Step)
          }
        />
      )}
      {step.action === 'fill_login' && (
        <span className="rd-fixed">
          <strong>{targetWords(step.target)}</strong> {parts.after}
        </span>
      )}
    </>
  )
  const valueNode = (
    <>
      {field === 'key' ? (
        <select
          aria-label={`Step ${i + 1}: key`}
          value={value}
          onChange={(e) => set(withValue(step, e.target.value))}
        >
          {KEYS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      ) : field ? (
        used.length > 0 && segments(value, draft.variables).every((s) => s.kind === 'var') ? (
          <span className="rd-chip">
            {draft.variables.find((v) => v.name === used[0])?.label ?? used[0]}
          </span>
        ) : (
          <input
            className="rd-in rd-in-value"
            aria-label={`Step ${i + 1}: ${field === 'url' ? 'address' : field === 'note' ? 'note' : 'value'}`}
            value={value}
            onChange={(e) => set(withValue(step, e.target.value))}
          />
        )
      ) : null}
    </>
  )
  return (
    <li className="rd-line rd-edit" id={`rd-step-${i}`}>
      <span className="rd-n s-none">{i + 1}</span>
      <div className="rd-edit-body">
        <span className="rd-verb">{parts.verb}</span>
        {parts.valueFirst ? valueNode : element}
        {parts.join && <span className="rd-verb">{parts.join}</span>}
        {parts.valueFirst ? element : valueNode}
        {canMark(step) && (
          <button
            className="btn rd-mark-btn"
            title={`Mark “${value}” as something that changes each run`}
            onClick={() => onDraft(markVariable(draft, i, suggestLabel(step)))}
          >
            Changes each run
          </button>
        )}
      </div>
      <div className="rd-edit-tools">
        <button
          className="icon-btn"
          aria-label={`Move step ${i + 1} up`}
          disabled={i === 0}
          onClick={() => onDraft(moveStep(draft, i, -1))}
        >
          <Icon name="up" />
        </button>
        <button
          className="icon-btn"
          aria-label={`Move step ${i + 1} down`}
          disabled={i === count - 1}
          onClick={() => onDraft(moveStep(draft, i, 1))}
        >
          <span className="rd-flip">
            <Icon name="up" />
          </span>
        </button>
        <button
          className="icon-btn"
          aria-label={`Remove step ${i + 1}`}
          disabled={count === 1}
          onClick={() => onDraft(removeStep(draft, i))}
        >
          <Icon name="x" />
        </button>
      </div>
    </li>
  )
}

// ---------- saved logins ----------

/** Saved logins (8.5): in the OS keychain, per browser profile; filled in only on their own site. */
function Logins({
  site: initialSite,
  profile: initialProfile,
  onProblem,
  changed,
  profiles,
  recordings,
  send
}: {
  site?: string
  /** The profile of the recording that needs the login: it is filled in only there (§82.4). */
  profile?: string
  onProblem(error: unknown): void
  changed: number
  profiles: { id: string; label: string }[]
  /** For Desktop apps: which app each saved password belongs to, and which are waited for. */
  recordings: RecordingRow[]
  send: Send
}): React.JSX.Element {
  const [saved, setSaved] = useState<{ site: string; username: string; profile: string }[]>([])
  const [profile, setProfile] = useState(initialProfile ?? 'default')
  // A desktop app's password has its own place below; only a site goes in the site form.
  const forApp = initialSite && isAppLogin(initialSite) ? initialSite : undefined
  const [site, setSite] = useState(forApp ? '' : (initialSite ?? ''))
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(() => {
    window.titan117.logins.saved().then(setSaved).catch(onProblem)
  }, [onProblem])
  useEffect(load, [load, changed])

  const sites = saved.filter((l) => !isAppLogin(l.site))

  async function add(): Promise<void> {
    const result = await window.titan117.logins.save(site, username, password, profile)
    if (!result.ok) return setProblem(result.problem)
    setProblem(null)
    setSite('')
    setUsername('')
    setPassword('')
    load()
  }

  return (
    <div className="rd-page">
      <h1 className="rd-title">Saved logins</h1>
      <p className="rd-help rd-lead">
        For recordings that sign in. Kept in this computer’s keychain, never in a recording, never
        shown to an AI model and never sent to us. A login is filled in only on its own site, on the
        browser profile that uses it; a desktop app’s password only in that app.
      </p>
      <section className="rd-card" aria-label="Websites">
        <h2>Websites</h2>
        {sites.length === 0 && <p className="rd-help">No saved logins yet.</p>}
        {sites.map((l) => (
          <div key={`${l.profile}:${l.site}`} className="rd-login">
            <span className="rd-tile grey" aria-hidden="true">
              <Icon name="shield" />
            </span>
            <span className="rd-row-text">
              <span className="rd-row-title">{l.site}</span>
              <span className="rd-row-sub">
                {l.username} · {profileLabel(profiles, l.profile)}
              </span>
            </span>
            <button
              className="btn"
              onClick={() =>
                void window.titan117.logins.remove(l.site, l.profile).then(load).catch(onProblem)
              }
            >
              Remove
            </button>
          </div>
        ))}
      </section>
      <section className="rd-card rd-login-form" aria-label="Add a login">
        <h2>Add a login</h2>
        <div className="rd-login-grid">
          <label className="rd-field">
            Browser profile
            <select value={profile} onChange={(e) => setProfile(e.target.value)}>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="rd-field">
            Site
            <input
              placeholder="portal.example.com"
              value={site}
              onChange={(e) => setSite(e.target.value)}
            />
          </label>
          <label className="rd-field">
            User name or email
            <input
              autoComplete="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="rd-field">
            Password
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
        </div>
        {problem && (
          <p className="warn" role="alert">
            {problem}
          </p>
        )}
        <div className="rd-actions">
          <button
            className="btn btn-primary"
            disabled={!site.trim() || !username.trim() || !password}
            onClick={() => void add().catch(onProblem)}
          >
            Save login
          </button>
        </div>
      </section>
      <AppLogins
        saved={saved}
        recordings={recordings}
        wanted={forApp}
        send={send}
        onChanged={load}
        onProblem={onProblem}
      />
    </div>
  )
}
