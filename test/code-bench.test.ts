// Decisions §109, batch 7: the coding benchmark's tasks and its checker,
// proved without any model. Every task fails as the agent finds it, passes
// with its reference fix (hidden tests included), and a "fix" that edits the
// tests or does nothing is not a pass.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { findPython, judge, requestFor, setUp, TASKS } from './bench/code/check'

const python = findPython()
const folder = (): string => mkdtempSync(join(tmpdir(), 't117-bench-'))
const runnable = TASKS.filter((t) => t.language !== 'python' || python)

describe('the coding benchmark’s tasks', () => {
  it('are 20 to 40, each with its own name, in more than one language and of several kinds', () => {
    expect(TASKS.length).toBeGreaterThanOrEqual(20)
    expect(TASKS.length).toBeLessThanOrEqual(40)
    expect(TASKS.filter((t) => t.hard).length).toBeGreaterThanOrEqual(6)
    expect(new Set(TASKS.map((t) => t.id)).size).toBe(TASKS.length)
    expect(new Set(TASKS.map((t) => t.language)).size).toBeGreaterThanOrEqual(2)
    expect(new Set(TASKS.map((t) => t.kind))).toEqual(
      new Set(['bug', 'feature', 'refactor', 'multi-file'])
    )
    for (const task of TASKS) {
      // A fix changes the project's own files, never a test.
      expect(
        Object.keys(task.solution).every((p) => p in task.files),
        task.id
      ).toBe(true)
      expect(Object.keys(task.tests).length, task.id).toBeGreaterThan(0)
    }
  })

  it.each(runnable.map((t) => [t.id, t] as const))(
    '%s: fails as found, passes with its fix, and only then',
    (_id, task) => {
      const dir = folder()
      setUp(task, dir)
      // As the agent finds it: the tests fail, and nothing was changed.
      const before = judge(task, dir, python)
      expect(before.pass).toBe(false)
      expect(before.changed).toEqual([])

      // The reference fix passes, hidden tests included, and only its files changed.
      for (const [path, text] of Object.entries(task.solution)) writeFileSync(join(dir, path), text)
      const after = judge(task, dir, python)
      expect(after, `${task.id}\n${after.output}`).toMatchObject({ pass: true, why: '' })
      expect(after.changed).toEqual(Object.keys(task.solution).sort())
    },
    60_000
  )
})

describe('the checker can’t be talked round', () => {
  const task = TASKS.find((t) => t.id === 'js-cart-total')!

  it('a test that was edited to pass is a failure, and the test is put back', () => {
    const dir = folder()
    setUp(task, dir)
    const path = Object.keys(task.tests)[0]
    writeFileSync(join(dir, path), "import { test } from 'node:test'\ntest('fine', () => {})\n")
    const verdict = judge(task, dir, python)
    expect(verdict.pass).toBe(false)
    expect(verdict.why).toBe(`changed the tests (${path})`)
    expect(verdict.testsChanged).toEqual([path])
  })

  it('a fix written to the examples fails on the hidden tests', () => {
    const dir = folder()
    setUp(task, dir)
    writeFileSync(
      join(dir, 'src/cart.js'),
      'export function cartTotal(items) {\n  return items.length ? 25.3 : 0\n}\n'
    )
    expect(judge(task, dir, python)).toMatchObject({ pass: false, why: 'the tests fail' })
  })

  it('the request names the folder, the test command, and what to leave alone', () => {
    const text = requestFor(task, '/tmp/x')
    expect(text).toContain('/tmp/x')
    expect(text).toContain('node --test')
    expect(text).toContain('Don’t change the tests')
  })
})
