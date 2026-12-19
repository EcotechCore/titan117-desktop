/**
 * App notes (decisions §100.2, ideas from freefall's `app_notes.py`, MIT): short
 * instructions the user wants followed in one app or on one site only, for example
 * "In Outlook, sign emails with 'Best, Dani'".
 *
 * - Only the user writes them: the window's own route is the one way in. No tool, page,
 *   screen or remote command adds one (Titan may offer one after a task; the user saves it).
 * - A note reaches the model only while its app is the task's app (the approved plan's
 *   apps, or the app the request names) or its site is the page Titan's browser is on.
 * - At most 10 notes an app and 300 characters a note; one that looks like a key or a
 *   password isn't saved. They never change the safety rules: the prompt says so, and the
 *   permission layer doesn't read them.
 * - Local only: no sync route, team package or remote command reads them (§95).
 */
import { randomUUID } from 'node:crypto'

import type { Db } from './lib/db'
import { looksSecret } from './redact'

export const MAX_NOTES_PER_APP = 10
export const MAX_NOTE_CHARS = 300
const MAX_LABEL = 80

export interface AppNote {
  id: string
  /** How apps are compared: "outlook", or a site's host ("github.com"). */
  app: string
  /** The name as the user wrote it: "Outlook", "github.com". */
  label: string
  text: string
  createdAt: number
  updatedAt: number
}

export class AppNoteError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AppNoteError'
  }
}

/** A site, when the name is an address or a bare domain: its host without "www.". */
export function siteKey(name: string): string | null {
  const raw = name.trim().toLowerCase()
  // A program ("outlook.exe") is an app, not a site.
  if (!raw || /\s/.test(raw) || /\.(exe|app|lnk)$/.test(raw)) return null
  let host: string
  try {
    host = /^[a-z][a-z0-9+.-]*:\/\//.test(raw) ? new URL(raw).hostname : raw.split(/[/?#]/)[0]
  } catch {
    return null
  }
  host = host.replace(/^www\./, '').replace(/:\d+$/, '')
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null
}

/**
 * How app names are compared: case, spaces and a trailing ".exe" don't matter
 * ("Outlook", "OUTLOOK.EXE"); otherwise exact, so "Mail" never reaches "Mailspring".
 * A site is compared by its host.
 */
export function appKey(name: string): string {
  const site = siteKey(name)
  if (site) return site
  return name
    .trim()
    .toLowerCase()
    .replace(/\.(exe|app)$/, '')
    .replace(/\s+/g, ' ')
}

/** Words that mark a password or key in a note ("password", "api key", "token"…). */
const SECRET_WORDS = /\b(password|passcode|passwort|parol[aă]|pin code|api[ -]?key|secret|token)\b/i
/** A card number: 13 to 19 digits, spaces or dashes between. */
const CARD = /\b\d(?:[ -]?\d){12,18}\b/

/** True when a note or preference looks like it holds a key, a password or a card number. */
export function looksLikeSecret(text: string): boolean {
  return looksSecret(text) || SECRET_WORDS.test(text) || CARD.test(text)
}

function checkNote(text: unknown): string {
  if (typeof text !== 'string' || !text.trim()) throw new AppNoteError('Write the note first.')
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length > MAX_NOTE_CHARS)
    throw new AppNoteError(`A note is at most ${MAX_NOTE_CHARS} characters.`)
  if (looksLikeSecret(clean))
    throw new AppNoteError(
      'That looks like a password or a key, so it isn’t saved. Keep passwords with the logins on the Recordings screen, and keys in Settings → Models and keys.'
    )
  return clean
}

function checkLabel(label: unknown): string {
  if (typeof label !== 'string' || !label.trim())
    throw new AppNoteError('Which app or site is it for?')
  const clean = label.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL)
  if (!appKey(clean)) throw new AppNoteError('Which app or site is it for?')
  return clean
}

type Row = Record<string, unknown>

function toNote(r: Row): AppNote {
  return {
    id: r.id as string,
    app: r.app as string,
    label: r.label as string,
    text: r.text as string,
    createdAt: r.created_at as number,
    updatedAt: r.updated_at as number
  }
}

export interface AppNoteStore {
  list(): AppNote[]
  /** The notes for these apps and sites (any name or address), grouped by app. */
  forApps(names: string[]): { app: string; notes: string[] }[]
  add(input: { app: unknown; text: unknown }): AppNote
  update(id: string, patch: { text?: unknown }): AppNote
  remove(id: string): void
}

export function createAppNoteStore(
  db: Db,
  onChange: () => void = () => undefined,
  now: () => number = Date.now
): AppNoteStore {
  const get = (id: string): AppNote | null => {
    const row = db.prepare('select * from app_notes where id = ?').get(id) as Row | undefined
    return row ? toNote(row) : null
  }
  return {
    list() {
      return (
        db
          .prepare('select * from app_notes order by label collate nocase, created_at')
          .all() as Row[]
      ).map(toNote)
    },

    forApps(names) {
      const keys = [...new Set(names.map(appKey).filter(Boolean))]
      const out: { app: string; notes: string[] }[] = []
      for (const key of keys) {
        const rows = (
          db
            .prepare('select * from app_notes where app = ? order by created_at limit ?')
            .all(key, MAX_NOTES_PER_APP) as Row[]
        ).map(toNote)
        if (rows.length) out.push({ app: rows[0].label, notes: rows.map((n) => n.text) })
      }
      return out
    },

    add(input) {
      const label = checkLabel(input.app)
      const text = checkNote(input.text)
      const app = appKey(label)
      const count = (
        db.prepare('select count(*) as n from app_notes where app = ?').get(app) as { n: number }
      ).n
      if (count >= MAX_NOTES_PER_APP)
        throw new AppNoteError(
          `${label} already has ${MAX_NOTES_PER_APP} notes. Delete one or join two first.`
        )
      const id = randomUUID()
      const at = now()
      db.prepare(
        'insert into app_notes (id, app, label, text, created_at, updated_at) values (?, ?, ?, ?, ?, ?)'
      ).run(id, app, label, text, at, at)
      onChange()
      return get(id)!
    },

    update(id, patch) {
      const current = get(id)
      if (!current) throw new AppNoteError('No such note.')
      const text = patch.text === undefined ? current.text : checkNote(patch.text)
      db.prepare('update app_notes set text = ?, updated_at = ? where id = ?').run(text, now(), id)
      onChange()
      return get(id)!
    },

    remove(id) {
      db.prepare('delete from app_notes where id = ?').run(id)
      onChange()
    }
  }
}

/**
 * Which apps and sites a task is in, for its notes: the approved plan's apps, the
 * installed apps its request names, and the sites Titan's browser opened in it.
 */
export function taskAppNames(input: {
  /** The apps of the approved plan (computer use). */
  planApps: string[]
  /** The user's own request. */
  request: string
  /** Every app or site the user has notes for, as they wrote it. */
  noted: string[]
  /** Addresses Titan's browser opened in this task. */
  urls: string[]
}): string[] {
  const names = [...input.planApps]
  const said = ` ${input.request.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, ' ')} `
  for (const label of input.noted) {
    const key = appKey(label)
    if (key && said.includes(` ${key} `)) names.push(label)
  }
  for (const url of input.urls) {
    // "mail.google.com" also has the notes written for "google.com".
    const parts = siteKey(url)?.split('.') ?? []
    for (let i = 0; i + 2 <= parts.length; i++) names.push(parts.slice(i).join('.'))
  }
  return names
}
