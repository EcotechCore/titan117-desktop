// A signed-in app, shown by the user, live (decisions §117.6): a small site with
// a sign-in page is served here, and the laptop's real Edge or Chrome opens it
// on a profile of its own. The test plays the user: it fills the sign-in form
// with its own code (never through the engine), says it is signed in, and the
// walk carries on behind the sign-in. Then it plays the user clicking through.
// Run with `pnpm eval:video-scenes`. No model and no network beyond this laptop.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'fs'
import { createServer, type Server } from 'http'
import type { AddressInfo } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'
import type { BrowserContext, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { findBrowserChannel } from '../../src/engine/lib/browser'
import { openDb } from '../../src/engine/lib/db'
import { SHOW_SIZE, showApp } from '../../src/engine/lib/marketing/app-show'
import { createMarketing } from '../../src/engine/lib/marketing/service'
import type { TaskNet } from '../../src/engine/lib/web'

const OUT = join(__dirname, 'results', 'video')
mkdirSync(OUT, { recursive: true })

const APP = `<!doctype html><meta charset="utf-8"><title>Brutar orders</title>
<style>body{margin:0;font:22px Segoe UI,sans-serif;background:#f3f5f9}
nav{display:flex;gap:12px;padding:18px 32px;background:#12305c}
nav button{font:inherit;color:#fff;background:#2a5298;border:0;border-radius:10px;padding:12px 22px}
main{padding:40px 32px} .card{background:#fff;border-radius:16px;padding:32px;min-height:320px}
form{margin-top:28px}</style>
<nav><button id="orders">Orders</button><button id="reports">Reports</button><button id="del">Delete all</button></nav>
<main><div class="card"><h1 id="h">Orders for Ana Pop</h1><p id="b">12 loaves, 340 lei.</p>
<form id="pw" method="post" action="/password"><input type="password" name="next" aria-label="New password"><button>Change password</button></form>
</div></main>
<script>
  orders.onclick = () => { h.textContent = 'Orders for Ana Pop'; b.textContent = '12 loaves, 340 lei.' }
  reports.onclick = async () => { const r = await fetch('/api/report'); h.textContent = 'Reports'; b.textContent = await r.text() }
  del.onclick = async () => { try { await fetch('/api/delete', { method: 'POST' }); b.textContent = 'Deleted.' } catch { b.textContent = 'Not deleted.' } }
</script>`
const LOGIN = `<!doctype html><meta charset="utf-8"><title>Sign in</title>
<form method="post" action="/login" style="margin:80px;font:22px Segoe UI">
<input name="user" aria-label="Email"><input type="password" name="pass" aria-label="Password"><button id="go">Sign in</button></form>`

interface Site {
  url: string
  server: Server
  /** Every request that was not a GET, as "METHOD path". */
  sent: string[]
}

async function serve(): Promise<Site> {
  const sent: string[] = []
  const server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]
    const signedIn = /session=ok/.test(req.headers.cookie ?? '')
    if (req.method !== 'GET') {
      sent.push(`${req.method} ${path}`)
      req.resume()
      if (path === '/login') {
        res.writeHead(303, {
          'set-cookie': 'session=ok; Max-Age=3600; Path=/; HttpOnly',
          location: '/app'
        })
        return res.end()
      }
      return res.writeHead(303, { location: '/app' }).end()
    }
    if (path === '/login') return res.setHeader('content-type', 'text/html').end(LOGIN)
    if (!signedIn) return res.writeHead(302, { location: '/login' }).end()
    if (path === '/api/report') return res.end('Two reports were made this week.')
    res.setHeader('content-type', 'text/html').end(APP)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/app`, server, sent }
}

/** The window, opened where nobody sees it, and kept so the test can play the user in it. */
function windowFor(): { open: (profile: string) => Promise<BrowserContext>; page(): Page } {
  let context: BrowserContext | null = null
  return {
    async open(profile) {
      const { chromium } = await import('playwright-core')
      context = await chromium.launchPersistentContext(profile, {
        channel: findBrowserChannel() ?? undefined,
        headless: true,
        viewport: SHOW_SIZE,
        deviceScaleFactor: 2
      })
      return context
    },
    page: () => context!.pages()[0]
  }
}

/** The user signs in: the test's own code, in the window, as a person's hands would. */
async function userSignsIn(page: Page): Promise<void> {
  await page.fill('input[name="user"]', 'ana@brutar.example')
  await page.fill('input[name="pass"]', 'not-a-real-password')
  await page.click('#go')
  await page.waitForURL(/\/app$/)
}

/** The user clicks a button with the mouse, where it is on screen. */
async function userClicks(page: Page, selector: string): Promise<void> {
  const box = (await page.locator(selector).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

describe('a signed-in app, shown by the user (decisions §117.6)', () => {
  let site: Site
  const checked: { url: string; body: string | null; kind: string }[] = []
  const net = {
    check: async (url: string, body: string | null, kind: string) =>
      void checked.push({ url, body, kind }),
    fetch,
    fetchOnce: fetch,
    sites: () => []
  } as unknown as TaskNet
  beforeAll(async () => {
    site = await serve()
  })
  afterAll(() => void site.server.close())

  it('the user signs in themself, then the walk carries on behind the sign-in, reads only', async () => {
    const profile = mkdtempSync(join(tmpdir(), 'titan117-show-live-'))
    const window = windowFor()
    let asked = 0
    const walk = await showApp(
      site.url,
      [
        { does: 'click', words: 'Reports' },
        { does: 'click', words: 'Delete all' }
      ],
      {
        net,
        profile,
        open: window.open,
        signedIn: async () => {
          asked++
          // The window stands on the sign-in page until the user has signed in.
          expect(window.page().url()).toMatch(/\/login$/)
          await userSignsIn(window.page())
          return true
        },
        shown: async () => true
      }
    )
    expect(asked).toBe(1)
    expect(walk.shots).toHaveLength(3)
    expect(walk.steps.map((s) => s.found)).toEqual(['Reports', 'Delete all'])
    expect(walk.width).toBe(SHOW_SIZE.width * 2)
    // The click that reads changed the screen; the click that would change data did nothing.
    expect(walk.shots[0].equals(walk.shots[1])).toBe(false)
    // The only thing ever sent is the user's own sign-in. The engine's "Delete all" never left.
    expect(site.sent).toEqual(['POST /login'])
    // What the user typed was never handed to anything of ours: no check saw a body.
    expect(checked.every((c) => c.body === null)).toBe(true)
    expect(JSON.stringify(checked)).not.toContain('not-a-real-password')
    walk.shots.forEach((shot, i) => writeFileSync(join(OUT, `app-show-walk-${i + 1}.png`), shot))

    // Later in the same task the profile is still there: the user is still signed in.
    // The engine never types a password, and never clicks in a form that asks for one.
    const again = windowFor()
    await expect(
      showApp(site.url, [{ does: 'type', words: 'New password', text: 'hunter2' }], {
        net,
        profile,
        open: again.open,
        signedIn: async () => {
          expect(again.page().url()).toMatch(/\/app$/)
          return true
        },
        shown: async () => true
      })
    ).rejects.toThrow(/never types there/)
    const third = windowFor()
    await expect(
      showApp(site.url, [{ does: 'click', words: 'Change password' }], {
        net,
        profile,
        open: third.open,
        signedIn: async () => true,
        shown: async () => true
      })
    ).rejects.toThrow(/asks for a password/)
    expect(site.sent).toEqual(['POST /login'])
  }, 120_000)

  it('the user shows it: each click is kept with its screen, and a sign-in form is left alone', async () => {
    site.sent.length = 0
    const profile = mkdtempSync(join(tmpdir(), 'titan117-show-live-'))
    const window = windowFor()
    const walk = await showApp(site.url, null, {
      net,
      profile,
      open: window.open,
      signedIn: async () => {
        await userSignsIn(window.page())
        return true
      },
      shown: async () => {
        const page = window.page()
        await userClicks(page, '#reports')
        await page.waitForFunction(() => document.querySelector('#h')?.textContent === 'Reports')
        await userClicks(page, '#orders')
        await page.waitForFunction(() => document.querySelector('#h')?.textContent !== 'Reports')
        // The user's own click may change things: it is theirs.
        await userClicks(page, '#del')
        await page.waitForFunction(() => document.querySelector('#b')?.textContent === 'Deleted.')
        // A click into a field, and a click in a form with a password, are not kept.
        await userClicks(page, 'input[name="next"]')
        await userClicks(page, '#pw button')
        await page.waitForLoadState('load')
        await page.waitForTimeout(1500)
        return true
      }
    })
    expect(walk.steps.map((s) => s.found)).toEqual(['Reports', 'Orders', 'Delete all'])
    expect(walk.shots).toHaveLength(4)
    // Each screen is the one before its click: the first shows orders, the second reports.
    expect(walk.shots[0].equals(walk.shots[1])).toBe(false)
    expect(walk.shots[1].equals(walk.shots[2])).toBe(false)
    // The clicks were in the bar at the top, left to right.
    const [reports, orders] = walk.steps.map((s) => s.area)
    expect(reports[1]).toBeLessThan(12)
    expect(orders[0]).toBeLessThan(reports[0])
    for (const area of walk.steps.map((s) => s.area)) {
      expect(area[0]).toBeGreaterThanOrEqual(0)
      expect(area[0] + area[2]).toBeLessThanOrEqual(100.1)
    }
    expect(site.sent).toEqual(['POST /login', 'POST /api/delete', 'POST /password'])
    expect(checked.every((c) => c.body === null)).toBe(true)
    walk.shots.forEach((shot, i) => writeFileSync(join(OUT, `app-show-user-${i + 1}.png`), shot))
  }, 120_000)

  it('stopping, or closing the window, keeps nothing; the profile goes when the task ends', async () => {
    const root = mkdtempSync(join(tmpdir(), 'titan117-show-root-'))
    // A profile a dead task left: gone as the engine starts.
    mkdirSync(join(root, 'dead-task'), { recursive: true })
    writeFileSync(join(root, 'dead-task', 'Cookies'), 'x')
    const window = windowFor()
    const marketing = createMarketing({
      db: openDb(':memory:'),
      showProfiles: root,
      openShowWindow: window.open
    })
    expect(existsSync(join(root, 'dead-task'))).toBe(false)
    await expect(
      marketing.showApp('task-1', site.url, null, {
        net,
        signedIn: async () => false,
        shown: async () => true
      })
    ).rejects.toThrow(/stopped before signing in/)
    // The user closes the window in place of answering.
    await expect(
      marketing.showApp('task-1', site.url, null, {
        net,
        signedIn: async () => {
          await window.page().context().close()
          return new Promise<boolean>(() => undefined)
        },
        shown: async () => true
      })
    ).rejects.toThrow(/window was closed/)
    // The profile is the task's own folder, kept while the task runs…
    expect(readdirSync(root)).toEqual(['task-1'])
    // …and a task that ends with its window still open: the window closes, the folder goes.
    let ended: Promise<void> = Promise.resolve()
    await expect(
      marketing.showApp('task-1', site.url, null, {
        net,
        signedIn: async () => {
          ended = marketing.endShow('task-1')
          return new Promise<boolean>(() => undefined)
        },
        shown: async () => true
      })
    ).rejects.toThrow(/window was closed/)
    await ended
    expect(existsSync(join(root, 'task-1'))).toBe(false)
    marketing.close?.()
  }, 120_000)
})
