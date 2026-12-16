// Layout v3 (decisions §86.8): the Library. Documents (folders and the files
// read most recently, each with Ask about it), Made by agents (artifacts with
// the agent that made the first version) and Skills (§81: revisions, "Edited
// by you", Try). The lists are worked out in library-lib.ts; the engine adds
// the recent files to GET /v1/documents and who made each artifact to its list.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdirSync, utimesSync, writeFileSync } from 'fs'
import { join } from 'path'

import type { Artifact, DocFolderStatus, DocRecent } from '../src/shared/protocol'
import type { SkillLibraryEntry } from '../src/shared/skill-library'
import { createArtifactStore } from '../src/engine/artifacts'
import { openDb } from '../src/engine/lib/db'
import type { Engine } from '../src/engine/lib/engine'
import {
  askAbout,
  documentCount,
  fileBadge,
  folderCards,
  madeByAgents,
  madeCards,
  recentRows,
  revisionBy,
  shortWhen,
  skillRows
} from '../src/renderer/src/library-lib'
import { call, tempFolder, testEngine, until } from './helpers'

const DAY = 24 * 60 * 60 * 1000

function folderStatus(path: string, over: Partial<DocFolderStatus> = {}): DocFolderStatus {
  return {
    path,
    indexed: true,
    readOnly: true,
    localOnly: false,
    files: 3,
    ok: 3,
    problems: 0,
    scannedPages: 0,
    passages: 9,
    withMeaning: 9,
    progress: null,
    errors: [],
    ...over
  }
}

function recent(file: string, folder: string, modifiedAt: number): DocRecent {
  return { path: `${folder}/${file}`, file, folder, title: '', pages: 1, modifiedAt }
}

function artifact(id: string, madeBy: string | undefined, over: Partial<Artifact> = {}): Artifact {
  return {
    id,
    taskId: null,
    kind: 'document',
    title: id,
    version: 1,
    shareUrl: null,
    ...(madeBy ? { madeBy } : {}),
    createdAt: 1,
    updatedAt: 1,
    ...over
  }
}

function skill(name: string, over: Partial<SkillLibraryEntry> = {}): SkillLibraryEntry {
  return {
    name,
    description: `How to ${name}`,
    source: 'Titan, in the task "x"',
    example: '',
    updatedAt: 1,
    latest: 1,
    addon: false,
    revisions: [{ revision: 1, description: '', source: 'Titan', savedAt: 1 }],
    pins: [],
    ...over
  }
}

describe('Documents', () => {
  it('shows each allowed folder with how many documents were read, or that it is off', () => {
    const cards = folderCards(
      ['C:\\Work\\Contracts', 'C:\\Work\\Invoices', 'C:\\Work\\Photos', 'C:\\Work\\New'],
      [
        folderStatus('C:\\Work\\Contracts', { ok: 18 }),
        folderStatus('c:/work/invoices', { ok: 1 }),
        folderStatus('C:\\Work\\Photos', { indexed: false }),
        folderStatus('C:\\Work\\New', { progress: { done: 3, total: 10 } })
      ]
    )
    expect(cards.map((c) => `${c.name}: ${c.sub}${c.on ? '' : ' (off)'}`)).toEqual([
      'Contracts: 18 documents',
      'Invoices: 1 document',
      'Photos: Not read yet (off)',
      'New: Reading 3 of 10'
    ])
    // Only folders that are on count.
    expect(
      documentCount([folderStatus('a', { ok: 4 }), folderStatus('b', { ok: 9, indexed: false })])
    ).toBe(4)
  })

  it('lists recent files with their folder path, one folder at a time, and finds them by name', () => {
    const list = [
      recent('2027/Supplier contract.pdf', 'C:\\Work\\Contracts', 3),
      recent('Invoice 1042.pdf', 'C:\\Work\\Invoices', 2),
      recent('Q4 numbers.xlsx', 'C:\\Work\\Finance', 1)
    ]
    const all = recentRows(list, { folder: null, query: '' })
    expect(all.map((r) => [r.name, r.where, r.ext, r.tone])).toEqual([
      ['Supplier contract.pdf', 'Contracts / 2027', 'PDF', 'pdf'],
      ['Invoice 1042.pdf', 'Invoices', 'PDF', 'pdf'],
      ['Q4 numbers.xlsx', 'Finance', 'XLSX', 'sheet']
    ])
    expect(recentRows(list, { folder: 'c:/work/invoices/', query: '' }).map((r) => r.name)).toEqual(
      ['Invoice 1042.pdf']
    )
    expect(recentRows(list, { folder: null, query: 'supplier 2027' }).map((r) => r.name)).toEqual([
      'Supplier contract.pdf'
    ])
    expect(recentRows(list, { folder: null, query: 'lease' })).toEqual([])
  })

  it('Ask about it names the file the way the folder agent finds it, and asks nothing yet', () => {
    expect(askAbout({ file: '2027/Supplier contract.pdf', folder: 'C:\\Work\\Contracts' })).toBe(
      'About "2027/Supplier contract.pdf" in Contracts: '
    )
  })

  it('labels a file by its kind', () => {
    expect(fileBadge('Launch plan.docx')).toEqual({ ext: 'DOCX', tone: 'word' })
    expect(fileBadge('deck.PPTX')).toEqual({ ext: 'PPTX', tone: 'slides' })
    expect(fileBadge('mail.eml')).toEqual({ ext: 'EML', tone: 'mail' })
    expect(fileBadge('notes.md')).toEqual({ ext: 'MD', tone: 'text' })
    expect(fileBadge('README')).toEqual({ ext: 'FILE', tone: 'text' })
  })

  it('says when in a few characters', () => {
    const now = new Date(2026, 11, 16, 15, 0).getTime()
    expect(shortWhen(new Date(2026, 11, 16, 9, 5).getTime(), now)).toMatch(/9.05/)
    expect(shortWhen(now - DAY, now)).toBe('Yesterday')
    expect(shortWhen(now - 3 * DAY, now)).toBe(
      new Date(now - 3 * DAY).toLocaleDateString([], { weekday: 'short' })
    )
    expect(shortWhen(new Date(2026, 11, 1).getTime(), now)).toMatch(/1/)
    expect(shortWhen(new Date(2025, 5, 1).getTime(), now)).toMatch(/2025/)
  })
})

describe('Made by agents', () => {
  it('shows what agents made, newest first, with the agent; yours are counted apart', () => {
    const list = [
      artifact('Launch banner', 'App builder', { kind: 'page', updatedAt: 5 }),
      artifact('Price table', 'Web watcher', { kind: 'spreadsheet', updatedAt: 9 }),
      artifact('My notes', 'you'),
      artifact('Old one', undefined, { updatedAt: 2 }),
      artifact('Weekly report', 'Web watcher', { updatedAt: 7 })
    ]
    const { cards, yours } = madeCards(list, { query: '', agent: null })
    expect(cards.map((c) => `${c.title} | ${c.sub}`)).toEqual([
      'Price table | Web watcher · spreadsheet',
      'Weekly report | Web watcher · document',
      'Launch banner | App builder · web page',
      'Old one | An agent · document'
    ])
    expect(cards.find((c) => c.title === 'Old one')!.agent).toBeNull()
    expect(yours).toBe(1)
    expect(madeCards(list, { query: '', agent: 'Web watcher' }).cards.map((c) => c.title)).toEqual([
      'Price table',
      'Weekly report'
    ])
    expect(madeCards(list, { query: 'banner', agent: null }).cards.map((c) => c.title)).toEqual([
      'Launch banner'
    ])
    expect(madeByAgents(list)).toEqual([
      { agent: 'Web watcher', count: 2 },
      { agent: 'App builder', count: 1 }
    ])
  })
})

describe('Skills', () => {
  it('shows the revision, who uses it, "Edited by you" and whom Try chooses', () => {
    const agents = [
      { name: 'Marketing', skills: ['weekly-report'] },
      { name: 'SEO', skills: ['weekly-report'] },
      { name: 'Titan', skills: ['file-invoice'] }
    ]
    const rows = skillRows(
      [
        skill('weekly-report', {
          latest: 4,
          example: 'Make this week’s report',
          pins: [
            {
              agent: 'SEO',
              pinned: 1,
              revision: 1,
              edited: true,
              editedAt: 2,
              behind: true
            }
          ]
        }),
        skill('file-invoice', { latest: 2, source: 'you' }),
        skill('launch-notes', { addon: true, latest: 0, revisions: [], source: 'you' }),
        skill('reply-to-client'),
        skill('meeting-actions', { source: 'Titan, in the task "x"; edited by you' })
      ],
      agents,
      ''
    )
    expect(
      rows.map((r) => [r.name, r.rev, r.edited, r.used, r.tryAgent, r.example !== ''])
    ).toEqual([
      ['weekly-report', 'Revision 4', true, '2 agents', 'Marketing', true],
      ['file-invoice', 'Revision 2', true, 'Titan', 'Titan', false],
      // An add-on's skill has no revisions and isn't yours to have edited.
      ['launch-notes', 'From an add-on', false, 'No agent yet', 'Titan', false],
      ['reply-to-client', 'Revision 1', false, 'No agent yet', 'Titan', false],
      ['meeting-actions', 'Revision 1', true, 'No agent yet', 'Titan', false]
    ])
    expect(rows[0].editedFor).toEqual(['SEO'])
    expect(rows[0].agents.map((a) => `${a.agent} ${a.revision}`)).toEqual(['Marketing 4', 'SEO 1'])
    expect(revisionBy('you')).toBe('by you')
    expect(revisionBy('you; edited by you')).toBe('edited by you')
    expect(revisionBy('Titan, in the task "x"')).toBe('Titan, in the task "x"')
    expect(skillRows([skill('weekly-report'), skill('file-invoice')], [], 'invoice')).toHaveLength(
      1
    )
  })
})

describe('the engine', () => {
  let engine: Engine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  it('lists each artifact with who made its first version', () => {
    const store = createArtifactStore(openDb(':memory:'), () => undefined)
    const a = store.create({
      taskId: null,
      kind: 'document',
      title: 'Offer',
      content: '# One',
      author: 'Marketing'
    })
    // A later edit by you doesn't change who made it.
    store.update(a.id, { content: '# Two', author: 'you' })
    store.create({ taskId: null, kind: 'document', title: 'Mine', content: '# Me', author: 'you' })
    expect(
      store
        .list()
        .map((x) => `${x.title}: ${x.madeBy}`)
        .sort()
    ).toEqual(['Mine: you', 'Offer: Marketing'])
    // Opening one keeps its usual shape.
    expect(store.get(a.id).artifact).not.toHaveProperty('madeBy')
  })

  it('gives the files read most recently with the documents, only from folders that are on', async () => {
    const dir = tempFolder()
    mkdirSync(join(dir, 'Contracts'))
    const files: [string, number][] = [
      ['Contracts/Lease.md', 3],
      ['notes.txt', 1],
      ['Prices.csv', 2]
    ]
    for (const [file, days] of files) {
      const full = join(dir, file)
      writeFileSync(full, `# ${file}\n\nThe rent is 1200 a month.\n`)
      const at = new Date(Date.now() - days * DAY)
      utimesSync(full, at, at)
    }
    engine = await testEngine({ folder: dir })
    expect((await call(engine, 'GET', '/v1/documents')).body.recent).toEqual([])
    await call(engine, 'PUT', '/v1/documents', { path: dir, indexed: true })
    await until(async () => {
      const [f] = (await call(engine!, 'GET', '/v1/documents')).body.folders
      return f && !f.progress && f.ok >= 3
    }, 20_000)
    const body = (await call(engine, 'GET', '/v1/documents')).body
    expect(body.recent.map((r: DocRecent) => r.file)).toEqual([
      'notes.txt',
      'Prices.csv',
      'Contracts/Lease.md'
    ])
    expect(body.recent[0].folder).toBe(dir)
    expect((await call(engine, 'GET', '/v1/documents?recent=1')).body.recent).toHaveLength(1)
    // Turned off, its files leave the list.
    await call(engine, 'PUT', '/v1/documents', { path: dir, indexed: false })
    expect((await call(engine, 'GET', '/v1/documents')).body.recent).toEqual([])
  }, 30_000)
})
