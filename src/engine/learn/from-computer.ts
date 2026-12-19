/**
 * A finished computer-use task becomes a desktop recording (decisions §101.4), which replays
 * without AI through UI Automation (§89.9). Pure: nothing here runs a tool.
 *
 * - Only a step that named its control converts: by the control's id, or its name and kind.
 *   A click at a bare point is refused, with the reason in one line.
 * - A step that pays, orders, sends, publishes or deletes is not treated here: the replay
 *   itself stops at it and asks, every time (§89.9, §101.5).
 * - What the task typed is kept as it was typed. What the user named in the request (a
 *   month, a file, a quoted text) becomes a variable, so the next run can use another.
 */
import type { RecordedStep, RecipeInput, StepControl } from '../../shared/protocol'
import { readOpenTarget } from '../../shared/open-target'
import { DESKTOP_KEY, MAX_STEPS, type Step, type Target } from '../lib/automation/recorder'
import { REDACTED } from '../redact'
import { namedIn, swap } from './from-task'
import { RecipeError } from './recipe'
import type { EndWindow } from './step-record'

/** Looking, planning and waiting: a replay finds its controls by name and needs none of them. */
const LOOKS = new Set([
  'computer_apps',
  'computer_plan',
  'computer_screenshot',
  'computer_controls',
  'computer_look',
  'computer_wait',
  'computer_find',
  'computer_inspect',
  'computer_move',
  'computer_scroll',
  'computer_guide_look',
  'computer_guide_draw',
  // What only helped the model think or remember: a replay has no use for it.
  'tools_find',
  'memory_search',
  'memory_save',
  'skill_read',
  'past_tasks'
])

/** A key as a recording names it. */
const KEY_STEPS: Record<string, string> = {
  enter: 'Enter',
  tab: 'Tab',
  esc: 'Escape',
  escape: 'Escape',
  down: 'ArrowDown',
  up: 'ArrowUp',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  space: 'Space',
  backspace: 'Backspace'
}
const MODS = ['ctrl', 'alt', 'shift']

/** "Ctrl + S" as a step keeps it: ctrl+s. Empty when it isn't a key a recording may press. */
function keyStep(keys: unknown): string {
  const parts = String(keys ?? '')
    .toLowerCase()
    .split('+')
    .map((p) => p.trim().replace(/_/g, ''))
    .filter(Boolean)
    .map((p) => ({ control: 'ctrl', return: 'enter', del: 'delete', escape: 'esc' })[p] ?? p)
  const combo = [
    ...MODS.filter((m) => parts.includes(m)),
    ...parts.filter((p) => !MODS.includes(p))
  ].join('+')
  if (KEY_STEPS[combo]) return KEY_STEPS[combo]
  return DESKTOP_KEY.test(combo) ? combo : ''
}

/** Whether a finished task used a desktop app at all. */
export function usedComputer(steps: RecordedStep[]): boolean {
  return steps.some((s) => s.tool.startsWith('computer_'))
}

export interface FromComputer {
  app: { path: string; name: string }
  steps: Step[]
  variables: RecipeInput[]
  /** The title of the app's window as the task ended, with variables: the replay's check. */
  expect: { window: string } | null
}

const target = (c: StepControl): Target => ({
  ...(c.id ? { id: c.id } : {}),
  ...(c.name ? { name: c.name } : {}),
  kind: c.kind,
  ...(c.index === undefined ? {} : { index: c.index }),
  ...(c.window ? { window: c.window } : {})
})
const same = (a: Target, b: Target): boolean =>
  (a.id ?? '') === (b.id ?? '') && (a.name ?? '') === (b.name ?? '') && a.kind === b.kind

/**
 * The steps of a finished computer-use task as a desktop recording's. Throws a `RecipeError`
 * whose message is the one-line reason when a step can't be converted.
 */
export function fromComputer(
  request: string,
  done: RecordedStep[],
  end: EndWindow[] = []
): FromComputer {
  let app: { path: string; name: string } | null = null
  const steps: Step[] = []
  const named = (control: StepControl | undefined, what: string): Target => {
    if (!control || (!control.id && !control.name)) throw new RecipeError(what)
    if (app && app.path.toLowerCase() !== control.app.path.toLowerCase())
      throw new RecipeError('It used more than one app, which one recording can’t replay yet.')
    app ??= control.app
    return target(control)
  }
  for (const { tool, input, control } of done) {
    if (LOOKS.has(tool)) continue
    if (!tool.startsWith('computer_'))
      throw new RecipeError(
        `It also used ${tool.replace(/_/g, ' ')}: a task that mixes desktop apps with other steps isn’t learned yet.`
      )
    switch (tool) {
      case 'computer_open_app': {
        const read = readOpenTarget(String(input.app ?? ''))
        // Bringing the task's app to the front: the replay opens the app itself.
        if (read.kind === 'app') break
        throw new RecipeError(
          `It opened ${read.kind === 'web' ? 'a web address' : read.kind === 'mail' ? 'a mail draft' : 'a folder'}, which a desktop recording can’t replay yet.`
        )
      }
      case 'computer_click': {
        const clicks = Number(input.clicks ?? (input.double ? 2 : 1)) || 1
        if (clicks > 1 || (input.button && input.button !== 'left') || input.hold)
          throw new RecipeError(
            'A double-click, right-click or click with a key held can’t be replayed without AI yet.'
          )
        steps.push({
          action: 'click',
          target: named(control, 'A click had no control to name.')
        })
        break
      }
      case 'computer_focus':
        steps.push({
          action: 'click',
          target: named(control, 'A step had no control to name.')
        })
        break
      case 'computer_type': {
        const text = String(input.text ?? '')
        if (text === REDACTED || text.includes(REDACTED))
          throw new RecipeError(
            'It typed something that looks like a password or a key, which is never kept.'
          )
        const at = named(control, 'Typing had no field to name.')
        const cursor = input.control === undefined
        // Where the cursor was in a document's own text, typing adds to it; a replay would
        // replace all of it.
        if (cursor && control?.kind === 'Document')
          throw new RecipeError(
            'It typed into a document’s text where the cursor was, which a replay would replace.'
          )
        const last = steps[steps.length - 1]
        if (last?.action === 'fill' && same(last.target, at)) {
          // More typing where the cursor still is adds to it; a numbered field is replaced.
          last.value = (cursor ? last.value + text : text).slice(0, 5000)
        } else if (last?.action === 'click' && same(last.target, at)) {
          // The click that put the cursor in the field says nothing new once it is filled.
          steps[steps.length - 1] = { action: 'fill', target: at, value: text.slice(0, 5000) }
        } else steps.push({ action: 'fill', target: at, value: text.slice(0, 5000) })
        break
      }
      case 'computer_key': {
        const key = keyStep(input.keys)
        if (!key)
          throw new RecipeError(
            `The key “${String(input.keys ?? '').slice(0, 30)}” can’t be replayed.`
          )
        const times = Math.max(1, Math.min(20, Math.round(Number(input.repeat ?? 1)) || 1))
        for (let i = 0; i < times; i++) steps.push({ action: 'press', key })
        break
      }
      case 'computer_drag':
        throw new RecipeError('A drag can’t be replayed without AI yet.')
      case 'computer_hold':
        throw new RecipeError('Holding a key or the mouse can’t be replayed without AI yet.')
      default:
        throw new RecipeError(
          `It used ${tool.replace(/_/g, ' ')}, which a desktop recording can’t replay.`
        )
    }
    if (steps.length > MAX_STEPS)
      throw new RecipeError(`It took more than ${MAX_STEPS} steps, the most a recording holds.`)
  }
  const found = app as { path: string; name: string } | null
  if (!steps.length || !found)
    throw new RecipeError(
      steps.length
        ? 'It only pressed keys: no step named a control, so the app isn’t known.'
        : 'It only looked at the screen: there is nothing to do again.'
    )

  // What the user named in the request and the task then typed is a variable.
  const title = end.find((w) => w.path.toLowerCase() === found.path.toLowerCase())?.title ?? ''
  let window = title.replace(/\{\{/g, '{ {')
  let out = steps.map((s) =>
    s.action === 'fill' ? { ...s, value: s.value.replace(/\{\{/g, '{ {') } : s
  )
  const variables: RecipeInput[] = []
  for (const value of namedIn(request)) {
    if (variables.length >= 10) break
    const used = out.some((s) => s.action === 'fill' && s.value.includes(value))
    if (!used) continue
    const name = `value${variables.length + 1}`
    out = out.map((s) =>
      s.action === 'fill' ? { ...s, value: swap(s.value, value, `{{${name}}}`) } : s
    )
    window = swap(window, value, `{{${name}}}`)
    variables.push({ name, label: value.slice(0, 80), default: value })
  }
  return { app: found, steps: out, variables, expect: title ? { window } : null }
}

/** A recording's file name for a learned task: small letters and dashes, from the request. */
export function recordingName(request: string, taken: ReadonlySet<string>): string {
  const base =
    `learned-${request
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '')}`.replace(/-$/, '') || 'learned'
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base}-${n}`
    if (!taken.has(name)) return name
  }
}
