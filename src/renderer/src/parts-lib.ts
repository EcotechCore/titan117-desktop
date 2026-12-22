// A reply's parts (decisions §108.4): what it holds besides its words, each with a visual
// of its own. Worked out from what the messages already keep (the steps an agent took and
// what its tools answered), so nothing is stored twice and an old chat gets them too.
// Pure, so it's tested. Every value is checked again here before it is drawn.
import {
  checkQuestion,
  checkShow,
  type ChartData,
  type Cell,
  type Question
} from '../../shared/chat-parts'
import type { StoredMessage, ToolCall } from '../../shared/protocol'

export interface Source {
  title: string
  url: string
  host: string
}

export type Part =
  | { kind: 'thinking'; id: string; text: string }
  | { kind: 'table'; id: string; title: string; columns: string[]; rows: Cell[][] }
  | { kind: 'chart'; id: string; chart: ChartData }
  | { kind: 'diagram'; id: string; title: string; source: string }
  | { kind: 'todo'; id: string; title: string; items: { text: string; done: boolean }[] }
  | { kind: 'image'; id: string; callId: string }
  | { kind: 'media'; id: string; callId: string; media: 'video' | 'audio'; name: string }
  | {
      kind: 'artifact'
      id: string
      artifactId: string
      title: string
      /** document, page, spreadsheet…; empty when only a change was seen. */
      what: string
      changed: boolean
    }
  | { kind: 'sources'; id: string; sources: Source[] }
  | { kind: 'question'; id: string; question: Question; answer: string | null }
  | { kind: 'handed'; id: string; at: number; briefs: { agent: string; brief: string }[] }

export type PartKind = Part['kind']

const MAX_SOURCES = 8
const MAX_THINKING = 6000

/** The pages a web search listed: "[1] Title" then the address on the next line. */
export function sourcesIn(output: string): Source[] {
  const out: Source[] = []
  for (const m of output.matchAll(/^\[L?\d+\] (.+)\r?\n {4}(https:\/\/\S+)/gm)) {
    try {
      const host = new URL(m[2]).hostname.replace(/^www\./, '')
      out.push({ title: m[1].trim().slice(0, 140), url: m[2], host })
    } catch {
      // Not an address: left out.
    }
  }
  return out
}

/** What the user answered, from the words `ask_user` gave the agent. */
function answerIn(output: string): string | null {
  const said = /^The user answered: (.+?)\. This answers the question only/s.exec(output)?.[1]
  return said ?? null
}

function briefsIn(call: ToolCall): { agent: string; brief: string }[] {
  let parts: unknown = call.input.parts
  if (typeof parts === 'string') {
    try {
      parts = JSON.parse(parts)
    } catch {
      return []
    }
  }
  if (!Array.isArray(parts)) return []
  return parts
    .map((p) => p as { agent?: unknown; brief?: unknown })
    .filter((p) => typeof p?.agent === 'string' && p.agent)
    .map((p) => ({
      agent: String(p.agent).slice(0, 80),
      brief: typeof p.brief === 'string' ? p.brief.replace(/\s+/g, ' ').trim().slice(0, 240) : ''
    }))
}

const MEDIA: Record<string, 'video' | 'audio'> = { video_create: 'video', speak: 'audio' }

/**
 * The parts of one agent's stretch of a turn, in the order they came. A to-do list and an
 * artifact are shown once, as they last were; the pages of every search share one part.
 */
export function partsOf(replies: StoredMessage[]): Part[] {
  const results = new Map<string, { ok: boolean; output: string }>()
  for (const { message } of replies)
    if (message.role === 'tool')
      results.set(message.callId, { ok: !message.isError, output: message.output })

  const out: Part[] = []
  const thinking: string[] = []
  const sources = new Map<string, Source>()
  let sourcesAt = -1
  const drop = (test: (p: Part) => boolean): void => {
    const i = out.findIndex(test)
    if (i >= 0) out.splice(i, 1)
  }

  for (const m of replies) {
    if (m.message.role !== 'assistant') continue
    // From OpenRouter and the like, the thinking arrives as words (the engine kept them).
    if (m.message.thinking?.trim()) thinking.push(m.message.thinking.trim())
    for (const block of m.message.raw?.content ?? []) {
      const b = block as { type?: unknown; thinking?: unknown }
      if (b?.type === 'thinking' && typeof b.thinking === 'string' && b.thinking.trim())
        thinking.push(b.thinking.trim())
    }
    for (const call of m.message.toolCalls ?? []) {
      const result = results.get(call.id)
      const id = call.id
      if (call.name === 'agent_delegate') {
        // Shown while the parts still work: their cards are how the user follows them.
        const briefs = briefsIn(call)
        if (briefs.length && result?.ok !== false)
          out.push({ kind: 'handed', id, at: m.createdAt, briefs })
        continue
      }
      if (!result?.ok) continue
      switch (call.name) {
        case 'show': {
          const checked = checkShow(call.input)
          if (!checked.ok) break
          const shown = checked.value
          if (shown.kind === 'chart') out.push({ kind: 'chart', id, chart: shown.chart })
          else if (shown.kind === 'todo') {
            drop((p) => p.kind === 'todo')
            out.push({ kind: 'todo', id, title: shown.title, items: shown.items })
          } else out.push({ ...shown, id })
          break
        }
        case 'ask_user': {
          const checked = checkQuestion(call.input)
          if (checked.ok)
            out.push({
              kind: 'question',
              id,
              question: checked.value,
              answer: answerIn(result.output)
            })
          break
        }
        case 'image_create':
          out.push({ kind: 'image', id, callId: call.id })
          break
        case 'video_create':
        case 'speak': {
          const path = typeof call.input.path === 'string' ? call.input.path : ''
          const name = path.split(/[\\/]/).filter(Boolean).pop() ?? ''
          if (name) out.push({ kind: 'media', id, callId: call.id, media: MEDIA[call.name], name })
          break
        }
        case 'artifact_create': {
          const artifactId = /\(id ([A-Za-z0-9_-]{1,80}), version \d+\)/.exec(result.output)?.[1]
          if (!artifactId) break
          drop((p) => p.kind === 'artifact' && p.artifactId === artifactId)
          out.push({
            kind: 'artifact',
            id,
            artifactId,
            title: String(call.input.title ?? '').slice(0, 120) || 'Untitled',
            what: typeof call.input.kind === 'string' ? call.input.kind : '',
            changed: false
          })
          break
        }
        case 'artifact_update': {
          const artifactId = typeof call.input.id === 'string' ? call.input.id : ''
          if (!/^[A-Za-z0-9_-]{1,80}$/.test(artifactId)) break
          const before = out.find((p) => p.kind === 'artifact' && p.artifactId === artifactId)
          const title =
            /^Saved "(.+)" as version \d+/.exec(result.output)?.[1]?.slice(0, 120) ?? 'Artifact'
          drop((p) => p.kind === 'artifact' && p.artifactId === artifactId)
          out.push({
            kind: 'artifact',
            id,
            artifactId,
            title,
            what: before?.kind === 'artifact' ? before.what : '',
            // Made and changed in the same stretch reads as made.
            changed: before?.kind === 'artifact' ? before.changed : true
          })
          break
        }
        case 'web_search':
          for (const s of sourcesIn(result.output)) {
            if (sources.size >= MAX_SOURCES && !sources.has(s.url)) continue
            sources.set(s.url, s)
          }
          if (sources.size && sourcesAt < 0) sourcesAt = out.length
          break
      }
    }
  }
  if (sources.size)
    out.splice(Math.min(Math.max(sourcesAt, 0), out.length), 0, {
      kind: 'sources',
      id: 'sources',
      sources: [...sources.values()]
    })
  if (thinking.length) {
    const text = thinking.join('\n\n')
    out.unshift({
      kind: 'thinking',
      id: 'thinking',
      text: text.length > MAX_THINKING ? `${text.slice(0, MAX_THINKING)}\n…` : text
    })
  }
  return out
}

/** A table as tab-separated text, for Copy: it pastes into a spreadsheet as cells. */
export function tableText(columns: string[], rows: Cell[][]): string {
  const clean = (cell: Cell): string =>
    cell === null ? '' : String(cell).replace(/[\t\r\n]+/g, ' ')
  return [columns, ...rows].map((row) => row.map(clean).join('\t')).join('\n')
}

/** A chart in words, for a screen reader and for when the picture can't be drawn. */
export function chartWords(chart: ChartData): string {
  const unit = chart.unit ?? ''
  const series = chart.series
    .map(
      (s) =>
        `${s.name}: ${chart.labels
          .slice(0, 12)
          .map((label, i) => `${label} ${s.values[i]}${unit}`)
          .join(', ')}${chart.labels.length > 12 ? ', …' : ''}`
    )
    .join('. ')
  return `${chart.type[0].toUpperCase()}${chart.type.slice(1)} chart${chart.title ? `: ${chart.title}` : ''}. ${series}`.slice(
    0,
    900
  )
}
