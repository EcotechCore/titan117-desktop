/**
 * The coding benchmark's checker (decisions §109, batch 7). A task is judged
 * by running its tests and looking at git, never by what the model says:
 *
 * - the tests the agent could see are put back as they were (changing them is
 *   itself a failure), the hidden ones are added, and the tests are run;
 * - git says which files were changed.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { HARD_TASKS } from './tasks-hard'
import { JS_TASKS } from './tasks-js'
import { PY_TASKS } from './tasks-py'
import type { BenchTask } from './types'

export const TASKS: BenchTask[] = [...JS_TASKS, ...PY_TASKS, ...HARD_TASKS]

const TEST_TIMEOUT_MS = 60_000

export interface Verdict {
  pass: boolean
  /** Why it failed, in a few words; empty when it passed. */
  why: string
  /** The files changed since the task began (the tests and hidden tests aside). */
  changed: string[]
  /** The agent changed a test it was told to leave alone. */
  testsChanged: string[]
  /** The end of the test run's output, for the report. */
  output: string
}

/** The Python on this laptop, or null: Python tasks are then left out, and the report says so. */
export function findPython(): string | null {
  for (const name of [process.env.TITAN_BENCH_PYTHON, 'python', 'python3', 'py'].filter(Boolean)) {
    const ran = spawnSync(name as string, ['-c', 'import sys; print(sys.version_info[0])'], {
      encoding: 'utf8',
      windowsHide: true
    })
    if (ran.status === 0 && ran.stdout.trim() === '3') return name as string
  }
  return null
}

function write(dir: string, files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
}

function git(dir: string, ...args: string[]): string {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=Bench',
      '-c',
      'user.email=bench@example.com',
      '-c',
      'core.autocrlf=false',
      ...args
    ],
    { cwd: dir, encoding: 'utf8', windowsHide: true }
  )
}

/** Lay the task's project out in an empty folder, as a git project with one commit. */
export function setUp(task: BenchTask, dir: string): void {
  write(dir, { '.gitignore': '__pycache__/\nnode_modules/\n', ...task.files, ...task.tests })
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', 'Start')
}

/** The command that runs the task's tests. */
export function testCommand(task: BenchTask, python: string | null): string[] {
  return task.language === 'python'
    ? [python ?? 'python', '-m', 'unittest', 'discover', '-s', 'tests', '-q']
    : [process.execPath, '--test']
}

/** The same command as a user would type it, for the request. */
export function testCommandText(task: BenchTask): string {
  return task.language === 'python' ? 'python -m unittest discover -s tests -q' : 'node --test'
}

function runTests(
  task: BenchTask,
  dir: string,
  python: string | null
): { ok: boolean; output: string } {
  const [program, ...args] = testCommand(task, python)
  const ran = spawnSync(program, args, {
    cwd: dir,
    encoding: 'utf8',
    timeout: TEST_TIMEOUT_MS,
    windowsHide: true,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', NO_COLOR: '1' }
  })
  return {
    ok: ran.status === 0,
    output: `${ran.stdout ?? ''}${ran.stderr ?? ''}`.trim().split('\n').slice(-25).join('\n')
  }
}

/** Judge what is in the folder now. The folder is left with the visible tests as they were given. */
export function judge(task: BenchTask, dir: string, python: string | null = findPython()): Verdict {
  const testsChanged = Object.entries(task.tests)
    .filter(([path, text]) => {
      const file = join(dir, path)
      return !existsSync(file) || readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== text
    })
    .map(([path]) => path)
  write(dir, task.tests)
  const changed = git(dir, 'status', '--porcelain', '--untracked-files=all')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3).trim())
    .sort()
  write(dir, task.hidden ?? {})
  let ran: { ok: boolean; output: string }
  try {
    ran = runTests(task, dir, python)
  } finally {
    for (const path of Object.keys(task.hidden ?? {})) rmSync(join(dir, path), { force: true })
  }
  const why = testsChanged.length
    ? `changed the tests (${testsChanged.join(', ')})`
    : !ran.ok
      ? 'the tests fail'
      : !changed.length
        ? 'nothing was changed'
        : ''
  return { pass: !why, why, changed, testsChanged, output: ran.output }
}

/** What the user asks for one task, with what a user would add. */
export function requestFor(task: BenchTask, dir: string): string {
  return (
    `The project in ${dir}: ${task.request} ` +
    `Run the tests with \`${testCommandText(task)}\`. Use the coding engine. ` +
    'Don’t change the tests, and don’t commit: leave the changes in the folder.'
  )
}
