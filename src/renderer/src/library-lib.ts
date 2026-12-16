// Layout v3 (decisions §86.8): the Library, in three tabs. Documents (the
// folders the folder agent reads and the files it read most recently),
// Made by agents (artifacts, each with the face of the agent that made it)
// and Skills (the skill library of §81). What each tab lists is worked out
// here from the engine's answers. No React, so the tests run it in Node.
import type { AgentDef, Artifact, DocFolderStatus, DocRecent } from '../../shared/protocol'
import type { SkillLibraryEntry } from '../../shared/skill-library'
import { folderName } from './format'
import { agentsForSkill } from './skills-lib'

export type LibraryTab = 'documents' | 'made' | 'skills'

export const LIBRARY_TABS: { id: LibraryTab; label: string }[] = [
  { id: 'documents', label: 'Documents' },
  { id: 'made', label: 'Made by agents' },
  { id: 'skills', label: 'Skills' }
]

const DAY = 24 * 60 * 60 * 1000

function matches(query: string, ...texts: string[]): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = texts.join(' ').toLowerCase()
  return words.every((w) => hay.includes(w))
}

function samePath(a: string, b: string): boolean {
  const norm = (p: string): string =>
    p
      .replace(/[\\/]+$/, '')
      .replace(/\\/g, '/')
      .toLowerCase()
  return norm(a) === norm(b)
}

/**
 * When, short: the time today, "Yesterday", the weekday within a week, then
 * the day and month (and the year when it isn't this one).
 */
export function shortWhen(at: number, now: number): string {
  const d = new Date(at)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const start = today.getTime()
  if (at >= start && at < start + DAY)
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (at >= start - DAY && at < start) return 'Yesterday'
  if (at >= start - 6 * DAY && at < start) return d.toLocaleDateString([], { weekday: 'short' })
  return d.toLocaleDateString([], {
    day: 'numeric',
    month: 'short',
    ...(d.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' })
  })
}

// ---------- Documents ----------

/** The kind of file, for its small coloured label. */
export type FileTone = 'pdf' | 'word' | 'sheet' | 'slides' | 'mail' | 'text'

export function fileBadge(file: string): { ext: string; tone: FileTone } {
  const dot = file.lastIndexOf('.')
  const ext = dot > file.lastIndexOf('/') && dot >= 0 ? file.slice(dot + 1).toLowerCase() : ''
  const tone: FileTone =
    ext === 'pdf'
      ? 'pdf'
      : ['doc', 'docx', 'odt', 'rtf'].includes(ext)
        ? 'word'
        : ['xls', 'xlsx', 'csv', 'ods'].includes(ext)
          ? 'sheet'
          : ['ppt', 'pptx', 'odp'].includes(ext)
            ? 'slides'
            : ['eml', 'msg', 'mbox'].includes(ext)
              ? 'mail'
              : 'text'
  return { ext: (ext || 'file').slice(0, 4).toUpperCase(), tone }
}

export interface FolderCard {
  path: string
  name: string
  /** "18 documents", "Reading 3 of 10", or that it isn't read yet. */
  sub: string
  on: boolean
}

/** Each allowed folder as a card: how many documents were read, or that it is off. */
export function folderCards(allowed: string[], status: DocFolderStatus[]): FolderCard[] {
  return allowed.map((path) => {
    const s = status.find((f) => samePath(f.path, path))
    const on = !!s?.indexed
    const sub = !on
      ? 'Not read yet'
      : s!.progress
        ? `Reading ${s!.progress.done} of ${s!.progress.total}`
        : s!.ok === 1
          ? '1 document'
          : `${s!.ok} documents`
    return { path, name: folderName(path), sub, on }
  })
}

export interface RecentRow {
  path: string
  /** The file's own name. */
  name: string
  /** Its folder, and the folders inside it: "Contracts / 2027". */
  where: string
  /** The path inside its folder, for asking about it. */
  file: string
  folder: string
  modifiedAt: number
  ext: string
  tone: FileTone
}

/** The Recent list: in one folder when one is chosen, matching the search. */
export function recentRows(
  recent: DocRecent[],
  { folder, query }: { folder: string | null; query: string }
): RecentRow[] {
  return recent
    .filter((r) => !folder || samePath(r.folder, folder))
    .filter((r) => matches(query, r.file, r.title))
    .map((r) => {
      const parts = r.file.split('/')
      const name = parts.pop() ?? r.file
      return {
        path: r.path,
        name,
        where: [folderName(r.folder), ...parts].join(' / '),
        file: r.file,
        folder: r.folder,
        modifiedAt: r.modifiedAt,
        ...fileBadge(name)
      }
    })
}

/**
 * What "Ask about it" puts in the message box. It names the file the way the
 * folder agent finds it (its path inside its folder) and is never sent by itself.
 */
export function askAbout(row: Pick<RecentRow, 'file' | 'folder'>): string {
  return `About "${row.file}" in ${folderName(row.folder)}: `
}

/** How many documents the folders that are on hold. */
export function documentCount(status: DocFolderStatus[]): number {
  return status.filter((f) => f.indexed).reduce((n, f) => n + f.ok, 0)
}

// ---------- Made by agents ----------

export const KIND_LABEL: Record<Artifact['kind'], string> = {
  document: 'document',
  page: 'web page',
  spreadsheet: 'spreadsheet',
  chart: 'chart',
  diagram: 'diagram',
  slides: 'slides'
}

export interface MadeCard {
  id: string
  title: string
  /** The agent that made the first version; null when the engine didn't say. */
  agent: string | null
  kind: Artifact['kind']
  sub: string
  updatedAt: number
}

/**
 * Artifacts an agent made, newest first, with the agent from the first version.
 * The ones you made yourself are counted apart: they stay in All artifacts.
 */
export function madeCards(
  artifacts: Artifact[],
  { query, agent }: { query: string; agent: string | null }
): { cards: MadeCard[]; yours: number } {
  const byAgents = artifacts.filter((a) => a.madeBy !== 'you')
  const cards = byAgents
    .map((a) => ({
      id: a.id,
      title: a.title,
      agent: a.madeBy ?? null,
      kind: a.kind,
      sub: `${a.madeBy ?? 'An agent'} · ${KIND_LABEL[a.kind] ?? a.kind}`,
      updatedAt: a.updatedAt
    }))
    .filter((c) => !agent || c.agent === agent)
    .filter((c) => matches(query, c.title, c.sub))
    .sort((a, b) => b.updatedAt - a.updatedAt)
  return { cards, yours: artifacts.length - byAgents.length }
}

/** The agents that made something, most first, for the list panel. */
export function madeByAgents(artifacts: Artifact[]): { agent: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const a of artifacts)
    if (a.madeBy && a.madeBy !== 'you') counts.set(a.madeBy, (counts.get(a.madeBy) ?? 0) + 1)
  return [...counts.entries()]
    .map(([agent, count]) => ({ agent, count }))
    .sort((a, b) => b.count - a.count || a.agent.localeCompare(b.agent))
}

// ---------- Skills ----------

export interface SkillRow {
  name: string
  /** "Revision 4", or that it came with an add-on (which keeps no revisions). */
  rev: string
  /** You saved the newest text yourself, or edited an agent's copy. */
  edited: boolean
  /** Whose copies you edited, for the tag's tooltip. */
  editedFor: string[]
  desc: string
  /** "3 agents", the one agent's name, or that none uses it yet. */
  used: string
  /** The sentence Try puts in the message box; empty when there is none. */
  example: string
  /** The agent Try chooses: the first that uses the skill, or Titan. */
  tryAgent: string
  revisions: SkillLibraryEntry['revisions']
  agents: ReturnType<typeof agentsForSkill>
}

/** A skill's newest text came from you: written by you, or an agent's edited by you (api.ts). */
function byYou(source: string): boolean {
  return source === 'you' || /(^|; )edited by you$/.test(source)
}

/** Who saved a revision, in a few words: "by you", "edited by you", or the agent and task. */
export function revisionBy(source: string): string {
  if (source === 'you') return 'by you'
  if (byYou(source)) return 'edited by you'
  return source
}

export function skillRows(
  skills: SkillLibraryEntry[],
  agents: Pick<AgentDef, 'name' | 'skills'>[],
  query: string
): SkillRow[] {
  return skills
    .filter((s) => matches(query, s.name, s.description))
    .map((s) => {
      const on = agentsForSkill(s, agents)
      const editedFor = on.filter((p) => p.edited).map((p) => p.agent)
      return {
        name: s.name,
        rev: s.addon ? 'From an add-on' : `Revision ${Math.max(1, s.latest)}`,
        edited: !s.addon && (byYou(s.source) || editedFor.length > 0),
        editedFor,
        desc: s.description,
        used:
          on.length === 0 ? 'No agent yet' : on.length === 1 ? on[0].agent : `${on.length} agents`,
        example: s.example,
        tryAgent: on[0]?.agent ?? 'Titan',
        revisions: s.revisions,
        agents: on
      }
    })
}
