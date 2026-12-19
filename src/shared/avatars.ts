/**
 * Avatars you build for your chats (layout v3, decisions §86; faces §9). An
 * avatar is the bloub body (MIT) in one of its reference shapes, one of our
 * colours, one of its expressions and one of the finishes the painter has.
 * Kept on this laptop only, never synced. No React and no Node here: the
 * engine and the window share it.
 *
 * The engine (bloub) has no accessories and its painter colours the body with
 * one colour, so there are no hats or glasses and no two-colour gradients.
 */

/** The eight reference shapes (bloub `skins.ts` ids). */
export const AVATAR_SHAPES = [
  { id: 'cercle', label: 'Circle' },
  { id: 'galet', label: 'Pebble' },
  { id: 'squircle', label: 'Squircle' },
  { id: 'capsule', label: 'Capsule' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'hexagone', label: 'Hexagon' },
  { id: 'nuage', label: 'Cloud' },
  { id: 'goutte', label: 'Drop' }
] as const
export type AvatarShape = (typeof AVATAR_SHAPES)[number]['id']

/** The engine's resting expressions (bloub `expressions.ts` ids). */
export const AVATAR_FACES = [
  { id: 'neutre', label: 'Calm' },
  { id: 'attentif', label: 'Attentive' },
  { id: 'heureux', label: 'Happy' },
  { id: 'hilare', label: 'Laughing' },
  { id: 'excite', label: 'Excited' },
  { id: 'curieux', label: 'Curious' },
  { id: 'fier', label: 'Proud' },
  { id: 'surpris', label: 'Surprised' },
  { id: 'colere', label: 'Fierce' },
  { id: 'mefiant', label: 'Wary' },
  { id: 'confus', label: 'Puzzled' },
  { id: 'timide', label: 'Shy' },
  { id: 'triste', label: 'Sad' },
  { id: 'effraye', label: 'Scared' },
  { id: 'blase', label: 'Bored' },
  { id: 'somnolent', label: 'Sleepy' }
] as const
export type AvatarFace = (typeof AVATAR_FACES)[number]['id']

/** The painter's finishes (avatar/paint.ts). */
export const AVATAR_FINISHES = [
  { id: 'flat', label: 'Flat' },
  { id: 'shade', label: 'Shade' },
  { id: 'depth', label: 'Highlight' },
  { id: 'shadow', label: 'Shadow' },
  { id: 'glow', label: 'Glow' }
] as const
export type AvatarFinish = (typeof AVATAR_FINISHES)[number]['id']

/**
 * The body colours. The eyes are holes in the body, so each colour keeps at
 * least 3:1 against the light sheets (#fff, #f7f7f7, #efeff2) and dark ones
 * (#1c1c1f, #26262a); test/avatars.test.ts checks it. No tomato: that is Titan's.
 */
export const AVATAR_COLORS = [
  { id: 'red', label: 'Red', hex: '#e5484d' },
  { id: 'orange', label: 'Orange', hex: '#d9690a' },
  { id: 'gold', label: 'Gold', hex: '#a87b06' },
  { id: 'green', label: 'Green', hex: '#2a9a30' },
  { id: 'teal', label: 'Teal', hex: '#0d9488' },
  { id: 'sky', label: 'Sky', hex: '#0b8fd1' },
  { id: 'blue', label: 'Blue', hex: '#2f6fed' },
  { id: 'violet', label: 'Violet', hex: '#8b5cf6' },
  { id: 'purple', label: 'Purple', hex: '#a84ad6' },
  { id: 'pink', label: 'Pink', hex: '#e0478f' },
  { id: 'brown', label: 'Brown', hex: '#9a6a3f' },
  { id: 'slate', label: 'Slate', hex: '#64748b' }
] as const
export type AvatarColor = (typeof AVATAR_COLORS)[number]['id']

export interface UserAvatar {
  id: string
  name: string
  shape: AvatarShape
  color: AvatarColor
  face: AvatarFace
  finish: AvatarFinish
  updatedAt: number
}

/** What the builder edits: an avatar before it has an id. */
export type AvatarDraft = Omit<UserAvatar, 'id' | 'updatedAt'>

export const MAX_AVATARS = 50
export const MAX_AVATAR_NAME = 40
/** Chats that can carry an avatar; the oldest mappings go first past this. */
export const MAX_CHAT_AVATARS = 2000

export const AVATAR_ID = /^av_[a-z0-9]{8,24}$/
const TASK_ID = /^[A-Za-z0-9_-]{1,80}$/

export const NEW_AVATAR: AvatarDraft = {
  name: '',
  shape: 'galet',
  color: 'blue',
  face: 'heureux',
  finish: 'shade'
}

const has = <T extends { id: string }>(list: readonly T[], value: unknown): value is T['id'] =>
  typeof value === 'string' && list.some((item) => item.id === value)

export function avatarHex(color: AvatarColor): string {
  return AVATAR_COLORS.find((c) => c.id === color)?.hex ?? AVATAR_COLORS[0].hex
}

/** A name as stored: one line, no control characters, at most 40 characters; null when empty. */
export function avatarName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  // eslint-disable-next-line no-control-regex
  const flat = value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
  const name = [...flat.replace(/\s+/g, ' ').trim()].slice(0, MAX_AVATAR_NAME).join('').trim()
  return name || null
}

/** The parts the builder sends, checked; null when any is missing or unknown. */
export function readDraft(input: unknown): AvatarDraft | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const o = input as Record<string, unknown>
  const name = avatarName(o.name)
  if (!name) return null
  if (!has(AVATAR_SHAPES, o.shape)) return null
  if (!has(AVATAR_COLORS, o.color)) return null
  if (!has(AVATAR_FACES, o.face)) return null
  if (!has(AVATAR_FINISHES, o.finish)) return null
  return { name, shape: o.shape, color: o.color, face: o.face, finish: o.finish }
}

/** One stored avatar, checked; null when anything is missing or unknown. Other fields are dropped. */
export function readAvatar(input: unknown): UserAvatar | null {
  const draft = readDraft(input)
  if (!draft) return null
  const o = input as Record<string, unknown>
  if (typeof o.id !== 'string' || !AVATAR_ID.test(o.id)) return null
  const at = o.updatedAt
  const updatedAt = typeof at === 'number' && Number.isFinite(at) && at > 0 ? Math.floor(at) : 0
  return { id: o.id, ...draft, updatedAt }
}

/** A stored list, checked: bad entries and repeated ids dropped, at most 50. */
export function readAvatars(input: unknown): UserAvatar[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  const out: UserAvatar[] = []
  for (const item of input) {
    const avatar = readAvatar(item)
    if (!avatar || seen.has(avatar.id)) continue
    seen.add(avatar.id)
    out.push(avatar)
    if (out.length >= MAX_AVATARS) break
  }
  return out
}

/** Which avatar each chat wears (task id → avatar id), checked. */
export function readChatAvatars(input: unknown): Record<string, string> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {}
  const out: Record<string, string> = {}
  let n = 0
  for (const [task, avatar] of Object.entries(input as Record<string, unknown>)) {
    if (!TASK_ID.test(task) || typeof avatar !== 'string' || !AVATAR_ID.test(avatar)) continue
    out[task] = avatar
    if (++n >= MAX_CHAT_AVATARS) break
  }
  return out
}

/** At most this many agents wear one of your avatars. */
export const MAX_AGENT_AVATARS = 200

/** An agent's name as a key: what the Agents screen allows, never a path or a control character. */
export function isAgentName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 80 &&
    value === value.trim() &&
    // eslint-disable-next-line no-control-regex
    !/[\u0000-\u001f]/.test(value) &&
    value !== '__proto__'
  )
}

/** Which agent wears which avatar (decisions §102.6): agent name → avatar id. */
export function readAgentAvatars(input: unknown): Record<string, string> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {}
  const out: Record<string, string> = {}
  let n = 0
  for (const [agent, avatar] of Object.entries(input as Record<string, unknown>)) {
    if (!isAgentName(agent) || typeof avatar !== 'string' || !AVATAR_ID.test(avatar)) continue
    out[agent] = avatar
    if (++n >= MAX_AGENT_AVATARS) break
  }
  return out
}

export function isTaskId(value: unknown): value is string {
  return typeof value === 'string' && TASK_ID.test(value)
}

export function isAvatarId(value: unknown): value is string {
  return typeof value === 'string' && AVATAR_ID.test(value)
}

/** A new id, from the platform's random source (Node 19+ and the window both have it). */
export function newAvatarId(): string {
  const bytes = new Uint8Array(10)
  globalThis.crypto.getRandomValues(bytes)
  return `av_${[...bytes].map((b) => (b % 36).toString(36)).join('')}`
}
