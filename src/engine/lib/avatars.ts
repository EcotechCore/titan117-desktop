/**
 * The avatars you build for your chats and which chat wears which (layout v3,
 * decisions §86). User settings from the window, like the icon column's pins:
 * kept in this laptop's database (meta keys `avatars` and `chatAvatars`),
 * never in a sync package, a team share or our cloud.
 */
import {
  MAX_AGENT_AVATARS,
  MAX_AVATARS,
  MAX_CHAT_AVATARS,
  isAgentName,
  isAvatarId,
  isTaskId,
  newAvatarId,
  readAgentAvatars,
  readAvatars,
  readChatAvatars,
  readDraft,
  type UserAvatar
} from '../../shared/avatars'
import { getMeta, setMeta, type Db } from './db'

export class AvatarError extends Error {
  constructor(
    readonly status: 400 | 404,
    message: string
  ) {
    super(message)
    this.name = 'AvatarError'
  }
}

export interface AvatarStore {
  list(): UserAvatar[]
  /** Chats wearing one of your avatars; mappings to chats or avatars that are gone are left out. */
  chats(): Record<string, string>
  create(input: unknown): UserAvatar
  update(id: string, input: unknown): UserAvatar
  /** Removes it, and takes it off every chat that wore it. */
  remove(id: string): void
  /** Puts an avatar on a chat; null goes back to the agent's own face. */
  setChat(taskId: string, avatarId: string | null): Record<string, string>
  /** Agents wearing one of your avatars (decisions §102.6); mappings to avatars that are gone are left out. */
  agents(): Record<string, string>
  /** Puts an avatar on an agent, in every chat that has no face of its own; null goes back to its own. */
  setAgent(agent: string, avatarId: string | null): Record<string, string>
}

const BAD = 'That avatar needs a name, a shape, a colour, a face and a finish from the lists.'

export function createAvatarStore(db: Db, taskExists: (id: string) => boolean): AvatarStore {
  const stored = (): UserAvatar[] => readAvatars(getMeta<unknown>(db, 'avatars', []))
  const storedChats = (): Record<string, string> =>
    readChatAvatars(getMeta<unknown>(db, 'chatAvatars', {}))
  const storedAgents = (): Record<string, string> =>
    readAgentAvatars(getMeta<unknown>(db, 'agentAvatars', {}))
  const saveChats = (next: Record<string, string>): void => {
    const keys = Object.keys(next)
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_CHAT_AVATARS))) delete next[key]
    setMeta(db, 'chatAvatars', next)
  }

  const store: AvatarStore = {
    list: stored,

    chats() {
      const ids = new Set(stored().map((a) => a.id))
      const all = storedChats()
      const live: Record<string, string> = {}
      for (const [task, avatar] of Object.entries(all))
        if (ids.has(avatar) && taskExists(task)) live[task] = avatar
      // Mappings to deleted chats or avatars are dropped from the database too.
      if (Object.keys(live).length !== Object.keys(all).length) saveChats({ ...live })
      return live
    },

    create(input) {
      const draft = readDraft(input)
      if (!draft) throw new AvatarError(400, BAD)
      const list = stored()
      if (list.length >= MAX_AVATARS)
        throw new AvatarError(400, `You can keep up to ${MAX_AVATARS} avatars. Delete one first.`)
      const avatar: UserAvatar = { id: newAvatarId(), ...draft, updatedAt: Date.now() }
      setMeta(db, 'avatars', [...list, avatar])
      return avatar
    },

    update(id, input) {
      const list = stored()
      const at = list.findIndex((a) => a.id === id)
      if (at < 0) throw new AvatarError(404, 'That avatar isn’t on this laptop.')
      const draft = readDraft(input)
      if (!draft) throw new AvatarError(400, BAD)
      const avatar: UserAvatar = { id, ...draft, updatedAt: Date.now() }
      list[at] = avatar
      setMeta(db, 'avatars', list)
      return avatar
    },

    remove(id) {
      const list = stored()
      if (!list.some((a) => a.id === id))
        throw new AvatarError(404, 'That avatar isn’t on this laptop.')
      setMeta(
        db,
        'avatars',
        list.filter((a) => a.id !== id)
      )
      const chats = storedChats()
      for (const [task, avatar] of Object.entries(chats)) if (avatar === id) delete chats[task]
      saveChats(chats)
      const worn = storedAgents()
      for (const [agent, avatar] of Object.entries(worn)) if (avatar === id) delete worn[agent]
      setMeta(db, 'agentAvatars', worn)
    },

    agents() {
      const ids = new Set(stored().map((a) => a.id))
      const live: Record<string, string> = {}
      for (const [agent, avatar] of Object.entries(storedAgents()))
        if (ids.has(avatar)) live[agent] = avatar
      return live
    },

    setAgent(agent, avatarId) {
      if (!isAgentName(agent)) throw new AvatarError(400, 'Which agent?')
      const worn = storedAgents()
      delete worn[agent]
      if (avatarId !== null) {
        if (!stored().some((a) => a.id === avatarId))
          throw new AvatarError(404, 'That avatar isn’t on this laptop.')
        if (Object.keys(worn).length >= MAX_AGENT_AVATARS)
          throw new AvatarError(400, 'Too many agents wear an avatar. Take one off first.')
        worn[agent] = avatarId
      }
      setMeta(db, 'agentAvatars', worn)
      return store.agents()
    },

    setChat(taskId, avatarId) {
      if (!isTaskId(taskId) || !taskExists(taskId))
        throw new AvatarError(404, 'That chat isn’t on this laptop.')
      const chats = storedChats()
      delete chats[taskId]
      if (avatarId !== null) {
        if (!stored().some((a) => a.id === avatarId))
          throw new AvatarError(404, 'That avatar isn’t on this laptop.')
        chats[taskId] = avatarId
      }
      saveChats(chats)
      return store.chats()
    }
  }
  return store
}

/**
 * The window's routes, after `/v1/`:
 * - `GET avatars` → `{ avatars, chats }`
 * - `POST avatars` (a draft) → `{ avatar }`
 * - `PUT avatars/<id>` (a draft) → `{ avatar }`
 * - `DELETE avatars/<id>` → `{ ok, chats }`
 * - `PUT avatars/chats/<taskId>` `{ avatar: id | null }` → `{ chats }`
 * - `PUT avatars/agents/<agent name>` `{ avatar: id | null }` → `{ agents }`
 * Null when the route isn't one of these.
 */
export function avatarRoute(
  avatars: AvatarStore,
  method: string,
  path: string[],
  body: unknown
): unknown | null {
  const [area, first, second, extra] = path
  if (area !== 'avatars' || extra !== undefined) return null
  if (!first) {
    if (method === 'GET')
      return { avatars: avatars.list(), chats: avatars.chats(), agents: avatars.agents() }
    if (method === 'POST') return { avatar: avatars.create(body) }
    return null
  }
  if (first === 'chats') {
    if (method !== 'PUT' || !second) return null
    const value =
      body && typeof body === 'object' ? (body as Record<string, unknown>).avatar : undefined
    if (value !== null && !isAvatarId(value))
      throw new AvatarError(400, 'Choose one of your avatars, or none.')
    return { chats: avatars.setChat(second, value) }
  }
  if (first === 'agents') {
    if (method !== 'PUT' || !second) return null
    const value =
      body && typeof body === 'object' ? (body as Record<string, unknown>).avatar : undefined
    if (value !== null && !isAvatarId(value))
      throw new AvatarError(400, 'Choose one of your avatars, or none.')
    return { agents: avatars.setAgent(second, value) }
  }
  if (second !== undefined) return null
  if (!isAvatarId(first)) throw new AvatarError(404, 'That avatar isn’t on this laptop.')
  if (method === 'PUT') return { avatar: avatars.update(first, body) }
  if (method === 'DELETE') {
    avatars.remove(first)
    return { ok: true, chats: avatars.chats(), agents: avatars.agents() }
  }
  return null
}
