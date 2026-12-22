/**
 * Undo for a coding job (decisions §109, batch 4). Before a job changes
 * anything and again when it has finished, the project's files are kept as
 * they are; Undo puts the files the job changed back, Redo puts the job's
 * work back.
 *
 * The copies live in a git store of our own in the app's data folder, one per
 * project. Nothing is written into the project's own `.git`, and a project
 * needs no git of its own. Git is used only as a store: files go in and come
 * out byte for byte (`hash-object --no-filters`, `cat-file`), so line endings
 * and the project's own filters are never applied, and no setting, hook or
 * attribute of the user's is read.
 *
 * Kept: every file the project doesn't ignore. Not kept, so never touched by
 * Undo: ignored files, saved secrets (guardrails §8), links, files over 5 MB.
 */
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { checkWritable, isInsideFolder, type FolderPolicy } from '../folders'
import { GitError, secretPath } from '../git'
import { cleanEnv } from '../shell'

export const MAX_FILES = 20_000
export const MAX_FILE_BYTES = 5_000_000
/** Checkpoints kept for one project; older ones are dropped. */
export const KEEP_PER_PROJECT = 20
export const KEEP_MS = 30 * 24 * 60 * 60_000
const TIMEOUT_MS = 120_000

/** Never worth keeping, whatever the project's own ignore file says (a project with none). */
const ALWAYS_IGNORED = ['node_modules/', '.venv/', 'venv/', '__pycache__/', '.git/']

export interface ChangedPath {
  path: string
  status: 'added' | 'changed' | 'deleted'
}

export interface Checkpoint {
  id: string
  taskId: string
  /** The project folder (the real path). */
  repo: string
  at: number
  /** The files as they were before the job, and after it. */
  before: string
  after: string
  /** What the job changed. */
  files: ChangedPath[]
  undone: boolean
  /** The files as they were when Undo was pressed: what Redo puts back. */
  redo?: string
}

/** What the window is told about a checkpoint. */
export interface CheckpointView {
  id: string
  taskId: string
  folder: string
  at: number
  files: ChangedPath[]
  undone: boolean
  /** False once a later coding job worked in the same project: only the last one can be undone. */
  current: boolean
}

export interface PendingCheckpoint {
  taskId: string
  repo: string
  before: string
}

export interface CheckpointStore {
  /** Keep the project as it is now, before a job. Null: too big to keep, or git is missing. */
  begin(taskId: string, repo: string): Promise<PendingCheckpoint | null>
  /** The job finished: keep the project again. Null: the job changed nothing we keep. */
  finish(pending: PendingCheckpoint): Promise<Checkpoint | null>
  /** The last checkpoint of a task, or of a project. */
  latest(filter: { taskId?: string; repo?: string }): CheckpointView | null
  undo(id: string, policy: FolderPolicy): Promise<CheckpointView>
  redo(id: string, policy: FolderPolicy): Promise<CheckpointView>
}

export class CheckpointError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CheckpointError'
  }
}

function run(
  args: string[],
  options: { cwd: string; env: Record<string, string>; stdin?: string }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      cwd: options.cwd,
      env: options.env,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    })
    const out: Buffer[] = []
    let err = ''
    const timer = setTimeout(() => child.kill(), TIMEOUT_MS)
    child.stdout.on('data', (c: Buffer) => out.push(c))
    child.stderr.on('data', (c: Buffer) => {
      err = (err + c.toString()).slice(-2000)
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(
        (error as { code?: string }).code === 'ENOENT'
          ? new GitError('Git isn’t installed on this laptop, so there is no Undo for coding jobs.')
          : error
      )
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve(Buffer.concat(out))
      else reject(new GitError(err.trim().split('\n').slice(-3).join('\n') || 'git failed.'))
    })
    // A closed pipe is reported by `close` above, with git's own words.
    child.stdin.on('error', () => undefined)
    child.stdin.end(options.stdin ?? '')
  })
}

export function createCheckpointStore(deps: {
  /** `<data>/code-checkpoints`. */
  dir: string
  now?: () => number
}): CheckpointStore {
  const now = deps.now ?? Date.now
  const listFile = join(deps.dir, 'checkpoints.json')

  function load(): Checkpoint[] {
    try {
      const value: unknown = JSON.parse(readFileSync(listFile, 'utf8'))
      return Array.isArray(value) ? (value as Checkpoint[]) : []
    } catch {
      return []
    }
  }

  function save(list: Checkpoint[]): void {
    mkdirSync(deps.dir, { recursive: true })
    const tmp = `${listFile}.${randomBytes(4).toString('hex')}.tmp`
    writeFileSync(tmp, JSON.stringify(list))
    renameSync(tmp, listFile)
  }

  const storeOf = (repo: string): string =>
    join(deps.dir, createHash('sha1').update(repo).digest('hex').slice(0, 20))

  /** Our own git, and nobody's settings: no system or user config, no hooks, no prompts. */
  function env(repo: string, index?: string): Record<string, string> {
    return cleanEnv(process.env, tmpdir(), {
      GIT_DIR: storeOf(repo),
      GIT_WORK_TREE: repo,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      GIT_AUTHOR_NAME: 'Titan117',
      GIT_AUTHOR_EMAIL: 'noreply@titan117.com',
      GIT_COMMITTER_NAME: 'Titan117',
      GIT_COMMITTER_EMAIL: 'noreply@titan117.com',
      ...(index ? { GIT_INDEX_FILE: index } : {})
    })
  }

  async function ensure(repo: string): Promise<void> {
    const store = storeOf(repo)
    if (existsSync(join(store, 'HEAD'))) return
    mkdirSync(store, { recursive: true })
    // Made by its path alone: git refuses a work folder for a store that doesn't exist yet.
    const plain = env(repo)
    delete plain.GIT_DIR
    delete plain.GIT_WORK_TREE
    await run(['init', '--quiet', '--bare', store], { cwd: deps.dir, env: plain })
    mkdirSync(join(store, 'info'), { recursive: true })
    writeFileSync(join(store, 'info', 'exclude'), `${ALWAYS_IGNORED.join('\n')}\n`)
  }

  /** The project's files as they are now, kept as one tree. Null: more files than we keep. */
  async function snapshot(repo: string, label: string): Promise<string | null> {
    await ensure(repo)
    const listed = (
      await run(['ls-files', '-z', '--others', '--exclude-standard'], {
        cwd: repo,
        env: env(repo)
      })
    )
      .toString('utf8')
      .split('\0')
      .filter(Boolean)
    const files: { path: string; mode: string }[] = []
    for (const path of listed) {
      // A folder with a git of its own is listed as one entry; a name with a line break can't be passed on.
      if (path.endsWith('/') || /[\r\n]/.test(path) || secretPath(path)) continue
      let info
      try {
        info = lstatSync(join(repo, path))
      } catch {
        continue
      }
      if (!info.isFile() || info.size > MAX_FILE_BYTES) continue
      files.push({
        path,
        mode: process.platform !== 'win32' && info.mode & 0o111 ? '100755' : '100644'
      })
      if (files.length > MAX_FILES) return null
    }
    const hashes = files.length
      ? (
          await run(['hash-object', '-w', '--no-filters', '--stdin-paths'], {
            cwd: repo,
            env: env(repo),
            stdin: `${files.map((f) => f.path).join('\n')}\n`
          })
        )
          .toString('utf8')
          .split('\n')
          .filter(Boolean)
      : []
    if (hashes.length !== files.length) throw new GitError('The project’s files couldn’t be kept.')
    const index = join(storeOf(repo), `index-${randomBytes(6).toString('hex')}`)
    try {
      await run(['update-index', '-z', '--index-info'], {
        cwd: repo,
        env: env(repo, index),
        stdin: files.map((f, i) => `${f.mode} ${hashes[i]}\t${f.path}\0`).join('')
      })
      const tree = (await run(['write-tree'], { cwd: repo, env: env(repo, index) }))
        .toString('utf8')
        .trim()
      // A commit and a name of its own, so tidying the store never throws the copy away.
      const commit = (await run(['commit-tree', tree, '-m', label], { cwd: repo, env: env(repo) }))
        .toString('utf8')
        .trim()
      await run(['update-ref', `refs/checkpoints/${label}`, commit], {
        cwd: repo,
        env: env(repo)
      })
      return tree
    } finally {
      rmSync(index, { force: true })
      rmSync(`${index}.lock`, { force: true })
    }
  }

  async function changed(repo: string, before: string, after: string): Promise<ChangedPath[]> {
    const parts = (
      await run(['diff-tree', '-r', '-z', '--no-renames', '--name-status', before, after], {
        cwd: repo,
        env: env(repo)
      })
    )
      .toString('utf8')
      .split('\0')
      .filter(Boolean)
    const out: ChangedPath[] = []
    for (let i = 0; i + 1 < parts.length; i += 2)
      out.push({
        path: parts[i + 1],
        status: parts[i] === 'A' ? 'added' : parts[i] === 'D' ? 'deleted' : 'changed'
      })
    return out
  }

  /** Put `paths` back as they are in `tree`: written byte for byte, or removed where the tree has none. */
  async function restore(
    repo: string,
    tree: string,
    paths: string[],
    policy: FolderPolicy
  ): Promise<void> {
    const entries = new Map<string, { mode: string; sha: string }>()
    const listing = (await run(['ls-tree', '-r', '-z', tree], { cwd: repo, env: env(repo) }))
      .toString('utf8')
      .split('\0')
      .filter(Boolean)
    for (const line of listing) {
      const tab = line.indexOf('\t')
      const [mode, , sha] = line.slice(0, tab).split(' ')
      entries.set(line.slice(tab + 1), { mode, sha })
    }
    for (const path of paths) {
      const target = join(repo, path)
      // Checked like any change the coding engine makes: inside the project, an allowed
      // folder, not read-only, not the app's own, not a link that leads elsewhere.
      const real = await checkWritable(policy, target)
      if (!isInsideFolder(real, repo))
        throw new CheckpointError(`"${path}" is outside the project folder.`)
      const entry = entries.get(path)
      if (!entry) {
        rmSync(real, { force: true })
        continue
      }
      const bytes = await run(['cat-file', 'blob', entry.sha], { cwd: repo, env: env(repo) })
      mkdirSync(dirname(real), { recursive: true })
      writeFileSync(real, bytes)
      if (process.platform !== 'win32') chmodSync(real, entry.mode === '100755' ? 0o755 : 0o644)
    }
  }

  /** Drop what is too old or too many for its project, and the copies kept for it. */
  async function tidy(list: Checkpoint[], repo: string): Promise<Checkpoint[]> {
    const mine = list.filter((c) => c.repo === repo).sort((a, b) => b.at - a.at)
    const drop = new Set(
      mine.filter((c, i) => i >= KEEP_PER_PROJECT || now() - c.at > KEEP_MS).map((c) => c.id)
    )
    if (!drop.size) return list
    for (const id of drop)
      for (const which of ['before', 'after', 'redo'])
        await run(['update-ref', '-d', `refs/checkpoints/${id}-${which}`], {
          cwd: repo,
          env: env(repo)
        }).catch(() => undefined)
    // Git's own two-week wait before it throws a copy away stays: a copy being made right
    // now has no name yet, and must not be tidied from under it.
    void run(['gc', '--quiet'], { cwd: repo, env: env(repo) }).catch(() => undefined)
    return list.filter((c) => !drop.has(c.id))
  }

  const isCurrent = (list: Checkpoint[], c: Checkpoint): boolean =>
    !list.some((other) => other.repo === c.repo && other.at > c.at)

  const view = (list: Checkpoint[], c: Checkpoint): CheckpointView => ({
    id: c.id,
    taskId: c.taskId,
    folder: c.repo,
    at: c.at,
    files: c.files,
    undone: c.undone,
    current: isCurrent(list, c)
  })

  function find(id: string): { list: Checkpoint[]; checkpoint: Checkpoint } {
    const list = load()
    const checkpoint = list.find((c) => c.id === id)
    if (!checkpoint) throw new CheckpointError('That coding job’s copy is no longer kept.')
    if (!isCurrent(list, checkpoint))
      throw new CheckpointError(
        'A later coding job worked in this project. Only the last job can be undone.'
      )
    return { list, checkpoint }
  }

  return {
    async begin(taskId, repo) {
      const id = `${now().toString(36)}${randomBytes(4).toString('hex')}`
      const before = await snapshot(repo, `${id}-before`)
      return before ? { taskId, repo, before: `${id}:${before}` } : null
    },

    async finish(pending) {
      const [id, before] = pending.before.split(':')
      const after = await snapshot(pending.repo, `${id}-after`)
      if (!after || after === before) return null
      const files = await changed(pending.repo, before, after)
      if (!files.length) return null
      const checkpoint: Checkpoint = {
        id,
        taskId: pending.taskId,
        repo: pending.repo,
        at: now(),
        before,
        after,
        files,
        undone: false
      }
      save(await tidy([...load(), checkpoint], pending.repo))
      return checkpoint
    },

    latest(filter) {
      const list = load()
      const mine = list
        .filter(
          (c) =>
            (filter.taskId === undefined || c.taskId === filter.taskId) &&
            (filter.repo === undefined || c.repo === filter.repo)
        )
        .sort((a, b) => b.at - a.at)[0]
      return mine ? view(list, mine) : null
    },

    async undo(id, policy) {
      const { list, checkpoint } = find(id)
      if (checkpoint.undone) throw new CheckpointError('That job’s changes are already undone.')
      // The files as they are now, so what was done to them since comes back with Redo.
      const redo = await snapshot(checkpoint.repo, `${id}-redo`)
      if (!redo) throw new CheckpointError('The project has grown too big to keep a copy for Redo.')
      await restore(
        checkpoint.repo,
        checkpoint.before,
        checkpoint.files.map((f) => f.path),
        policy
      )
      checkpoint.undone = true
      checkpoint.redo = redo
      save(list)
      return view(list, checkpoint)
    },

    async redo(id, policy) {
      const { list, checkpoint } = find(id)
      if (!checkpoint.undone || !checkpoint.redo)
        throw new CheckpointError('There is nothing to put back.')
      await restore(
        checkpoint.repo,
        checkpoint.redo,
        checkpoint.files.map((f) => f.path),
        policy
      )
      checkpoint.undone = false
      save(list)
      return view(list, checkpoint)
    }
  }
}
