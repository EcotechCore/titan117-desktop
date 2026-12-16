// An agent from a sentence (decisions §83). Titan drafts; the screen edits.
// Skill names only: this module never carries a skill's text, and Save asks
// for the agent_create card with an empty skills list so no skill file is
// written. The names go on the agent afterwards, through the Agents form's
// own save. Hooks: agent-draft.hooks.md.
import { TOOL_GROUPS, type Approval, type TaskDetail, type ToolGroup } from '../../shared/protocol'

export const TITAN_DRAFT = 'Titan'

const NAME = /^[A-Za-z][A-Za-z0-9 _-]{0,39}$/
const ID = /^[a-z][a-z0-9-]{0,39}$/
const SKILL = /^[a-z0-9][a-z0-9-]{1,60}$/
const COLOR = /^#[0-9a-f]{6}$/
const GROUPS: string[] = TOOL_GROUPS.map((g) => g.id)

export class DraftError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DraftError'
  }
}

/** What the screen edits. `skills` is names, never steps or a file. */
export interface AgentDraft {
  name: string
  role: string
  team: string
  color: string
  tools: ToolGroup[]
  skills: string[]
  instructions: string
}

export interface DraftContext {
  teams: string[]
  skillNames: string[]
}

/** The task Titan drafts from. The first line is the task's title. No tools. */
export function draftTaskText(sentence: string, ctx: DraftContext): string {
  const said = sentence.replace(/\s+/g, ' ').trim().slice(0, 2000)
  const title = `Draft an agent: ${said.slice(0, 60)}`
  const teams = ctx.teams.filter(Boolean).slice(0, 20)
  const skills = ctx.skillNames.slice(0, 40)
  return [
    title,
    '',
    'You are Titan. Draft one new agent from the sentence at the end. Do not use any tool. Do not write a file or a skill. Reply with one JSON object and no other text.',
    'Fields: name, role (one line), team, color (a #hex colour), tools (group ids), skills (an array of name strings only, never steps and never a new skill file), instructions (Markdown, second person).',
    `Tool groups: ${GROUPS.join(', ')}.`,
    teams.length
      ? `Teams that already exist: ${teams.join(', ')}. Use one when it fits.`
      : 'Choose a short team name.',
    skills.length
      ? `Skills that already exist, by name: ${skills.join(', ')}. Prefer these. A new skill is a name only.`
      : 'If it needs a skill, give a short name only. Do not write the skill.',
    '',
    said
  ].join('\n')
}

/**
 * What Titan must pass to agent_create. Skills are empty on purpose: the tool
 * writes a skill file whenever a skill has steps (team.ts). Names are attached
 * to the agent after the card, and no skill file is touched.
 */
export function createInput(draft: AgentDraft): Record<string, unknown> {
  return {
    name: draft.name,
    role: draft.role,
    team: draft.team,
    color: draft.color,
    tools: draft.tools,
    instructions: draft.instructions,
    skills: [],
    manager: false,
    memory: 'shared'
  }
}

/** The task that raises the agent_create card. The arguments are exact. */
export function saveTaskText(draft: AgentDraft): string {
  return [
    `Save the agent ${draft.name}`,
    '',
    'The user has edited this agent and pressed Save. Call agent_create exactly once. The arguments must be this JSON, unchanged. Do not call any other tool. Do not write or change a skill file. skills must be [].',
    '',
    JSON.stringify(createInput(draft), null, 2)
  ].join('\n')
}

/** The Agents form's save: skill names on the agent, no skill body. */
export function agentBody(draft: AgentDraft): Record<string, unknown> {
  return {
    name: draft.name,
    role: draft.role,
    team: draft.team,
    color: draft.color,
    tools: draft.tools,
    memory: 'shared',
    manager: false,
    alwaysAsk: [],
    skills: draft.skills,
    instructions: draft.instructions
  }
}

/** The draft as it will be saved: trimmed, and tools left exactly as ticked. */
export function cleanDraft(draft: AgentDraft): AgentDraft {
  return {
    name: oneLine(draft.name, 40),
    role: oneLine(draft.role, 200),
    team: teamOf(draft.team),
    color: colorOf(draft.color),
    tools: toolsOf(draft.tools),
    skills: skillNames(draft.skills),
    instructions: draft.instructions.replace(/\r\n/g, '\n').trim().slice(0, 20_000)
  }
}

export function skillsFieldOf(skills: string[]): string {
  return skills.join(', ')
}

/** Names typed in the skills box. Anything that is not a skill name is left out. */
export function parseSkillsField(text: string): string[] {
  return skillNames(text)
}

export function draftProblem(draft: AgentDraft): string | null {
  if (!NAME.test(draft.name))
    return 'Give the agent a name of up to 40 letters, numbers, spaces or dashes, starting with a letter.'
  const id = draft.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  if (!ID.test(id)) return 'Give the agent a name with letters in it.'
  if (!draft.role.trim()) return 'Say in one line what the agent does.'
  if (draft.instructions.length > 20_000)
    return 'Those instructions are too long (20,000 characters at most).'
  if (draft.skills.some((s) => !SKILL.test(s)))
    return 'Skills are listed by their names, like monthly-invoice-summary.'
  return null
}

function oneLine(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function teamOf(value: unknown): string {
  return oneLine(value, 40).replace(/[^\p{L}\p{N} _-]/gu, '')
}

function colorOf(value: unknown): string {
  const raw = String(value ?? '')
    .trim()
    .toLowerCase()
  if (COLOR.test(raw)) return raw
  if (/^#[0-9a-f]{3}$/.test(raw)) return `#${[...raw.slice(1)].map((c) => c + c).join('')}`
  return '#2f6fed'
}

/** Skill names from a string, a list of strings, or agent_create's skill objects. Steps are dropped. */
export function skillNames(value: unknown): string[] {
  const list = Array.isArray(value)
    ? value
    : String(value ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
  const names: string[] = []
  for (const item of list) {
    const raw =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object' && 'name' in item
          ? String((item as { name?: unknown }).name ?? '')
          : ''
    const name = raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
    if (SKILL.test(name) && !names.includes(name)) names.push(name)
    if (names.length >= 30) break
  }
  return names
}

function toolsOf(value: unknown): ToolGroup[] {
  const list = Array.isArray(value) ? value.map(String) : String(value ?? '').split(',')
  const ids = list.map((s) => s.trim()).filter((s) => GROUPS.includes(s))
  return [...new Set(ids)] as ToolGroup[]
}

/** A draft from Titan's JSON, or from an agent_create call (names kept, steps dropped). */
export function parseDraft(value: unknown): AgentDraft {
  if (!value || typeof value !== 'object') throw new DraftError('Titan did not send a draft.')
  const row = value as Record<string, unknown>
  const tools = toolsOf(row.tools)
  return {
    name: oneLine(row.name, 40),
    role: oneLine(row.role, 200),
    team: teamOf(row.team),
    color: colorOf(row.color),
    tools: tools.length ? tools : ['files', 'memory'],
    skills: skillNames(row.skills),
    instructions: String(row.instructions ?? '')
      .trim()
      .slice(0, 20_000)
  }
}

/** The first JSON object in Titan's reply, fenced or bare. */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)
  const source = fenced ? fenced[1] : text
  const start = source.indexOf('{')
  if (start < 0) throw new DraftError('Titan did not send a draft.')
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < source.length; i++) {
    const c = source[i]
    if (inString) {
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') inString = true
    else if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) {
        try {
          return JSON.parse(source.slice(start, i + 1)) as unknown
        } catch {
          throw new DraftError('Titan did not send a draft.')
        }
      }
    }
  }
  throw new DraftError('Titan did not send a draft.')
}

function assistantText(detail: TaskDetail): string {
  return detail.messages
    .map((m) => m.message)
    .filter((m) => m.role === 'assistant' && m.text.trim())
    .map((m) => (m.role === 'assistant' ? m.text : ''))
    .join('\n')
}

export type DraftTurn =
  | { phase: 'wait' }
  | { phase: 'take'; draft: AgentDraft; approvalId: string | null }
  | { phase: 'refuse'; approvalId: string }
  | { phase: 'fail'; message: string }

/**
 * While Titan is drafting: a tool call is refused (an agent_create call is
 * kept as the draft, then refused, so nothing is written). A finished reply
 * is parsed as the draft.
 */
export function readDraftTurn(detail: TaskDetail): DraftTurn {
  const pending = detail.approvals.filter((a) => a.status === 'pending')
  const create = pending.find((a) => a.tool === 'agent_create')
  if (create) {
    try {
      return { phase: 'take', draft: parseDraft(create.input), approvalId: create.id }
    } catch {
      return { phase: 'refuse', approvalId: create.id }
    }
  }
  if (pending[0]) return { phase: 'refuse', approvalId: pending[0].id }
  if (detail.task.status === 'running' || detail.task.status === 'waiting') return { phase: 'wait' }
  try {
    return {
      phase: 'take',
      draft: parseDraft(extractJson(assistantText(detail))),
      approvalId: null
    }
  } catch (error) {
    return {
      phase: 'fail',
      message:
        error instanceof DraftError
          ? `${error.message} Nothing was written.`
          : 'Titan did not send a draft. Nothing was written.'
    }
  }
}

function norm(text: string): string {
  return text.replace(/\r\n/g, '\n').trim()
}

/** True when this agent_create call is the edited draft and will not write a skill. */
export function sameSave(input: Record<string, unknown>, draft: AgentDraft): boolean {
  const tools = toolsOf(input.tools)
  const wanted = [...draft.tools]
  return (
    oneLine(input.name, 40) === oneLine(draft.name, 40) &&
    oneLine(input.role, 200) === oneLine(draft.role, 200) &&
    teamOf(input.team) === teamOf(draft.team) &&
    colorOf(input.color) === colorOf(draft.color) &&
    tools.length === wanted.length &&
    tools.every((t) => wanted.includes(t)) &&
    norm(String(input.instructions ?? '')) === norm(draft.instructions) &&
    skillNames(input.skills).length === 0 &&
    input.manager !== true &&
    input.memory !== 'own'
  )
}

export type SaveTurn =
  | { phase: 'wait' }
  | { phase: 'card'; approval: Approval }
  | { phase: 'refuse'; approvalId: string }
  | { phase: 'fail'; message: string }

/** Save: the existing agent_create card, or a refusal when the call would change a skill. */
export function readSaveTurn(detail: TaskDetail, draft: AgentDraft): SaveTurn {
  const pending = detail.approvals.filter((a) => a.status === 'pending')
  const other = pending.find((a) => a.tool !== 'agent_create' || !sameSave(a.input, draft))
  if (other) return { phase: 'refuse', approvalId: other.id }
  const card = pending.find((a) => a.tool === 'agent_create')
  if (card) return { phase: 'card', approval: card }
  if (detail.task.status === 'running' || detail.task.status === 'waiting') return { phase: 'wait' }
  return { phase: 'fail', message: 'Titan did not ask to save, so nothing was written.' }
}
