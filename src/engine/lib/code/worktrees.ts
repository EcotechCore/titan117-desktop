/**
 * A folder of its own for each coding part (decisions §109, batch 5). When a
 * manager hands several parts out at once, each part that codes in a git
 * project works in its own git worktree, on its own branch, so the agents
 * don't overwrite each other. When the parts are done their branches are
 * merged into the project one by one, each after the user's yes; a conflict
 * stops that merge and is reported, with the branch kept.
 *
 * The worktree lives in the project, under `.titan117/worktrees/` (an allowed
 * folder, so every change there is checked like any other), and that folder
 * is added to the repository's own local ignore list (`.git/info/exclude`,
 * never committed). Nothing is pushed.
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'

import { CO_AUTHOR, GitError, secretPath } from '../git'
import { looksSecret } from '../../redact'
import { cleanEnv } from '../shell'

const TIMEOUT_MS = 120_000
export const WORKTREE_DIR = join('.titan117', 'worktrees')

export interface PartWorktree {
  /** The part's task. */
  taskId: string
  agent: string
  /** The project's own top folder. */
  root: string
  /** The part's folder: a full copy of the project at `base`. */
  dir: string
  branch: string
  /** The commit the part started from. */
  base: string
}

export type MergeResult =
  | { status: 'nothing' }
  | { status: 'merged'; files: string[] }
  | { status: 'conflict'; files: string[] }
  | { status: 'failed'; why: string }

interface Ran {
  code: number
  stdout: string
  stderr: string
}

function run(cwd: string, args: string[]): Promise<Ran> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      args,
      {
        cwd,
        env: cleanEnv(process.env, tmpdir(), {
          GIT_TERMINAL_PROMPT: '0',
          GIT_PAGER: 'cat',
          // A merge never opens an editor nobody sees.
          GIT_EDITOR: 'true',
          GIT_MERGE_AUTOEDIT: 'no'
        }),
        timeout: TIMEOUT_MS,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true
      },
      (error, stdout, stderr) => {
        const code = (error as { code?: unknown } | null)?.code
        if (code === 'ENOENT') return reject(new GitError('Git isn’t installed on this laptop.'))
        resolve({ code: typeof code === 'number' ? code : error ? 1 : 0, stdout, stderr })
      }
    )
  })
}

async function git(cwd: string, ...args: string[]): Promise<string> {
  const ran = await run(cwd, args)
  if (ran.code !== 0)
    throw new GitError(
      (ran.stderr || ran.stdout).trim().split('\n').slice(-4).join('\n') || `git ${args[0]} failed.`
    )
  return ran.stdout.trim()
}

/** A branch name from an agent's name: letters, digits and dashes only. */
export function branchFor(agent: string, taskId: string): string {
  const name =
    agent
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30) || 'agent'
  return `titan/${name}-${taskId.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}`
}

/** The project's top folder when `folder` is in a git project with at least one commit, else null. */
export async function gitRootOf(folder: string): Promise<string | null> {
  const top = await run(folder, ['rev-parse', '--show-toplevel']).catch(() => null)
  if (!top || top.code !== 0) return null
  const head = await run(folder, ['rev-parse', '--verify', '--quiet', 'HEAD'])
  return head.code === 0 ? top.stdout.trim() : null
}

/** Keep our folder out of the project's status, without touching a file the project commits. */
function ignoreOurs(gitDir: string): void {
  const file = join(gitDir, 'info', 'exclude')
  const line = '.titan117/worktrees/'
  let text = ''
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    // No list yet.
  }
  if (text.split(/\r?\n/).includes(line)) return
  mkdirSync(join(gitDir, 'info'), { recursive: true })
  writeFileSync(file, `${text}${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`)
}

/**
 * Make the part's folder, or return it when it is already there (a part's second job).
 * `root` is the project's top folder, as git names it.
 */
export async function createWorktree(
  root: string,
  part: { taskId: string; agent: string }
): Promise<PartWorktree> {
  const branch = branchFor(part.agent, part.taskId)
  const dir = join(root, WORKTREE_DIR, branch.slice('titan/'.length))
  const base = await git(root, 'rev-parse', 'HEAD')
  if (existsSync(join(dir, '.git'))) {
    const from = await git(root, 'merge-base', 'HEAD', branch).catch(() => base)
    return { ...part, root, dir, branch, base: from }
  }
  ignoreOurs(await git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir'))
  mkdirSync(join(root, WORKTREE_DIR), { recursive: true })
  await git(root, 'worktree', 'add', '--quiet', '-b', branch, dir, base)
  return { ...part, root, dir, branch, base }
}

/**
 * Save what the part changed on its own branch. A branch of ours that is never pushed, so
 * it isn't asked about: merging it into the project is. Saved secrets are left out.
 */
export async function commitWorktree(tree: PartWorktree, coAuthor: boolean): Promise<string[]> {
  // Read as git wrote it: a line starts with two status letters, and the first may be a space.
  const status = await run(tree.dir, ['status', '--porcelain', '-z', '--untracked-files=all'])
  if (status.code !== 0) throw new GitError(status.stderr.trim() || 'git status failed.')
  const listed = status.stdout.split('\0').filter(Boolean)
  const paths: string[] = []
  for (let i = 0; i < listed.length; i++) {
    const code = listed[i].slice(0, 2)
    paths.push(listed[i].slice(3))
    // A rename is followed by the name it had.
    if (code.includes('R')) paths.push(listed[++i])
  }
  const keep = paths.filter((p) => !secretPath(p))
  if (!keep.length) return []
  await git(tree.dir, 'add', '-A', '--', ...keep)
  const staged = (await git(tree.dir, 'diff', '--cached', '--name-only', '-z'))
    .split('\0')
    .filter(Boolean)
  if (!staged.length) return []
  await git(
    tree.dir,
    '-c',
    'user.name=Titan117',
    '-c',
    'user.email=noreply@titan117.com',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--quiet',
    '--no-verify',
    '-m',
    `${tree.agent}: its part of the task${coAuthor ? `\n\n${CO_AUTHOR}` : ''}`
  )
  return staged
}

/** The files the part's branch changes compared with where it started. */
export async function changedOn(tree: PartWorktree): Promise<string[]> {
  return (await git(tree.root, 'diff', '--name-only', '-z', `${tree.base}...${tree.branch}`))
    .split('\0')
    .filter(Boolean)
}

/** Whether the part's branch adds something that looks like a key or token (guardrails §8). */
export async function secretsOn(tree: PartWorktree): Promise<boolean> {
  const added = (await git(tree.root, 'diff', '--no-color', '-U0', `${tree.base}...${tree.branch}`))
    .split('\n')
    .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
    .join('\n')
  return looksSecret(added)
}

/**
 * Merge the part's branch into the project's current branch. A conflict is undone at once
 * (the project is left as it was) and its files are named; the branch is kept.
 */
export async function mergeWorktree(tree: PartWorktree): Promise<MergeResult> {
  const files = await changedOn(tree)
  if (!files.length) return { status: 'nothing' }
  const ran = await run(tree.root, [
    '-c',
    'user.name=Titan117',
    '-c',
    'user.email=noreply@titan117.com',
    '-c',
    'commit.gpgsign=false',
    'merge',
    '--no-ff',
    '--no-edit',
    '--no-verify',
    '-m',
    `Merge ${tree.agent}'s part (${tree.branch})`,
    tree.branch
  ])
  if (ran.code === 0) return { status: 'merged', files }
  const unmerged = (await run(tree.root, ['diff', '--name-only', '--diff-filter=U', '-z'])).stdout
    .split('\0')
    .filter(Boolean)
  if (unmerged.length) {
    await run(tree.root, ['merge', '--abort'])
    return { status: 'conflict', files: unmerged }
  }
  // Refused before it began (the user's own unsaved changes are in the way): nothing to undo.
  return {
    status: 'failed',
    why: (ran.stderr || ran.stdout).trim().split('\n').slice(0, 6).join('\n') || 'git merge failed.'
  }
}

/** Take the part's folder away. Its branch goes too once merged; otherwise it is kept. */
export async function removeWorktree(tree: PartWorktree, merged: boolean): Promise<void> {
  await run(tree.root, ['worktree', 'remove', '--force', tree.dir])
  if (existsSync(tree.dir)) rmSync(tree.dir, { recursive: true, force: true })
  await run(tree.root, ['worktree', 'prune'])
  if (merged) await run(tree.root, ['branch', '-d', tree.branch])
}

/** `folder` as the same place inside the part's copy. */
export function inWorktree(tree: PartWorktree, folder: string): string {
  return join(tree.dir, relative(tree.root, folder))
}
