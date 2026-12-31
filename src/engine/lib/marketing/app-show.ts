/**
 * An app behind a sign-in, shown by the user (decisions §117.6).
 *
 * A browser window the user can see opens with a profile of its own. The user
 * signs in themself: the engine types nothing there and reads nothing typed
 * there. Once the user says they are signed in, either the agent walks the app
 * (reads only: every request but a GET is refused), or the user clicks through
 * it and a picture is kept of each screen with where the click was.
 *
 * The profile is one folder per task, deleted when the task ends and, for a
 * task that died, when the engine next starts.
 */
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import type { BrowserContext, Page } from 'playwright-core'

import { findBrowserChannel } from '../browser'
import { PermissionError } from '../folders'
import type { TaskNet } from '../web'
import { MarketingError, walkOn, type PageWalk, type WalkStep } from './brand'

/** The window's page, in CSS pixels; pictures are twice that. */
export const SHOW_SIZE = { width: 1280, height: 800 }
/** How many of the user's clicks one showing keeps. */
export const MAX_SHOW_CLICKS = 10

export interface ShowDeps {
  net: TaskNet
  signal?: AbortSignal
  /** This task's profile folder. */
  profile: string
  /** Opens the window on that profile. Tests open one nobody sees. */
  open?: (profile: string) => Promise<BrowserContext>
  /** The user says, in the app, that they are signed in (true) or stops (false). */
  signedIn: () => Promise<boolean>
  /** The user says they have shown it (true) or stops without keeping anything (false). */
  shown: () => Promise<boolean>
}

/** A window the user can see, in the laptop's own Edge or Chrome. */
export async function openShowWindow(profile: string): Promise<BrowserContext> {
  const channel = findBrowserChannel()
  if (!channel)
    throw new PermissionError(
      'No Edge or Chrome was found on this laptop. Install one of them to show an app.'
    )
  const { chromium } = await import('playwright-core')
  return chromium.launchPersistentContext(profile, {
    channel,
    headless: false,
    viewport: SHOW_SIZE,
    deviceScaleFactor: 2,
    args: ['--no-first-run', '--no-default-browser-check']
  })
}

interface Hit {
  x: number
  y: number
  box: [number, number, number, number]
  said: string
}

/**
 * Runs in the page while the user shows their app: a click is held until its
 * screen is pictured, then made again at the same spot. Never held, pictured
 * or read: a click in a form that signs in, a field to type in, a choice list,
 * a click made with the keyboard.
 */
export function watchClicks(): void {
  const w = window as unknown as {
    titan117Show?: boolean
    titan117Pass?: () => void
    titan117Clicked?: (hit: Hit) => void
  }
  if (w.titan117Show || window.top !== window) return
  w.titan117Show = true
  let pass = false
  w.titan117Pass = () => {
    pass = true
    setTimeout(() => (pass = false), 1500)
  }
  const clean = (value: string | null | undefined): string =>
    (value ?? '').replace(/\s+/g, ' ').trim()
  const secret = (el: Element): boolean =>
    (el as HTMLInputElement).type === 'password' ||
    /password|cc-|one-time-code/.test(el.getAttribute('autocomplete') ?? '')
  addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || event.detail === 0 || !w.titan117Clicked) return
      if (pass) {
        pass = false
        return
      }
      const at = event.target as Element | null
      if (!at?.closest) return
      const el =
        at.closest(
          'a,button,summary,label,input,select,textarea,[role="button"],[role="tab"],[role="menuitem"],[role="link"],[role="option"],[contenteditable="true"]'
        ) ?? at
      const form = el.closest('form')
      if (secret(el) || (form && [...form.querySelectorAll('input')].some(secret))) return
      const kind =
        el.tagName === 'INPUT' ? ((el as HTMLInputElement).type || 'text').toLowerCase() : ''
      const typing =
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.getAttribute('contenteditable') === 'true' ||
        (el.tagName === 'INPUT' && !['button', 'submit', 'checkbox', 'radio'].includes(kind))
      if (typing) return
      event.preventDefault()
      event.stopImmediatePropagation()
      const box = el.getBoundingClientRect()
      // Never a field's value: only what the thing is called.
      const said = (
        clean(el.getAttribute('aria-label')) || clean((el as HTMLElement).innerText)
      ).slice(0, 60)
      w.titan117Clicked({
        x: event.clientX,
        y: event.clientY,
        box: [box.x, box.y, box.width, box.height],
        said
      })
    },
    true
  )
}

/** Where a click was, in percent of the picture: left top width height. */
export function clickArea(
  hit: Pick<Hit, 'x' | 'y' | 'box'>,
  size: { width: number; height: number }
): [number, number, number, number] {
  let [x, y, bw, bh] = hit.box
  // A click on something as large as the screen (a canvas, the page itself) is where the pointer was.
  if (!(bw > 4 && bh > 4) || (bw > size.width * 0.6 && bh > size.height * 0.4)) {
    bw = size.width * 0.06
    bh = size.height * 0.06
    x = hit.x - bw / 2
    y = hit.y - bh / 2
  }
  const w = Math.min(size.width, Math.max(bw * 1.25, size.width * 0.06))
  const h = Math.min(size.height, Math.max(bh * 1.5, size.height * 0.05))
  const left = Math.min(Math.max(0, x + bw / 2 - w / 2), size.width - w)
  const top = Math.min(Math.max(0, y + bh / 2 - h / 2), size.height - h)
  const pct = (value: number, of: number): number => Math.round((value / of) * 1000) / 10
  return [pct(left, size.width), pct(top, size.height), pct(w, size.width), pct(h, size.height)]
}

/**
 * Open the window, wait for the user to sign in, then walk the app (`steps`)
 * or let the user show it (no steps). Pictures and click places come back as
 * from a page walk.
 */
export async function showApp(
  url: string,
  steps: WalkStep[] | null,
  deps: ShowDeps
): Promise<PageWalk> {
  await deps.net.check(url, null, 'navigate')
  mkdirSync(deps.profile, { recursive: true })
  const context = await (deps.open ?? openShowWindow)(deps.profile)
  let closed = false
  const gone = new Promise<'closed'>((resolve) => {
    context.on('close', () => {
      closed = true
      resolve('closed')
    })
    deps.signal?.addEventListener('abort', () => resolve('closed'), { once: true })
  })
  try {
    const page: Page = context.pages()[0] ?? (await context.newPage())
    page.on('close', () => void context.close().catch(() => undefined))
    // Whose turn it is. The user's own requests are theirs: only where the window goes is
    // checked against the task's network policy, and what they send (a password) is never
    // read. The agent's requests are reads: anything but a GET is refused.
    let turn: 'user' | 'agent' = 'user'
    await context.route('**/*', async (route) => {
      const request = route.request()
      const address = request.url()
      if (address.startsWith('data:') || address.startsWith('blob:')) return route.continue()
      let main: boolean
      try {
        main = request.isNavigationRequest() && request.frame() === page.mainFrame()
      } catch {
        main = false
      }
      if (turn === 'agent' && request.method() !== 'GET') return route.abort('blockedbyclient')
      if (turn === 'user' && !main) return route.continue()
      try {
        await deps.net.check(address, null, main ? 'navigate' : 'resource')
        await route.continue()
      } catch {
        await route.abort('blockedbyclient')
      }
    })
    await page.goto(url, { waitUntil: 'load', timeout: 45_000 }).catch((error: unknown) => {
      if (closed) return
      throw new MarketingError(
        `The page couldn’t be opened: ${(error as Error).message.slice(0, 200)}`
      )
    })
    const said = await Promise.race([deps.signedIn(), gone])
    if (said === 'closed' || closed)
      throw new MarketingError('The window was closed before the app was shown. Nothing was kept.')
    if (!said) throw new MarketingError('The user stopped before signing in. Nothing was kept.')
    if (deps.signal?.aborted) throw new MarketingError('The showing was stopped.')
    const size = { width: SHOW_SIZE.width * 2, height: SHOW_SIZE.height * 2 }
    await page.waitForLoadState('load', { timeout: 8000 }).catch(() => undefined)

    if (steps) {
      turn = 'agent'
      const walk = await walkOn(page, steps, deps, SHOW_SIZE)
      return { url: page.url(), ...size, ...walk }
    }

    // The user shows it: each click is held, pictured, and made again where it was.
    const shot = (): Promise<Buffer> => page.screenshot({ type: 'png', animations: 'disabled' })
    const shots: Buffer[] = []
    const done: PageWalk['steps'] = []
    let last = await shot()
    let over = false
    let queue: Promise<void> = Promise.resolve()
    await context.exposeBinding('titan117Clicked', (source, hit: Hit) => {
      if (source.page !== page) return
      queue = queue
        .then(async () => {
          if (closed) return
          const keep = !over && done.length < MAX_SHOW_CLICKS
          if (keep) {
            shots.push(await shot())
            done.push({
              does: 'click',
              words: String(hit.said ?? '').slice(0, 60),
              found: String(hit.said ?? '').slice(0, 60) || `Step ${done.length + 1}`,
              area: clickArea(hit, SHOW_SIZE)
            })
          }
          await page.evaluate(() =>
            (window as unknown as { titan117Pass?: () => void }).titan117Pass?.()
          )
          await page.mouse.click(Number(hit.x), Number(hit.y))
          if (!keep) return
          await page.waitForLoadState('load', { timeout: 8000 }).catch(() => undefined)
          await page.waitForTimeout(800)
          last = await shot()
        })
        .catch(() => undefined)
    })
    await context.addInitScript(watchClicks)
    await page.evaluate(watchClicks).catch(() => undefined)
    const end = await Promise.race([deps.shown(), gone])
    over = true
    await queue
    if (end === false) throw new MarketingError('The user stopped the showing. Nothing was kept.')
    if (!done.length)
      throw new MarketingError('Nothing was clicked in the window, so there is nothing to show.')
    if (!closed) last = await shot().catch(() => last)
    shots.push(last)
    return { url, ...size, shots, steps: done }
  } finally {
    await context.close().catch(() => undefined)
  }
}

/** The profiles of the tasks that show an app: one folder a task, under one root. */
export function createShowProfiles(root: string): {
  /** The folder of this task's profile. */
  dir(taskId: string): string
  /** A window of this task is open: it is closed when the task ends. */
  opened(taskId: string, context: BrowserContext): void
  /** The task ended: its window is closed and its profile deleted. */
  end(taskId: string): Promise<void>
  /** The engine starts: no task is running, so every profile left is a dead task's. */
  wipe(): void
} {
  const open = new Map<string, Set<BrowserContext>>()
  const dir = (taskId: string): string =>
    join(root, taskId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'task')
  const remove = (path: string): void => {
    try {
      rmSync(path, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 })
    } catch {
      // Still locked by a browser that is closing: the next start deletes it.
    }
  }
  return {
    dir,
    opened(taskId, context) {
      const set = open.get(taskId) ?? new Set()
      set.add(context)
      open.set(taskId, set)
      context.on('close', () => set.delete(context))
    },
    async end(taskId) {
      for (const context of open.get(taskId) ?? []) await context.close().catch(() => undefined)
      open.delete(taskId)
      if (existsSync(dir(taskId))) remove(dir(taskId))
    },
    wipe() {
      if (existsSync(root)) remove(root)
    }
  }
}
