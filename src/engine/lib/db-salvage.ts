/**
 * Rescue what is still readable from a damaged database (decisions §85.4),
 * used only when no backup passes its check. The file's pages are read
 * directly, without trusting SQLite's links. The approach is the one behind
 * SQLite's own `.recover`, written here from the file format.
 *
 * A damaged copy can mix two versions of the file: a tree can link to a page
 * that holds another table's rows. So a leaf page is taken for a table only
 * when at least 90% of its rows fit that table's columns. Leaf pages no tree
 * claimed go to the one table they fit, and are otherwise left out.
 */
import type { DatabaseSync } from 'node:sqlite'

type Value = null | number | bigint | string | Uint8Array
type Row = Value[]

interface Column {
  name: string
  type: string
  notnull: number
  dflt_value: string | null
  pk: number
}

/** What came back, per table, for the notice. */
export interface SalvageReport {
  tables: { name: string; rows: number; damaged: boolean }[]
  /** Rows found on loose pages that fit no single table: left in the damaged file. */
  unplaced: number
  /** Rows that would not insert for a reason other than being an older copy. */
  failed: number
  /** Rows dropped because the row they belong to (a task, a list) was lost. */
  orphaned: number
}

const FIT_SHARE = 0.9
const utf8 = new TextDecoder('utf-8', { fatal: true })

class BadPage extends Error {}

function varint(b: Uint8Array, i: number): [number, number] {
  let v = 0
  for (let k = 0; k < 8; k++) {
    const c = b[i + k]
    if (c === undefined) throw new BadPage()
    v = v * 128 + (c & 0x7f)
    if (c < 0x80) return [v, i + k + 1]
  }
  const last = b[i + 8]
  if (last === undefined) throw new BadPage()
  return [v * 256 + last, i + 9]
}

/** A rowid can be any 64-bit integer. */
function varintBig(b: Uint8Array, i: number): [bigint, number] {
  let v = 0n
  for (let k = 0; k < 8; k++) {
    const c = b[i + k]
    if (c === undefined) throw new BadPage()
    v = (v << 7n) | BigInt(c & 0x7f)
    if (c < 0x80) return [BigInt.asIntN(64, v), i + k + 1]
  }
  const last = b[i + 8]
  if (last === undefined) throw new BadPage()
  return [BigInt.asIntN(64, (v << 8n) | BigInt(last)), i + 9]
}

function u16(b: Uint8Array, i: number): number {
  if (i + 2 > b.length) throw new BadPage()
  return (b[i] << 8) | b[i + 1]
}

function u32(b: Uint8Array, i: number): number {
  if (i + 4 > b.length) throw new BadPage()
  return ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3]
}

function isBlank(b: Uint8Array): boolean {
  for (let i = 0; i < b.length; i++) if (b[i] !== 0) return false
  return true
}

/** One record's values, from SQLite's record format. */
function record(b: Uint8Array): Row {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const [headerSize, start] = varint(b, 0)
  const types: number[] = []
  let i = start
  while (i < headerSize) {
    const [t, next] = varint(b, i)
    types.push(t)
    i = next
  }
  const out: Row = []
  let j = headerSize
  const need = (w: number): void => {
    if (j + w > b.length) throw new BadPage()
  }
  for (const t of types) {
    if (t === 0) out.push(null)
    else if (t >= 1 && t <= 6) {
      const w = [0, 1, 2, 3, 4, 6, 8][t]
      need(w)
      if (w === 8) {
        const big = view.getBigInt64(j)
        out.push(
          big >= BigInt(Number.MIN_SAFE_INTEGER) && big <= BigInt(Number.MAX_SAFE_INTEGER)
            ? Number(big)
            : big
        )
      } else {
        let v = 0
        for (let k = 0; k < w; k++) v = v * 256 + b[j + k]
        if (b[j] & 0x80) v -= 2 ** (8 * w)
        out.push(v)
      }
      j += w
    } else if (t === 7) {
      need(8)
      out.push(view.getFloat64(j))
      j += 8
    } else if (t === 8 || t === 9) out.push(t - 8)
    else if (t >= 12 && t % 2 === 0) {
      const w = (t - 12) / 2
      need(w)
      out.push(b.slice(j, j + w))
      j += w
    } else if (t >= 13) {
      const w = (t - 13) / 2
      need(w)
      out.push(utf8.decode(b.subarray(j, j + w)))
      j += w
    } else throw new BadPage()
  }
  return out
}

class PageFile {
  readonly pageSize: number
  readonly usable: number
  readonly pages: number

  constructor(readonly data: Uint8Array) {
    const raw = data.length >= 100 ? u16(data, 16) : 0
    const size = raw === 1 ? 65536 : raw
    // Page 1 itself may be blank: then assume SQLite's default size.
    this.pageSize = size >= 512 && (size & (size - 1)) === 0 ? size : 4096
    this.usable = this.pageSize - (size === this.pageSize ? data[20] : 0)
    this.pages = Math.floor(data.length / this.pageSize)
  }

  page(no: number): Uint8Array | null {
    if (no < 1 || no > this.pages) return null
    return this.data.subarray((no - 1) * this.pageSize, no * this.pageSize)
  }

  kind(no: number): number | null {
    const p = this.page(no)
    return p ? p[no === 1 ? 100 : 0] : null
  }

  /** A cell's payload, following its overflow pages; null when one is gone. */
  payload(p: Uint8Array, i: number, size: number): Uint8Array | null {
    const U = this.usable
    const X = U - 35
    if (size <= X) {
      if (i + size > p.length) throw new BadPage()
      return p.subarray(i, i + size)
    }
    const M = Math.floor(((U - 12) * 32) / 255) - 23
    const K = M + ((size - M) % (U - 4))
    const local = K <= X ? K : M
    if (i + local + 4 > p.length) throw new BadPage()
    const out = new Uint8Array(size)
    out.set(p.subarray(i, i + local), 0)
    let filled = local
    let next = u32(p, i + local)
    const seen = new Set<number>()
    while (filled < size) {
      if (seen.has(next)) return null
      seen.add(next)
      const q = this.page(next)
      if (!q || isBlank(q)) return null
      const take = Math.min(U - 4, size - filled)
      out.set(q.subarray(4, 4 + take), filled)
      filled += take
      next = u32(q, 0)
    }
    return out
  }

  /** The rows of one table leaf page; a cell that can't be read is left out. */
  leaf(no: number): Map<bigint, Row> {
    const p = this.page(no)!
    const h = no === 1 ? 100 : 0
    const count = u16(p, h + 3)
    const rows = new Map<bigint, Row>()
    for (let k = 0; k < count; k++) {
      try {
        const off = u16(p, h + 8 + 2 * k)
        const [size, i] = varint(p, off)
        const [rowid, j] = varintBig(p, i)
        const body = this.payload(p, j, size)
        if (body) rows.set(rowid, record(body))
      } catch {
        // This cell is damaged; the others may not be.
      }
    }
    return rows
  }

  /** The child pages of an interior table page. */
  children(no: number): number[] {
    const p = this.page(no)!
    const h = no === 1 ? 100 : 0
    const count = u16(p, h + 3)
    const out: number[] = []
    for (let k = 0; k < count; k++) out.push(u32(p, u16(p, h + 12 + 2 * k)))
    out.push(u32(p, h + 8))
    return out
  }

  /**
   * Every row of the tree rooted at `root`. A page that is blank or not a
   * table page counts as damaged; a leaf whose rows don't fit `columns` is
   * someone else's and is left for its owner.
   */
  walk(
    root: number,
    visited: Set<number>,
    columns: Column[] | null
  ): { rows: Map<bigint, Row>; damaged: number } {
    const rows = new Map<bigint, Row>()
    let damaged = 0
    const stack = [root]
    while (stack.length) {
      const no = stack.pop()!
      if (visited.has(no)) continue
      const kind = this.kind(no)
      if (kind !== 5 && kind !== 13) {
        visited.add(no)
        damaged++
        continue
      }
      try {
        if (kind === 5) {
          const children = this.children(no)
          visited.add(no)
          stack.push(...children)
        } else {
          const found = this.leaf(no)
          if (columns && found.size && !pageFits(found, columns)) continue
          visited.add(no)
          for (const [k, v] of found) if (!rows.has(k)) rows.set(k, v)
        }
      } catch {
        visited.add(no)
        damaged++
      }
    }
    return { rows, damaged }
  }
}

/**
 * Does this row look like one of this table's? No more values than columns
 * (a column added later is missing from older rows), each value's type
 * matching the declared type, and no NOT NULL column empty (except an
 * INTEGER PRIMARY KEY, which is the rowid).
 */
function fits(values: Row, columns: Column[]): boolean {
  if (!values.length || values.length > columns.length) return false
  return values.every((v, i) => {
    const c = columns[i]
    const decl = c.type.toUpperCase()
    if (v === null) return !c.notnull || (c.pk > 0 && decl.includes('INT'))
    const integer = typeof v === 'bigint' || (typeof v === 'number' && Number.isInteger(v))
    if (decl.includes('INT') && !integer) return false
    if (['CHAR', 'CLOB', 'TEXT'].some((k) => decl.includes(k)) && typeof v !== 'string')
      return false
    if (['REAL', 'FLOA', 'DOUB'].some((k) => decl.includes(k)) && !integer && typeof v !== 'number')
      return false
    return true
  })
}

function pageFits(rows: Map<bigint, Row>, columns: Column[]): boolean {
  if (!rows.size) return false
  let fit = 0
  for (const r of rows.values()) if (fits(r, columns)) fit++
  return fit >= FIT_SHARE * rows.size
}

function isSchemaRow(r: Row): boolean {
  return r.length === 5 && ['table', 'index', 'view', 'trigger'].includes(r[0] as string)
}

function quote(name: string): string {
  return `"${name.replace(/"/g, '""')}"`
}

/**
 * Read the damaged file's bytes and put every row that can be read into
 * `out`, which already has the app's tables (made by its migrations).
 */
export function salvageInto(data: Uint8Array, out: DatabaseSync): SalvageReport {
  const file = new PageFile(data)
  const visited = new Set<number>()

  // The damaged file's own schema: each table's root page.
  const roots = new Map<string, number>()
  try {
    for (const r of file.walk(1, visited, null).rows.values())
      if (r.length >= 5 && r[0] === 'table' && typeof r[1] === 'string' && typeof r[3] === 'number')
        roots.set(r[1], r[3])
  } catch {
    // No schema: every page is a loose page.
  }

  const objects = out
    .prepare(
      `select name, sql from sqlite_master where type = 'table' and name not like 'sqlite_%'`
    )
    .all() as { name: string; sql: string }[]
  const virtual = objects.filter((o) => /virtual\s+table/i.test(o.sql)).map((o) => o.name)
  const tables = objects
    .map((o) => o.name)
    .filter((n) => !virtual.includes(n) && !virtual.some((v) => n.startsWith(`${v}_`)))

  const found = new Map<string, { rows: Map<bigint, Row>; columns: Column[]; damaged: number }>()
  for (const name of tables) {
    const columns = out.prepare(`pragma table_info(${quote(name)})`).all() as unknown as Column[]
    const root = roots.get(name)
    const walked = root
      ? file.walk(root, visited, columns)
      : { rows: new Map<bigint, Row>(), damaged: 1 }
    found.set(name, { rows: walked.rows, columns, damaged: walked.damaged })
  }

  // The other trees (search indexes' own tables and SQLite's) are walked only so
  // their pages aren't taken for loose ones; their rows are rebuilt, not read.
  for (const [name, root] of roots)
    if (!found.has(name)) {
      try {
        file.walk(root, visited, null)
      } catch {
        // Nothing to keep from it.
      }
    }

  // Leaf pages no tree took: to the one table their rows fit, else left out.
  let unplaced = 0
  for (let no = 1; no <= file.pages; no++) {
    if (visited.has(no) || file.kind(no) !== 13) continue
    let rows: Map<bigint, Row>
    try {
      rows = file.leaf(no)
    } catch {
      continue
    }
    if (!rows.size) continue
    const schemaCopy = [...rows.values()].every(isSchemaRow)
    const owners = schemaCopy ? [] : tables.filter((n) => pageFits(rows, found.get(n)!.columns))
    if (owners.length === 1) {
      const target = found.get(owners[0])!.rows
      for (const [k, v] of rows) if (!target.has(k)) target.set(k, v)
    } else unplaced += rows.size
  }

  const report: SalvageReport = { tables: [], unplaced, failed: 0, orphaned: 0 }
  out.exec('pragma foreign_keys = off')
  out.exec('begin')
  for (const name of tables) {
    const { rows, columns, damaged } = found.get(name)!
    // A column added later reads as its default in older rows, as in SQLite.
    const defaults = columns.map((c) =>
      c.dflt_value === null
        ? null
        : ((out.prepare(`select ${c.dflt_value} as v`).get() as { v: Value }).v ?? null)
    )
    const aliasIndex =
      columns.filter((c) => c.pk > 0).length === 1
        ? columns.findIndex((c) => c.pk > 0 && c.type.toUpperCase() === 'INTEGER')
        : -1
    const insert = out.prepare(
      `insert into ${quote(name)} (rowid, ${columns.map((c) => quote(c.name)).join(', ')}) values (?${', ?'.repeat(columns.length)})`
    )
    let back = 0
    for (const [rowid, raw] of rows) {
      const values: Value[] = [...raw.slice(0, columns.length), ...defaults.slice(raw.length)]
      if (aliasIndex >= 0 && values[aliasIndex] === null) values[aliasIndex] = rowid
      try {
        insert.run(rowid, ...values)
        back++
      } catch (error) {
        // A UNIQUE clash is an older copy of a row already back; anything else counts.
        if (!/UNIQUE|PRIMARY KEY/i.test(String((error as Error).message))) report.failed++
      }
    }
    report.tables.push({ name, rows: back, damaged: damaged > 0 })
  }
  out.exec('commit')

  // A row whose parent was lost (a message without its task) can't be used: drop it.
  // Dropping a task can leave its own children without a parent, so look again.
  for (let round = 0; round < 10; round++) {
    const broken = out.prepare('pragma foreign_key_check').all() as {
      table: string
      rowid: number | bigint | null
    }[]
    if (!broken.length) break
    out.exec('begin')
    for (const v of broken) {
      if (v.rowid === null) continue
      const gone = out.prepare(`delete from ${quote(v.table)} where rowid = ?`).run(v.rowid)
      if (!gone.changes) continue
      report.orphaned++
      const entry = report.tables.find((t) => t.name === v.table)
      if (entry) entry.rows--
    }
    out.exec('commit')
  }
  for (const v of virtual) out.exec(`insert into ${quote(v)}(${quote(v)}) values ('rebuild')`)
  return report
}
