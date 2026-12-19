// A damaged titan117.db (decisions §85): checked at start, set aside, and
// brought back from the newest good backup, or started empty when there is none.
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import {
  BACKUP_EVERY_MS,
  DB_FILE,
  backupDb,
  checkDb,
  dismissRecoveryNotice,
  listBackups,
  maybeBackup,
  migrate,
  openDataDb,
  recoveryNotice,
  type Db
} from '../src/engine/lib/db'
import { salvageInto } from '../src/engine/lib/db-salvage'
import { recoveryText } from '../src/renderer/src/data-recovery-lib'
import { call, testEngine } from './helpers'

const PAGE = 4096
const DAY = BACKUP_EVERY_MS
const T0 = Date.UTC(2026, 11, 10, 9, 0, 0)

const dirs: string[] = []
function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'titan-db-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** Enough tasks and messages to fill a few hundred pages. */
function addTasks(db: Db, prefix: string, count: number): void {
  const task = db.prepare(
    `insert into tasks (id, title, agent, model, status, created_at, updated_at)
     values (?, ?, 'titan', 'm', 'done', 0, 0)`
  )
  const message = db.prepare(
    'insert into messages (id, task_id, seq, message, created_at) values (?, ?, 0, ?, 0)'
  )
  db.exec('begin')
  for (let i = 0; i < count; i++) {
    task.run(`${prefix}${i}`, `Task ${prefix}${i}`)
    message.run(`${prefix}m${i}`, `${prefix}${i}`, 'x'.repeat(600))
  }
  db.exec('commit')
}

function taskCount(db: Db, prefix: string): number {
  return (
    db.prepare('select count(*) as n from tasks where id like ?').get(`${prefix}%`) as { n: number }
  ).n
}

/** What happened on 28 Nov 2026: one block of pages that never reached the disk, all zeros. */
function zeroPages(file: string, first: number, count: number): void {
  const bytes = readFileSync(file)
  bytes.fill(0, (first - 1) * PAGE, Math.min(bytes.length, (first - 1 + count) * PAGE))
  writeFileSync(file, bytes)
}

function close(db: Db): void {
  // The last connection closing writes the WAL back and removes it.
  db.close()
}

type Snapshot = Record<string, Record<string, string>>

/** Every row of every ordinary table, by rowid. */
function snapshot(db: Db): Snapshot {
  const names = (
    db
      .prepare(
        `select name, sql from sqlite_master where type = 'table' and name not like 'sqlite_%'`
      )
      .all() as { name: string; sql: string }[]
  ).filter((t) => !/virtual/i.test(t.sql) && !/_(data|idx|docsize|config|content)$/.test(t.name))
  const out: Snapshot = {}
  for (const { name } of names) {
    out[name] = {}
    for (const row of db.prepare(`select rowid as _rowid, * from "${name}"`).all() as Record<
      string,
      unknown
    >[]) {
      const { _rowid, ...rest } = row
      out[name][String(_rowid)] = JSON.stringify(rest, (_k, v) =>
        typeof v === 'bigint'
          ? String(v)
          : v instanceof Uint8Array
            ? Buffer.from(v).toString('hex')
            : v
      )
    }
  }
  return out
}

/** Nothing invented: every row in `back` is a row of `before`, unchanged. */
function expectSubset(back: Snapshot, before: Snapshot): void {
  for (const [table, rows] of Object.entries(back))
    for (const [rowid, row] of Object.entries(rows)) {
      if (table === 'meta') continue
      expect({ table, rowid, row }).toEqual({ table, rowid, row: before[table]?.[rowid] })
    }
}

/** A fresh database with the app's tables, and the damaged bytes read into it. */
function salvageOf(file: string): { db: Db; report: ReturnType<typeof salvageInto> } {
  const db = new DatabaseSync(':memory:')
  migrate(db)
  const report = salvageInto(readFileSync(file), db)
  return { db, report }
}

/** The pages an interior table page links to. */
function childPages(file: string, page: number): number[] {
  const bytes = readFileSync(file)
  const p = bytes.subarray((page - 1) * PAGE, page * PAGE)
  if (p[0] !== 5) return []
  const out: number[] = []
  for (let k = 0; k < p.readUInt16BE(3); k++) out.push(p.readUInt32BE(p.readUInt16BE(12 + 2 * k)))
  out.push(p.readUInt32BE(8))
  return out
}

function rootPage(db: Db, table: string): number {
  return (
    db.prepare('select rootpage from sqlite_master where name = ?').get(table) as {
      rootpage: number
    }
  ).rootpage
}

describe('a damaged database (decisions §85)', () => {
  it('opens a healthy database as it is, with no notice', () => {
    const dir = folder()
    const first = openDataDb(dir)
    addTasks(first.db, 'a', 50)
    close(first.db)
    const again = openDataDb(dir)
    expect(again.recovery).toBeNull()
    expect(taskCount(again.db, 'a')).toBe(50)
    expect(recoveryNotice(again.db)).toBeNull()
    close(again.db)
  })

  it('sets the damaged file aside and reads back what it can when there is no backup', () => {
    const dir = folder()
    const first = openDataDb(dir)
    addTasks(first.db, 'a', 400)
    const before = snapshot(first.db)
    const messagesRoot = rootPage(first.db, 'messages')
    close(first.db)
    const file = join(dir, DB_FILE)
    // Every other leaf page of the messages table never reached the disk.
    for (const [i, leaf] of childPages(file, messagesRoot).entries())
      if (i % 2 === 0) zeroPages(file, leaf, 1)
    const damagedBytes = readFileSync(file)

    const opened = openDataDb(dir, () => T0)
    expect(opened.recovery).not.toBeNull()
    const recovery = opened.recovery!
    expect(recovery.restoredFrom).toBeNull()
    expect(recovery.problem).toMatch(/malformed|corrupt|page|tree/i)
    // Never deleted: the damaged file is kept byte for byte.
    expect(readFileSync(recovery.damagedFile).equals(damagedBytes)).toBe(true)
    expect(recovery.damagedFile).toMatch(/titan117\.damaged-20261210-090000-000\.db$/)
    // The rows on intact pages came back exactly; the ones on blank pages didn't.
    expect(checkDb(opened.db)).toBeNull()
    const messages = (
      opened.db.prepare('select count(*) as n from messages').get() as { n: number }
    ).n
    expect(messages).toBeGreaterThan(100)
    expect(messages).toBeLessThan(400)
    expectSubset(snapshot(opened.db), before)
    const entry = recovery.salvaged!.tables.find((t) => t.name === 'messages')!
    expect(entry).toEqual({ name: 'messages', rows: messages, damaged: true })
    expect(recovery.salvaged!.failed).toBe(0)
    expect(recoveryNotice(opened.db)).toEqual(recovery)
    // Once dismissed, the next start says nothing.
    dismissRecoveryNotice(opened.db)
    close(opened.db)
    const next = openDataDb(dir)
    expect(next.recovery).toBeNull()
    expect(recoveryNotice(next.db)).toBeNull()
    close(next.db)
  })

  it('restores the newest backup that passes its check', () => {
    const dir = folder()
    const first = openDataDb(dir)
    addTasks(first.db, 'old', 300)
    backupDb(first.db, dir, T0)
    addTasks(first.db, 'mid', 20)
    const newer = backupDb(first.db, dir, T0 + DAY)
    addTasks(first.db, 'lost', 20)
    close(first.db)
    // The newest backup was damaged by the same shutdown: the older one is used.
    zeroPages(newer, 10, 40)
    zeroPages(join(dir, DB_FILE), 30, 80)

    const opened = openDataDb(dir, () => T0 + 3 * DAY)
    const recovery = opened.recovery!
    expect(recovery.restoredFrom).toEqual({
      file: join(dir, 'titan117.backup-20261210-090000-000.db'),
      takenAt: T0
    })
    expect(checkDb(opened.db)).toBeNull()
    expect(taskCount(opened.db, 'old')).toBe(300)
    expect(taskCount(opened.db, 'mid')).toBe(0)
    expect(taskCount(opened.db, 'lost')).toBe(0)
    expect(existsSync(recovery.damagedFile)).toBe(true)
    // The backups are left as they were.
    expect(listBackups(dir).map((b) => b.takenAt)).toEqual([T0 + DAY, T0])
    close(opened.db)
  })

  it('restores the newest backup when it is good', () => {
    const dir = folder()
    const first = openDataDb(dir)
    addTasks(first.db, 'kept', 300)
    backupDb(first.db, dir, T0)
    addTasks(first.db, 'lost', 5)
    close(first.db)
    zeroPages(join(dir, DB_FILE), 20, 100)

    const opened = openDataDb(dir, () => T0 + DAY)
    expect(opened.recovery?.restoredFrom?.takenAt).toBe(T0)
    expect(taskCount(opened.db, 'kept')).toBe(300)
    expect(taskCount(opened.db, 'lost')).toBe(0)
    // New work lands in the restored database.
    addTasks(opened.db, 'new', 3)
    close(opened.db)
    const again = openDataDb(dir)
    expect(again.recovery).toBeNull()
    expect(taskCount(again.db, 'new')).toBe(3)
    close(again.db)
  })

  it('treats a file that is not a database at all as damaged', () => {
    const dir = folder()
    writeFileSync(join(dir, DB_FILE), Buffer.alloc(8 * PAGE, 7))
    const opened = openDataDb(dir, () => T0)
    expect(opened.recovery?.restoredFrom).toBeNull()
    expect(checkDb(opened.db)).toBeNull()
    close(opened.db)
  })
})

describe('rolling backups (decisions §85)', () => {
  it('keeps the last three', () => {
    const dir = folder()
    const { db } = openDataDb(dir)
    for (let i = 0; i < 5; i++) {
      addTasks(db, `b${i}-`, 1)
      backupDb(db, dir, T0 + i * DAY)
    }
    expect(listBackups(dir).map((b) => b.takenAt)).toEqual([
      T0 + 4 * DAY,
      T0 + 3 * DAY,
      T0 + 2 * DAY
    ])
    expect(readdirSync(dir).filter((n) => n.endsWith('.partial'))).toEqual([])
    close(db)
  })

  it('takes one a day, only when something changed', () => {
    const dir = folder()
    const { db } = openDataDb(dir)
    addTasks(db, 'a', 5)
    const now = Date.now()
    expect(maybeBackup(db, dir, now).outcome).toBe('taken')
    expect(maybeBackup(db, dir, now + 1000).outcome).toBe('recent')
    // A day later with nothing written: skipped.
    expect(maybeBackup(db, dir, now + DAY).outcome).toBe('unchanged')
    expect(listBackups(dir)).toHaveLength(1)
    addTasks(db, 'b', 1)
    expect(maybeBackup(db, dir, now + DAY).outcome).toBe('taken')
    close(db)
    // After a restart, the file's times say whether anything changed since the newest backup.
    const again = openDataDb(dir)
    expect(maybeBackup(again.db, dir, Date.now() + 3 * DAY).outcome).toBe('unchanged')
    close(again.db)
  })

  it('a backup opens on its own and holds the data', () => {
    const dir = folder()
    const { db } = openDataDb(dir)
    addTasks(db, 'a', 7)
    const file = backupDb(db, dir, T0)
    close(db)
    const copy = new DatabaseSync(file, { readOnly: true })
    expect(checkDb(copy)).toBeNull()
    expect(taskCount(copy, 'a')).toBe(7)
    copy.close()
  })

  it('takes a backup before an update changes the tables', () => {
    const dir = folder()
    const { db } = openDataDb(dir)
    addTasks(db, 'a', 3)
    // As if this database came from the version before the last change to the tables.
    const { user_version } = db.prepare('pragma user_version').get() as { user_version: number }
    db.exec(
      `drop table step_records; drop table step_notes;
       alter table recipes drop column request; alter table recipes drop column ai_ms;
       alter table recipes drop column recording; alter table recipes drop column auto;
       alter table recipe_runs drop column ms; pragma user_version = ${user_version - 1}`
    )
    close(db)
    const again = openDataDb(dir, () => T0)
    expect(listBackups(dir).map((b) => b.takenAt)).toEqual([T0])
    close(again.db)
  })
})

describe('the engine on a damaged database (decisions §85)', () => {
  it('starts on the restored data and tells the window, in plain words', async () => {
    const dir = folder()
    const first = openDataDb(dir)
    addTasks(first.db, 'kept', 300)
    backupDb(first.db, dir, T0)
    close(first.db)
    zeroPages(join(dir, DB_FILE), 30, 80)

    const engine = await testEngine({ dataDir: dir })
    try {
      const state = await call(engine, 'GET', '/v1/state')
      expect(state.status).toBe(200)
      expect(taskCount(engine.parts.db, 'kept')).toBe(300)
      const { body } = await call(engine, 'GET', '/v1/data-recovery')
      expect(body.recovery.restoredFrom.takenAt).toBe(T0)
      const text = recoveryText(body.recovery)
      expect(text.title).toBe('Your data was restored from a backup.')
      expect(text.body).toContain(body.recovery.damagedFile)
      expect(text.body).not.toMatch(/Something went wrong/)
      // Dismissed once, gone for good.
      expect((await call(engine, 'DELETE', '/v1/data-recovery')).status).toBe(200)
      expect((await call(engine, 'GET', '/v1/data-recovery')).body.recovery).toBeNull()
    } finally {
      await engine.close()
    }
  })

  it("says what it read back, table by table, in the app's words", () => {
    const text = recoveryText({
      at: T0,
      problem: 'database disk image is malformed',
      damagedFile: 'C:\\data\\titan117.damaged-20261210-090000-000.db',
      restoredFrom: null,
      salvaged: {
        tables: [
          { name: 'tasks', rows: 6, damaged: true },
          { name: 'messages', rows: 30, damaged: false },
          { name: 'activity', rows: 1, damaged: false },
          { name: 'memories', rows: 0, damaged: true },
          { name: 'meta', rows: 4, damaged: false }
        ],
        unplaced: 0,
        failed: 0,
        orphaned: 0
      }
    })
    expect(text.title).toBe('Titan117 read back what it could.')
    expect(text.body).toContain('6 tasks, 30 messages and 1 activity entry')
    expect(text.body).toContain('Some tasks and memories were on the damaged part')
    expect(text.body).not.toContain('meta')
  })

  it('says it started empty when there was no backup', () => {
    const text = recoveryText({
      at: T0,
      problem: 'database disk image is malformed',
      damagedFile: 'C:\\data\\titan117.damaged-20261210-090000-000.db',
      restoredFrom: null
    })
    expect(text.title).toBe('Titan117 started with empty data.')
    expect(text.body).toContain('no backup')
    expect(text.body).toContain('titan117.damaged-20261210-090000-000.db')
  })
})

describe('reading back a damaged file with no backup (decisions §85.4)', () => {
  it('brings back every row of an undamaged file exactly', () => {
    const dir = folder()
    const { db } = openDataDb(dir)
    addTasks(db, 'a', 200)
    db.prepare(
      `insert into memories (id, scope, kind, text, source, created_at, updated_at)
       values ('m1', 'shared', 'fact', 'The company sells blue widgets', 'user', 1, 1)`
    ).run()
    db.prepare(`insert into errors (id, at, source, message) values ('e1', 5, 'engine', 'x')`).run()
    const before = snapshot(db)
    close(db)

    const { db: out, report } = salvageOf(join(dir, DB_FILE))
    expect(snapshot(out)).toEqual(before)
    expect(report).toMatchObject({ unplaced: 0, failed: 0, orphaned: 0 })
    // The search index is rebuilt.
    expect(
      out.prepare(`select count(*) as n from memories_fts where memories_fts match 'widgets'`).get()
    ).toEqual({ n: 1 })
    expect(checkDb(out)).toBeNull()
    out.close()
  })

  it('takes a page linked into the wrong table only for the table it fits', () => {
    const dir = folder()
    const { db } = openDataDb(dir)
    addTasks(db, 'a', 200)
    const before = snapshot(db)
    const messagesRoot = rootPage(db, 'messages')
    const errorsRoot = rootPage(db, 'errors')
    close(db)
    // Copy a leaf of messages over the errors table's root, as a mixed-up file does.
    const file = join(dir, DB_FILE)
    const bytes = readFileSync(file)
    const root = bytes.subarray((messagesRoot - 1) * PAGE, messagesRoot * PAGE)
    expect(root[0]).toBe(5)
    const firstCell = root.readUInt16BE(12)
    const leaf = root.readUInt32BE(firstCell)
    bytes.copy(bytes, (errorsRoot - 1) * PAGE, (leaf - 1) * PAGE, leaf * PAGE)
    // And a block of blank pages.
    bytes.fill(0, 60 * PAGE, 90 * PAGE)
    writeFileSync(file, bytes)

    const { db: out } = salvageOf(file)
    const back = snapshot(out)
    expect(Object.keys(back.errors)).toEqual([])
    expectSubset(back, before)
    expect(Object.keys(back.messages).length).toBeGreaterThan(50)
    expect(checkDb(out)).toBeNull()
    out.close()
  })

  it('fills a column added later with its default in older rows', () => {
    const dir = folder()
    const file = join(dir, DB_FILE)
    const db = new DatabaseSync(file)
    // The tables as they were before `tasks.mode` was added.
    migrate(db, undefined, 2)
    db.prepare(
      `insert into tasks (id, title, agent, model, status, created_at, updated_at)
       values ('old', 'Before the change', 'titan', 'm', 'done', 1, 1)`
    ).run()
    migrate(db)
    close(db)

    const { db: out, report } = salvageOf(file)
    expect(out.prepare(`select id, mode from tasks`).all()).toEqual([{ id: 'old', mode: 'normal' }])
    expect(report.failed).toBe(0)
    out.close()
  })

  it('drops a message whose task was lost, and says so', () => {
    const dir = folder()
    const { db } = openDataDb(dir)
    addTasks(db, 'a', 300)
    const tasksRoot = rootPage(db, 'tasks')
    close(db)
    const file = join(dir, DB_FILE)
    // Blank the tasks table's whole tree: its root and everything it links to.
    const bytes = readFileSync(file)
    const pages = [tasksRoot, ...childPages(file, tasksRoot)]
    for (const p of pages) bytes.fill(0, (p - 1) * PAGE, p * PAGE)
    writeFileSync(file, bytes)

    const { db: out, report } = salvageOf(file)
    expect(taskCount(out, 'a')).toBe(0)
    expect((out.prepare('select count(*) as n from messages').get() as { n: number }).n).toBe(0)
    expect(report.orphaned).toBeGreaterThan(0)
    expect(out.prepare('pragma foreign_key_check').all()).toEqual([])
    out.close()
  })
})
