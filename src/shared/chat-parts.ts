// What an agent may ask the chat to show, and to ask (decisions §108.5, §108.6). The engine
// checks every value here before a tool answers, and the window checks it again before it
// draws: what doesn't fit is refused in plain words and shown as text. Nothing here is HTML.

export const SHOW_KINDS = ['table', 'chart', 'diagram', 'todo'] as const
export type ShowKind = (typeof SHOW_KINDS)[number]

export const CHART_TYPES = ['bar', 'line', 'area', 'pie'] as const

/** A chart's numbers: the same shape a chart artifact has. */
export interface ChartData {
  type: (typeof CHART_TYPES)[number]
  title?: string
  unit?: string
  labels: string[]
  series: { name: string; values: number[] }[]
}

export type Cell = string | number | null

export type Shown =
  | { kind: 'table'; title: string; columns: string[]; rows: Cell[][] }
  | { kind: 'chart'; chart: ChartData }
  | { kind: 'diagram'; title: string; source: string }
  | { kind: 'todo'; title: string; items: { text: string; done: boolean }[] }

export const SHOW_LIMITS = {
  title: 120,
  columns: 12,
  rows: 200,
  cell: 300,
  labels: 60,
  series: 8,
  diagram: 8000,
  todo: 30,
  todoText: 200
}

type Checked<T> = { ok: true; value: T } | { ok: false; why: string }
const no = (why: string): { ok: false; why: string } => ({ ok: false, why })

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

/** A list a model may have sent as JSON text. */
function list(value: unknown): unknown[] | null {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return null
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** What `show` was given, checked against its kind's shape. */
export function checkShow(input: unknown): Checked<Shown> {
  if (!input || typeof input !== 'object') return no('Give a kind and its data.')
  const raw = input as Record<string, unknown>
  const kind = raw.kind
  const title = text(raw.title, SHOW_LIMITS.title)
  if (kind === 'table') {
    const columns = list(raw.columns)?.map((c) => text(c, SHOW_LIMITS.cell))
    const rows = list(raw.rows)
    if (!columns?.length || columns.some((c) => !c))
      return no('A table needs columns: a list of names.')
    if (columns.length > SHOW_LIMITS.columns)
      return no(
        `A table in the chat has at most ${SHOW_LIMITS.columns} columns. Make a spreadsheet artifact for more.`
      )
    if (!rows?.length) return no('A table needs rows: a list of lists, one value per column.')
    if (rows.length > SHOW_LIMITS.rows)
      return no(
        `A table in the chat has at most ${SHOW_LIMITS.rows} rows. Make a spreadsheet artifact for more.`
      )
    const out: Cell[][] = []
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== columns.length)
        return no(`Every row needs ${columns.length} values, one per column.`)
      out.push(
        row.map((cell) =>
          typeof cell === 'number' && Number.isFinite(cell)
            ? cell
            : cell === null || cell === undefined
              ? null
              : String(typeof cell === 'object' ? JSON.stringify(cell) : cell).slice(
                  0,
                  SHOW_LIMITS.cell
                )
        )
      )
    }
    return { ok: true, value: { kind, title, columns, rows: out } }
  }
  if (kind === 'chart') {
    const type = raw.type
    if (!CHART_TYPES.includes(type as ChartData['type']))
      return no(`A chart's type is one of: ${CHART_TYPES.join(', ')}.`)
    const labels = list(raw.labels)?.map((l) => text(typeof l === 'number' ? String(l) : l, 60))
    if (!labels?.length || labels.some((l) => !l))
      return no('A chart needs labels: a list of names.')
    if (labels.length > SHOW_LIMITS.labels)
      return no(`A chart in the chat has at most ${SHOW_LIMITS.labels} labels.`)
    const given = list(raw.series)
    if (!given?.length) return no('A chart needs series: [{"name": "...", "values": [numbers]}].')
    if (given.length > SHOW_LIMITS.series)
      return no(`A chart has at most ${SHOW_LIMITS.series} series.`)
    const series: ChartData['series'] = []
    for (const s of given) {
      const one = s as { name?: unknown; values?: unknown }
      const values = Array.isArray(one?.values) ? one.values : null
      if (!values || values.length !== labels.length)
        return no(`Every series needs ${labels.length} values, one per label.`)
      if (values.some((v) => typeof v !== 'number' || !Number.isFinite(v)))
        return no('A chart’s values are numbers.')
      if (type === 'pie' && values.some((v) => (v as number) < 0))
        return no('A pie chart’s values can’t be negative.')
      series.push({ name: text(one.name, 60) || 'Value', values: values as number[] })
    }
    const unit = text(raw.unit, 12)
    return {
      ok: true,
      value: {
        kind,
        chart: {
          type: type as ChartData['type'],
          labels,
          series,
          ...(title ? { title } : {}),
          ...(unit ? { unit } : {})
        }
      }
    }
  }
  if (kind === 'diagram') {
    const source = typeof raw.source === 'string' ? raw.source.trim() : ''
    if (!source) return no('A diagram needs source: Mermaid text.')
    if (source.length > SHOW_LIMITS.diagram)
      return no(
        `A diagram in the chat has at most ${SHOW_LIMITS.diagram} characters. Make a diagram artifact for more.`
      )
    return { ok: true, value: { kind, title, source } }
  }
  if (kind === 'todo') {
    const given = list(raw.items)
    if (!given?.length) return no('A to-do list needs items: [{"text": "...", "done": false}].')
    if (given.length > SHOW_LIMITS.todo)
      return no(`A to-do list has at most ${SHOW_LIMITS.todo} items.`)
    const items: { text: string; done: boolean }[] = []
    for (const item of given) {
      const one = (typeof item === 'string' ? { text: item } : item) as {
        text?: unknown
        done?: unknown
      }
      const words = text(one?.text, SHOW_LIMITS.todoText)
      if (!words) return no('Every to-do item needs text.')
      items.push({ text: words, done: one.done === true })
    }
    return { ok: true, value: { kind, title, items } }
  }
  return no(`The kind is one of: ${SHOW_KINDS.join(', ')}.`)
}

/** A question an agent asks the user (decisions §108.6). */
export interface Question {
  text: string
  options: string[]
  /** Several options may be chosen. */
  multi: boolean
}

/** What the user answered: options of the question, and their own words if they wrote any. */
export interface QuestionChoice {
  picked: string[]
  other: string
}

export const QUESTION_LIMITS = { text: 300, options: 4, option: 80, other: 500 }

export function checkQuestion(input: unknown): Checked<Question> {
  if (!input || typeof input !== 'object') return no('Give a question and its options.')
  const raw = input as Record<string, unknown>
  const words = text(raw.question, QUESTION_LIMITS.text)
  if (words.length < 3) return no('Give the question, in one sentence.')
  const options = list(raw.options)?.map((o) => text(o, QUESTION_LIMITS.option))
  if (!options || options.length < 2 || options.length > QUESTION_LIMITS.options)
    return no(`Give two to ${QUESTION_LIMITS.options} options, as a list of short texts.`)
  if (options.some((o) => !o)) return no('Every option needs text.')
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length)
    return no('The options must differ.')
  return { ok: true, value: { text: words, options, multi: raw.multi === true } }
}

/** The user's answer, checked against the question it answers. */
export function checkChoice(question: Question, input: unknown): Checked<QuestionChoice> {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const picked = Array.isArray(raw.picked) ? raw.picked.filter((p) => typeof p === 'string') : []
  if (picked.some((p) => !question.options.includes(p))) return no('That isn’t one of the options.')
  const unique = [...new Set(picked as string[])]
  if (unique.length > 1 && !question.multi) return no('Choose one option.')
  const other =
    typeof raw.other === 'string' ? raw.other.trim().slice(0, QUESTION_LIMITS.other) : ''
  if (!unique.length && !other) return no('Choose an option or write an answer.')
  return { ok: true, value: { picked: unique, other } }
}

/** The stored question of a waiting card, or null when the card isn't a question. */
export function questionOf(input: Record<string, unknown>): Question | null {
  const q = input.question as Partial<Question> | undefined
  if (!q || typeof q.text !== 'string' || !Array.isArray(q.options)) return null
  const checked = checkQuestion({ question: q.text, options: q.options, multi: q.multi })
  return checked.ok ? checked.value : null
}
