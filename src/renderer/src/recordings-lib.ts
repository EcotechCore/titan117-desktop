// The Recordings screen (decisions §86.7): a recording's steps as lines a person
// can edit, the parts that change each run marked as variables, and each step
// marked with how the last replay went. No React here, so the tests can run it
// in Node. The engine checks every save again (`checkRecording`); this only
// shapes what the user edits.

import { appLoginFile, appLoginKey, isAppLogin } from '../../shared/app-logins'

/** How an element is found again (the engine's `Target`). */
export interface Target {
  role?: string
  name?: string
  label?: string
  text?: string
  css?: string
  /** In a desktop app (decisions §89.9): the control's own id, its kind, its place and its window. */
  id?: string
  kind?: string
  index?: number
  window?: string
}

export type Step =
  | { action: 'goto'; url: string }
  | { action: 'click'; target: Target }
  | { action: 'fill'; target: Target; value: string }
  | { action: 'fill_login'; target: Target; field: 'username' | 'password'; site: string }
  | { action: 'select'; target: Target; value: string }
  | { action: 'press'; key: string }
  | { action: 'wait_text'; text: string }
  | { action: 'pause'; note: string }

export interface Variable {
  name: string
  label: string
  default: string
}

/** A replay as the engine keeps it (`recording_runs`), with `waiting` while it waits for you. */
export interface ReplayRun {
  id: number
  recording: string
  taskId: string | null
  startedAt: number
  endedAt: number | null
  status: 'running' | 'waiting' | 'passed' | 'stopped' | 'failed'
  step: number
  done: number
  total: number
  marks: number[]
  error: string | null
  url: string | null
}

/** What is edited and saved: the engine's recording without its bookkeeping. */
export interface Draft {
  name: string
  title: string
  url: string
  variables: Variable[]
  steps: Step[]
  profile?: string
  app?: { path: string; name: string }
  ai?: boolean
}

export const KEYS = [
  'Enter',
  'Tab',
  'Escape',
  'ArrowDown',
  'ArrowUp',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'Backspace'
]

const VAR = /\{\{([a-z0-9_]+)\}\}/g

// ---------- a step in words ----------

/** The words that name an element: its name, label, text, or the CSS as a last resort. */
export function targetWords(t: Target): string {
  return t.name || t.label || t.text || t.css || t.id || 'an element'
}

/**
 * New words for an element. Replay tries role and name, label, text, then CSS,
 * so the words go where they were; the CSS stays as the fallback.
 */
export function withTargetWords(t: Target, words: string): Target {
  const w = words.replace(/\s+/g, ' ').trim()
  if (!w) return t
  const next: Target = { ...t }
  if (t.name) {
    if (t.text === t.name) next.text = w
    if (t.label === t.name) next.label = w
    next.name = w
  } else if (t.label) next.label = w
  // A control in a desktop app is found by its name.
  else if (t.kind || t.id) next.name = w
  else next.text = w
  return next
}

/** Which of a step's own texts the user edits, besides the element. */
export function valueField(step: Step): 'url' | 'value' | 'text' | 'note' | 'key' | null {
  switch (step.action) {
    case 'goto':
      return 'url'
    case 'fill':
    case 'select':
      return 'value'
    case 'wait_text':
      return 'text'
    case 'pause':
      return 'note'
    case 'press':
      return 'key'
    default:
      return null
  }
}

export function valueOf(step: Step): string {
  switch (step.action) {
    case 'goto':
      return step.url
    case 'fill':
    case 'select':
      return step.value
    case 'wait_text':
      return step.text
    case 'pause':
      return step.note
    case 'press':
      return step.key
    default:
      return ''
  }
}

export function withValue(step: Step, value: string): Step {
  switch (step.action) {
    case 'goto':
      return { ...step, url: value }
    case 'fill':
    case 'select':
      return { ...step, value }
    case 'wait_text':
      return { ...step, text: value }
    case 'pause':
      return { ...step, note: value }
    case 'press':
      return { ...step, key: value }
    default:
      return step
  }
}

export function hasTarget(step: Step): step is Extract<Step, { target: Target }> {
  return 'target' in step
}

/** The verb a line starts with, and the words that join the element and the value. */
export function stepParts(step: Step): {
  verb: string
  join: string | null
  after?: string
  /** "Choose “May” in Month": the value before the element. */
  valueFirst?: boolean
} {
  switch (step.action) {
    case 'goto':
      return { verb: 'Open', join: null }
    case 'click':
      return { verb: 'Click', join: null }
    case 'fill':
      return { verb: 'Fill', join: 'with' }
    case 'fill_login':
      return {
        verb: 'Fill',
        join: null,
        after: step.site.endsWith('.desktop-app')
          ? 'with the saved password for this app'
          : `with the saved ${step.field} for ${step.site}`
      }
    case 'select':
      return { verb: 'Choose', join: 'in', valueFirst: true }
    case 'press':
      return { verb: 'Press', join: null }
    case 'wait_text':
      return { verb: 'Wait for the text', join: null }
    case 'pause':
      return { verb: 'Pause for you:', join: null }
  }
}

/** Text split into plain parts and marked variables, for the chips on a line. */
export type Segment =
  { kind: 'text'; text: string } | { kind: 'var'; name: string; label: string; value: string }

export function segments(text: string, variables: Variable[]): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(VAR)) {
    const at = m.index ?? 0
    if (at > last) out.push({ kind: 'text', text: text.slice(last, at) })
    const v = variables.find((x) => x.name === m[1])
    out.push({ kind: 'var', name: m[1], label: v?.label ?? m[1], value: v?.default ?? '' })
    last = at + m[0].length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}

/** The variables a step uses. */
export function variablesIn(step: Step): string[] {
  return [...valueOf(step).matchAll(VAR)].map((m) => m[1])
}

/** Can this step's value be marked as one that changes each run? */
export function canMark(step: Step): boolean {
  return (
    (step.action === 'fill' || step.action === 'select' || step.action === 'goto') &&
    !!valueOf(step).trim() &&
    variablesIn(step).length === 0
  )
}

// ---------- editing ----------

/** A variable's name from its label: small letters and underscores, not taken yet. */
export function variableName(label: string, taken: string[]): string {
  let base = label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32)
  if (!/^[a-z]/.test(base)) base = `value${base ? `_${base}` : ''}`
  let name = base
  for (let n = 2; taken.includes(name); n++) name = `${base}_${n}`
  return name
}

/** A label for a new variable: the field's own words, or what kind of value it is. */
export function suggestLabel(step: Step): string {
  if (step.action === 'goto') return 'Address'
  if (hasTarget(step)) {
    const words = step.target.label || step.target.name || step.target.text
    if (words) return words.slice(0, 80)
  }
  return 'Value'
}

/**
 * Mark a step's whole value as one that changes each run: it becomes
 * {{name}}, and what was recorded is the default.
 */
export function markVariable(draft: Draft, index: number, label?: string): Draft {
  const step = draft.steps[index]
  if (!step || !canMark(step)) return draft
  const lab = (label ?? suggestLabel(step)).trim() || 'Value'
  const name = variableName(
    lab,
    draft.variables.map((v) => v.name)
  )
  const steps = draft.steps.map((s, i) => (i === index ? withValue(s, `{{${name}}}`) : s))
  return {
    ...draft,
    steps,
    variables: [...draft.variables, { name, label: lab, default: valueOf(step) }]
  }
}

/** Unmark a variable: its default goes back into the steps that used it. */
export function unmarkVariable(draft: Draft, name: string): Draft {
  const v = draft.variables.find((x) => x.name === name)
  if (!v) return draft
  const token = `{{${name}}}`
  return {
    ...draft,
    variables: draft.variables.filter((x) => x.name !== name),
    steps: draft.steps.map((s) => {
      const value = valueOf(s)
      return value.includes(token) ? withValue(s, value.split(token).join(v.default)) : s
    })
  }
}

export function changeVariable(
  draft: Draft,
  name: string,
  patch: Partial<Pick<Variable, 'label' | 'default'>>
): Draft {
  return {
    ...draft,
    variables: draft.variables.map((v) => (v.name === name ? { ...v, ...patch } : v))
  }
}

export function changeStep(draft: Draft, index: number, step: Step): Draft {
  return { ...draft, steps: draft.steps.map((s, i) => (i === index ? step : s)) }
}

export function moveStep(draft: Draft, index: number, by: -1 | 1): Draft {
  const to = index + by
  if (index < 0 || to < 0 || to >= draft.steps.length) return draft
  const steps = [...draft.steps]
  ;[steps[index], steps[to]] = [steps[to], steps[index]]
  return { ...draft, steps }
}

/** Remove a step; a variable no step uses any more goes too. */
export function removeStep(draft: Draft, index: number): Draft {
  const steps = draft.steps.filter((_, i) => i !== index)
  const used = new Set(steps.flatMap(variablesIn))
  return { ...draft, steps, variables: draft.variables.filter((v) => used.has(v.name)) }
}

/** Steps a person adds by hand: a hand-over to them, or waiting for a text to show. */
export function addStep(draft: Draft, kind: 'pause' | 'wait_text', after?: number): Draft {
  const step: Step =
    kind === 'pause'
      ? {
          action: 'pause',
          note: draft.app
            ? `Finish this step yourself in ${draft.app.name}.`
            : 'Finish this step yourself in the browser window.'
        }
      : { action: 'wait_text', text: '' }
  const at = after === undefined ? draft.steps.length : after + 1
  return { ...draft, steps: [...draft.steps.slice(0, at), step, ...draft.steps.slice(at)] }
}

/** The recording as it is edited: only what the engine keeps. */
export function draftOf(r: Draft): Draft {
  return {
    name: r.name,
    title: r.title,
    url: r.url,
    variables: r.variables.map((v) => ({ ...v })),
    steps: r.steps.map((s) => (hasTarget(s) ? { ...s, target: { ...s.target } } : { ...s })),
    ...(r.profile && r.profile !== 'default' ? { profile: r.profile } : {}),
    ...(r.app ? { app: { ...r.app }, ...(r.ai ? { ai: true } : {}) } : {})
  }
}

export function sameDraft(a: Draft, b: Draft): boolean {
  return JSON.stringify(draftOf(a)) === JSON.stringify(draftOf(b))
}

/** Variables still needing a value for a run: no default and nothing typed. */
export function missingValues(variables: Variable[], values: Record<string, string>): Variable[] {
  return variables.filter((v) => !v.default.trim() && !(values[v.name] ?? '').trim())
}

// ---------- the last run, step by step ----------

export type StepState = 'done' | 'current' | 'waiting' | 'failed' | 'stopped' | 'todo' | 'none'

/** How each step went in a run; `none` everywhere when it never ran. */
export function stepStates(run: ReplayRun | null | undefined, total: number): StepState[] {
  return Array.from({ length: total }, (_, i): StepState => {
    if (!run) return 'none'
    const n = i + 1
    if (run.status === 'passed') return n <= run.done ? 'done' : 'todo'
    if (n <= run.done) return 'done'
    if (n === run.step) {
      if (run.status === 'running') return 'current'
      if (run.status === 'waiting') return 'waiting'
      return run.status === 'failed' ? 'failed' : 'stopped'
    }
    return 'todo'
  })
}

/**
 * Where each step's mark sits on the replay's line, from 2 to 98: by when it
 * began in that run (the first at the start, the last reached at its end of the
 * line), spread evenly for steps it didn't reach, or for all when it never ran.
 * Time spent waiting for you after the last step doesn't stretch the line, and
 * marks never sit on top of each other.
 */
export function markPositions(run: ReplayRun | null | undefined, total: number): number[] {
  if (total <= 0) return []
  const even = (i: number): number => 2 + ((i + 0.5) / total) * 96
  if (!run || run.marks.length === 0) return Array.from({ length: total }, (_, i) => even(i))
  const reached = Math.min(run.marks.length, total)
  const first = run.marks[0] ?? 0
  const last = run.marks[reached - 1] ?? 0
  // Reached steps take their share of the line; the rest follow evenly.
  const end = reached >= total ? 98 : 2 + 96 * ((reached - 0.5) / total)
  const out: number[] = []
  for (let i = 0; i < total; i++) {
    if (i < reached)
      out.push(
        last > first
          ? 2 + ((run.marks[i] - first) / (last - first)) * (end - 2)
          : reached > 1
            ? 2 + (i / (reached - 1)) * (end - 2)
            : 2
      )
    else out.push(even(i))
  }
  // At least a mark's width apart, in order; squeezed back if that ran past the end.
  const gap = Math.min(3, 96 / total)
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap)
  const over = out[out.length - 1]
  const fit = over > 98 ? (p: number): number => 2 + ((p - 2) * 96) / (over - 2) : (p: number) => p
  return out.map((p) => Math.round(fit(p) * 10) / 10)
}

/** 0:04, 1:12: time from the start of a run. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** One line on how a run went. */
export function runWords(run: ReplayRun): string {
  const of = `step ${run.step} of ${run.total}`
  const took = run.endedAt ? ` in ${clock(run.endedAt - run.startedAt)}` : ''
  switch (run.status) {
    case 'running':
      return run.step ? `Running: ${of}` : 'Running: opening the first page'
    case 'waiting':
      return `Waiting for you at ${of}`
    case 'passed':
      return `Ran to the end${took}: ${run.done} step${run.done === 1 ? '' : 's'}`
    case 'failed':
      return run.step
        ? `Stopped at ${of}${run.error ? `: ${run.error}` : ''}`
        : `Couldn’t open the first page${run.error ? `: ${run.error}` : ''}`
    case 'stopped':
      return `Stopped${run.step ? ` at ${of}` : ''}${run.error ? `: ${run.error}` : ''}`
  }
}

/** The short line under a recording's name in the list. */
export function recordingSub(r: {
  steps: unknown[]
  runs: ReplayRun[]
  scheduled: { enabled: boolean; nextAt: number | null }[]
}): string {
  const parts = [`${r.steps.length} step${r.steps.length === 1 ? '' : 's'}`]
  const last = r.runs[0]
  if (last?.status === 'running') parts.push('running')
  else if (last?.status === 'waiting') parts.push('waiting for you')
  else if (last?.status === 'failed' || last?.status === 'stopped') parts.push('last run stopped')
  else if (r.scheduled.some((s) => s.enabled && s.nextAt)) parts.push('scheduled')
  else parts.push('not scheduled')
  return parts.join(' · ')
}

/** A recording's file name from what it does: small letters and dashes, not taken yet. */
export function recordingName(title: string, taken: string[]): string {
  let base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/, '')
  if (!base) base = 'recording'
  let name = base
  for (let n = 2; taken.includes(name); n++) name = `${base}-${n}`
  return name
}

/** The host a recording starts on, for its short line. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

// ---------- desktop apps' saved passwords (decisions §89.9, §89.17) ----------

/** One desktop app's saved password as the Saved logins screen lists it. Never the password. */
export interface AppLoginRow {
  /** The name it is kept under: `notes-exe.desktop-app`. */
  key: string
  /** The app's own name when a recording or an open window tells it, else its program file. */
  name: string
  /** What the user wrote to recognise it. */
  label: string
  /** The browser profile an older build filed it under; the engine finds it in any. */
  profile: string
  /** The recordings that fill it in. */
  usedBy: string[]
}

/** An app a password can be added for. */
export interface AppLoginChoice {
  key: string
  name: string
  /** A recording is waiting for it. */
  needed: boolean
}

interface AppLoginSources {
  saved: { site: string; username: string; profile: string }[]
  recordings: {
    title: string
    app?: { path: string; name: string }
    steps: Step[]
    missingLogins: string[]
  }[]
  /** The apps that are open now and may be recorded in. */
  open: { path: string; name: string }[]
}

function appNames(from: AppLoginSources): Map<string, string> {
  const names = new Map<string, string>()
  for (const app of from.open) names.set(appLoginKey(app.path), app.name)
  // A recording's own name for its app wins: it is what the user saw when recording.
  for (const r of from.recordings) if (r.app) names.set(appLoginKey(r.app.path), r.app.name)
  return names
}

function usesAppLogin(r: AppLoginSources['recordings'][number], key: string): boolean {
  return r.steps.some((s) => s.action === 'fill_login' && s.site === key)
}

/** The desktop apps with a saved password, by name. Website logins are left out. */
export function appLoginRows(from: AppLoginSources): AppLoginRow[] {
  const names = appNames(from)
  return from.saved
    .filter((l) => isAppLogin(l.site))
    .map((l) => ({
      key: l.site,
      name: names.get(l.site) ?? appLoginFile(l.site),
      label: l.username,
      profile: l.profile,
      usedBy: from.recordings.filter((r) => usesAppLogin(r, l.site)).map((r) => r.title)
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * The apps a password can be added for: those a recording is waiting for first, then the
 * open ones. An app that already has one isn't offered: its row has Change.
 */
export function appLoginChoices(from: AppLoginSources): AppLoginChoice[] {
  const names = appNames(from)
  const have = new Set(from.saved.filter((l) => isAppLogin(l.site)).map((l) => l.site))
  const needed = new Set(
    from.recordings.flatMap((r) => r.missingLogins.filter((site) => isAppLogin(site)))
  )
  const keys = new Set([...needed, ...names.keys()])
  return [...keys]
    .filter((key) => !have.has(key))
    .map((key) => ({
      key,
      name: names.get(key) ?? appLoginFile(key),
      needed: needed.has(key)
    }))
    .sort((a, b) => Number(b.needed) - Number(a.needed) || a.name.localeCompare(b.name))
}
