// The web library (decisions §79): pages Titan read, kept on the laptop with
// why, used for free by later tasks; never from a private task, the home
// network or a page that asks not to be kept; watches always read fresh.
import { writeFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'

import { openDb } from '../src/engine/lib/db'
import type { Engine } from '../src/engine/lib/engine'
import { noArchive } from '../src/engine/lib/read'
import {
  createWebLibrary,
  ftsWords,
  publicAddress,
  type WebLibrary
} from '../src/engine/lib/web-library'
import type { TaskDetail } from '../src/shared/protocol'
import { fakeWeb } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type ScriptedTurn } from './helpers'

const DAY = 24 * 60 * 60_000
const ARTICLE = (words: string): string =>
  `<html><head><title>${words}</title></head><body><article><h1>${words}</h1><p>${'How to install and configure the tool, step by step, with screenshots. '.repeat(6)} ${words}</p></article></body></html>`

const page = (url: string, text: string, title = 'A page'): Parameters<WebLibrary['keep']>[0] => ({
  url,
  title,
  byline: '',
  published: '',
  text,
  links: [{ url: `${url}next`, text: 'Next' }]
})

describe('the library itself', () => {
  it('keeps a page with why, finds it by words and accents, and says when it is old', () => {
    let now = 1_000 * DAY
    const lib = createWebLibrary(openDb(':memory:'), () => now)
    lib.keep(
      page(
        'https://anaf.ro/e-factura#top',
        'Facturarea electronică e obligatorie pentru firme din 2024. '.repeat(3),
        'e-Factura'
      ),
      'E-invoicing rules in Romania; searched "e-factura obligatorie"'
    )
    expect(lib.stats().pages).toBe(1)
    // The address without its fragment; the links come back for reading a whole site.
    const kept = lib.fresh('https://anaf.ro/e-factura')
    expect(kept).toMatchObject({ title: 'e-Factura', links: [{ text: 'Next' }] })
    // Accents folded: "electronica" finds "electronică".
    const [hit] = lib.search('facturarea electronica')
    expect(hit).toMatchObject({ url: 'https://anaf.ro/e-factura', old: false })
    expect(hit.why).toContain('E-invoicing rules in Romania')
    expect(lib.search('nothing like this')).toEqual([])
    // A week later it isn't fresh: still found, marked old, not given as the page.
    now += 8 * DAY
    expect(lib.fresh('https://anaf.ro/e-factura')).toBeNull()
    expect(lib.search('facturarea')[0].old).toBe(true)
    lib.setSettings({ freshDays: 30 })
    expect(lib.fresh('https://anaf.ro/e-factura')).not.toBeNull()
  })

  it('switched off it keeps and gives nothing, and keeps what was there until cleared', () => {
    const lib = createWebLibrary(openDb(':memory:'))
    lib.keep(
      page('https://example.com/a', 'Opening hours of the bakery are 8 to 18 every weekday.'),
      'why'
    )
    lib.setSettings({ on: false })
    lib.keep(
      page('https://example.com/b', 'Prices of the bakery bread and cakes, updated in March.'),
      'why'
    )
    expect(lib.fresh('https://example.com/a')).toBeNull()
    expect(lib.search('bakery')).toEqual([])
    expect(lib.list().map((p) => p.url)).toEqual(['https://example.com/a'])
    lib.clear()
    expect(lib.stats()).toEqual({ pages: 0, bytes: 0 })
  })

  it('removes the pages unused longest when it is full', () => {
    let now = 0
    const lib = createWebLibrary(openDb(':memory:'), () => ++now)
    lib.setSettings({ maxMb: 50 })
    const big = 'x'.repeat(150_000) + ' words'
    for (let i = 0; i < 400; i++) lib.keep(page(`https://example.com/${i}`, big), 'why')
    expect(lib.stats().bytes).toBeLessThanOrEqual(50 * 1024 * 1024)
    expect(lib.fresh('https://example.com/0')).toBeNull()
    expect(lib.fresh('https://example.com/399')).not.toBeNull()
  })

  it('reads every word of a search as a word, never as query syntax', () => {
    expect(ftsWords('price" OR text:* NEAR(a b)')).toEqual(['"price"', '"or"', '"text"', '"near"'])
    const lib = createWebLibrary(openDb(':memory:'))
    expect(() => lib.search('"unbalanced (quote* -')).not.toThrow()
  })

  it('only public addresses, and pages that don’t ask not to be kept', () => {
    for (const ok of ['https://example.com/', 'https://8.8.8.8/x', 'http://anaf.ro/'])
      expect(publicAddress(ok)).toBe(true)
    for (const no of [
      'http://localhost:3000/',
      'http://127.0.0.1/',
      'http://192.168.1.10/admin',
      'http://10.0.0.5/',
      'http://172.20.1.1/',
      'http://printer/',
      'http://nas.local/',
      'http://[::1]/',
      'https://user:pass@example.com/',
      'file:///C:/x.html'
    ])
      expect(publicAddress(no)).toBe(false)
    expect(noArchive('noarchive', '')).toBe(true)
    expect(noArchive(null, '<meta name="robots" content="index, noarchive">')).toBe(true)
    expect(noArchive(null, '<meta content="NOARCHIVE" name=robots>')).toBe(true)
    expect(noArchive(null, '<meta name="description" content="noarchive">')).toBe(false)
  })
})

describe('the library in tasks', () => {
  let engine: Engine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  async function task(text: string): Promise<TaskDetail> {
    const { body } = await call(engine!, 'POST', '/v1/tasks', { text, model: MODEL })
    const id = body.task.id as string
    await until(() => !engine!.parts.runtime.isRunning(id), 20_000)
    return (await call(engine!, 'GET', `/v1/tasks/${id}`)).body
  }
  const summaries = (d: TaskDetail): string[] => d.activity.map((a) => a.summary)

  it('a page read once is free the next time, and a search finds it without going online', async () => {
    const folder = tempFolder()
    writeFileSync(join(folder, 'salaries.txt'), 'Maria Pop 9,400 RON')
    const web = fakeWeb({
      'https://docs.example.com/install': ARTICLE('Install guide for Widgets'),
      'https://docs.example.com/robots.txt': '',
      'https://private.example.com/notes': ARTICLE('Private notes page'),
      'https://private.example.com/robots.txt': '',
      'https://quiet.example.com/': ARTICLE('Quiet page').replace(
        '<head>',
        '<head><meta name="robots" content="noarchive">'
      ),
      'https://quiet.example.com/robots.txt': ''
    })
    const turns: ScriptedTurn[] = [
      { toolCalls: [{ name: 'web_fetch', input: { url: 'https://docs.example.com/install' } }] },
      { text: 'Done.' },
      { toolCalls: [{ name: 'web_fetch', input: { url: 'https://docs.example.com/install' } }] },
      { text: 'Done.' },
      { toolCalls: [{ name: 'web_search', input: { query: 'widgets install guide' } }] },
      { text: 'Done.' },
      { toolCalls: [{ name: 'web_fetch', input: { url: 'https://quiet.example.com/' } }] },
      { text: 'Done.' },
      { toolCalls: [{ name: 'read_file', input: { path: 'salaries.txt' } }] },
      { toolCalls: [{ name: 'web_fetch', input: { url: 'https://private.example.com/notes' } }] },
      { text: 'Done.' }
    ]
    engine = await testEngine({ fetch: scripted(turns).fetch, toolFetch: web.fetch, folder })

    await task('Summarise https://docs.example.com/install for me')
    const pageReads = (): unknown[] =>
      web.requests.filter((r) => r.url === 'https://docs.example.com/install')
    expect(pageReads()).toHaveLength(1)
    let library = (await call(engine, 'GET', '/v1/library')).body
    expect(library.pages).toHaveLength(1)
    expect(library.pages[0].why).toContain('Summarise https://docs.example.com/install')

    // Read again in another task: from the library, nothing fetched.
    const again = await task('Summarise https://docs.example.com/install again')
    expect(pageReads()).toHaveLength(1)
    expect(summaries(again)).toContain(
      'Read https://docs.example.com/install from the web library (free)'
    )

    // A search with good, recent matches costs nothing and asks no provider.
    const searched = await task('How do I install widgets?')
    expect(summaries(searched).some((s) => /in the web library \(free\)/.test(s))).toBe(true)
    expect(searched.task.costUsd ?? 0).toBeLessThan(0.01)

    // A page that asks not to be kept, and a page read after private files, aren't kept.
    await task('Read https://quiet.example.com/')
    // The site is named in the message, so it opens without asking; the task is private by then.
    await task('Read salaries.txt, then https://private.example.com/notes')
    expect(web.requests.some((r) => r.url === 'https://private.example.com/notes')).toBe(true)
    library = (await call(engine, 'GET', '/v1/library')).body
    expect(library.pages.map((p: { url: string }) => p.url)).toEqual([
      'https://docs.example.com/install'
    ])

    // Search, delete one, clear, switch off: only from the window's API.
    expect((await call(engine, 'GET', '/v1/library?q=widgets')).body.pages).toHaveLength(1)
    expect((await call(engine, 'GET', '/v1/library?q=nothing')).body.pages).toHaveLength(0)
    const off = await call(engine, 'PUT', '/v1/library', { on: false, freshDays: 30 })
    expect(off.body.settings).toMatchObject({ on: false, freshDays: 30 })
    const cleared = await call(engine, 'DELETE', '/v1/library')
    expect(cleared.body.stats.pages).toBe(0)
  })
})
