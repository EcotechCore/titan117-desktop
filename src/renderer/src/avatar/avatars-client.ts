// The window's copy of your avatars and which chat wears which, shared by
// every screen that shows them (the chats list, the chat header, Settings).
// The engine keeps them in this laptop's database; nothing leaves the laptop.
import { useCallback, useEffect, useSyncExternalStore } from 'react'

import {
  readAgentAvatars,
  readAvatar,
  readAvatars,
  readChatAvatars,
  type AvatarDraft,
  type UserAvatar
} from '../../../shared/avatars'
import type { EngineClient } from '../engine'

export interface AvatarsSnapshot {
  avatars: UserAvatar[]
  /** Task id → avatar id. */
  chats: Record<string, string>
  /** Agent name → avatar id (decisions §102.6). */
  agents: Record<string, string>
  loaded: boolean
}

let snapshot: AvatarsSnapshot = { avatars: [], chats: {}, agents: {}, loaded: false }
const listeners = new Set<() => void>()
let loading: Promise<void> | null = null

function publish(next: Partial<AvatarsSnapshot>): void {
  snapshot = { ...snapshot, ...next }
  for (const listen of listeners) listen()
}

function subscribe(listen: () => void): () => void {
  listeners.add(listen)
  return () => listeners.delete(listen)
}

const read = (): AvatarsSnapshot => snapshot

export function loadAvatars(api: EngineClient): Promise<void> {
  loading ??= api
    .get<{ avatars: unknown; chats: unknown; agents?: unknown }>('/v1/avatars')
    .then((r) =>
      publish({
        avatars: readAvatars(r.avatars),
        chats: readChatAvatars(r.chats),
        agents: readAgentAvatars(r.agents),
        loaded: true
      })
    )
    .finally(() => {
      loading = null
    })
  return loading
}

/** Your avatars, loaded once and kept in step across screens. */
export function useAvatars(api: EngineClient | null): AvatarsSnapshot & {
  /** A chat's face: the one chosen for the chat, else the one its agent wears, else null. */
  avatarOf(taskId: string, agent?: string): UserAvatar | null
  /** The avatar an agent wears everywhere it has no chat face (decisions §102.6), or null. */
  agentAvatar(agent: string): UserAvatar | null
  setAgent(agent: string, avatarId: string | null): Promise<void>
  save(draft: AvatarDraft, id?: string): Promise<UserAvatar>
  remove(id: string): Promise<void>
  setChat(taskId: string, avatarId: string | null): Promise<void>
} {
  const state = useSyncExternalStore(subscribe, read, read)

  useEffect(() => {
    if (api && !snapshot.loaded) void loadAvatars(api).catch(() => undefined)
  }, [api])

  const avatarOf = useCallback(
    (taskId: string, agent?: string): UserAvatar | null => {
      const id = state.chats[taskId] ?? (agent ? state.agents[agent] : undefined)
      return (id && state.avatars.find((a) => a.id === id)) || null
    },
    [state]
  )

  const agentAvatar = useCallback(
    (agent: string): UserAvatar | null => {
      const id = state.agents[agent]
      return (id && state.avatars.find((a) => a.id === id)) || null
    },
    [state]
  )

  const setAgent = useCallback(
    async (agent: string, avatarId: string | null): Promise<void> => {
      if (!api) throw new Error('The engine isn’t running.')
      const r = await api.send<{ agents: unknown }>(
        'PUT',
        `/v1/avatars/agents/${encodeURIComponent(agent)}`,
        { avatar: avatarId }
      )
      publish({ agents: readAgentAvatars(r.agents) })
    },
    [api]
  )

  const save = useCallback(
    async (draft: AvatarDraft, id?: string): Promise<UserAvatar> => {
      if (!api) throw new Error('The engine isn’t running.')
      const r = id
        ? await api.send<{ avatar: unknown }>('PUT', `/v1/avatars/${encodeURIComponent(id)}`, draft)
        : await api.send<{ avatar: unknown }>('POST', '/v1/avatars', draft)
      const avatar = readAvatar(r.avatar)
      if (!avatar) throw new Error('The engine sent back an avatar it couldn’t read.')
      const list = snapshot.avatars.filter((a) => a.id !== avatar.id)
      const at = snapshot.avatars.findIndex((a) => a.id === avatar.id)
      if (at >= 0) list.splice(at, 0, avatar)
      else list.push(avatar)
      publish({ avatars: list })
      return avatar
    },
    [api]
  )

  const remove = useCallback(
    async (id: string): Promise<void> => {
      if (!api) throw new Error('The engine isn’t running.')
      const r = await api.send<{ chats: unknown; agents?: unknown }>(
        'DELETE',
        `/v1/avatars/${encodeURIComponent(id)}`
      )
      publish({
        avatars: snapshot.avatars.filter((a) => a.id !== id),
        chats: readChatAvatars(r.chats),
        agents: readAgentAvatars(r.agents)
      })
    },
    [api]
  )

  const setChat = useCallback(
    async (taskId: string, avatarId: string | null): Promise<void> => {
      if (!api) throw new Error('The engine isn’t running.')
      const r = await api.send<{ chats: unknown }>(
        'PUT',
        `/v1/avatars/chats/${encodeURIComponent(taskId)}`,
        { avatar: avatarId }
      )
      publish({ chats: readChatAvatars(r.chats) })
    },
    [api]
  )

  return { ...state, avatarOf, agentAvatar, setAgent, save, remove, setChat }
}
