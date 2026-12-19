// Learning is on by default, and all of it stays on this laptop (decisions §95): memory,
// past tasks and the offer to learn a task need no switch, and nothing learned is in what
// syncs to the user's other laptops, what their team receives, or what remote control reads.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { Engine } from '../src/engine/lib/engine'
import { withoutLearned } from '../src/engine/store'
import { call, MODEL, scripted, testEngine, until } from './helpers'

const MEMORY = 'Invoices for Acme go to the ledger called LEDGER-MARKER-7.'
const TOTAL = 'November comes to 4,830.00 EUR over 4 invoices.'

describe('learning, on by default and local', () => {
  let engine: Engine
  // Each task looks in memory once, then answers: a task with a step is one it can learn from.
  const model = scripted((_, n) =>
    n % 2 === 0
      ? { toolCalls: [{ name: 'memory_search', input: { query: 'invoices' } }] }
      : { text: TOTAL }
  )

  async function finished(text: string): Promise<string> {
    const { body } = await call(engine, 'POST', '/v1/tasks', { text, model: MODEL })
    const id = body.task.id as string
    await until(async () => {
      const task = (await call(engine, 'GET', `/v1/tasks/${id}`)).body.task
      return task?.status === 'done' && task
    })
    return id
  }

  beforeAll(async () => {
    engine = await testEngine({ fetch: model.fetch })
    expect((await call(engine, 'POST', '/v1/memory', { text: MEMORY })).status).toBe(200)
    await finished('Total the November invoices in a CSV')
    await finished('Total the November invoices in a CSV again')
  })
  afterAll(() => engine.close())

  it('uses what it remembers and the tasks it did before, with no setting to turn on', () => {
    const last = JSON.stringify(model.requests.at(-1)!.body)
    expect(last).toContain('LEDGER-MARKER-7')
    expect(last).toContain('Similar tasks you did before')
  })

  it('offers to learn a finished task, with no setting to turn on', async () => {
    const tasks = (await call(engine, 'GET', '/v1/state')).body.tasks as { id: string }[]
    const learning = await call(engine, 'GET', `/v1/recipes/${tasks[0].id}/task`)
    expect(learning.status).toBe(200)
    expect((await call(engine, 'GET', '/v1/recipes')).status).toBe(200)
  })

  it('puts nothing learned in what syncs to your other laptops', async () => {
    const tasks = await call(engine, 'GET', '/v1/sync/tasks?since=0&limit=50')
    const apps = await call(engine, 'GET', '/v1/sync/apps')
    expect(tasks.body.tasks.length).toBeGreaterThan(0)
    const sent = JSON.stringify([tasks.body, apps.body])
    expect(sent).not.toContain('LEDGER-MARKER-7')
    expect(sent).not.toContain('Similar tasks you did before')
    expect(sent).not.toContain('Your saved skills')
  })

  it('remote control, laptop sync and team sync never ask for memory, skills, learned tasks or past tasks', () => {
    const files = [
      'src/main/lib/remote-commands.ts',
      'src/main/lib/remote.ts',
      'src/main/lib/remote-files.ts',
      'src/main/lib/remote-screen.ts',
      'src/main/lib/laptop-sync.ts',
      'src/main/lib/team-sync.ts',
      'src/main/lib/sync-package.ts'
    ]
    for (const file of files) {
      const source = readFileSync(join(__dirname, '..', file), 'utf8')
      expect(source, file).not.toMatch(/\/v1\/(memory|skills|recipes|records|past)/)
      // Nor for the step records, the old ones' answer or what was saved (decisions §101.2, §101.8).
      expect(source, file).not.toMatch(/step-records|step_records|stepRecords|step_notes|savings/i)
    }
  })

  it('keeps the step records and the saving out of every sync and remote answer', async () => {
    const { db } = engine.parts
    // Every finished task with a step has its record (decisions §101.2).
    const records = db.prepare('select request, steps_json from step_records').all() as {
      request: string
      steps_json: string
    }[]
    expect(records.map((r) => r.request)).toContain('Total the November invoices in a CSV')
    // What syncs is the conversation and the apps, as before: no record, no saving, no count.
    const sent = JSON.stringify([
      (await call(engine, 'GET', '/v1/sync/tasks?since=0&limit=50')).body,
      (await call(engine, 'GET', '/v1/sync/apps')).body
    ])
    expect(sent).not.toMatch(/steps_json|stepRecords|savedUsd|savings|notLearned/)
    // Only the window's own routes read them.
    const shown = await call(engine, 'GET', '/v1/recipes')
    expect(shown.body.records).toMatchObject({ count: records.length, older: 0 })
    expect(shown.body.savings).toMatchObject({ line: null })
  })
})

describe('a conversation as it syncs', () => {
  it('leaves out what memory, skills and past tasks read or saved, and nothing else', () => {
    expect(
      withoutLearned({ role: 'tool', callId: 'c1', name: 'past_tasks', output: 'secret record' })
    ).toEqual({
      role: 'tool',
      callId: 'c1',
      name: 'past_tasks',
      output: 'Kept on the laptop it was learned on.'
    })
    const read = { role: 'tool' as const, callId: 'c2', name: 'read_file', output: 'a.txt' }
    expect(withoutLearned(read)).toBe(read)
    const saved = withoutLearned({
      role: 'assistant',
      text: 'Saved.',
      toolCalls: [
        { id: 'c3', name: 'memory_save', input: { text: 'Acme pays late' } },
        { id: 'c4', name: 'list_folder', input: { path: '.' } }
      ],
      raw: { source: 'anthropic', content: [{ input: { text: 'Acme pays late' } }] }
    })
    expect(JSON.stringify(saved)).not.toContain('Acme pays late')
    expect(saved).toMatchObject({ toolCalls: [{ input: {} }, { input: { path: '.' } }] })
  })
})
