// Browser profiles (decisions §82): Titan keeps the default folder, every other
// agent is its own or a named one, a task does not switch, cookies are not
// copied, and wiping one profile leaves the other.
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'

import {
  agentId,
  agentsForProfiles,
  checkAgent,
  createAgentStore,
  parseAgent
} from '../src/engine/lib/agents'
import { createBrowserHost, findBrowserChannel } from '../src/engine/lib/browser'
import {
  agentSlug,
  listBrowserProfiles,
  lookupLogin,
  noteStoppedRecording,
  profileDirectory,
  profileForAgent,
  wipeBrowserProfile
} from '../src/engine/lib/browser-profiles'
import { checkRecording, createRecordingStore } from '../src/engine/lib/automation/recorder'
import { SiteLogins } from '../src/main/lib/site-logins'
import type { TaskNet } from '../src/engine/lib/web'
import { tempFolder } from './helpers'

const net: TaskNet = {
  check: async () => undefined,
  fetch: globalThis.fetch,
  fetchOnce: globalThis.fetch,
  sites: () => []
}

const keychain = {
  encrypt: (text: string) => Buffer.from(text, 'utf8').reverse(),
  decrypt: (data: Buffer) => Buffer.from(data).reverse().toString('utf8')
}

describe('browser profiles', () => {
  it('keeps Titan on the default folder and gives every other agent its own', () => {
    const data = tempFolder('titan117-profiles-')
    expect(agentSlug('Marketing agent')).toBe(agentId('Marketing agent'))
    expect(agentSlug('Folder agent')).toBe(agentId('Folder agent'))
    const titan = profileForAgent({ name: 'Titan' }, 'client sites')
    const marketing = profileForAgent({ name: 'Marketing agent' }, null)
    const folder = profileForAgent({ name: 'Folder agent' }, 'own')
    expect(titan.id).toBe('default')
    expect(profileDirectory(data, titan.id)).toBe(join(data, 'browser-profile'))
    expect(marketing.id).toBe('own-marketing-agent')
    expect(folder.id).toBe('own-folder-agent')
    expect(marketing.id).not.toBe(folder.id)
    // A non-Titan agent cannot join Titan's profile by writing "default".
    expect(profileForAgent({ name: 'Marketing agent' }, 'default').id).toBe('own-marketing-agent')
    const shared = profileForAgent({ name: 'Marketing agent' }, 'client sites')
    expect(shared.id).toBe(profileForAgent({ name: 'Folder agent' }, 'client sites').id)
    expect(shared.id).not.toBe(marketing.id)
    expect(profileDirectory(data, '../secrets')).toBeNull()
  })

  it('stores the choice on the agent file and wipes one folder only', () => {
    const data = tempFolder('titan117-profiles-')
    const store = createAgentStore({ dir: join(data, 'agents') })
    const clerk = store.save(
      checkAgent(
        {
          name: 'Clerk',
          role: 'Keeps the books.',
          tools: ['files'],
          instructions: 'Be brief.'
        },
        'you'
      )
    )
    expect(readFileSync(join(data, 'agents', 'clerk.md'), 'utf8')).toContain('browser: own')
    expect(store.file('Marketing agent')).toContain('browser: own')
    expect(store.file('Titan')).not.toContain('browser:')
    const text = store.file(clerk.name).replace('browser: own', 'browser: client sites')
    store.save({ ...clerk, instructions: 'Be brief.' }, { replace: true })
    // The form save keeps the line already on the file. The file editor changes it.
    expect(readFileSync(join(data, 'agents', 'clerk.md'), 'utf8')).toContain('browser: own')
    parseAgent(text)
    store.save({ ...clerk, instructions: 'Be brief.' }, { replace: true })
    expect(readFileSync(join(data, 'agents', 'clerk.md'), 'utf8')).toContain(
      'browser: client sites'
    )

    const folderDir = profileDirectory(data, 'own-folder-agent')!
    mkdirSync(folderDir, { recursive: true })
    writeFileSync(join(folderDir, 'marker.txt'), 'keep')
    const marketingDir = profileDirectory(data, 'own-marketing-agent')!
    mkdirSync(marketingDir, { recursive: true })
    writeFileSync(join(marketingDir, 'session'), 'marketing')
    expect(wipeBrowserProfile(data, 'own-marketing-agent')).toEqual({ ok: true })
    expect(existsSync(marketingDir)).toBe(false)
    expect(readFileSync(join(folderDir, 'marker.txt'), 'utf8')).toBe('keep')
    expect(wipeBrowserProfile(data, '../titan117.db').ok).toBe(false)
    expect(existsSync(folderDir)).toBe(true)

    const listed = listBrowserProfiles(data, agentsForProfiles(join(data, 'agents')))
    expect(listed.some((profile) => profile.label === 'client sites')).toBe(true)
    expect(listed.find((profile) => profile.id === 'own-folder-agent')?.bytes).toBeGreaterThan(0)
  })

  it('keeps a saved login and a recording on the profile that owns them', () => {
    const data = tempFolder('titan117-profiles-')
    const logins = new SiteLogins(data, keychain)
    expect(logins.set('shop.example', 'ada', 'secret-marketing', 'own-marketing-agent')).toEqual({
      ok: true
    })
    expect(logins.set('shop.example', 'beau', 'secret-folder', 'own-folder-agent')).toEqual({
      ok: true
    })
    const all = logins.all()
    expect(lookupLogin(all, 'shop.example', 'own-marketing-agent')?.password).toBe(
      'secret-marketing'
    )
    expect(lookupLogin(all, 'shop.example', 'own-folder-agent')?.password).toBe('secret-folder')
    expect(lookupLogin(all, 'shop.example', 'default')).toBeNull()
    expect(JSON.stringify(logins.saved())).not.toContain('secret')
    const legacyDir = tempFolder('titan117-profiles-')
    writeFileSync(
      join(legacyDir, 'site-logins.bin'),
      keychain.encrypt(
        JSON.stringify({ 'portal.example': { username: 'ana', password: 'pw-not-real' } })
      )
    )
    expect(new SiteLogins(legacyDir, keychain).all()).toEqual({
      'portal.example': { username: 'ana', password: 'pw-not-real' }
    })

    expect(logins.remove('shop.example', 'own-marketing-agent')).toBe(true)
    expect(lookupLogin(logins.all(), 'shop.example', 'own-folder-agent')?.password).toBe(
      'secret-folder'
    )

    noteStoppedRecording('own-marketing-agent', 'https://shop.example/')
    const saved = createRecordingStore({ dir: join(data, 'recordings') }).save(
      checkRecording(
        {
          name: 'sign-in',
          url: 'https://shop.example/',
          steps: [{ action: 'wait_text', text: 'Hello' }]
        },
        'you'
      )
    )
    expect(saved.profile).toBe('own-marketing-agent')
    expect(createRecordingStore({ dir: join(data, 'recordings') }).get('sign-in')?.profile).toBe(
      'own-marketing-agent'
    )
  })
})

function cookie(req: IncomingMessage, name: string): string | null {
  const hit = (req.headers.cookie ?? '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null
}

const channel = findBrowserChannel()

describe.skipIf(!channel)('browser profiles on the real browser', () => {
  let server: Server | null = null
  let host: ReturnType<typeof createBrowserHost> | null = null

  afterEach(async () => {
    await host?.close()
    host = null
    server?.close()
    server = null
  })

  it('signs the marketing agent in, leaves the folder agent out, and wipe keeps the other profile', async () => {
    const port = await new Promise<number>((resolve) => {
      server = createServer((req, res) => {
        const url = req.url ?? '/'
        if (url.startsWith('/login')) {
          res.setHeader('Set-Cookie', 'session=marketing; Path=/; Max-Age=86400')
          res.end('signed in as marketing')
          return
        }
        if (url.startsWith('/mark')) {
          res.setHeader('Set-Cookie', 'mark=folder; Path=/; Max-Age=86400')
          res.end('marked')
          return
        }
        const session = cookie(req, 'session')
        const mark = cookie(req, 'mark')
        res.end(
          [session ? `signed in as ${session}` : 'logged out', mark ? 'marked' : 'unmarked'].join(
            '\n'
          )
        )
      })
      server.listen(0, '127.0.0.1', () => resolve((server!.address() as AddressInfo).port))
    })
    const home = `http://127.0.0.1:${port}/`
    const data = tempFolder('titan117-profiles-')
    const agents = new Map<string, string>([
      ['marketing', 'Marketing agent'],
      ['folder', 'Folder agent'],
      ['replay', 'Recorder']
    ])
    host = createBrowserHost({
      profileDir: join(data, 'browser-profile'),
      headless: true,
      channel,
      agentForTask: (taskId) => agents.get(taskId) ?? null
    })
    const marketing = host.forTask('marketing', net)
    expect((await marketing.open(`${home}login`)).text).toContain('signed in as marketing')
    expect((await marketing.open(home)).text).toContain('signed in as marketing')
    // The choice is fixed for the task, even if the agent file changes after.
    agents.set('marketing', 'Folder agent')
    expect((await marketing.view()).text).toContain('signed in as marketing')

    const folder = host.forTask('folder', net)
    expect((await folder.open(home)).text).toContain('logged out')
    expect((await folder.open(home)).text).not.toContain('signed in as marketing')
    await folder.open(`${home}mark`)
    const marked = await folder.open(home)
    expect(marked.text).toContain('logged out')
    expect(marked.text).toContain('marked')

    await host.closeProfile('own-marketing-agent')
    const replay = await host.forTask('replay', net).replay(
      checkRecording(
        {
          name: 'back',
          url: home,
          profile: 'own-marketing-agent',
          steps: [{ action: 'wait_text', text: 'signed in as marketing' }]
        },
        'test'
      ),
      { login: () => null, beforeClick: async () => undefined, pause: async () => undefined }
    )
    expect(replay.passed, `${replay.error ?? ''} @ ${replay.url}`).toBe(true)

    await host.closeProfile('own-marketing-agent')
    let wiped = wipeBrowserProfile(data, 'own-marketing-agent')
    for (let i = 0; !wiped.ok && i < 10; i++) {
      await new Promise((resolve) => setTimeout(resolve, 200))
      wiped = wipeBrowserProfile(data, 'own-marketing-agent')
    }
    expect(wiped).toEqual({ ok: true })
    expect(existsSync(profileDirectory(data, 'own-marketing-agent')!)).toBe(false)
    expect(existsSync(profileDirectory(data, 'own-folder-agent')!)).toBe(true)

    expect((await marketing.open(home)).text).toContain('logged out')
    const kept = await folder.view()
    expect(kept.text).toContain('marked')
    expect(kept.text).toContain('logged out')
  }, 120_000)

  it('opens the page again where it was when the browser was closed by mistake (decisions §102.7)', async () => {
    const port = await new Promise<number>((resolve) => {
      server = createServer((req, res) => res.end(`the page at ${req.url ?? '/'}`))
      server.listen(0, '127.0.0.1', () => resolve((server!.address() as AddressInfo).port))
    })
    const data = tempFolder('titan117-reopen-')
    host = createBrowserHost({
      profileDir: join(data, 'browser-profile'),
      headless: true,
      channel,
      agentForTask: () => 'Marketing agent'
    })
    // A task that never used the browser has nothing to bring back.
    await expect(host.show!('idle')).rejects.toThrow(/isn’t using the browser/)
    const task = host.forTask('waiting', net)
    expect((await task.open(`http://127.0.0.1:${port}/sign-in`)).text).toContain('/sign-in')
    // As if the user closed the whole browser window while the task waits for them.
    await host.closeProfile('own-marketing-agent')
    const shown = await host.show!('waiting')
    expect(shown.url).toBe(`http://127.0.0.1:${port}/sign-in`)
    expect((await task.view()).text).toContain('the page at /sign-in')
    // When the task ends, nothing is kept: no page comes back for it.
    await host.release('waiting')
    await expect(host.show!('waiting')).rejects.toThrow(/isn’t using the browser/)
  }, 120_000)
})
