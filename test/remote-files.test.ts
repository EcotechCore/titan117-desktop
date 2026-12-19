// Getting the user's own files from a paired device (decisions §75; guardrails
// §9): every way it must refuse, the parts of a large file, and that nothing
// readable leaves the laptop.
import { generateKeyPairSync, sign } from 'node:crypto'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { verifyFilesProof, verifySecondFactorProof } from '../src/main/lease'
import { Remote } from '../src/main/lib/remote'
import { RemoteCommands } from '../src/main/lib/remote-commands'
import { isSecretFile, RemoteFiles, SECRETS_PER_DAY } from '../src/main/lib/remote-files'
import { realFolder } from '../src/engine/lib/folders'
import {
  generateDeviceKey,
  joinFileParts,
  open,
  randomId,
  seal,
  type FilesProof,
  type RemoteEvent,
  type RemoteFile
} from '../src/shared/remote-protocol'
import { tempFolder } from './helpers'
import { fakeCloud } from './remote-fakes'

// The system's temporary folder is inside AppData, where nothing may be fetched from.
const BASE = join(__dirname, '../node_modules/.remote-files-test')
mkdirSync(BASE, { recursive: true })
afterAll(() => rmSync(BASE, { recursive: true, force: true }))

type Part = Extract<RemoteEvent, { type: 'filePart' }>
const PHONE = { publicKey: 'P'.repeat(43), name: 'Phone' }
const TABLET = { publicKey: 'T'.repeat(43), name: 'Tablet' }

let home: string
let now: number
let told: string[]
let files: RemoteFiles

const put = (path: string, text: string | Buffer): string => {
  const full = join(home, path)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, text)
  return full
}

/** A stand-in for the signature check: "scope@device@expiry". */
const pass = (scope: string, device = PHONE, exp = now + 60_000): string =>
  `${scope}@${device.publicKey}@${exp}`

const make = (): RemoteFiles =>
  new RemoteFiles({
    dataDir: join(home, 'titan-data'),
    home,
    usual: () => [join(home, 'Documents'), join(home, 'Desktop')],
    own: [join(home, 'titan-data'), join(home, 'titan-app')],
    checkProof: (proof, key) => {
      const [scope, device, exp] = proof.split('@')
      return device === key && Number(exp) > now
        ? ({ scope, exp: Number(exp) } as FilesProof)
        : null
    },
    notify: (title, body) => told.push(`laptop: ${title}: ${body}`),
    alertOthers: (text, except) => told.push(`others but ${except}: ${text}`),
    onChange: () => undefined,
    platform: 'linux',
    now: () => now
  })

beforeEach(() => {
  home = realFolder(mkdtempSync(join(BASE, 'h-')))
  now = Date.now()
  told = []
  put('Documents/Factură martie.pdf', 'pdf')
  put('Documents/notes.txt', 'hello')
  put('Documents/.env', 'KEY=1')
  put('Documents/passwords.txt', 'hunter2')
  put('Other/plan.txt', 'plan')
  files = make()
  files.set({ on: true })
})

const find = async (
  query: string,
  o: { secret?: true; proof?: string; device?: typeof PHONE } = {}
): Promise<RemoteFile[] | string> => {
  const device = o.device ?? PHONE
  const a = await files.answer(
    {
      type: 'file.find',
      query,
      proof: o.proof ?? pass('read', device),
      ...(o.secret ? { secret: true as const } : {})
    },
    'c1',
    device
  )
  if ('error' in a) return a.error
  const e = a.events[0]!
  return e.type === 'files' ? e.files : []
}
const id = async (query: string, secret?: true): Promise<string> => {
  const got = await find(query, secret ? { secret } : {})
  if (typeof got === 'string' || !got[0]) throw new Error(`nothing for ${query}: ${String(got)}`)
  return got[0].id
}
const get = async (
  fileId: string,
  o: { from?: number; proof?: string; device?: typeof PHONE } = {}
): Promise<Part[] | string> => {
  const device = o.device ?? PHONE
  const a = await files.answer(
    { type: 'file.get', fileId, from: o.from ?? 0, proof: o.proof ?? pass('read', device) },
    'c2',
    device
  )
  return 'error' in a ? a.error : (a.events as Part[])
}
const text = async (parts: Part[] | string): Promise<string | null> => {
  if (typeof parts === 'string') return `error: ${parts}`
  const whole = await joinFileParts(new Map(parts.map((p) => [p.part, p])))
  return whole && new TextDecoder().decode(whole)
}

describe('finding files', () => {
  it('is off by default, and stays on only once switched on', async () => {
    const fresh = new RemoteFiles({
      ...{ dataDir: tempFolder(), home, usual: () => [], own: [] },
      checkProof: () => ({ scope: 'read', exp: 9e15 }) as FilesProof,
      ...{ notify: () => undefined, alertOthers: () => undefined, onChange: () => undefined }
    })
    expect(fresh.offer()).toEqual({ on: false, secrets: false })
    files.set({ secrets: true })
    expect(make().offer()).toEqual({ on: true, secrets: true })
    files.set({ on: false })
    expect(await find('notes')).toMatch(/switched off/)
    // Switching off takes the secret switch with it.
    files.set({ on: true })
    expect(files.offer()).toEqual({ on: true, secrets: false })
  })

  it('finds by words without accents, and gives names and places but no path', async () => {
    const got = await find('factura MARTIE')
    expect(got).toMatchObject([{ name: 'Factură martie.pdf', folder: 'Documents', size: 3 }])
    // No path: neither the home folder nor any of its parts. (The id is random and may hold
    // "h-" by chance, so look for the folder itself, not its prefix.)
    const shown = JSON.stringify(got)
    expect(shown).not.toContain(home)
    expect(shown).not.toContain(JSON.stringify(home).slice(1, -1))
    expect(shown).not.toContain(basename(home))
    expect(await find('plan')).toEqual([])
    expect(told).toEqual(['laptop: Your files: Phone is looking through your files.'])
  })

  it('looks only in the places chosen, never in what is left out', async () => {
    files.set({ where: 'all' })
    expect(await find('plan')).toHaveLength(1)
    files.set({ leaveOut: [join(home, 'Other')] })
    expect(await find('plan')).toEqual([])
    files.set({ where: 'chosen', folders: [join(home, 'Other')], leaveOut: [] })
    expect(await find('plan')).toHaveLength(1)
    expect(await find('notes')).toEqual([])
  })

  it('never reaches the app’s own folders, other apps’ logins or browsers’ stores', async () => {
    files.set({ where: 'all', secrets: true })
    for (const path of [
      'titan-data/plan.txt',
      'titan-app/plan.txt',
      'AppData/Roaming/plan.txt',
      '.config/gh/plan.txt',
      '.claude/plan.txt',
      'Documents/.codex/plan.txt',
      'Documents/Browser/Login Data',
      'Documents/Browser/key4.db',
      'Documents/tool/auth.json',
      'NTUSER.DAT'
    ])
      put(path, 'x')
    expect(await find('plan')).toHaveLength(1)
    for (const name of ['plan.txt', 'Login Data', 'key4.db', 'auth.json', 'NTUSER.DAT']) {
      expect(await find(name, { secret: true })).toEqual([])
      if (name !== 'plan.txt') expect(await find(name)).toEqual([])
    }
  })

  it('never lists a secret file in an ordinary search, and one only by its exact name', async () => {
    files.set({ secrets: true })
    expect(await find('passwords')).toEqual([])
    expect(await find('env')).toEqual([])
    expect(await find('pass', { secret: true })).toEqual([])
    expect(await find('Passwords.txt', { secret: true })).toHaveLength(1)
    expect(await find('.env', { secret: true })).toHaveLength(1)
    // An ordinary file isn't a secret one.
    expect(await find('notes.txt', { secret: true })).toEqual([])
  })

  it('knows a secret file by its name', () => {
    for (const p of [
      'a/.env',
      'a/.env.local',
      'prod.env',
      'x.pem',
      'id_ed25519',
      'my passwords.docx',
      'api-keys.txt',
      'Parola.txt',
      'recovery codes.txt',
      '.ssh/config',
      'vault.kdbx'
    ])
      expect(isSecretFile(p), p).toBe(true)
    for (const p of [
      'keynote.pptx',
      'tokenomics.pdf',
      'environment.md',
      'monkey.png',
      'Secretary.docx'
    ])
      expect(isSecretFile(p), p).toBe(false)
  })
})

describe('getting a file', () => {
  it('sends it whole, tells the laptop and the other devices, and logs it', async () => {
    expect(await text(await get(await id('notes')))).toBe('hello')
    expect(told.slice(1)).toEqual([
      'laptop: A file was sent: notes.txt was sent to Phone.',
      'others but Phone: notes.txt was sent to Phone.'
    ])
    expect(files.view().log).toMatchObject([{ name: 'notes.txt', device: 'Phone', secret: false }])
  })

  it('refuses another device’s id, an old one, a made-up one and a proof for something else', async () => {
    const file = await id('notes')
    expect(await get(file, { device: TABLET })).toMatch(/Search again/)
    expect(await get('made-up')).toMatch(/Search again/)
    expect(await get('../../etc/passwd')).toMatch(/Search again/)
    expect(await get(file, { proof: pass('read', TABLET) })).toMatch(/second-factor/)
    expect(await get(file, { proof: pass('read', PHONE, now - 1) })).toMatch(/ran out/)
    expect(await get(file, { proof: pass('secret:x') })).toMatch(/something else/)
    expect(await find('notes', { proof: pass('secret:x') })).toMatch(/something else/)
    now += 10 * 60_000 + 1
    expect(await get(file)).toMatch(/Search again/)
  })

  it('forgets ids when the settings change or it is switched off', async () => {
    const file = await id('notes')
    files.set({ on: false })
    expect(await get(file)).toMatch(/switched off/)
    files.set({ on: true })
    expect(await get(file)).toMatch(/Search again/)
  })

  it('checks where the file is when it is read: a link put in its place leads nowhere', async () => {
    const outside = realFolder(mkdtempSync(join(BASE, 'out-')))
    writeFileSync(join(outside, 'inner.txt'), 'outside')
    put('Documents/sub/inner.txt', 'inside')
    const file = await id('inner')
    renameSync(join(home, 'Documents/sub'), join(home, 'Documents/was'))
    symlinkSync(outside, join(home, 'Documents/sub'), 'junction')
    expect(await get(file)).toMatch(/places/)
  })

  it('a folder linked out is not walked into', async () => {
    const outside = realFolder(mkdtempSync(join(BASE, 'out-')))
    writeFileSync(join(outside, 'linked.txt'), 'x')
    symlinkSync(outside, join(home, 'Documents/Elsewhere'), 'junction')
    expect(await find('linked')).toEqual([])
  })

  it('a file holding a private key isn’t sent as an ordinary one', async () => {
    const file = await id('notes')
    writeFileSync(join(home, 'Documents/notes.txt'), '-----BEGIN OPENSSH PRIVATE KEY-----\nabc')
    expect(await get(file)).toMatch(/private key/)
  })

  it('sends a large file a few parts at a time, and refuses one over 20 MB', async () => {
    const big = Buffer.alloc(2_500_000, 7)
    put('Documents/big.bin', big)
    const file = await id('big.bin')
    const first = (await get(file)) as Part[]
    expect(first.map((p) => p.part)).toEqual([0, 1, 2, 3])
    expect(first[0]!.parts).toBe(6)
    // Changed meanwhile: the rest is still the file that was started.
    put('Documents/big.bin', 'short')
    const rest = (await get(file, { from: 4 })) as Part[]
    const whole = await joinFileParts(new Map([...first, ...rest].map((p) => [p.part, p])))
    expect(Buffer.from(whole!).equals(big)).toBe(true)
    expect(await get(file, { from: 4 })).toMatch(/Open the file again/)
    expect(files.view().log).toHaveLength(1)
    put('Documents/huge.bin', Buffer.alloc(20 * 1024 * 1024 + 1))
    expect(await get(await id('huge.bin'))).toMatch(/too large/)
  })
})

describe('secret files', () => {
  it('need their own switch, and a second factor for that one file, once', async () => {
    expect(await find('.env', { secret: true })).toMatch(/switched off/)
    files.set({ secrets: true })
    const file = await id('.env', true)
    expect(await get(file)).toMatch(/something else/)
    expect(await get(file, { proof: pass('secret:other') })).toMatch(/something else/)
    const proof = pass(`secret:${file}`)
    expect(await text(await get(file, { proof }))).toBe('KEY=1')
    expect(await get(file, { proof })).toMatch(/Search again/)
    // The same file again: another search, and that proof doesn't fit.
    const again = await id('.env', true)
    expect(await get(again, { proof })).toMatch(/something else/)
    // Never named outside this laptop.
    expect(told.join('\n')).not.toContain('.env')
    expect(told.join('\n')).toContain('A secret file was sent to Phone')
    expect(files.view().log[0]).toMatchObject({ name: '.env', secret: true })
  })

  it('switched off after the search, it isn’t sent; and only so many a day', async () => {
    files.set({ secrets: true })
    const file = await id('.env', true)
    files.set({ secrets: false })
    expect(await get(file, { proof: pass(`secret:${file}`) })).toMatch(/Search again/)
    files.set({ secrets: true })
    for (let i = 0; i < SECRETS_PER_DAY; i++) {
      const f = await id('.env', true)
      expect(typeof (await get(f, { proof: pass(`secret:${f}`) }))).not.toBe('string')
    }
    const f = await id('.env', true)
    expect(await get(f, { proof: pass(`secret:${f}`) })).toMatch(/a day/)
  })
})

describe('the proof', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const KEYS = [publicKey.export({ format: 'der', type: 'spki' }).toString('base64')]
  const signed = (payload: object, prefix = 'titan117 files|'): string => {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
    const sig = sign('sha256', Buffer.from(prefix + body), {
      key: privateKey,
      dsaEncoding: 'ieee-p1363'
    })
    return `${body}.${sig.toString('base64url')}`
  }
  const t = Date.now()
  const good = { v: 1, kind: 'files', sub: 'u', key: 'K', scope: 'read', iat: t, exp: t + 600_000 }
  const at = { account: 'u', deviceKey: 'K', now: t + 1000 }

  it('is ours, for this account and device, in time, and never an approval’s', () => {
    const ok = (p: object, prefix?: string): boolean =>
      verifyFilesProof(signed(p, prefix), at, KEYS) !== null
    expect(ok(good)).toBe(true)
    expect(ok({ ...good, sub: 'x' })).toBe(false)
    expect(ok({ ...good, key: 'x' })).toBe(false)
    expect(ok({ ...good, kind: 'second-factor' })).toBe(false)
    expect(ok({ ...good, exp: t + 600_001 })).toBe(false)
    expect(ok({ ...good, exp: t + 500 })).toBe(false)
    // A proof for a secret file lives two minutes, whatever it says.
    expect(ok({ ...good, scope: 'secret:f' })).toBe(false)
    expect(ok({ ...good, scope: 'secret:f', exp: t + 120_000 })).toBe(true)
    expect(ok(good, '')).toBe(false)
    expect(ok(good, 'titan117 second-factor|')).toBe(false)
    const forApproval = { ...good, kind: 'second-factor', approval: 'a', exp: t + 60_000 }
    const e = { ...at, approvalId: 'a' }
    expect(verifySecondFactorProof(signed(forApproval), e, KEYS)).toBeNull()
  })
})

describe('on the wire', () => {
  it('only a paired device is answered, sealed, for minutes; a chat never is', async () => {
    const cloud = fakeCloud()
    const commands = {
      run: async () => ({ ok: true }),
      state: async () => ({ tasks: [], approvals: [] })
    } as unknown as RemoteCommands
    const remote = new Remote({
      dataDir: tempFolder(),
      laptopName: 'Laptop',
      keychain: { encrypt: (s) => Buffer.from(s), decrypt: (b) => b.toString() },
      apiUrl: () => 'https://cloud.test',
      webUrl: () => 'https://web.test',
      deviceToken: () => 't117d_x',
      deviceId: () => 'dev_1',
      openExternal: async () => undefined,
      commands,
      files,
      notify: () => undefined,
      onRevokedAll: () => undefined,
      checkProof: () => false,
      onChange: () => undefined,
      fetch: cloud.fetch,
      manual: true
    })
    await remote.switchOn()
    cloud.enabled = true
    await remote.tick()
    const laptop = cloud.laptopKey!
    const phone = await generateDeviceKey(false)
    const proof = `${'a'.repeat(40)}.${'b'.repeat(86)}`
    const real = files.answer.bind(files)
    let asked = 0
    // The proof itself is tested above; here it is always this device's.
    files.answer = (c, commandId, device) => {
      asked++
      return real({ ...c, proof: pass('read', device) }, commandId, device)
    }
    const send = async (from: typeof phone, command: object, cid = randomId()): Promise<void> => {
      const header = {
        v: 1 as const,
        from: from.publicKey,
        to: laptop,
        kind: 'command' as const,
        id: randomId()
      }
      const sealed = await seal(
        header,
        { v: 1, id: cid, sentAt: Date.now(), expiresAt: Date.now() + 60_000, command },
        from.privateKey
      )
      cloud.toLaptop.push({
        id: randomId(),
        from: from.publicKey,
        to: laptop,
        kind: 'command',
        msgId: header.id,
        sealed
      })
      await remote.tick()
      await remote.tick()
    }
    const events = async (): Promise<RemoteEvent[]> => {
      const out: RemoteEvent[] = []
      for (const m of cloud.fromLaptop.splice(0).filter((x) => x.to === phone.publicKey)) {
        const p = await open(
          { v: 1, from: m.from, to: m.to, kind: m.kind, id: m.msgId },
          m.sealed,
          phone.privateKey
        )
        out.push((p as { event: RemoteEvent }).event)
      }
      return out
    }
    // Not paired: nothing.
    await send(phone, { type: 'file.find', query: 'notes', proof })
    expect(asked).toBe(0)

    cloud.pairings = [{ id: 'p', publicKey: phone.publicKey, name: 'Phone' }]
    cloud.keys = [{ publicKey: phone.publicKey, name: 'Phone', kind: 'phone' }]
    await remote.tick()
    remote.answerPairing('p', true)
    cloud.pairings = []
    await remote.tick()
    expect(await events()).toContainEqual(
      expect.objectContaining({ type: 'state', files: { on: true, secrets: false } })
    )

    const cid = randomId()
    await send(phone, { type: 'file.find', query: 'notes', proof }, cid)
    const found = (await events()).find((e) => e.type === 'files')!
    expect(found).toMatchObject({ commandId: cid })
    // The same command again: not run.
    await send(phone, { type: 'file.find', query: 'notes', proof }, cid)
    expect(asked).toBe(1)

    const fileId = found.type === 'files' ? found.files[0]!.id : ''
    await send(phone, { type: 'file.get', fileId, from: 0, proof })
    const wire = cloud.fromLaptop.filter((m) => m.sealed)
    expect(JSON.stringify(wire)).not.toContain('notes.txt')
    expect(JSON.stringify(wire)).not.toContain(Buffer.from('hello').toString('base64'))
    expect(wire.some((m) => (m as { ttlMs?: number }).ttlMs === 5 * 60_000)).toBe(true)
    const part = (await events()).find((e) => e.type === 'filePart') as Part
    expect(await text([part])).toBe('hello')

    // A newer phone's command this laptop doesn't know gets an answer.
    await send(phone, { type: 'later.thing' })
    expect(await events()).toContainEqual(
      expect.objectContaining({ ok: false, error: expect.stringMatching(/Update Titan117/) })
    )
    // Revoked: the next request isn't answered.
    remote.removeDevice(phone.publicKey)
    cloud.keys = []
    await remote.tick()
    await send(phone, { type: 'file.get', fileId, from: 0, proof })
    expect(asked).toBe(2)
    expect(
      await files.answer({ type: 'file.get', fileId, from: 0, proof }, 'x', {
        ...PHONE,
        publicKey: phone.publicKey
      })
    ).toHaveProperty('error')
  })

  it('a chat, or anything else that runs commands, is refused', async () => {
    const commands = new RemoteCommands({
      engine: async () => {
        throw new Error('not asked')
      },
      inboxFolder: () => null,
      notify: () => undefined,
      alertOthers: () => undefined
    })
    for (const c of [
      { type: 'file.find' as const, query: 'notes', proof: 'x' },
      { type: 'file.get' as const, fileId: 'f', from: 0, proof: 'x' }
    ])
      expect(await commands.run(c, 'Telegram', { secondFactor: true })).toMatchObject({
        ok: false,
        error: 'Files can’t be fetched from here.'
      })
  })

  it('nothing in the engine can reach it', () => {
    // Agents and models run in the engine; it must not import this.
    const engine = join(__dirname, '../src/engine')
    const read = (dir: string): string =>
      readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => join(e.parentPath, e.name))
        .map((f) => (f.endsWith('.ts') ? readFileSync(f, 'utf8') : ''))
        .join('\n')
    expect(read(engine)).not.toContain('remote-files')
  })
})
