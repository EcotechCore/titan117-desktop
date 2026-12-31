// A signed-in app, shown by the user (decisions §117.6): the rules that hold
// without a browser. The real window is in test/live/app-show.live.ts.
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import type { BrowserContext } from 'playwright-core'
import { describe, expect, it } from 'vitest'

import { openDb } from '../src/engine/lib/db'
import {
  clickArea,
  createShowProfiles,
  showApp,
  SHOW_SIZE
} from '../src/engine/lib/marketing/app-show'
import { createMarketing } from '../src/engine/lib/marketing/service'
import type { TaskNet } from '../src/engine/lib/web'

type Handler = (route: unknown) => Promise<void>

/** A window that is only its rules: what a request is answered with, and whose turn it is. */
function fakeWindow(): {
  context: BrowserContext
  /** Send a request as the page would; resolves to what became of it. */
  request(method: string, url: string, body: string | null, navigation: boolean): Promise<string>
  closed(): boolean
  /** What the page does when the walk first looks at it (the agent's turn has begun). */
  onWalk(fn: () => Promise<void>): void
} {
  let handler: Handler = async () => undefined
  let closed = false
  let walk: () => Promise<void> = async () => undefined
  const closers: (() => void)[] = []
  const frame = {}
  const page = {
    on: () => undefined,
    mainFrame: () => frame,
    goto: async () => null,
    url: () => 'https://app.example/home',
    waitForLoadState: async () => undefined,
    waitForTimeout: async () => undefined,
    isClosed: () => closed,
    // The walk looks for its first thing: nothing is there, so it ends with what there is.
    evaluate: async () => {
      await walk()
      return { found: null, refused: false, choices: ['Orders'] }
    }
  }
  const context = {
    pages: () => [page],
    on: (event: string, fn: () => void) => void (event === 'close' && closers.push(fn)),
    route: async (_: string, fn: Handler) => void (handler = fn),
    close: async () => {
      if (closed) return
      closed = true
      closers.forEach((fn) => fn())
    }
  } as unknown as BrowserContext
  return {
    context,
    closed: () => closed,
    onWalk: (fn) => void (walk = fn),
    async request(method, url, body, navigation) {
      let result = 'nothing'
      await handler({
        request: () => ({
          url: () => url,
          method: () => method,
          postData: () => body,
          isNavigationRequest: () => navigation,
          frame: () => frame
        }),
        continue: async () => void (result = 'sent'),
        abort: async () => void (result = 'refused')
      })
      return result
    }
  }
}

function fakeNet(blocked: string[] = []): {
  net: TaskNet
  seen: { url: string; body: string | null; kind: string }[]
} {
  const seen: { url: string; body: string | null; kind: string }[] = []
  return {
    seen,
    net: {
      check: async (url: string, body: string | null, kind: string) => {
        seen.push({ url, body, kind })
        if (blocked.some((b) => url.includes(b))) throw new Error('blocked')
      },
      fetch,
      fetchOnce: fetch,
      sites: () => []
    } as unknown as TaskNet
  }
}

describe('a signed-in app, shown by the user (decisions §117.6)', () => {
  it('the user’s sign-in is sent and never read; the agent’s turn sends nothing but a GET', async () => {
    const window = fakeWindow()
    const { net, seen } = fakeNet(['blocked.example'])
    const profile = mkdtempSync(join(tmpdir(), 'titan117-show-'))
    const turns: Record<string, string> = {}
    window.onWalk(async () => {
      // The agent's turn: a click that would save, send or delete goes nowhere.
      turns.agentPost = await window.request('POST', 'https://app.example/api/save', '{}', false)
      turns.agentDelete = await window.request('DELETE', 'https://app.example/api/1', null, false)
      turns.agentForm = await window.request('POST', 'https://app.example/form', 'a=1', true)
      turns.agentGet = await window.request('GET', 'https://app.example/api/list', null, false)
      turns.agentBlocked = await window.request('GET', 'https://blocked.example/x', null, false)
    })
    await expect(
      showApp('https://app.example/home', [{ does: 'click', words: 'Reports' }], {
        net,
        profile,
        open: async () => window.context,
        signedIn: async () => {
          // The user's turn: their own sign-in goes out, and its body is handed to nothing.
          turns.userSignIn = await window.request(
            'POST',
            'https://app.example/login',
            'user=ana&pass=hunter2',
            true
          )
          turns.userSave = await window.request(
            'POST',
            'https://app.example/api/x',
            'pin=1234',
            false
          )
          // Where the window goes still passes the task's network policy.
          turns.userBlocked = await window.request('GET', 'https://blocked.example/', null, true)
          return true
        },
        shown: async () => true
      })
    ).rejects.toThrow(/Nothing to click.*Orders/s)
    expect(turns).toEqual({
      userSignIn: 'sent',
      userSave: 'sent',
      userBlocked: 'refused',
      agentPost: 'refused',
      agentDelete: 'refused',
      agentForm: 'refused',
      agentGet: 'sent',
      agentBlocked: 'refused'
    })
    expect(seen.every((s) => s.body === null)).toBe(true)
    expect(JSON.stringify(seen)).not.toContain('hunter2')
    // The address is checked before any window opens, and the window is closed at the end.
    expect(seen[0]).toEqual({ url: 'https://app.example/home', body: null, kind: 'navigate' })
    expect(window.closed()).toBe(true)
  })

  it('no window opens for an address the task may not reach; stopping keeps nothing', async () => {
    const { net } = fakeNet(['blocked.example'])
    let opened = 0
    const deps = {
      net,
      profile: mkdtempSync(join(tmpdir(), 'titan117-show-')),
      open: async () => {
        opened++
        return fakeWindow().context
      },
      shown: async () => true
    }
    await expect(
      showApp('https://blocked.example/', null, { ...deps, signedIn: async () => true })
    ).rejects.toThrow(/blocked/)
    expect(opened).toBe(0)
    await expect(
      showApp('https://app.example/', null, { ...deps, signedIn: async () => false })
    ).rejects.toThrow(/stopped before signing in/)
    expect(opened).toBe(1)
  })

  it('a profile is one folder a task: gone when the task ends, and when a task died', async () => {
    const root = mkdtempSync(join(tmpdir(), 'titan117-show-root-'))
    const profiles = createShowProfiles(root)
    const dir = profiles.dir('task/..\\1')
    // A task's name never climbs out of the root.
    expect(dir.startsWith(root)).toBe(true)
    expect(dir.slice(root.length + 1)).toMatch(/^[\w-]+$/)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'Cookies'), 'session')
    const window = fakeWindow()
    profiles.opened('task/..\\1', window.context)
    await profiles.end('task/..\\1')
    expect(window.closed()).toBe(true)
    expect(existsSync(dir)).toBe(false)
    // Another task's profile is left alone by that.
    mkdirSync(profiles.dir('other'), { recursive: true })
    await profiles.end('task-2')
    expect(existsSync(profiles.dir('other'))).toBe(true)
    // The engine starts: what is left belongs to tasks that died.
    writeFileSync(join(profiles.dir('other'), 'Cookies'), 'session')
    createMarketing({ db: openDb(':memory:'), showProfiles: root })
    expect(existsSync(root)).toBe(false)
  })

  it('where a click was is a place in the picture, also for a click on the whole screen', () => {
    const button = clickArea({ x: 700, y: 60, box: [640, 40, 120, 40] }, SHOW_SIZE)
    expect(button[0]).toBeGreaterThan(45)
    expect(button[0] + button[2] / 2).toBeCloseTo(54.7, 0)
    expect(button[1]).toBeLessThan(6)
    // A canvas as large as the page: the place is where the pointer was.
    const canvas = clickArea({ x: 320, y: 600, box: [0, 0, 1280, 800] }, SHOW_SIZE)
    expect(canvas[2]).toBeLessThan(10)
    expect(canvas[0] + canvas[2] / 2).toBeCloseTo(25, 0)
    expect(canvas[1] + canvas[3] / 2).toBeCloseTo(75, 0)
    // Never outside the picture.
    const corner = clickArea({ x: 1279, y: 799, box: [1270, 790, 10, 10] }, SHOW_SIZE)
    expect(corner[0] + corner[2]).toBeLessThanOrEqual(100.1)
    expect(corner[1] + corner[3]).toBeLessThanOrEqual(100.1)
  })
})
