// Pictures for a paired device (decisions §78): the screen only when switched
// on, with a proof and unlocked; apps by id at their size; every picture kept
// only on the laptop and logged; one request at a time; chats refused.
import { generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { verifyScreenProof } from '../src/main/lease'
import { RemoteCommands } from '../src/main/lib/remote-commands'
import { appId, PICTURE_MAX_PARTS, RemoteScreen } from '../src/main/lib/remote-screen'
import {
  FILE_PART_BYTES,
  joinFileParts,
  type RemoteEvent,
  type ScreenProof
} from '../src/shared/remote-protocol'
import { tempFolder } from './helpers'

type Part = Extract<RemoteEvent, { type: 'filePart' }>
const PHONE = { publicKey: 'P'.repeat(43), name: 'Phone' }
const TABLET = { publicKey: 'T'.repeat(43), name: 'Tablet' }
const SHOP = { folder: 'C:\\Users\\me\\Apps\\shop', title: 'Shop', kind: 'web' }
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9])

let dir: string
let locked: boolean
let told: string[]
let captured: string[]
let pictured: { folder: string; width: number; height: number }[]
let changes: boolean[]
let appBytes: Buffer
let wait: Promise<void> | null

function make(): RemoteScreen {
  return new RemoteScreen({
    dataDir: dir,
    screens: () => [
      { id: '1', name: 'Built-in', width: 2880, height: 1800, main: true },
      { id: '2', name: 'DELL U2720Q', width: 3840, height: 2160, main: false }
    ],
    capture: async (id) => {
      captured.push(id)
      return { jpeg: JPEG, width: 1920, height: 1200 }
    },
    locked: () => locked,
    apps: async () => [SHOP],
    appPicture: async (folder, width, height) => {
      pictured.push({ folder, width, height })
      if (wait) await wait
      return appBytes
    },
    // A stand-in for the signature check: "ok@device".
    checkProof: (proof, deviceKey) =>
      proof === `ok@${deviceKey}`
        ? ({ v: 1, kind: 'screen', sub: 'u', key: deviceKey, iat: 0, exp: 1 } as ScreenProof)
        : null,
    notify: (_title, body) => told.push(body),
    onChange: (settings) => changes.push(settings),
    now: () => new Date(2026, 11, 14, 9, 5, 7).getTime()
  })
}

beforeEach(() => {
  dir = tempFolder('titan117-screen-')
  locked = false
  told = []
  captured = []
  pictured = []
  changes = []
  appBytes = JPEG
  wait = null
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const capture = (proof = `ok@${PHONE.publicKey}`, screen?: string) =>
  ({ type: 'screen.capture', proof, ...(screen ? { screen } : {}) }) as const

describe('seeing the screen', () => {
  it('is off by default, and the list then names apps but no screens', async () => {
    const s = make()
    expect(s.offer()).toEqual({ on: false })
    expect(await s.answer(capture(), 'c1', PHONE)).toEqual({
      error: 'Seeing the screen is switched off on the laptop.'
    })
    const list = await s.answer({ type: 'screen.list' }, 'c2', PHONE)
    expect(list).toEqual({
      events: [
        {
          type: 'screens',
          commandId: 'c2',
          on: false,
          screens: [],
          apps: [{ id: appId(SHOP.folder), title: 'Shop', kind: 'web' }]
        }
      ]
    })
    // An app's id, never its folder.
    expect(JSON.stringify(list)).not.toContain('Users')
    expect(captured).toEqual([])
  })

  it('needs a proof for this device, and an unlocked laptop', async () => {
    const s = make()
    s.set(true)
    expect(changes).toEqual([true])
    expect(await s.answer(capture('nope'), 'c1', PHONE)).toEqual({
      error: 'That second-factor check ran out. Try again.'
    })
    // The phone's proof doesn't serve the tablet.
    expect(await s.answer(capture(), 'c2', TABLET)).toEqual({
      error: 'That second-factor check ran out. Try again.'
    })
    locked = true
    expect(await s.answer(capture(), 'c3', PHONE)).toEqual({
      error: 'The laptop is locked, so there’s nothing to see.'
    })
    expect(captured).toEqual([])
    expect(told).toEqual([])
  })

  it('takes the main screen or the one named, tells the laptop, keeps it here only, and logs it', async () => {
    const s = make()
    s.set(true)
    const answer = await s.answer(capture(), 'c1', PHONE)
    if (!('events' in answer)) throw new Error(answer.error)
    expect(captured).toEqual(['1'])
    expect(told).toEqual(['Your screen was seen from Phone.'])
    const [picture, ...parts] = answer.events
    expect(picture).toMatchObject({
      type: 'picture',
      commandId: 'c1',
      kind: 'screen',
      label: 'Built-in',
      width: 1920,
      height: 1200
    })
    const id = (picture as { pictureId: string }).pictureId
    const map = new Map((parts as Part[]).map((p) => [p.part, p]))
    expect((parts as Part[]).every((p) => p.fileId === id && !p.secret)).toBe(true)
    expect(Buffer.from((await joinFileParts(map))!)).toEqual(JPEG)
    // Kept in the laptop's screenshots folder, by date.
    const kept = join(dir, 'screenshots', '2026-12-14', '09-05-07-screen.jpg')
    expect(readFileSync(kept)).toEqual(JPEG)
    expect(s.view().log).toEqual([
      {
        at: expect.any(Number),
        device: 'Phone',
        kind: 'screen',
        label: 'Built-in',
        file: '2026-12-14/09-05-07-screen.jpg'
      }
    ])
    // The second screen by its id; a second picture in the same second gets its own name.
    await s.answer(capture(undefined, '2'), 'c2', PHONE)
    expect(captured).toEqual(['1', '2'])
    expect(existsSync(join(dir, 'screenshots', '2026-12-14', '09-05-07-screen-2.jpg'))).toBe(true)
    expect(await s.answer(capture(undefined, '9'), 'c3', PHONE)).toEqual({
      error: 'That screen isn’t connected any more.'
    })
    // The switch and the log survive a restart.
    expect(make().view()).toMatchObject({
      on: true,
      log: [{ label: 'DELL U2720Q' }, { label: 'Built-in' }]
    })
  })
})

describe('pictures of an app', () => {
  it('need no proof, only show that app at its size, and are kept and logged', async () => {
    const s = make()
    const answer = await s.answer(
      { type: 'app.picture', app: appId(SHOP.folder), width: 390, height: 844 },
      'c1',
      PHONE
    )
    if (!('events' in answer)) throw new Error(answer.error)
    expect(pictured).toEqual([{ folder: SHOP.folder, width: 390, height: 844 }])
    expect(answer.events[0]).toMatchObject({ type: 'picture', kind: 'app', label: 'Shop, 390×844' })
    // No notification for an app; the log has it.
    expect(told).toEqual([])
    expect(s.view().log[0]).toMatchObject({
      kind: 'app',
      file: '2026-12-14/09-05-07-Shop-390x844.jpg'
    })
    expect(
      await s.answer({ type: 'app.picture', app: 'gone', width: 390, height: 844 }, 'c2', PHONE)
    ).toEqual({
      error: 'That app isn’t on the laptop any more.'
    })
  })

  it('come one at a time per device, and a picture too large to send is refused', async () => {
    const s = make()
    let release!: () => void
    wait = new Promise((r) => (release = r))
    const ask = { type: 'app.picture', app: appId(SHOP.folder), width: 1440, height: 900 } as const
    const first = s.answer(ask, 'c1', PHONE)
    expect(await s.answer(ask, 'c2', PHONE)).toEqual({
      error: 'Still taking the last picture. Try again in a moment.'
    })
    // Another device isn't held up.
    const other = s.answer(ask, 'c3', TABLET)
    release()
    expect('events' in (await first)).toBe(true)
    expect('events' in (await other)).toBe(true)
    wait = null
    appBytes = Buffer.alloc(FILE_PART_BYTES * PICTURE_MAX_PARTS + 1)
    expect(await s.answer(ask, 'c4', PHONE)).toEqual({
      error: 'That picture is too large to send. Try a smaller size.'
    })
  })
})

describe('chats', () => {
  it('can’t ask for pictures', async () => {
    const commands = new RemoteCommands({
      engine: async () => {
        throw new Error('not reached')
      },
      inboxFolder: () => null,
      notify: () => undefined,
      alertOthers: () => undefined
    })
    for (const command of [
      { type: 'screen.list' },
      { type: 'screen.capture', proof: 'x' },
      { type: 'app.picture', app: 'a', width: 390, height: 844 }
    ] as const)
      expect(await commands.run(command, 'Telegram')).toEqual({
        ok: false,
        error: 'Pictures can be seen only on the web or phone Remote page.'
      })
  })
})

describe('the screen proof', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const KEYS = [publicKey.export({ format: 'der', type: 'spki' }).toString('base64')]
  const signed = (payload: object, prefix = 'titan117 screen|'): string => {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
    const sig = sign('sha256', Buffer.from(prefix + body), {
      key: privateKey,
      dsaEncoding: 'ieee-p1363'
    })
    return `${body}.${sig.toString('base64url')}`
  }
  const t = Date.now()
  const good = { v: 1, kind: 'screen', sub: 'u', key: 'K', iat: t, exp: t + 600_000 }
  const at = { account: 'u', deviceKey: 'K', now: t + 1000 }
  const ok = (p: object, prefix?: string): boolean =>
    verifyScreenProof(signed(p, prefix), at, KEYS) !== null

  it('is ours, this account, this device, ten minutes at most, over its own prefix', () => {
    expect(ok(good)).toBe(true)
    expect(ok({ ...good, sub: 'x' })).toBe(false)
    expect(ok({ ...good, key: 'x' })).toBe(false)
    expect(ok({ ...good, kind: 'files' })).toBe(false)
    expect(ok({ ...good, exp: t + 600_001 })).toBe(false)
    expect(ok({ ...good, exp: t + 500 })).toBe(false)
    expect(ok(good, 'titan117 files|')).toBe(false)
    expect(ok(good, '')).toBe(false)
  })
})
