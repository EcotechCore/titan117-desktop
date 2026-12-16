/**
 * The skill library with revisions (decisions §81).
 *
 * A skill stays one readable file, `skills/<name>.md`, holding its newest
 * text, so anything that names a skill (an agent's `skills:` list, an
 * add-on, track E's drafts) keeps working by name. Next to it, in
 * `skills/.library/`, this keeps:
 *
 * - `revisions/<name>/<n>.md`: every saved text, numbered from 1. Saving
 *   keeps the previous text; a file edited by hand outside the app is kept
 *   as a revision before the next save replaces it.
 * - `pins.json`: which revision an agent is pinned to, and an agent's own
 *   edited copy. An agent with no pin follows the newest revision. A newer
 *   revision never moves a pin, and never touches an edited copy.
 *
 * Like the skills themselves, this lives in the data folder, out of reach of
 * agents' file tools, and is changed only through the skill store.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { AgentSkillPin, AgentSkillText, SkillRevision } from '../../shared/skill-library'

/** Reading and writing files under the skills folder, or in memory for tests. */
export interface SkillFiles {
  read(path: string): string | null
  write(path: string, text: string): void
  /** Names directly inside a folder ('' for the skills folder itself). */
  list(folder: string): string[]
  remove(path: string): void
}

export function folderFiles(dir: string): SkillFiles {
  return {
    read(path) {
      try {
        return readFileSync(join(dir, path), 'utf8')
      } catch {
        return null
      }
    },
    write(path, text) {
      const full = join(dir, path)
      mkdirSync(dirname(full), { recursive: true })
      writeFileSync(full, text, 'utf8')
    },
    list(folder) {
      try {
        return readdirSync(join(dir, folder))
      } catch {
        return []
      }
    },
    remove(path) {
      rmSync(join(dir, path), { force: true, recursive: true })
    }
  }
}

export function memoryFiles(): SkillFiles {
  const files = new Map<string, string>()
  return {
    read: (path) => files.get(path) ?? null,
    write: (path, text) => void files.set(path, text),
    list(folder) {
      const prefix = folder ? `${folder}/` : ''
      const names = new Set<string>()
      for (const key of files.keys())
        if (key.startsWith(prefix)) names.add(key.slice(prefix.length).split('/')[0]!)
      return [...names]
    },
    remove(path) {
      for (const key of [...files.keys()])
        if (key === path || key.startsWith(`${path}/`)) files.delete(key)
    }
  }
}

export const LIBRARY = '.library'
const PINS = `${LIBRARY}/pins.json`
const MAX_AGENT = 80

/** A skill problem the user can fix; the local API answers it as a bad request. */
export class SkillError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SkillError'
  }
}

interface PinRecord {
  revision?: number
  copy?: { body: string; description: string; editedAt: number }
}

/** The parts of a skill file the library compares and shows. */
export interface ParsedSkill {
  description: string
  source: string
  body: string
  updatedAt: number
}

export interface SkillLibrary {
  /** Called by the store before it writes a new newest text. */
  recordSave(name: string, previousRaw: string | null, nextRaw: string): void
  latest(name: string): number
  revisions(name: string): SkillRevision[]
  revision(name: string, revision: number): SkillRevision | null
  pins(name: string): AgentSkillPin[]
  /** Pin an agent to a revision, or follow the newest with null. */
  pin(agent: string, name: string, revision: number | null, options?: { dropEdits?: boolean }): void
  /** Keep an edited copy of a skill for one agent. */
  editCopy(agent: string, name: string, body: string, description: string): void
  dropCopy(agent: string, name: string): void
  /** The text an agent uses: its edited copy, its pinned revision, or the newest. */
  forAgent(agent: string, name: string, newest: ParsedSkill | null): AgentSkillText | null
  forget(name: string): void
}

function agentName(agent: string): string {
  const name = String(agent ?? '').trim()
  if (!name || name.length > MAX_AGENT || [...name].some((c) => c.charCodeAt(0) < 32))
    throw new SkillError('Choose an agent.')
  return name
}

export function createSkillLibrary(
  files: SkillFiles,
  parse: (name: string, raw: string) => ParsedSkill,
  limits: { maxBody: number; clean(text: string): string }
): SkillLibrary {
  const folder = (name: string): string => `${LIBRARY}/revisions/${name}`

  function numbers(name: string): number[] {
    return files
      .list(folder(name))
      .map((f) => /^(\d{1,6})\.md$/.exec(f)?.[1])
      .filter((n): n is string => n !== undefined)
      .map(Number)
      .sort((a, b) => a - b)
  }

  function rawOf(name: string, revision: number): string | null {
    const saved = files.read(`${folder(name)}/${revision}.md`)
    if (saved !== null) return saved
    // A skill from before revisions: its file is revision 1.
    return revision === 1 && numbers(name).length === 0 ? files.read(`${name}.md`) : null
  }

  function latest(name: string): number {
    const all = numbers(name)
    if (all.length) return all[all.length - 1]!
    return files.read(`${name}.md`) === null ? 0 : 1
  }

  function revision(name: string, n: number): SkillRevision | null {
    if (!Number.isInteger(n) || n < 1) return null
    const raw = rawOf(name, n)
    if (raw === null) return null
    const s = parse(name, raw)
    return {
      revision: n,
      description: s.description,
      source: s.source,
      savedAt: s.updatedAt,
      body: s.body
    }
  }

  function readPins(): Map<string, Map<string, PinRecord>> {
    const out = new Map<string, Map<string, PinRecord>>()
    let data: unknown
    try {
      data = JSON.parse(files.read(PINS) ?? '{}')
    } catch {
      return out
    }
    if (!data || typeof data !== 'object') return out
    for (const [agent, skills] of Object.entries(data as Record<string, unknown>)) {
      if (!skills || typeof skills !== 'object') continue
      const mine = new Map<string, PinRecord>()
      for (const [skill, rec] of Object.entries(skills as Record<string, unknown>)) {
        if (!rec || typeof rec !== 'object') continue
        const r = rec as Record<string, unknown>
        const record: PinRecord = {}
        if (typeof r.revision === 'number' && Number.isInteger(r.revision) && r.revision > 0)
          record.revision = r.revision
        const c = r.copy as Record<string, unknown> | undefined
        if (c && typeof c.body === 'string')
          record.copy = {
            body: c.body,
            description: typeof c.description === 'string' ? c.description : '',
            editedAt: typeof c.editedAt === 'number' ? c.editedAt : 0
          }
        if (record.revision || record.copy) mine.set(skill, record)
      }
      if (mine.size) out.set(agent, mine)
    }
    return out
  }

  function writePins(pins: Map<string, Map<string, PinRecord>>): void {
    const data: Record<string, Record<string, PinRecord>> = {}
    for (const [agent, skills] of pins) if (skills.size) data[agent] = Object.fromEntries(skills)
    files.write(PINS, `${JSON.stringify(data, null, 2)}\n`)
  }

  function update(agent: string, name: string, change: (r: PinRecord) => PinRecord | null): void {
    const pins = readPins()
    const mine = pins.get(agent) ?? new Map<string, PinRecord>()
    const next = change({ ...(mine.get(name) ?? {}) })
    if (next && (next.revision || next.copy)) mine.set(name, next)
    else mine.delete(name)
    pins.set(agent, mine)
    writePins(pins)
  }

  function needSkill(name: string): number {
    const n = latest(name)
    if (!n) throw new SkillError(`There is no skill called "${name}".`)
    return n
  }

  return {
    recordSave(name, previousRaw, nextRaw) {
      const all = numbers(name)
      let top = all.length ? all[all.length - 1]! : 0
      if (previousRaw !== null) {
        const kept = top ? files.read(`${folder(name)}/${top}.md`) : null
        const prev = parse(name, previousRaw)
        const same =
          kept !== null &&
          parse(name, kept).body === prev.body &&
          parse(name, kept).description === prev.description
        // The text being replaced is kept: from before revisions, or edited by hand.
        if (!same) files.write(`${folder(name)}/${++top}.md`, previousRaw)
      }
      const next = parse(name, nextRaw)
      const last = top ? parse(name, files.read(`${folder(name)}/${top}.md`) ?? '') : null
      if (last && last.body === next.body && last.description === next.description) return
      files.write(`${folder(name)}/${top + 1}.md`, nextRaw)
    },

    latest,

    revisions(name) {
      return numbers(name)
        .map((n) => revision(name, n))
        .filter((r): r is SkillRevision => r !== null)
        .reverse()
    },

    revision,

    pins(name) {
      const newest = latest(name)
      const out: AgentSkillPin[] = []
      for (const [agent, skills] of readPins()) {
        const r = skills.get(name)
        if (!r) continue
        const on = r.revision ?? newest
        out.push({
          agent,
          pinned: r.revision ?? null,
          revision: on,
          edited: Boolean(r.copy),
          editedAt: r.copy?.editedAt ?? null,
          behind: on < newest
        })
      }
      return out.sort((a, b) => a.agent.localeCompare(b.agent))
    },

    pin(agent, name, n, options = {}) {
      const who = agentName(agent)
      needSkill(name)
      if (n !== null && !revision(name, n))
        throw new SkillError(`The skill ${name} has no revision ${n}.`)
      update(who, name, (r) => {
        if (r.copy && !options.dropEdits)
          throw new SkillError(
            `${who} has its own edited copy of ${name}. Drop the edits to move it to another revision.`
          )
        return n === null ? null : { revision: n }
      })
    },

    editCopy(agent, name, body, description) {
      const who = agentName(agent)
      const newest = needSkill(name)
      const text = limits.clean(String(body ?? '')).trim()
      if (!text) throw new SkillError('A skill needs its steps.')
      if (text.length > limits.maxBody) throw new SkillError('That skill is too long.')
      update(who, name, (r) => ({
        // The copy is based on the revision the agent was on, which it keeps.
        revision: r.revision ?? newest,
        copy: {
          body: text,
          description: limits
            .clean(String(description ?? ''))
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 300),
          editedAt: Date.now()
        }
      }))
    },

    dropCopy(agent, name) {
      const who = agentName(agent)
      update(who, name, (r) => (r.revision ? { revision: r.revision } : null))
    },

    forAgent(agent, name, newest) {
      const r = readPins()
        .get(String(agent ?? '').trim())
        ?.get(name)
      const on = r?.revision ?? latest(name)
      if (r?.copy) {
        const base = revision(name, on)
        return {
          name,
          description: r.copy.description || base?.description || newest?.description || name,
          body: r.copy.body,
          revision: on,
          edited: true
        }
      }
      if (r?.revision) {
        const pinned = revision(name, r.revision)
        if (pinned)
          return {
            name,
            description: pinned.description,
            body: pinned.body,
            revision: pinned.revision,
            edited: false
          }
      }
      if (!newest) return null
      return {
        name,
        description: newest.description,
        body: newest.body,
        revision: on,
        edited: false
      }
    },

    forget(name) {
      files.remove(folder(name))
      const pins = readPins()
      let changed = false
      for (const skills of pins.values()) changed = skills.delete(name) || changed
      if (changed) writePins(pins)
    }
  }
}
