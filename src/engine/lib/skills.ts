/**
 * Learned skills (feature 3.5): after doing a task once, an agent can save
 * how as a skill and reuse it. Skills are Markdown files the user can read,
 * edit and delete, in the app's data folder (`skills/<name>.md`), with a
 * short header: name, description, who wrote it and when.
 *
 * The data folder is off-limits to agents' file tools; skills are reached
 * only through this module, so a skill can't be planted by writing a file.
 */
import type { Skill } from '../../shared/protocol'
import type { AgentSkillText, SkillLibraryEntry, SkillRevision } from '../../shared/skill-library'
import { redact } from '../redact'
import {
  createSkillLibrary,
  folderFiles,
  memoryFiles,
  SkillError,
  type ParsedSkill
} from './skill-library'

export { SkillError } from './skill-library'

const NAME = /^[a-z0-9][a-z0-9-]{1,60}$/
const MAX_BODY = 20_000

export function skillName(text: string): string {
  const name = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  if (!NAME.test(name)) throw new SkillError('Give the skill a short name of letters and numbers.')
  return name
}

function oneLine(text: string, max: number): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, max)
}

/** A skill with the sentence Try puts in the message box (decisions §81). */
type SkillFile = Skill & { example: string }

const MAX_EXAMPLE = 300

function serialize(skill: SkillFile): string {
  return [
    '---',
    `name: ${skill.name}`,
    `description: ${oneLine(skill.description, 300)}`,
    `source: ${oneLine(skill.source, 200)}`,
    `updated: ${new Date(skill.updatedAt).toISOString()}`,
    ...(skill.example ? [`example: ${oneLine(skill.example, MAX_EXAMPLE)}`] : []),
    '---',
    '',
    skill.body.trim(),
    ''
  ].join('\n')
}

function parse(name: string, text: string): SkillFile {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text)
  const header: Record<string, string> = {}
  for (const line of (match?.[1] ?? '').split(/\r?\n/)) {
    const at = line.indexOf(':')
    if (at > 0) header[line.slice(0, at).trim()] = line.slice(at + 1).trim()
  }
  const updated = Date.parse(header.updated ?? '')
  return {
    name,
    description: header.description ?? '',
    source: header.source ?? 'you',
    body: (match ? match[2] : text).trim(),
    updatedAt: Number.isNaN(updated) ? 0 : updated,
    example: header.example ?? ''
  }
}

/** The plain skill, as before revisions: what agents and the old routes see. */
function plain(s: SkillFile): Skill {
  return {
    name: s.name,
    description: s.description,
    source: s.source,
    body: s.body,
    updatedAt: s.updatedAt
  }
}

export interface SkillStore {
  list(): Skill[]
  get(name: string): Skill | null
  save(input: {
    name: string
    description: string
    body: string
    source: string
    /** The sentence Try puts in the message box; kept when left out. */
    example?: string
  }): Skill
  remove(name: string): void

  // The skill library (decisions §81).
  /** Every skill with its revisions and the agents pinned to it, for the Skills screen. */
  library(): SkillLibraryEntry[]
  revision(name: string, revision: number): SkillRevision | null
  /** Pin an agent to a revision of a skill, or let it follow the newest (null). */
  pin(agent: string, name: string, revision: number | null, options?: { dropEdits?: boolean }): void
  /** Keep the user's own edited copy of a skill for one agent; updates leave it alone. */
  editCopy(agent: string, name: string, input: { body: string; description?: string }): void
  dropCopy(agent: string, name: string): void
  /** Set the sentence Try puts in the message box. Not a new revision: it is not an instruction. */
  setExample(name: string, example: string): void
  /**
   * The text an agent uses for a skill: its edited copy, its pinned revision
   * or the newest. Hook for the integration pass: the runtime's skill list
   * and `skill_read` should call this with the running agent's name.
   */
  forAgent(agent: string, name: string): AgentSkillText | null
}

/** Skills as files in `dir`, or in memory when `dir` is null (tests). */
export function createSkillStore(
  dir: string | null,
  onChange: () => void = () => undefined,
  /** Skills that installed add-ons bring (decisions §66.6); the user's own win on a clash. */
  extra: () => Skill[] = () => []
): SkillStore {
  const files = dir ? folderFiles(dir) : memoryFiles()
  const lib = createSkillLibrary(files, parse as (name: string, raw: string) => ParsedSkill, {
    maxBody: MAX_BODY,
    clean: redact
  })
  const readRaw = (name: string): string | null => files.read(`${name}.md`)
  const own = (name: string): SkillFile | null => {
    if (!NAME.test(name)) return null
    const raw = readRaw(name)
    return raw === null ? null : parse(name, raw)
  }
  const needOwn = (name: string): SkillFile => {
    const skill = own(name)
    if (skill) return skill
    if (NAME.test(name) && extra().some((x) => x.name === name))
      throw new SkillError(
        `${name} comes with an add-on. Save it as your own skill to keep revisions of it.`
      )
    throw new SkillError(`There is no skill called "${name}".`)
  }

  function ownList(): SkillFile[] {
    return files
      .list('')
      .filter((f) => f.endsWith('.md'))
      .map((f) => own(f.slice(0, -3)))
      .filter((s): s is SkillFile => s !== null)
  }

  const store: SkillStore = {
    list() {
      const mine = ownList().map(plain)
      const added = extra().filter((x) => !mine.some((o) => o.name === x.name))
      return [...mine, ...added].sort((a, b) => a.name.localeCompare(b.name))
    },

    get(name) {
      if (!NAME.test(name)) return null
      const skill = own(name)
      return skill ? plain(skill) : (extra().find((x) => x.name === name) ?? null)
    },

    save(input) {
      const name = skillName(input.name)
      const body = redact(String(input.body ?? '')).trim()
      if (!body) throw new SkillError('A skill needs its steps.')
      if (body.length > MAX_BODY) throw new SkillError('That skill is too long.')
      const previous = readRaw(name)
      const skill: SkillFile = {
        name,
        description: oneLine(redact(String(input.description ?? '')), 300) || name,
        source: input.source,
        body,
        updatedAt: Date.now(),
        example:
          input.example === undefined
            ? previous === null
              ? ''
              : parse(name, previous).example
            : oneLine(redact(String(input.example)), MAX_EXAMPLE)
      }
      const text = serialize(skill)
      // Saving keeps the previous text as a revision; pins stay where they are.
      lib.recordSave(name, previous, text)
      files.write(`${name}.md`, text)
      onChange()
      return plain(skill)
    },

    remove(name) {
      if (!NAME.test(name)) return
      files.remove(`${name}.md`)
      lib.forget(name)
      onChange()
    },

    library() {
      const mine: SkillLibraryEntry[] = ownList().map((s) => ({
        name: s.name,
        description: s.description,
        source: s.source,
        example: s.example,
        updatedAt: s.updatedAt,
        latest: lib.latest(s.name),
        addon: false,
        revisions: lib.revisions(s.name).map((r) => ({
          revision: r.revision,
          description: r.description,
          source: r.source,
          savedAt: r.savedAt
        })),
        pins: lib.pins(s.name)
      }))
      const added: SkillLibraryEntry[] = extra()
        .filter((x) => !mine.some((o) => o.name === x.name))
        .map((x) => ({
          name: x.name,
          description: x.description,
          source: x.source,
          example: '',
          updatedAt: x.updatedAt,
          latest: 0,
          addon: true,
          revisions: [],
          pins: []
        }))
      return [...mine, ...added].sort((a, b) => a.name.localeCompare(b.name))
    },

    revision(name, revision) {
      return NAME.test(name) ? lib.revision(name, revision) : null
    },

    pin(agent, name, revision, options) {
      needOwn(name)
      lib.pin(agent, name, revision, options)
      onChange()
    },

    editCopy(agent, name, input) {
      const skill = needOwn(name)
      lib.editCopy(agent, name, input.body, input.description ?? skill.description)
      onChange()
    },

    dropCopy(agent, name) {
      needOwn(name)
      lib.dropCopy(agent, name)
      onChange()
    },

    setExample(name, example) {
      const skill = needOwn(name)
      const next = { ...skill, example: oneLine(redact(String(example ?? '')), MAX_EXAMPLE) }
      files.write(`${name}.md`, serialize(next))
      // The newest revision carries the same sentence, so the two files still match.
      const top = lib.latest(name)
      const kept = lib.revision(name, top)
      if (kept && kept.body === skill.body && kept.description === skill.description)
        files.write(`.library/revisions/${name}/${top}.md`, serialize(next))
      onChange()
    },

    forAgent(agent, name) {
      if (!NAME.test(name)) return null
      const skill = own(name)
      if (!skill) {
        const added = extra().find((x) => x.name === name)
        return added
          ? { name, description: added.description, body: added.body, revision: 0, edited: false }
          : null
      }
      return lib.forAgent(agent, name, skill)
    }
  }
  return store
}

/**
 * The Skills screen's routes (decisions §81), for the local API to hand on.
 * Hook for the integration pass: `api.ts` calls this for `skills/:id/...`
 * routes. Returns null when the route isn't one of these.
 */
export function skillLibraryRoute(
  skills: SkillStore,
  method: string,
  path: string[],
  body: unknown
): unknown | null {
  const field = (key: string): unknown =>
    body && typeof body === 'object' ? (body as Record<string, unknown>)[key] : undefined
  const text = (key: string): string => {
    const value = field(key)
    return typeof value === 'string' ? value : ''
  }
  const [first, name, what] = path
  if (first !== 'skill-library') return null
  if (method === 'GET' && path.length === 1) return { skills: skills.library() }
  if (!name) return null
  if (method === 'GET' && what === 'revisions' && path[3]) {
    const revision = skills.revision(name, Number(path[3]))
    if (!revision) throw new SkillError('There is no such revision.')
    return { revision }
  }
  if (method === 'GET' && what === 'agents' && path[3]) {
    const text = skills.forAgent(path[3], name)
    if (!text) throw new SkillError(`There is no skill called "${name}".`)
    return { skill: text }
  }
  if (method !== 'POST') return null
  switch (what) {
    case 'pin': {
      const revision = field('revision')
      skills.pin(text('agent'), name, typeof revision === 'number' ? revision : null, {
        dropEdits: field('dropEdits') === true
      })
      return { ok: true }
    }
    case 'copy':
      skills.editCopy(text('agent'), name, { body: text('body'), description: text('description') })
      return { ok: true }
    case 'drop-copy':
      skills.dropCopy(text('agent'), name)
      return { ok: true }
    case 'example':
      skills.setExample(name, text('example'))
      return { ok: true }
    default:
      return null
  }
}

/** What a tool may do with skills. */
export interface SkillAccess {
  list(): Skill[]
  read(name: string): Skill
  save(input: { name: string; description: string; body: string }): Skill
}
