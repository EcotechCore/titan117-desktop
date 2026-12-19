/**
 * The browser (feature 3.10, decisions §82): Playwright driving the laptop's
 * own Edge or Chrome (nothing downloaded). Titan keeps `browser-profile`.
 * Every other agent has its own folder, or a named one such as "client sites".
 * A task stays on the profile it started with. Cookies are never copied.
 * Every request passes the task's network policy (security.md A3): a page the
 * task opens is a navigation; what the page loads by itself is a resource,
 * allowed unless it carries private content (the hidden-image trick).
 *
 * Never (decisions §29, guardrails §5): stealth, fake fingerprints, hidden
 * automation flags or CAPTCHA solving. A CAPTCHA hands over to the user.
 */
import { existsSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { BrowserContext, Page } from 'playwright-core'

import { BUILT_IN_AGENTS } from './agents'
import {
  DEFAULT_PROFILE_DIR,
  DEFAULT_PROFILE_ID,
  agentFromTaskDb,
  isProfileId,
  noteStoppedRecording,
  profileDirectory,
  profileForAgent,
  readAgentHeader,
  rememberNamed,
  runWithLoginProfile
} from './browser-profiles'
import { PermissionError } from './folders'
import type { TaskNet } from './web'
import {
  captureScript,
  replayOn,
  type RecordedEvent,
  type Recording,
  type ReplayHooks,
  type RunResult
} from './automation/recorder'

export interface PageView {
  url: string
  title: string
  /** The page's visible text, shortened. */
  text: string
  /** Things to click or fill, each with a ref for click and type. */
  controls: string
  /** Set when the page shows a CAPTCHA: the user must take over. */
  captcha: boolean
}

export interface BrowserAccess {
  open(url: string): Promise<PageView>
  view(): Promise<PageView>
  /** The visible label of a control, for the final-step check before clicking. */
  label(ref: string): Promise<string>
  click(ref: string): Promise<PageView>
  type(ref: string, text: string, submit: boolean): Promise<PageView>
  select(ref: string, value: string): Promise<PageView>
  back(): Promise<PageView>
  /** Click a control that downloads a file, and hand the file over (decisions §50). */
  download(ref: string): Promise<{ name: string; data: Buffer; url: string }>
  /** Replay a recording on the task's page, without a model (8.2; decisions §61). */
  replay(recording: Recording, hooks: ReplayHooks): Promise<RunResult>
}

/** What the user is recording now (8.2), for the Automations screen. */
export interface RecordingSession {
  url: string
  startedAt: number
  events: number
}

/** A download bigger than this is stopped (decisions §50). */
export const MAX_DOWNLOAD_BYTES = 200 * 1024 * 1024

export interface BrowserHost {
  /** The browser for one task. The profile is fixed the first time it is used. */
  forTask(taskId: string, net: TaskNet): BrowserAccess
  /** Close a task's pages (the task ended). The profile stays on disk. */
  release(taskId: string): Promise<void>
  close(): Promise<void>
  /** Close one profile's window so its folder can be wiped. Other profiles stay. */
  closeProfile?(profileId: string): Promise<void>
  /**
   * Bring a task's page to the front for the user (decisions §102.7): when they closed it
   * by mistake while the task waits for them, it opens again at the address it was on. Only
   * for a task that is using the browser now; the page stays behind the task's own network
   * policy, and nothing is typed or clicked here.
   */
  show?(taskId: string): Promise<{ url: string }>
  /**
   * The user records their own steps (8.2): a page they drive themselves.
   * The recording stays on that profile. One recording at a time.
   * `profileId` is omitted for Titan's default profile.
   */
  startRecording?(url: string, profileId?: string): Promise<RecordingSession>
  recording?(): RecordingSession | null
  /** Stop and hand over what was recorded; the page closes. */
  stopRecording?(): Promise<{ url: string; events: RecordedEvent[] }>
}

const TEXT_LIMIT = 15_000
const CONTROL_LIMIT = 150

/** Edge or Chrome on this laptop, in that order on Windows; Chrome first elsewhere. */
export function findBrowserChannel(platform = process.platform): 'msedge' | 'chrome' | null {
  const candidates: Record<string, { channel: 'msedge' | 'chrome'; paths: string[] }[]> = {
    win32: [
      {
        channel: 'msedge',
        paths: [
          join(
            process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
            'Microsoft\\Edge\\Application\\msedge.exe'
          ),
          join(
            process.env.ProgramFiles ?? 'C:\\Program Files',
            'Microsoft\\Edge\\Application\\msedge.exe'
          )
        ]
      },
      {
        channel: 'chrome',
        paths: [
          join(
            process.env.ProgramFiles ?? 'C:\\Program Files',
            'Google\\Chrome\\Application\\chrome.exe'
          ),
          join(process.env.LOCALAPPDATA ?? '', 'Google\\Chrome\\Application\\chrome.exe')
        ]
      }
    ],
    darwin: [
      { channel: 'chrome', paths: ['/Applications/Google Chrome.app'] },
      { channel: 'msedge', paths: ['/Applications/Microsoft Edge.app'] }
    ],
    linux: [
      { channel: 'chrome', paths: ['/opt/google/chrome/chrome', '/usr/bin/google-chrome'] },
      { channel: 'msedge', paths: ['/opt/microsoft/msedge/msedge'] }
    ]
  }
  for (const { channel, paths } of candidates[platform] ?? [])
    if (paths.some((p) => p && existsSync(p))) return channel
  return null
}

/** Runs in the page: numbers the controls and returns the page as text. */
function readPage(limits: { text: number; controls: number }): {
  title: string
  text: string
  controls: string
  captcha: boolean
} {
  const selector =
    'a[href], button, input, select, textarea, [role=button], [role=link], [role=checkbox], [role=tab], [role=menuitem], [contenteditable=true]'
  const lines: string[] = []
  let n = 0
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const rect = el.getBoundingClientRect()
    const style = window.getComputedStyle(el)
    if (
      rect.width === 0 ||
      rect.height === 0 ||
      style.visibility === 'hidden' ||
      style.display === 'none'
    )
      continue
    if ((el as HTMLInputElement).type === 'hidden') continue
    n += 1
    el.setAttribute('data-titan-ref', String(n))
    const tag = el.tagName.toLowerCase()
    const role =
      el.getAttribute('role') ??
      (tag === 'a'
        ? 'link'
        : tag === 'input'
          ? `input ${(el as HTMLInputElement).type || 'text'}`
          : tag)
    const name = (
      el.getAttribute('aria-label') ??
      el.getAttribute('placeholder') ??
      el.innerText ??
      el.getAttribute('title') ??
      el.getAttribute('name') ??
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80)
    const value =
      tag === 'input' || tag === 'textarea' || tag === 'select'
        ? ` = "${String((el as HTMLInputElement).value ?? '').slice(0, 40)}"`
        : ''
    if (lines.length < limits.controls) lines.push(`[${n}] ${role} "${name}"${value}`)
  }
  const captcha = !!document.querySelector(
    'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="challenges.cloudflare.com"], .g-recaptcha, .h-captcha, .cf-turnstile'
  )
  return {
    title: document.title,
    text: (document.body?.innerText ?? '').replace(/\n{3,}/g, '\n\n').slice(0, limits.text),
    controls: lines.join('\n'),
    captcha
  }
}

export function createBrowserHost(options: {
  profileDir: string
  headless: boolean
  channel?: 'msedge' | 'chrome' | null
  /**
   * Which agent a task belongs to. When omitted, a host whose folder is
   * `browser-profile` reads the task's agent from `titan117.db` beside it.
   * engine.ts should pass this itself (browser-profiles.hooks.md).
   */
  agentForTask?: (taskId: string) => string | null
}): BrowserHost {
  const builtInIds = new Set(BUILT_IN_AGENTS.map((agent) => agent.id))
  const dataDir =
    basename(options.profileDir) === DEFAULT_PROFILE_DIR ? dirname(options.profileDir) : null
  const contexts = new Map<string, Promise<BrowserContext>>()
  const taskProfile = new Map<string, string>()
  const namedNames = new Map<string, string>()
  const pages = new Map<string, Page>()
  /** The address each task's page was last on, to open it again if the user closed it. */
  const lastUrls = new Map<string, string>()
  const nets = new Map<string, TaskNet>()
  /**
   * Saved logins a task's replay filled in (8.5). A password may leave only in a
   * request to its own site; anywhere else the network policy still blocks it.
   */
  const usedLogins = new Map<string, { site: string; password: string }[]>()
  function withoutOwnLogin(
    taskId: string | undefined,
    url: string,
    body: string | null
  ): string | null {
    const used = taskId ? usedLogins.get(taskId) : undefined
    if (!used?.length || !body) return body
    const host = URL.canParse(url) ? new URL(url).hostname.toLowerCase() : null
    if (!host) return body
    let out = body
    for (const { site, password } of used) {
      if (host !== site && !host.endsWith(`.${site}`)) continue
      const encoded = encodeURIComponent(password)
      for (const form of [
        password,
        encoded,
        encoded.replace(/%20/g, '+'),
        JSON.stringify(password).slice(1, -1)
      ])
        out = out.split(form).join('')
    }
    return out
  }
  /** The page the user is recording on (8.2): theirs to drive, on one profile. */
  let session: {
    page: Page
    url: string
    startedAt: number
    events: RecordedEvent[]
    profileId: string
  } | null = null

  function bindProfile(taskId: string, profileId: string): void {
    const id = dataDir && isProfileId(profileId) ? profileId : DEFAULT_PROFILE_ID
    if (dataDir && profileId && !isProfileId(profileId))
      throw new PermissionError('That recording is not tied to a browser profile on this laptop.')
    const current = taskProfile.get(taskId)
    if (current && current !== id)
      throw new PermissionError(
        'This task is already using another browser profile, and a task cannot switch. The recording stays on the profile that made it.'
      )
    taskProfile.set(taskId, id)
  }

  function profileForTask(taskId: string): string {
    const bound = taskProfile.get(taskId)
    if (bound) return bound
    if (!dataDir) {
      taskProfile.set(taskId, DEFAULT_PROFILE_ID)
      return DEFAULT_PROFILE_ID
    }
    let agent: string
    if (options.agentForTask) {
      const named = options.agentForTask(taskId)
      if (!named) throw new PermissionError('This task has no agent, so the browser stayed closed.')
      agent = named
    } else {
      const found = agentFromTaskDb(dataDir, taskId)
      const db = join(dataDir, 'titan117.db')
      if ((found === 'missing' || found === 'unreadable') && existsSync(db))
        throw new PermissionError(
          "This task's agent could not be read, so the browser stayed closed rather than open a shared profile."
        )
      agent = found === 'missing' || found === 'unreadable' ? 'Titan' : found
    }
    const header = readAgentHeader(join(dataDir, 'agents'), agent, builtInIds)
    const resolved = profileForAgent({ name: agent }, header)
    if (resolved.kind === 'named' && resolved.name) namedNames.set(resolved.id, resolved.name)
    taskProfile.set(taskId, resolved.id)
    return resolved.id
  }

  function folderFor(profileId: string): string {
    if (!dataDir || profileId === DEFAULT_PROFILE_ID) return options.profileDir
    const dir = profileDirectory(dataDir, profileId)
    if (!dir) throw new PermissionError('That browser profile is not one Titan117 keeps.')
    const name = namedNames.get(profileId)
    if (name) rememberNamed(dataDir, name)
    return dir
  }

  async function launch(profileId: string): Promise<BrowserContext> {
    const existing = contexts.get(profileId)
    if (existing) return existing
    const opening = openContext(profileId).catch((error) => {
      contexts.delete(profileId)
      throw error
    })
    contexts.set(profileId, opening)
    return opening
  }

  async function openContext(profileId: string): Promise<BrowserContext> {
    const channel = options.channel === undefined ? findBrowserChannel() : options.channel
    if (!channel)
      throw new PermissionError(
        'No Edge or Chrome was found on this laptop. Install one of them to let Titan use the browser.'
      )
    const { chromium } = await import('playwright-core')
    const ctx = await chromium.launchPersistentContext(folderFor(profileId), {
      channel,
      headless: options.headless,
      acceptDownloads: false,
      viewport: { width: 1280, height: 860 }
    })
    ctx.on('close', () => {
      contexts.delete(profileId)
      for (const [taskId, page] of pages) if (page.context() === ctx) pages.delete(taskId)
    })
    // One gate for every request from every page: the owning task's network policy.
    await ctx.route('**/*', async (route) => {
      const request = route.request()
      const page = request.frame().page()
      const taskId = [...pages.entries()].find(([, p]) => p === page)?.[0]
      const net = taskId ? nets.get(taskId) : undefined
      const url = request.url()
      if (url.startsWith('data:') || url.startsWith('blob:')) return route.continue()
      // The user's own recording: they browse as in their own browser; only web addresses.
      if (session && page === session.page)
        return /^https?:/i.test(url) ? route.continue() : route.abort('blockedbyclient')
      if (!net) return route.abort('blockedbyclient')
      const kind =
        request.isNavigationRequest() && request.frame() === page.mainFrame()
          ? 'navigate'
          : 'resource'
      try {
        await net.check(url, withoutOwnLogin(taskId, url, request.postData()), kind)
        await route.continue()
      } catch {
        await route.abort('blockedbyclient')
      }
    })
    return ctx
  }

  async function pageFor(taskId: string): Promise<Page> {
    const existing = pages.get(taskId)
    if (existing && !existing.isClosed()) return existing
    const ctx = await launch(profileForTask(taskId))
    const page =
      ctx.pages().find((p) => ![...pages.values()].includes(p) && p.url() === 'about:blank') ??
      (await ctx.newPage())
    pages.set(taskId, page)
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame() && /^https?:/i.test(frame.url()))
        lastUrls.set(taskId, frame.url())
    })
    // The page the task was on was closed (by the user, by mistake): the new one opens
    // where it was (decisions §102.7). The request passes the task's network policy again.
    const last = lastUrls.get(taskId)
    if (last && nets.has(taskId))
      await page.goto(last, { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch(() => {
        // It can't be reached now: the task reads the page as it is and says so.
      })
    return page
  }

  async function view(page: Page): Promise<PageView> {
    await page.waitForLoadState('domcontentloaded', { timeout: 15_000 }).catch(() => undefined)
    const read = await page.evaluate(readPage, { text: TEXT_LIMIT, controls: CONTROL_LIMIT })
    return { url: page.url(), ...read }
  }

  function locator(page: Page, ref: string): ReturnType<Page['locator']> {
    if (!/^\d{1,5}$/.test(ref))
      throw new PermissionError('Use a control number from the page view.')
    return page.locator(`[data-titan-ref="${ref}"]`).first()
  }

  async function settle(page: Page): Promise<void> {
    await page.waitForLoadState('domcontentloaded', { timeout: 15_000 }).catch(() => undefined)
    await page.waitForTimeout(400)
  }

  return {
    forTask(taskId, net) {
      nets.set(taskId, net)
      return {
        async open(url) {
          // Checked here too, so a refused site never even starts loading.
          await net.check(url, null, 'navigate')
          const page = await pageFor(taskId)
          await page
            .goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
            .catch((error: Error) => {
              if (/ERR_BLOCKED_BY_CLIENT/.test(error.message))
                throw new PermissionError("That page was blocked by the task's network policy.")
              throw error
            })
          await settle(page)
          return view(page)
        },
        async view() {
          return view(await pageFor(taskId))
        },
        async label(ref) {
          const page = await pageFor(taskId)
          const target = locator(page, ref)
          const text = await target
            .evaluate((el: HTMLElement) =>
              [
                el.innerText,
                el.getAttribute('aria-label'),
                (el as HTMLInputElement).value,
                el.getAttribute('title')
              ]
                .filter(Boolean)
                .join(' ')
            )
            .catch(() => '')
          return text.replace(/\s+/g, ' ').trim()
        },
        async click(ref) {
          const page = await pageFor(taskId)
          await locator(page, ref).click({ timeout: 10_000 })
          await settle(page)
          return view(page)
        },
        async type(ref, text, submit) {
          const page = await pageFor(taskId)
          // What goes into a form field may not carry private content either.
          await net.check(page.url(), text, 'resource')
          const target = locator(page, ref)
          await target.fill(text, { timeout: 10_000 })
          if (submit) await target.press('Enter')
          await settle(page)
          return view(page)
        },
        async select(ref, value) {
          const page = await pageFor(taskId)
          await locator(page, ref).selectOption(value, { timeout: 10_000 })
          await settle(page)
          return view(page)
        },
        async back() {
          const page = await pageFor(taskId)
          await page.goBack({ timeout: 15_000 }).catch(() => undefined)
          await settle(page)
          return view(page)
        },
        async download(ref) {
          const page = await pageFor(taskId)
          const [file] = await Promise.all([
            page.waitForEvent('download', { timeout: 60_000 }),
            locator(page, ref).click({ timeout: 10_000 })
          ])
          // The file's own address is checked like any request the task makes.
          await net.check(file.url(), null, 'resource')
          const stream = await file.createReadStream()
          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of stream) {
            size += (chunk as Buffer).length
            if (size > MAX_DOWNLOAD_BYTES) {
              stream.destroy()
              await file.cancel().catch(() => undefined)
              throw new PermissionError(
                'That file is larger than 200 MB, so it was not downloaded.'
              )
            }
            chunks.push(chunk as Buffer)
          }
          await file.delete().catch(() => undefined)
          return { name: file.suggestedFilename(), data: Buffer.concat(chunks), url: file.url() }
        },
        async replay(recording, hooks) {
          await net.check(recording.url, null, 'navigate')
          // A recording stays on the profile that made it, for the whole task.
          bindProfile(taskId, recording.profile ?? DEFAULT_PROFILE_ID)
          const page = await pageFor(taskId)
          const profileId = taskProfile.get(taskId) ?? DEFAULT_PROFILE_ID
          return runWithLoginProfile(profileId, () =>
            replayOn(page, recording, {
              ...hooks,
              login(site) {
                const login = hooks.login(site)
                if (login) {
                  const used = usedLogins.get(taskId) ?? []
                  if (!used.some((u) => u.site === site && u.password === login.password))
                    used.push({ site, password: login.password })
                  usedLogins.set(taskId, used)
                }
                return login
              },
              // What a step types may not carry private content either.
              beforeType: async (url, text) => {
                await net.check(url, text, 'resource')
                await hooks.beforeType?.(url, text)
              }
            })
          )
        }
      }
    },
    async startRecording(url, profileId) {
      if (session && !session.page.isClosed())
        throw new PermissionError('A recording is already going. Stop it first.')
      if (profileId && dataDir && !isProfileId(profileId))
        throw new PermissionError('That browser profile is not one Titan117 keeps.')
      const recordedOn =
        dataDir && profileId && isProfileId(profileId) ? profileId : DEFAULT_PROFILE_ID
      let parsed: URL
      try {
        parsed = new URL(url)
      } catch {
        throw new PermissionError('That is not a web address.')
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
        throw new PermissionError('A recording starts at a web address.')
      const ctx = await launch(recordedOn)
      const page = await ctx.newPage()
      const events: RecordedEvent[] = []
      session = {
        page,
        url: parsed.toString(),
        startedAt: Date.now(),
        events,
        profileId: recordedOn
      }
      await page.exposeBinding('__titanRecord', (_source, event: RecordedEvent) => {
        if (events.length < 2000 && event && typeof event === 'object') events.push(event)
      })
      await page.addInitScript(captureScript)
      await page.goto(parsed.toString(), { waitUntil: 'domcontentloaded', timeout: 30_000 })
      await page.bringToFront().catch(() => undefined)
      return { url: session.url, startedAt: session.startedAt, events: 0 }
    },
    recording() {
      if (!session || session.page.isClosed()) return null
      return { url: session.url, startedAt: session.startedAt, events: session.events.length }
    },
    async stopRecording() {
      if (!session) throw new PermissionError('Nothing is being recorded.')
      const { page, url, events, profileId } = session
      // A field still being typed in reports its value when it loses focus.
      await page
        .evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.())
        .catch(() => undefined)
      await page.waitForTimeout(150).catch(() => undefined)
      session = null
      await page.close().catch(() => undefined)
      noteStoppedRecording(profileId, url)
      return { url, events: [...events], profile: profileId }
    },
    async show(taskId) {
      if (!nets.has(taskId)) throw new PermissionError('This task isn’t using the browser now.')
      const page = await pageFor(taskId)
      await page.bringToFront().catch(() => undefined)
      return { url: page.url() }
    },
    async release(taskId) {
      nets.delete(taskId)
      lastUrls.delete(taskId)
      usedLogins.delete(taskId)
      const page = pages.get(taskId)
      pages.delete(taskId)
      await page?.close().catch(() => undefined)
    },
    async closeProfile(profileId) {
      const id = isProfileId(profileId) ? profileId : ''
      if (!id) return
      if (session?.profileId === id) session = null
      const pending = contexts.get(id)
      contexts.delete(id)
      for (const [taskId, page] of pages) {
        if (taskProfile.get(taskId) === id) {
          pages.delete(taskId)
          await page.close().catch(() => undefined)
        }
      }
      if (pending) {
        const ctx = await pending.catch(() => null)
        await ctx?.close().catch(() => undefined)
      }
    },
    async close() {
      const open = [...contexts.values()]
      contexts.clear()
      session = null
      pages.clear()
      nets.clear()
      taskProfile.clear()
      await Promise.all(open.map(async (pending) => (await pending).close().catch(() => undefined)))
    }
  }
}
