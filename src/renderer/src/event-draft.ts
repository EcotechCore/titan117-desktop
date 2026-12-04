// The Automations form's event and conditions, as the engine takes them (decisions §76).
export interface SourceRow {
  name: string
  kind: 'stdio' | 'http' | 'mail' | 'calendar'
  status: string
  tools: string[]
}

export type EventKind = 'mail' | 'calendar' | 'connector' | 'repository'

export interface EventDraft {
  connector: string
  tool: string
  input: string
  what: string
  minutes: number
  repo: string
}

export const EMPTY_EVENT: EventDraft = {
  connector: '',
  tool: '',
  input: '',
  what: '',
  minutes: 30,
  repo: ''
}

export interface ConditionDraft {
  rule: string
  value: string
}

export const RULES: [string, string, string][] = [
  ['from:contains', 'The sender contains', '@bank.ro'],
  ['title:contains', 'The title contains', 'invoice'],
  ['title:not', "The title doesn't contain", 'newsletter'],
  ['text:contains', 'The text contains', 'urgent'],
  ['amount:over', 'The amount is over', '500 EUR'],
  ['amount:under', 'The amount is under', '500 EUR']
]

export const usable = (sources: SourceRow[], kind: EventKind): SourceRow[] =>
  sources.filter((s) =>
    kind === 'connector'
      ? (s.kind === 'http' || s.kind === 'stdio') && s.tools.length
      : s.kind === kind
  )

export const WHATS: Partial<Record<EventKind, [string, string][]>> = {
  calendar: [
    ['starting', 'An event is about to start'],
    ['new', 'A new event is added']
  ],
  repository: [
    ['commits', 'A new commit'],
    ['issues', 'A new issue'],
    ['pulls', 'A new pull request'],
    ['releases', 'A new release']
  ]
}

/** The source as the engine takes it; null while something is missing or wrong. */
export function draftSource(
  kind: EventKind,
  d: EventDraft,
  sources: SourceRow[]
): Record<string, unknown> | null {
  const what = d.what || WHATS[kind]?.[0][0]
  if (kind === 'repository') return d.repo.trim() ? { type: kind, repo: d.repo, what } : null
  const list = usable(sources, kind)
  const connector = list.some((s) => s.name === d.connector) ? d.connector : list[0]?.name
  if (!connector) return null
  if (kind === 'mail') return { type: kind, connector }
  if (kind === 'calendar') return { type: kind, connector, what, minutes: d.minutes }
  const tools = list.find((s) => s.name === connector)?.tools ?? []
  const tool = tools.includes(d.tool) ? d.tool : tools[0]
  if (!tool) return null
  if (!d.input.trim()) return { type: kind, connector, tool }
  try {
    const input: unknown = JSON.parse(d.input)
    return input && typeof input === 'object' ? { type: kind, connector, tool, input } : null
  } catch {
    return null
  }
}

export function draftConditions(list: ConditionDraft[]): Record<string, string>[] {
  return list
    .filter((c) => c.value.trim())
    .map((c) => {
      const [field, op] = c.rule.split(':')
      return { field, op, value: c.value.trim() }
    })
}
