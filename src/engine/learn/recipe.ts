/**
 * Learned tasks (decisions §74): a recipe is a fixed list of tool calls that
 * runs without AI, with inputs, loops, conditions and a check at the end. It
 * may end with one marked AI step.
 *
 * Pure. What a step finds is data: it can only fill text in a later call's
 * input, never choose the tool, change a script or a command, or go into a
 * call that reaches the network. The permission layer still decides on every
 * call when it runs; no approval is stored in a recipe.
 */
import { bodyOf } from '../actions'
import { plain } from '../actions/text'
import type { Recipe, RecipeInput, RecipeStep, RecipeTest } from '../../shared/protocol'

/** What a recipe may call: nothing that sends, pays, publishes, deletes, or changes Titan117 itself. */
export const STEP_TOOLS: ReadonlySet<string> = new Set([
  'list_folder',
  'read_file',
  'write_file',
  'search_files',
  'move_file',
  'make_folder',
  'docs_search',
  'docs_read',
  'sheet_query',
  'git_status',
  'git_diff',
  'run_command',
  'run_code',
  'app_preview',
  'app_check',
  'web_fetch',
  'read_site',
  'watch_check',
  'recording_run',
  'artifact_create'
])
/** Their input is the user's or the recipe's own text only, never what a step found. */
const OUTSIDE = new Set(['web_fetch', 'read_site', 'recording_run', 'watch_check', 'run_command'])
/** The text that runs: never filled in. A script gets the values as data instead. */
const FIXED: Record<string, string[]> = { run_code: ['code', 'language'], run_command: ['command'] }

export const MAX_STEPS = 30
export const MAX_CALLS = 200
const MAX_INPUTS = 10
const MAX_VALUE = 200_000
const NAME = /^[a-z][a-z0-9_]{0,30}$/
const SLOT = /\{\{\s*([a-z][a-z0-9_]*)\s*(?:\|\s*([a-z]+)\s*)?\}\}/g
/** Always there: today's date and month, and what a loop is at. */
const GIVEN = ['today', 'month', 'item']
const FILTERS: Record<string, (v: string) => string> = {
  name: (v) => v.split(/[\\/]/).pop() ?? v,
  stem: (v) => (v.split(/[\\/]/).pop() ?? v).replace(/\.[^.]*$/, ''),
  ext: (v) => /\.([^.\\/]+)$/.exec(v)?.[1] ?? '',
  dir: (v) => v.replace(/[\\/]?[^\\/]*$/, ''),
  lower: (v) => v.toLowerCase(),
  trim: (v) => v.trim()
}

export class RecipeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RecipeError'
  }
}

export type Value = string | string[]
export type Values = Record<string, Value>

const asText = (v: Value): string => (Array.isArray(v) ? v.join('\n') : v)

/** The names used in a text, e.g. "{{month}}" is ["month"]. */
export function slots(value: unknown): string[] {
  if (typeof value === 'string') return [...value.matchAll(SLOT)].map((m) => m[1])
  if (Array.isArray(value)) return value.flatMap(slots)
  if (value && typeof value === 'object') return Object.values(value).flatMap(slots)
  return []
}

export function fill<T>(value: T, values: Values): T {
  if (typeof value === 'string')
    // One pass: "{{" inside a value is text, not a slot.
    return value.replace(SLOT, (_all, name: string, filter?: string) => {
      const text = asText(values[name] ?? '')
      return filter ? FILTERS[filter](text) : text
    }) as T
  if (Array.isArray(value)) return value.map((v) => fill(v, values)) as T
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, values)])) as T
  return value
}

export function holds(test: RecipeTest, values: Values): boolean {
  const value = fill(test.value, values).trim()
  if (test.is === 'empty') return value === ''
  if (test.is === 'notEmpty') return value !== ''
  const want = fill(test.text ?? '', values).trim()
  return test.is === 'equals' ? plain(value) === plain(want) : plain(value).includes(plain(want))
}

/** What a step's output is kept as: its text, or the names in it. */
export function keep(output: string, kind: 'text' | 'lines'): Value {
  const body = bodyOf(output).slice(0, MAX_VALUE)
  if (kind === 'text') return body
  return body
    .split('\n')
    .filter((l) => l.trim() && !/^\s/.test(l) && !l.endsWith('/'))
    .map((l) => l.replace(/ {2}\([\d.]+ (?:B|KB|MB)\)$/, '').trim())
    .filter((l) => l !== 'Nothing found.' && l !== '(empty folder)')
}

/** The call as it will run: filled in, and a script given its values as data. */
export function callInput(step: RecipeStep, values: Values): Record<string, unknown> {
  const fixed = FIXED[step.tool] ?? []
  const input = Object.fromEntries(
    Object.entries(step.input).map(([k, v]) => [k, fixed.includes(k) ? v : fill(v, values)])
  )
  if (step.tool !== 'run_code') return input
  const data = JSON.stringify(values)
  const head =
    input.language === 'python'
      ? `import json\nrecipe = json.loads(${JSON.stringify(data)})\n`
      : `const recipe = ${data}\n`
  return { ...input, code: head + String(input.code) }
}

function str(value: unknown, what: string, max: number): string {
  if (typeof value !== 'string' || !value.trim()) throw new RecipeError(`${what} is missing.`)
  if (value.length > max) throw new RecipeError(`${what} is too long.`)
  return value
}

function checkSlots(value: unknown, known: ReadonlySet<string>, what: string): void {
  for (const name of slots(value))
    if (!known.has(name)) throw new RecipeError(`${what} uses {{${name}}}, which nothing gives.`)
  for (const m of JSON.stringify(value ?? '').matchAll(SLOT))
    if (m[2] && !Object.hasOwn(FILTERS, m[2]))
      throw new RecipeError(`${what} uses the unknown change "${m[2]}".`)
}

function checkTest(raw: unknown, known: ReadonlySet<string>, what: string): RecipeTest {
  const t = (raw ?? {}) as Record<string, unknown>
  const value = str(t.value, `${what}: the value`, 500)
  const text = t.text === undefined ? undefined : String(t.text).slice(0, 500)
  if (!['empty', 'notEmpty', 'contains', 'equals'].includes(String(t.is)))
    throw new RecipeError(`${what}: it is empty, notEmpty, contains or equals.`)
  if (['contains', 'equals'].includes(String(t.is)) && !text?.trim())
    throw new RecipeError(`${what}: say what it should be.`)
  checkSlots([value, text], known, what)
  return { value, is: t.is as RecipeTest['is'], ...(text ? { text } : {}) }
}

export type RecipeBody = Pick<Recipe, 'inputs' | 'steps' | 'checks' | 'answer' | 'finish'>

/** Check what a model or a finished task gave; throws in words the user can read. */
export function checkRecipe(raw: unknown, allowed: ReadonlySet<string> = STEP_TOOLS): RecipeBody {
  const r = (raw ?? {}) as Record<string, unknown>
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
  const inputs: RecipeInput[] = list(r.inputs).map((x) => {
    const i = (x ?? {}) as Record<string, unknown>
    const name = String(i.name ?? '')
    if (!NAME.test(name) || GIVEN.includes(name))
      throw new RecipeError(`"${name.slice(0, 40)}" can't be the name of an input.`)
    return {
      name,
      label: String(i.label ?? name).slice(0, 80),
      default: String(i.default ?? '').slice(0, 1000)
    }
  })
  if (inputs.length > MAX_INPUTS) throw new RecipeError('A recipe has too many inputs.')
  if (new Set(inputs.map((i) => i.name)).size !== inputs.length)
    throw new RecipeError('Two inputs have the same name.')

  // The user's own values; `known` grows with what steps find.
  const own = new Set(['today', 'month', ...inputs.map((i) => i.name)])
  const known = new Set(own)
  const raws = list(r.steps)
  if (raws.length > MAX_STEPS) throw new RecipeError(`A recipe has at most ${MAX_STEPS} steps.`)
  const steps: RecipeStep[] = raws.map((x, n) => {
    const s = (x ?? {}) as Record<string, unknown>
    const what = `Step ${n + 1}`
    const tool = str(s.tool, `${what}: the tool`, 80)
    if (!STEP_TOOLS.has(tool) || !allowed.has(tool))
      throw new RecipeError(`${what} uses ${tool}, which a recipe may not use here.`)
    if (!s.input || typeof s.input !== 'object' || Array.isArray(s.input))
      throw new RecipeError(`${what} has no input.`)
    const input = s.input as Record<string, unknown>
    if (JSON.stringify(input).length > 60_000) throw new RecipeError(`${what} is too long.`)
    const each = s.each === undefined || s.each === null ? undefined : String(s.each)
    if (each !== undefined && !known.has(each))
      throw new RecipeError(`${what} repeats over "${each.slice(0, 40)}", which nothing gives.`)
    const here = new Set(known)
    if (each !== undefined) here.add('item')
    const fixed = FIXED[tool] ?? []
    for (const name of fixed)
      if (slots(input[name]).length)
        throw new RecipeError(`${what}: the ${name} itself can't be filled in.`)
    checkSlots(input, here, what)
    if (OUTSIDE.has(tool)) {
      const found = slots(input).some((name) => !own.has(name))
      if (found || (each !== undefined && !own.has(each)))
        throw new RecipeError(
          `${what}: ${tool} may use only your own inputs, not what a step found.`
        )
    }
    const when = s.when === undefined || s.when === null ? undefined : checkTest(s.when, here, what)
    let saved: RecipeStep['save']
    if (s.save) {
      const save = s.save as { as?: unknown; kind?: unknown }
      const as = String(save.as ?? '')
      if (!NAME.test(as) || known.has(as) || GIVEN.includes(as))
        throw new RecipeError(`${what} can't keep its result as "${as.slice(0, 40)}".`)
      saved = { as, kind: save.kind === 'lines' ? 'lines' : 'text' }
      known.add(as)
    }
    return {
      tool,
      input,
      ...(s.label ? { label: String(s.label).slice(0, 160) } : {}),
      ...(each !== undefined ? { each } : {}),
      ...(when ? { when } : {}),
      ...(saved ? { save: saved } : {})
    }
  })
  const checks = list(r.checks)
    .slice(0, 10)
    .map((c, n) => checkTest(c, known, `Check ${n + 1}`))
  const answer = r.answer ? str(r.answer, 'The answer', 4000) : null
  if (answer) checkSlots(answer, known, 'The answer')
  const f = r.finish as { instruction?: unknown; model?: unknown } | null | undefined
  const finish = f
    ? {
        instruction: str(f.instruction, 'The AI step', 4000),
        model: typeof f.model === 'string' ? f.model : null
      }
    : null
  if (finish) checkSlots(finish.instruction, own, 'The AI step')
  if (!steps.length && !finish) throw new RecipeError('A recipe needs at least one step.')
  return { inputs, steps, checks, answer, finish }
}

/** A short line for each step, for the user to read. */
export function describeSteps(recipe: Pick<Recipe, 'steps' | 'checks' | 'finish'>): string[] {
  const show = (v: unknown): string => {
    const text = typeof v === 'string' ? v : JSON.stringify(v)
    return text.length > 80 ? `${text.slice(0, 80)}…` : text
  }
  const test = (t: RecipeTest): string =>
    `${t.value} ${{ empty: 'is empty', notEmpty: 'is not empty', contains: 'contains', equals: 'is' }[t.is]} ${t.text ?? ''}`.trim()
  return [
    ...recipe.steps.map((s) => {
      const main = Object.entries(s.input)
        .slice(0, 3)
        .map(([k, v]) => `${k}: ${show(v)}`)
        .join(', ')
      // The real tool is always named: a label alone could say something else.
      return [
        `${s.label ? `${s.label}: ` : ''}${s.tool.replace(/_/g, ' ')} (${main})`,
        s.each ? `for each of ${s.each}` : '',
        s.when ? `only if ${test(s.when)}` : ''
      ]
        .filter(Boolean)
        .join(', ')
    }),
    ...recipe.checks.map((c) => `Check: ${test(c)}`),
    ...(recipe.finish ? [`AI (uses credits): ${show(recipe.finish.instruction)}`] : [])
  ]
}

/** Today's values, the inputs' defaults, and what the user gave. Throws when one is missing. */
export function startValues(
  recipe: Pick<Recipe, 'inputs'>,
  given: Record<string, string>,
  now: Date
): Values {
  const two = (n: number): string => String(n).padStart(2, '0')
  const month = `${now.getFullYear()}-${two(now.getMonth() + 1)}`
  const values: Values = { today: `${month}-${two(now.getDate())}`, month }
  for (const i of recipe.inputs) {
    const v = (given[i.name] ?? '').trim() || i.default
    if (!v) throw new RecipeError(`Give a value for "${i.label}".`)
    values[i.name] = v.slice(0, 1000)
  }
  return values
}
