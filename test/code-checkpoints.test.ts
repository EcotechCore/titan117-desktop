// Decisions §109, batch 4: Undo for a coding job. The project's files are kept
// before and after a job in a store of our own; Undo puts back what the job
// changed and nothing else.
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  createCheckpointStore,
  KEEP_PER_PROJECT,
  type CheckpointStore
} from '../src/engine/lib/code/checkpoints'
import type { CodingEngine } from '../src/engine/lib/code/opencode'
import { createCodeService } from '../src/engine/lib/code/service'
import type { FolderPolicy } from '../src/engine/lib/folders'
import type { Logger } from '../src/engine/lib/log'
import type { CallContext, PermissionLayer } from '../src/engine/permissions'
import type { Router } from '../src/engine/router'
import type { Store } from '../src/engine/store'
import { undoLine } from '../src/renderer/src/code-lib'

function bench(): {
  repo: string
  dir: string
  store: CheckpointStore
  policy: FolderPolicy
  put(path: string, text: string | Buffer): void
  read(path: string): string
  tick(): void
} {
  const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-cp-repo-')))
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-cp-data-')))
  let clock = 1_800_000_000_000
  return {
    repo,
    dir,
    store: createCheckpointStore({ dir, now: () => clock }),
    policy: { allowed: [repo], core: [dir] } as FolderPolicy,
    put(path, text) {
      mkdirSync(join(repo, path, '..'), { recursive: true })
      writeFileSync(join(repo, path), text)
    },
    read: (path) => readFileSync(join(repo, path), 'utf8'),
    tick() {
      clock += 60_000
    }
  }
}

describe('a coding job’s changes can be undone and put back', () => {
  it('changed, new and deleted files go back; files the job left alone are not touched', async () => {
    const b = bench()
    b.put('src/a.ts', 'one\r\n')
    b.put('src/gone.ts', 'old')
    b.put('notes.md', 'mine')
    const pending = await b.store.begin('t1', b.repo)
    // The job:
    b.put('src/a.ts', 'two\r\n')
    b.put('src/new/b.ts', 'new')
    rmSync(join(b.repo, 'src/gone.ts'))
    const checkpoint = await b.store.finish(pending!)
    expect(checkpoint!.files).toEqual([
      { path: 'src/a.ts', status: 'changed' },
      { path: 'src/gone.ts', status: 'deleted' },
      { path: 'src/new/b.ts', status: 'added' }
    ])
    // The user goes on in a file the job never touched, and in one it did.
    b.put('notes.md', 'mine, later')
    b.put('src/a.ts', 'two, then mine\r\n')

    const undone = await b.store.undo(checkpoint!.id, b.policy)
    expect(undone.undone).toBe(true)
    // Byte for byte, line endings included.
    expect(b.read('src/a.ts')).toBe('one\r\n')
    expect(b.read('src/gone.ts')).toBe('old')
    expect(existsSync(join(b.repo, 'src/new/b.ts'))).toBe(false)
    expect(b.read('notes.md')).toBe('mine, later')

    // Put back: the files as they were when Undo was pressed, the user's own edit too.
    const back = await b.store.redo(checkpoint!.id, b.policy)
    expect(back.undone).toBe(false)
    expect(b.read('src/a.ts')).toBe('two, then mine\r\n')
    expect(b.read('src/new/b.ts')).toBe('new')
    expect(existsSync(join(b.repo, 'src/gone.ts'))).toBe(false)
    await expect(b.store.redo(checkpoint!.id, b.policy)).rejects.toThrow('nothing to put back')
  })

  it('nothing is written into the project, and it needs no git of its own', async () => {
    const b = bench()
    b.put('a.txt', '1')
    const pending = await b.store.begin('t1', b.repo)
    b.put('a.txt', '2')
    await b.store.finish(pending!)
    expect(readdirSync(b.repo)).toEqual(['a.txt'])
    expect(existsSync(join(b.dir, 'checkpoints.json'))).toBe(true)
  })

  it('a project with its own git: its history, index and ignored files are left alone', async () => {
    const b = bench()
    const git = (...args: string[]): string =>
      execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...args], {
        cwd: b.repo,
        encoding: 'utf8'
      })
    git('init', '-q')
    b.put('.gitignore', 'dist/\n')
    b.put('a.txt', '1')
    git('add', '.')
    git('commit', '-q', '-m', 'first')
    b.put('dist/out.js', 'built')
    const head = git('rev-parse', 'HEAD')
    const pending = await b.store.begin('t1', b.repo)
    b.put('a.txt', '2')
    b.put('dist/out.js', 'built again')
    const checkpoint = await b.store.finish(pending!)
    // An ignored file is not kept, so Undo never touches it.
    expect(checkpoint!.files).toEqual([{ path: 'a.txt', status: 'changed' }])
    await b.store.undo(checkpoint!.id, b.policy)
    expect(b.read('a.txt')).toBe('1')
    expect(b.read('dist/out.js')).toBe('built again')
    expect(git('rev-parse', 'HEAD')).toBe(head)
    expect(git('status', '--porcelain')).toBe('')
  })

  it('saved secrets are never copied, and a binary file comes back whole', async () => {
    const b = bench()
    const bytes = Buffer.from([0, 255, 13, 10, 0, 10, 200])
    b.put('.env', 'KEY=before')
    b.put('logo.bin', bytes)
    const pending = await b.store.begin('t1', b.repo)
    b.put('.env', 'KEY=after')
    b.put('logo.bin', Buffer.from([1, 2, 3]))
    const checkpoint = await b.store.finish(pending!)
    expect(checkpoint!.files.map((f) => f.path)).toEqual(['logo.bin'])
    await b.store.undo(checkpoint!.id, b.policy)
    expect(readFileSync(join(b.repo, 'logo.bin')).equals(bytes)).toBe(true)
    expect(b.read('.env')).toBe('KEY=after')
    // Not in the store either.
    const store = ['--git-dir', storeDir(b.dir)]
    const refs = execFileSync('git', [...store, 'for-each-ref', '--format=%(refname)'], {
      encoding: 'utf8'
    })
      .split('\n')
      .filter(Boolean)
    expect(refs.length).toBeGreaterThan(0)
    const kept = refs
      .map((ref) =>
        execFileSync('git', [...store, 'ls-tree', '-r', '--name-only', ref], { encoding: 'utf8' })
      )
      .join('')
    expect(kept).toContain('logo.bin')
    expect(kept).not.toContain('.env')
  })

  it('only the last job in a project can be undone; a job that changed nothing leaves no Undo', async () => {
    const b = bench()
    b.put('a.txt', '1')
    const nothing = await b.store.begin('t0', b.repo)
    expect(await b.store.finish(nothing!)).toBeNull()
    expect(b.store.latest({ repo: b.repo })).toBeNull()

    const first = await b.store.begin('t1', b.repo)
    b.put('a.txt', '2')
    const one = await b.store.finish(first!)
    b.tick()
    const second = await b.store.begin('t2', b.repo)
    b.put('a.txt', '3')
    const two = await b.store.finish(second!)

    expect(b.store.latest({ taskId: 't1' })).toMatchObject({ id: one!.id, current: false })
    expect(b.store.latest({ repo: b.repo })).toMatchObject({ id: two!.id, current: true })
    await expect(b.store.undo(one!.id, b.policy)).rejects.toThrow('Only the last job')
    await b.store.undo(two!.id, b.policy)
    expect(b.read('a.txt')).toBe('2')
    await expect(b.store.undo(two!.id, b.policy)).rejects.toThrow('already undone')
  })

  it('Undo writes only where a change is allowed', async () => {
    const b = bench()
    b.put('a.txt', '1')
    const pending = await b.store.begin('t1', b.repo)
    b.put('a.txt', '2')
    const checkpoint = await b.store.finish(pending!)
    // The folder is no longer allowed.
    await expect(
      b.store.undo(checkpoint!.id, { ...b.policy, allowed: [] } as FolderPolicy)
    ).rejects.toThrow()
    expect(b.read('a.txt')).toBe('2')
  })

  it(`keeps the last ${KEEP_PER_PROJECT} jobs of a project`, async () => {
    const b = bench()
    for (let i = 0; i < KEEP_PER_PROJECT + 2; i++) {
      const pending = await b.store.begin(`t${i}`, b.repo)
      b.put('a.txt', String(i))
      await b.store.finish(pending!)
      b.tick()
    }
    const list = JSON.parse(readFileSync(join(b.dir, 'checkpoints.json'), 'utf8')) as unknown[]
    expect(list).toHaveLength(KEEP_PER_PROJECT)
    expect(b.store.latest({ taskId: 't0' })).toBeNull()
  }, 120_000)
})

function storeDir(dir: string): string {
  const name = readdirSync(dir).find((n) => n !== 'checkpoints.json')
  return join(dir, name!)
}

describe('the coding service keeps a copy around a job that may change files', () => {
  function service(
    checkpoints: CheckpointStore,
    repo: string,
    change: () => void
  ): { code: ReturnType<typeof createCodeService>; ctx: CallContext; logged: string[] } {
    const engine: CodingEngine = {
      async run() {
        change()
        return { status: 'done', text: 'Done.', files: [] }
      },
      release: async () => undefined,
      shutdown: async () => undefined
    }
    const logged: string[] = []
    const code = createCodeService({
      engine,
      router: { route: () => ({ source: 'local', model: 'm' }) } as unknown as Router,
      store: {
        getTask: () => ({ id: 't', model: 'local:m' }),
        log: (entry: { summary: string }) => logged.push(entry.summary)
      } as unknown as Store,
      permissions: {
        sawPrivate: () => undefined,
        isLocalOnly: () => false,
        decide: async () => ({ allowed: true, approvedBy: 'you' })
      } as unknown as PermissionLayer,
      folders: () => ({ allowed: [repo], core: [] }) as FolderPolicy,
      log: {} as Logger,
      checkpoints
    })
    const ctx: CallContext = {
      taskId: 't',
      agent: 'Titan',
      model: 'local:m',
      signal: new AbortController().signal
    }
    return { code, ctx, logged }
  }

  it('a build job gets one, named in its result and in the task’s activity', async () => {
    const b = bench()
    b.put('a.txt', '1')
    const s = service(b.store, b.repo, () => b.put('a.txt', '2'))
    const result = await s.code.run(s.ctx, { folder: b.repo, request: 'Fix', mode: 'build' })
    expect(result.checkpoint).toBe(b.store.latest({ taskId: 't' })!.id)
    expect(s.logged.join('\n')).toContain('Kept a copy of 1 file(s)')
  })

  it('a plan and a review get none', async () => {
    const b = bench()
    b.put('a.txt', '1')
    const s = service(b.store, b.repo, () => b.put('a.txt', '2'))
    await s.code.run(s.ctx, { folder: b.repo, request: 'Plan', mode: 'plan' })
    await s.code.run(s.ctx, { folder: b.repo, request: 'Review', mode: 'plan', readOnly: true })
    expect(b.store.latest({ taskId: 't' })).toBeNull()
  })
})

describe('what the Undo line says', () => {
  it('counts the files, and says when the changes are undone', () => {
    expect(
      undoLine({
        files: [{ status: 'changed' }, { status: 'added' }, { status: 'deleted' }],
        undone: false
      })
    ).toBe('The last coding job changed 3 files (1 new, 1 deleted).')
    expect(undoLine({ files: [{ status: 'changed' }], undone: false })).toBe(
      'The last coding job changed 1 file.'
    )
    expect(undoLine({ files: [{ status: 'changed' }], undone: true })).toBe(
      'The last coding job’s changes to 1 file are undone.'
    )
  })
})
