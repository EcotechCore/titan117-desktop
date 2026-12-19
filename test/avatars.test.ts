// Avatars you build for your chats (decisions §86): a strict reader, the
// engine's local store and routes, and nothing of them in what is synced.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createAvatarStore } from '../src/engine/lib/avatars'
import type { Engine } from '../src/engine/lib/engine'
import { openDb } from '../src/engine/lib/db'
import { createStore } from '../src/engine/store'
import { EXPRESSION_BY_ID } from '../src/renderer/src/avatar/bloub/expressions'
import { SHAPE_BY_ID } from '../src/renderer/src/avatar/bloub/skins'
import {
  AVATAR_COLORS,
  AVATAR_FACES,
  AVATAR_FINISHES,
  AVATAR_SHAPES,
  MAX_AVATARS,
  avatarName,
  newAvatarId,
  readAvatar,
  readAvatars,
  readChatAvatars,
  readDraft
} from '../src/shared/avatars'
import { call, MODEL, scripted, testEngine, until } from './helpers'

const good = {
  id: 'av_abcdefgh12',
  name: 'Ledger',
  shape: 'galet',
  color: 'teal',
  face: 'heureux',
  finish: 'shade',
  updatedAt: 1000
}

describe('reading an avatar', () => {
  it('keeps a good one and drops fields it doesn’t know', () => {
    expect(readAvatar({ ...good, accessory: 'hat', hex: '#000' })).toEqual(good)
  })

  it.each([
    ['shape', 'star'],
    ['color', '#ff0000'],
    ['face', 'wink'],
    ['finish', 'chrome'],
    ['id', 'abc'],
    ['id', '../x'],
    ['name', ''],
    ['name', '   '],
    ['name', 42]
  ])('refuses an unknown %s (%s)', (field, value) => {
    expect(readAvatar({ ...good, [field]: value })).toBeNull()
  })

  it('refuses what isn’t an object', () => {
    for (const v of [null, undefined, 'x', 3, [good]]) expect(readAvatar(v)).toBeNull()
  })

  it('cuts a name to 40 characters on one line', () => {
    expect(avatarName('a'.repeat(60))).toHaveLength(40)
    expect(avatarName('  Ledger\n\u0000 bot\u2028 ')).toBe('Ledger bot')
    expect(readAvatar({ ...good, name: 'é'.repeat(41) })!.name).toBe('é'.repeat(40))
  })

  it('a draft needs every part', () => {
    expect(readDraft({ name: 'A', shape: 'cercle', color: 'red', face: 'neutre' })).toBeNull()
    expect(
      readDraft({ name: 'A', shape: 'cercle', color: 'red', face: 'neutre', finish: 'glow' })
    ).toEqual({ name: 'A', shape: 'cercle', color: 'red', face: 'neutre', finish: 'glow' })
  })

  it('a list drops bad entries and repeats, and stops at 50', () => {
    const many = Array.from({ length: 70 }, (_, i) => ({
      ...good,
      id: `av_${String(i).padStart(8, '0')}`
    }))
    expect(readAvatars(many)).toHaveLength(MAX_AVATARS)
    expect(readAvatars([good, good, { ...good, shape: 'star' }])).toEqual([good])
    expect(readAvatars('nope')).toEqual([])
  })

  it('chat mappings keep only task ids to avatar ids', () => {
    expect(
      readChatAvatars({ t1: good.id, 'bad id': good.id, t2: 'x', t3: 4, t4: good.id })
    ).toEqual({ t1: good.id, t4: good.id })
    expect(readChatAvatars([good.id])).toEqual({})
  })

  it('new ids are well formed and differ', () => {
    const a = newAvatarId()
    expect(readAvatar({ ...good, id: a })).not.toBeNull()
    expect(newAvatarId()).not.toBe(a)
  })
})

describe('what the engine can draw', () => {
  it('every shape and face is one of bloub’s, and every finish one the painter has', () => {
    for (const s of AVATAR_SHAPES) expect(SHAPE_BY_ID.has(s.id)).toBe(true)
    expect(AVATAR_SHAPES).toHaveLength(SHAPE_BY_ID.size)
    for (const f of AVATAR_FACES) expect(EXPRESSION_BY_ID.has(f.id)).toBe(true)
    expect(AVATAR_FACES).toHaveLength(EXPRESSION_BY_ID.size)
    expect(AVATAR_FINISHES.map((f) => f.id).sort()).toEqual(
      ['depth', 'flat', 'glow', 'shade', 'shadow'].sort()
    )
  })

  it('every colour keeps the cut-out eyes readable on light and dark sheets (3:1)', () => {
    const lum = (hex: string): number => {
      const v = parseInt(hex.slice(1), 16)
      const [r, g, b] = [16, 8, 0].map((s) => {
        const c = ((v >> s) & 255) / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const ratio = (a: string, b: string): number => {
      const [x, y] = [lum(a), lum(b)]
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    // Light: the sheet, the side and the frame. Dark: the frame, the sheet and the side.
    const surfaces = ['#ffffff', '#f7f7f7', '#efeff2', '#0f0f12', '#1b1b1f', '#232328']
    expect(AVATAR_COLORS.length).toBeGreaterThanOrEqual(10)
    expect(AVATAR_COLORS.length).toBeLessThanOrEqual(12)
    for (const c of AVATAR_COLORS)
      for (const s of surfaces) expect(ratio(c.hex, s), `${c.id} on ${s}`).toBeGreaterThanOrEqual(3)
  })
})

describe('the engine’s avatar store', () => {
  const draft = { name: 'Ledger', shape: 'galet', color: 'teal', face: 'heureux', finish: 'shade' }

  function setup(): {
    avatars: ReturnType<typeof createAvatarStore>
    store: ReturnType<typeof createStore>
    db: ReturnType<typeof openDb>
  } {
    const db = openDb(':memory:')
    const store = createStore(db, () => undefined)
    const avatars = createAvatarStore(db, (id) => store.getTask(id) !== null)
    return { avatars, store, db }
  }

  it('creates, changes and lists them; refuses bad drafts and more than 50', () => {
    const { avatars } = setup()
    const a = avatars.create(draft)
    expect(a).toMatchObject(draft)
    expect(avatars.update(a.id, { ...draft, name: 'Books' }).name).toBe('Books')
    expect(avatars.list()).toHaveLength(1)
    expect(() => avatars.create({ ...draft, face: 'wink' })).toThrow(/name, a shape/)
    expect(() => avatars.update('av_missing00', draft)).toThrow(/isn’t on this laptop/)
    for (let i = 1; i < MAX_AVATARS; i++) avatars.create(draft)
    expect(() => avatars.create(draft)).toThrow(/up to 50/)
  })

  it('puts one on a chat, and deleting it takes it off every chat', () => {
    const { avatars, store } = setup()
    const a = avatars.create(draft)
    const b = avatars.create({ ...draft, name: 'Other' })
    const t1 = store.createTask({ title: 'one', agent: 'Titan', model: 'm' })
    const t2 = store.createTask({ title: 'two', agent: 'Titan', model: 'm' })
    avatars.setChat(t1.id, a.id)
    expect(avatars.setChat(t2.id, b.id)).toEqual({ [t1.id]: a.id, [t2.id]: b.id })
    avatars.remove(a.id)
    expect(avatars.chats()).toEqual({ [t2.id]: b.id })
    expect(avatars.setChat(t2.id, null)).toEqual({})
    expect(() => avatars.setChat('no-such-task', b.id)).toThrow(/chat isn’t/)
    expect(() => avatars.setChat(t1.id, 'av_missing00')).toThrow(/avatar isn’t/)
  })

  it('forgets chats that are gone', () => {
    const { avatars, db } = setup()
    const a = avatars.create(draft)
    db.prepare("insert into meta (key, value) values ('chatAvatars', ?)").run(
      JSON.stringify({ 'gone-task': a.id })
    )
    expect(avatars.chats()).toEqual({})
  })

  it('nothing of them is in a conversation that syncs to your other laptops', () => {
    const { avatars, store } = setup()
    const a = avatars.create({ ...draft, name: 'Secret face' })
    const task = store.createTask({ title: 'thank-you note', agent: 'Titan', model: 'm' })
    store.updateTask(task.id, { status: 'done' })
    avatars.setChat(task.id, a.id)
    const out = store.syncedTasksSince(0)
    expect(out.map((t) => t.id)).toContain(task.id)
    const sent = JSON.stringify(out)
    expect(sent).not.toContain(a.id)
    expect(sent).not.toContain('Secret face')
    expect(sent.toLowerCase()).not.toContain('avatar')
  })
})

describe('the avatar routes', () => {
  let engine: Engine
  beforeAll(async () => {
    engine = await testEngine({ fetch: scripted([{ text: 'ok' }]).fetch })
  })
  afterAll(() => engine.close())

  const draft = { name: 'Ledger', shape: 'nuage', color: 'violet', face: 'fier', finish: 'glow' }

  it('list, save, change, put on a chat and delete', async () => {
    expect((await call(engine, 'GET', '/v1/avatars')).body).toEqual({
      avatars: [],
      chats: {},
      agents: {}
    })
    const made = await call(engine, 'POST', '/v1/avatars', draft)
    expect(made.status).toBe(200)
    const id = made.body.avatar.id as string
    expect(made.body.avatar).toMatchObject(draft)

    const changed = await call(engine, 'PUT', `/v1/avatars/${id}`, { ...draft, name: 'Books' })
    expect(changed.body.avatar.name).toBe('Books')

    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'hi', model: MODEL })
    const taskId = body.task.id as string
    await until(async () => (await call(engine, 'GET', `/v1/tasks/${taskId}`)).body.task)
    const worn = await call(engine, 'PUT', `/v1/avatars/chats/${taskId}`, { avatar: id })
    expect(worn.body).toEqual({ chats: { [taskId]: id } })
    expect((await call(engine, 'GET', '/v1/avatars')).body.chats).toEqual({ [taskId]: id })

    const gone = await call(engine, 'DELETE', `/v1/avatars/${id}`)
    expect(gone.body).toEqual({ ok: true, chats: {}, agents: {} })
    expect((await call(engine, 'GET', '/v1/avatars')).body.avatars).toEqual([])
  })

  it('refuses unknown values and missing things', async () => {
    const bad = await call(engine, 'POST', '/v1/avatars', { ...draft, shape: 'star' })
    expect(bad.status).toBe(400)
    expect(bad.body.error).toBe('BAD_REQUEST')
    expect((await call(engine, 'PUT', '/v1/avatars/av_missing00', draft)).status).toBe(404)
    expect((await call(engine, 'DELETE', '/v1/avatars/not-an-id')).status).toBe(404)
    expect(
      (await call(engine, 'PUT', '/v1/avatars/chats/no-such-task', { avatar: null })).status
    ).toBe(404)
    expect(
      (await call(engine, 'PUT', '/v1/avatars/chats/whatever', { avatar: 'nope' })).status
    ).toBe(400)
    expect((await call(engine, 'PATCH', '/v1/avatars', draft)).status).not.toBe(200)
  })
})
