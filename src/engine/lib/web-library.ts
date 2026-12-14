/**
 * The web library (decisions §79): pages Titan has read, kept on this laptop
 * with why they were read, so a later task finds them without paying for a
 * search or reading the page again.
 *
 * - Only pages Titan read itself (web_fetch, read_site): never search
 *   results (Brave's terms forbid keeping them; the others aren't checked),
 *   never from a task that has read something private, never an address on
 *   this laptop or the home network, never a page marked `noarchive`. The
 *   permission layer decides that before calling `keep`.
 * - Full-text search (SQLite FTS5, accents folded) over title, why and text.
 * - Fresh for 7 days by default (1, 7 or 30); older entries are still found,
 *   marked old. 500 MB by default, the longest unused removed first.
 * - Nothing here leaves the laptop. Kept text is still web content: the tools
 *   pass it to the model as untrusted, like a page read live.
 */
import { randomUUID } from 'node:crypto'

import type { Db } from './db'
import { getMeta, setMeta } from './db'

const DAY = 24 * 60 * 60_000
/** The most of one page's text kept. */
export const LIBRARY_PAGE_CHARS = 200_000
export const LIBRARY_FRESH_DAYS = [1, 7, 30] as const
export type FreshDays = (typeof LIBRARY_FRESH_DAYS)[number]

export interface LibrarySettings {
  on: boolean
  freshDays: FreshDays
  maxMb: number
}

export const DEFAULT_LIBRARY: LibrarySettings = { on: true, freshDays: 7, maxMb: 500 }

export interface LibraryEntry {
  id: string
  url: string
  title: string
  why: string
  readAt: number
  size: number
}

export interface LibraryHit extends LibraryEntry {
  /** A few words around the match. */
  snippet: string
  /** Older than the fresh days: the agent should read it again when the date matters. */
  old: boolean
}

export interface KeptPage {
  url: string
  title: string
  byline: string
  published: string
  text: string
  /** The page's links, so reading a whole site can go on from a kept page. */
  links: { url: string; text: string }[]
  readAt: number
}

export interface WebLibrary {
  settings(): LibrarySettings
  setSettings(next: Partial<LibrarySettings>): LibrarySettings
  /** Keep a page the task read (the caller checked it may be kept). */
  keep(page: Omit<KeptPage, 'readAt'>, why: string): void
  /** The kept page at this address if it is fresh; null when there's none or it's old. */
  fresh(url: string): KeptPage | null
  /** Pages matching every word, best first; fresh ones before old. */
  search(query: string, limit?: number): LibraryHit[]
  /** For the Library screen: everything, newest first, or what matches. */
  list(options?: { query?: string; limit?: number }): LibraryEntry[]
  remove(id: string): void
  clear(): void
  stats(): { pages: number; bytes: number }
}

const SETTINGS_KEY = 'web-library'

/** Words for an FTS5 query, each quoted so nothing in them is read as syntax. */
export function ftsWords(query: string): string[] {
  return (
    query
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\p{N}]{2,}/gu) ?? []
  )
    .slice(0, 12)
    .map((w) => `"${w}"`)
}

function parseLinks(value: unknown): KeptPage['links'] {
  try {
    const links = JSON.parse(String(value)) as unknown
    return Array.isArray(links)
      ? links.filter(
          (l): l is KeptPage['links'][number] =>
            !!l && typeof l.url === 'string' && typeof l.text === 'string'
        )
      : []
  } catch {
    return []
  }
}

function normalUrl(url: string): string {
  try {
    const u = new URL(url)
    u.hash = ''
    return u.href
  } catch {
    return url
  }
}

export function createWebLibrary(db: Db, now: () => number = Date.now): WebLibrary {
  const settings = (): LibrarySettings => {
    const saved = getMeta<Partial<LibrarySettings>>(db, SETTINGS_KEY, {})
    return {
      on: saved.on !== false,
      freshDays: LIBRARY_FRESH_DAYS.includes(saved.freshDays as FreshDays)
        ? (saved.freshDays as FreshDays)
        : DEFAULT_LIBRARY.freshDays,
      maxMb:
        typeof saved.maxMb === 'number' && saved.maxMb >= 50 && saved.maxMb <= 10_000
          ? Math.round(saved.maxMb)
          : DEFAULT_LIBRARY.maxMb
    }
  }
  const freshSince = (): number => now() - settings().freshDays * DAY

  const entry = (r: Record<string, unknown>): LibraryEntry => ({
    id: String(r.id),
    url: String(r.url),
    title: String(r.title),
    why: String(r.why),
    readAt: Number(r.read_at),
    size: Number(r.size)
  })

  /** Removes the longest unused pages until the library fits. */
  function fit(): void {
    const max = settings().maxMb * 1024 * 1024
    let { bytes } = lib.stats()
    if (bytes <= max) return
    const rows = db.prepare('select id, size from web_pages order by used_at asc').all() as {
      id: string
      size: number
    }[]
    for (const row of rows) {
      if (bytes <= max) break
      db.prepare('delete from web_pages where id = ?').run(row.id)
      bytes -= row.size
    }
  }

  const lib: WebLibrary = {
    settings,
    setSettings(next) {
      const merged = { ...settings(), ...next }
      setMeta(db, SETTINGS_KEY, merged)
      // Off: nothing is kept or used; what's there stays until the user clears it.
      fit()
      return settings()
    },

    keep(page, why) {
      if (!settings().on) return
      const text = page.text.slice(0, LIBRARY_PAGE_CHARS)
      if (text.trim().length < 50) return
      const url = normalUrl(page.url)
      const size = Buffer.byteLength(text) + Buffer.byteLength(page.title) + Buffer.byteLength(why)
      const at = now()
      // A page read again replaces what was kept: the text, and why it was read this time.
      db.prepare('delete from web_pages where url = ?').run(url)
      db.prepare(
        `insert into web_pages (id, url, title, byline, published, why, text, links, size, read_at, used_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        randomUUID(),
        url,
        page.title.slice(0, 300),
        page.byline.slice(0, 200),
        page.published.slice(0, 60),
        why.slice(0, 500),
        text,
        JSON.stringify(page.links.slice(0, 300)),
        size,
        at,
        at
      )
      fit()
    },

    fresh(url) {
      if (!settings().on) return null
      const row = db
        .prepare(
          'select id, url, title, byline, published, text, links, read_at from web_pages where url = ? and read_at >= ?'
        )
        .get(normalUrl(url), freshSince()) as Record<string, unknown> | undefined
      if (!row) return null
      db.prepare('update web_pages set used_at = ? where id = ?').run(now(), row.id as string)
      return {
        url: String(row.url),
        title: String(row.title),
        byline: String(row.byline),
        published: String(row.published),
        text: String(row.text),
        links: parseLinks(row.links),
        readAt: Number(row.read_at)
      }
    },

    search(query, limit = 6) {
      const words = ftsWords(query)
      if (!settings().on || words.length === 0) return []
      const rows = db
        .prepare(
          `select p.id, p.url, p.title, p.why, p.read_at, p.size,
                  snippet(web_pages_fts, 2, '', '', ' … ', 24) as snippet
           from web_pages_fts join web_pages p on p.rowid = web_pages_fts.rowid
           where web_pages_fts match ?
           order by bm25(web_pages_fts, 5.0, 3.0, 1.0)
           limit ?`
        )
        .all(words.join(' '), limit * 3) as Record<string, unknown>[]
      const since = freshSince()
      const hits = rows.map((r) => ({
        ...entry(r),
        snippet: String(r.snippet).replace(/\s+/g, ' ').trim(),
        old: Number(r.read_at) < since
      }))
      const shown = [...hits.filter((h) => !h.old), ...hits.filter((h) => h.old)].slice(0, limit)
      const touch = db.prepare('update web_pages set used_at = ? where id = ?')
      for (const h of shown) touch.run(now(), h.id)
      return shown
    },

    list(options = {}) {
      const limit = Math.max(1, Math.min(500, options.limit ?? 100))
      const words = ftsWords(options.query ?? '')
      const rows = words.length
        ? (db
            .prepare(
              `select p.id, p.url, p.title, p.why, p.read_at, p.size
               from web_pages_fts join web_pages p on p.rowid = web_pages_fts.rowid
               where web_pages_fts match ? order by p.read_at desc limit ?`
            )
            .all(words.join(' '), limit) as Record<string, unknown>[])
        : (db
            .prepare(
              'select id, url, title, why, read_at, size from web_pages order by read_at desc limit ?'
            )
            .all(limit) as Record<string, unknown>[])
      return rows.map(entry)
    },

    remove(id) {
      db.prepare('delete from web_pages where id = ?').run(id)
    },

    clear() {
      db.exec('delete from web_pages')
    },

    stats() {
      const row = db
        .prepare('select count(*) as pages, coalesce(sum(size), 0) as bytes from web_pages')
        .get() as { pages: number; bytes: number }
      return { pages: Number(row.pages), bytes: Number(row.bytes) }
    }
  }
  return lib
}

/**
 * Whether an address may go in the library: a public web address, not this
 * laptop, the home network, or a name that only means something on it.
 */
export function publicAddress(url: string): boolean {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return false
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
  if (u.username || u.password) return false
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!host.includes('.') && !host.includes(':')) return false
  if (/\.(local|localhost|internal|lan|home|corp|intranet|test|invalid|home\.arpa)$/.test(host))
    return false
  if (host === 'localhost') return false
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    return !(
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    )
  }
  if (host.includes(':')) return !/^(::1?|fe[89ab]|f[cd]|::ffff:)/.test(host)
  return true
}
