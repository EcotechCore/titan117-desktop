// Every task is recorded and gets cheaper (decisions §101), first part: the step record and
// its 30 days (§101.2), a finished computer-use task as a desktop recording (§101.4), learned
// by itself as a draft (§101.3, §101.5), the check on its result (§101.6) and the saving
// counted from right runs only (§101.8).
import { afterEach, describe, expect, it } from 'vitest'

import { fromComputer, recordingName } from '../src/engine/learn/from-computer'
import { LEARNED_LINE, timeWords } from '../src/engine/learn/service'
import { createStepRecords, RECORD_DAYS, scrub } from '../src/engine/learn/step-record'
import { endCheck } from '../src/engine/lib/computer/service'
import { checkRecording } from '../src/engine/lib/automation/recorder'
import { savingLine } from '../src/renderer/src/learning-lib'
import type {
  Recipe,
  RecordedStep,
  Savings,
  StepControl,
  StepRecordsView,
  TaskLearning
} from '../src/shared/protocol'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import {
  call,
  MODEL,
  scripted,
  testEngine,
  until,
  type ScriptedTurn,
  type TestEngine
} from './helpers'

const NOTES = { path: 'C:\\Apps\\Notes\\notes.exe', name: 'Notes' }
const DAY = 86_400_000

let engine: TestEngine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

interface Listing {
  recipes: Recipe[]
  savings: Savings
  records: StepRecordsView
}

const plan = { name: 'computer_plan', input: { plan: 'Write and save', apps: ['Notes'] } }
const controls = { name: 'computer_controls', input: { app: 'Notes' } }
/** In the fake Notes: #1 the text, #2 Save, #3 Delete note, #4 a button with no name, #5 Password. */
const type = (
  text: string,
  control?: number
): { name: string; input: Record<string, unknown> } => ({
  name: 'computer_type',
  input: { text, ...(control === undefined ? {} : { control }) }
})
const click = (control: number): { name: string; input: Record<string, unknown> } => ({
  name: 'computer_click',
  input: { control }
})
const turns = (...calls: { name: string; input: Record<string, unknown> }[]): ScriptedTurn[] => [
  ...calls.map((c) => ({ toolCalls: [c] })),
  { text: 'Done.' }
]

/** Start a task, say yes to every card it shows, and wait until it ended. */
async function finish(text: string, answer: 'approve' | 'deny' = 'approve'): Promise<string> {
  const { body } = await call(engine!, 'POST', '/v1/tasks', { text, model: MODEL })
  const taskId = body.task.id as string
  await settle(taskId, answer)
  return taskId
}

async function settle(taskId: string, answer: 'approve' | 'deny' = 'approve'): Promise<void> {
  const { store, runtime } = engine!.parts
  await until(async () => {
    const card = store.listApprovals({ taskId, status: 'pending' })[0]
    if (card) await call(engine!, 'POST', `/v1/approvals/${card.id}`, { answer })
    return !runtime.isRunning(taskId)
  }, 20_000)
  // The step record and what was learned are written as the task ends.
  await new Promise((r) => setTimeout(r, 50))
}

const listing = async (): Promise<Listing> => (await call(engine!, 'GET', '/v1/recipes')).body
const learningOf = async (taskId: string): Promise<TaskLearning> =>
  (await call(engine!, 'GET', `/v1/recipes/${taskId}/task`)).body

async function start(script: ScriptedTurn[]): Promise<{
  computer: FakeComputer
  model: ReturnType<typeof scripted>
}> {
  const computer = fakeComputer(someWindows())
  const model = scripted(script)
  engine = await testEngine({ fetch: model.fetch, computer: computer.host })
  return { computer, model }
}

const WRITE = 'In the desktop app Notes, write "Hello" in the text and save it.'
const written = turns(plan, controls, type('Hello', 1), click(2))

describe('the step record (decisions §101.2)', () => {
  it('keeps a finished task’s request, steps, controls, time and cost, on this laptop', async () => {
    await start(written)
    const taskId = await finish(WRITE)
    const row = engine!.parts.db
      .prepare('select * from step_records where task_id = ?')
      .get(taskId) as Record<string, unknown>
    expect(row.request).toBe(WRITE)
    expect(Number(row.ms)).toBeGreaterThanOrEqual(0)
    expect(row.cost_usd).toBe(engine!.parts.store.getTask(taskId)!.costUsd)
    const steps = JSON.parse(String(row.steps_json)) as RecordedStep[]
    expect(steps.map((s) => s.tool)).toEqual([
      'computer_plan',
      // The screen is shown with the plan's answer and after each reply that acted (decisions §105).
      'computer_look',
      'computer_controls',
      'computer_type',
      'computer_look',
      'computer_click',
      'computer_look'
    ])
    // A desktop step names its app and its control: the name and the kind, never the value.
    expect(steps[3].control).toMatchObject({ app: NOTES, name: 'Text', kind: 'Edit' })
    expect(steps[5].control).toMatchObject({ app: NOTES, name: 'Save', kind: 'Button' })
    expect(JSON.parse(String(row.end_json))).toEqual([{ path: NOTES.path, title: 'Notes' }])
    // The notes taken while it ran are gone once the record is written.
    const notes = engine!.parts.db.prepare('select count(*) as n from step_notes').get()
    expect(notes).toEqual({ n: 0 })
    expect((await listing()).records).toMatchObject({ count: 1, older: 0, days: RECORD_DAYS })
  })

  it('never writes a picture, what a password field held, or anything that looks like a key', async () => {
    const key = ['sk', 'ant', 'abcdefgh12345678'].join('-')
    await start(
      turns(
        plan,
        { name: 'computer_screenshot', input: {} },
        controls,
        type(`4111 1111 1111 1111 and ${key}`, 1),
        // A password field: refused, so it is no step at all.
        type('hunter3', 5),
        type('my password is opensesame', 1),
        click(2)
      )
    )
    const taskId = await finish('In the desktop app Notes, note my card and save it.')
    const { db } = engine!.parts
    const kept = JSON.stringify([
      db.prepare('select * from step_records').all(),
      db.prepare('select * from step_notes').all()
    ])
    for (const never of ['4111', key, 'hunter2', 'hunter3', 'opensesame', 'base64', 'jpeg'])
      expect(kept, never).not.toContain(never)
    // The model's own steps are all there, without what they held.
    expect(kept).toContain('computer_screenshot')
    expect(kept).toContain('[redacted]')
    expect(scrub('card 4111-1111-1111-1111 ok')).toBe('card [redacted] ok')
    // And such a task is never learned from: nothing that was dropped can be replayed.
    expect((await learningOf(taskId)).line).toMatch(/^Not learned: It typed something that looks/)
    expect((await listing()).recipes).toEqual([])
  })

  it('keeps only a finished task’s steps: a stopped one leaves nothing', async () => {
    await start(turns(plan, controls, type('Hello', 1)))
    // The plan card is answered no: the task ends without doing anything.
    await finish(WRITE, 'deny')
    const { db } = engine!.parts
    expect(db.prepare('select count(*) as n from step_records').get()).toEqual({ n: 0 })
    expect(db.prepare('select count(*) as n from step_notes').get()).toEqual({ n: 0 })
  })

  it('deletes nothing after 30 days until the user answers: Keep, Learn or Delete', async () => {
    await start([...written, ...written, ...written])
    const { db, store } = engine!.parts
    const old = await finish(WRITE)
    const older = await finish('In the desktop app Notes, write "Bye" in the text and save it.')
    const fresh = await finish('In the desktop app Notes, write "Now" in the text and save it.')
    const age = (taskId: string, days: number): void =>
      void db
        .prepare('update step_records set created_at = ? where task_id = ?')
        .run(Date.now() - days * DAY, taskId)
    age(old, 45)
    age(older, 31)
    age(fresh, 29)
    // Whatever runs in between (a new record, the app starting again), the old ones stay.
    createStepRecords({ db, store }).capture(fresh)
    expect((await listing()).records).toMatchObject({ count: 3, older: 2 })
    // Keep: they stay, and are not asked about again.
    const kept = await call(engine!, 'POST', '/v1/step-records/keep')
    expect(kept.body.records).toMatchObject({ count: 3, older: 0 })
    // Delete: only the old ones the user was asked about, never a newer one.
    db.prepare('update step_records set kept_at = null').run()
    const deleted = await call(engine!, 'POST', '/v1/step-records/delete')
    expect(deleted.body.records).toMatchObject({ count: 1, older: 0 })
    expect(db.prepare('select task_id from step_records').all()).toEqual([{ task_id: fresh }])
    expect((await call(engine!, 'POST', '/v1/step-records/shred')).status).toBe(400)
  })

  it('Learn tries each old record once, for free, and keeps them all', async () => {
    const { model } = await start(written)
    const taskId = await finish(WRITE)
    const { db, learn } = engine!.parts
    // As if it had finished before this was built: a record, and nothing learned from it.
    learn.remove((await listing()).recipes[0].id)
    db.prepare('update step_records set created_at = ?').run(Date.now() - 40 * DAY)
    const asked = model.requests.length
    const learned = await call(engine!, 'POST', '/v1/step-records/learn')
    expect(learned.body.records).toMatchObject({ count: 1, older: 0 })
    expect(learned.body.recipes).toMatchObject([{ fromTask: taskId, state: 'draft' }])
    expect(model.requests.length).toBe(asked)
  })

  it('goes with its task', async () => {
    await start(written)
    const taskId = await finish(WRITE)
    engine!.parts.db.prepare('delete from tasks where id = ?').run(taskId)
    expect(engine!.parts.db.prepare('select count(*) as n from step_records').get()).toEqual({
      n: 0
    })
  })
})

describe('a computer-use task as a desktop recording (decisions §101.4)', () => {
  const control = (name: string, kind: string, more: Partial<StepControl> = {}): StepControl => ({
    app: NOTES,
    name,
    kind,
    ...more
  })
  const step = (
    tool: string,
    input: Record<string, unknown>,
    named?: StepControl
  ): RecordedStep => ({ tool, input, ...(named ? { control: named } : {}) })

  it('converts the steps that named a control, and makes what the user named a variable', () => {
    const made = fromComputer(
      'In Notes, write "Hello" and the month 2026-03, then save.',
      [
        step('computer_plan', { plan: 'x', apps: ['Notes'] }),
        step('computer_look', {}),
        step('computer_click', { control: 1 }, control('Text', 'Edit', { id: 'body', index: 0 })),
        // Typed where the cursor is: the field that had the keyboard names the step.
        step('computer_type', { text: 'Hello ' }, control('Text', 'Edit', { id: 'body' })),
        step('computer_type', { text: '2026-03' }, control('Text', 'Edit', { id: 'body' })),
        step('computer_key', { keys: 'Tab' }),
        step('computer_key', { keys: 'Ctrl + S', repeat: 2 }),
        // A point with a named control under it converts too.
        step('computer_click', { x: 25, y: 10 }, control('Save', 'Button'))
      ],
      [{ path: NOTES.path, title: 'Hello - Notes' }]
    )
    expect(made.app).toEqual(NOTES)
    expect(made.steps).toEqual([
      {
        action: 'fill',
        target: { id: 'body', name: 'Text', kind: 'Edit' },
        value: '{{value2}} {{value1}}'
      },
      { action: 'press', key: 'Tab' },
      { action: 'press', key: 'ctrl+s' },
      { action: 'press', key: 'ctrl+s' },
      { action: 'click', target: { name: 'Save', kind: 'Button' } }
    ])
    expect(made.variables).toEqual([
      { name: 'value1', label: '2026-03', default: '2026-03' },
      { name: 'value2', label: 'Hello', default: 'Hello' }
    ])
    // The window it ended in is its check, and follows the variable.
    expect(made.expect).toEqual({ window: '{{value2}} - Notes' })
    // It is a recording the replay takes as it is.
    const saved = checkRecording(
      { name: recordingName('In Notes, write "Hello"', new Set()), ...made, learned: true },
      'learned from a task'
    )
    expect(saved).toMatchObject({ name: 'learned-in-notes-write-hello', learned: true, app: NOTES })
    expect(recordingName('Écrire!', new Set(['learned-ecrire']))).toBe('learned-ecrire-2')
  })

  it('refuses a click at a bare point, and every other step it can’t replay, in one line', () => {
    const plain = control('Text', 'Edit')
    const cases: [RecordedStep[], RegExp][] = [
      [[step('computer_click', { x: 250, y: 20 })], /^A click had no control to name\.$/],
      [[step('computer_click', { pointer: true })], /^A click had no control to name\.$/],
      [[step('computer_type', { text: 'x' })], /^Typing had no field to name\.$/],
      [[step('computer_click', { control: 2, double: true }, plain)], /double-click/],
      [[step('computer_click', { control: 2, button: 'right' }, plain)], /right-click/],
      [[step('computer_drag', { from: {}, to: {} })], /^A drag can’t be replayed/],
      [[step('computer_key', { keys: 'win+r' })], /can’t be replayed/],
      [[step('computer_open_app', { app: 'https://example.com' })], /opened a web address/],
      [[step('computer_type', { text: 'x' }, control('Body', 'Document'))], /would replace/],
      [
        [
          step('computer_click', { control: 1 }, plain),
          step(
            'computer_click',
            { control: 1 },
            { ...plain, app: { path: 'C:\\m.exe', name: 'M' } }
          )
        ],
        /more than one app/
      ],
      [[step('computer_click', { control: 1 }, plain), step('read_file', { path: 'a' })], /mixes/],
      [[step('computer_look', {})], /only looked at the screen/],
      [[step('computer_key', { keys: 'enter' })], /only pressed keys/]
    ]
    for (const [steps, why] of cases) {
      let said = ''
      try {
        fromComputer('Do it', steps)
      } catch (error) {
        said = (error as Error).message
      }
      expect(said, JSON.stringify(steps)).toMatch(why)
      expect(said).not.toContain('\n')
    }
  })

  it('checks the window a replay ends in, by its words', () => {
    expect(endCheck('Report 3 - Notes', ['Report 12 - Notes'], 'Notes')).toBeNull()
    expect(endCheck('*Untitled - Notes', ['Other', 'Untitled - Notes'], 'Notes')).toBeNull()
    expect(endCheck('Notes', ['Couldn’t save - Notes'], 'Notes')).toMatch(
      /didn't pass its check: Notes ended in “Couldn’t save - Notes”, not in “Notes”/
    )
    expect(endCheck('Notes', [], 'Notes')).toMatch(/has no window open/)
    expect(endCheck('', ['Anything'], 'Notes')).toBeNull()
  })
})

describe('learned by itself, as a draft (decisions §101.3, §101.5)', () => {
  it('learns a finished computer-use task for free, says so under it, and replays it without AI', async () => {
    const { computer, model } = await start(written)
    const taskId = await finish(WRITE)
    const first = [...computer.actions]
    expect(first).toEqual(['fill Text Hello', 'press Save'])
    const asked = model.requests.length

    const learning = await learningOf(taskId)
    expect(learning.line).toBe(LEARNED_LINE)
    const recipe = learning.learned!
    expect(recipe).toMatchObject({
      way: 'recording',
      state: 'draft',
      auto: true,
      fromTask: taskId,
      // When it doesn't work AI asks first: a replay may have clicked already.
      takeover: 'ask',
      finish: null,
      inputs: [{ name: 'value1', default: 'Hello' }]
    })
    // Its steps are shown as the recording's, with its check.
    expect(recipe.stepsText).toEqual([
      'Fill the edit "Text" with "{{value1}}"',
      'Click the button "Save"',
      'Check: Notes ends in the window “Notes”'
    ])
    const recording = engine!.parts.automation.recordings.get(recipe.recording!)!
    expect(recording).toMatchObject({ app: NOTES, learned: true, source: 'learned from a task' })

    // The same steps, to the same result, and no model is asked.
    computer.actions.length = 0
    const run = await call(engine!, 'POST', `/v1/recipes/${recipe.id}/run`, { values: {} })
    const runId = run.body.task.id as string
    await settle(runId)
    expect(computer.actions).toEqual(first)
    expect(engine!.parts.store.getTask(runId)).toMatchObject({ status: 'done', model: 'none' })
    expect(model.requests.length).toBe(asked)
    // A run of a learned task is not learned again.
    expect((await listing()).recipes).toHaveLength(1)

    // Another value the next time.
    computer.actions.length = 0
    const again = await call(engine!, 'POST', `/v1/recipes/${recipe.id}/run`, {
      values: { value1: 'Bye' }
    })
    await settle(again.body.task.id)
    expect(computer.actions).toEqual(['fill Text Bye', 'press Save'])
  })

  it('says why in one line when a click had no control to name, and keeps the record', async () => {
    await start(
      turns(plan, { name: 'computer_click', input: { x: 125, y: 10 } }, type('Hello', undefined))
    )
    // (125, 10) in the picture is the button with no name, at (250, 20) on the screen.
    const taskId = await finish('In the desktop app Notes, press the round button.')
    const learning = await learningOf(taskId)
    expect(learning.learned).toBeNull()
    expect(learning.line).toBe('Not learned: A click had no control to name.')
    const { records, recipes } = await listing()
    expect(recipes).toEqual([])
    expect(records.count).toBe(1)
    expect(records.notLearned).toMatchObject([
      { taskId, reason: 'A click had no control to name.' }
    ])
  })

  it('has no setting that turns it off', async () => {
    await start(written)
    const off = {
      learning: false,
      learn: false,
      learnTasks: false,
      autoLearn: false,
      stepRecords: false,
      records: false
    }
    await call(engine!, 'PUT', '/v1/settings', off)
    await call(engine!, 'PUT', '/v1/computer/settings', off)
    const settings = JSON.stringify([
      (await call(engine!, 'GET', '/v1/settings')).body,
      (await call(engine!, 'GET', '/v1/state')).body.settings ?? {}
    ])
    expect(settings).not.toMatch(/"(learn\w*|autoLearn|stepRecords?)":/i)
    const taskId = await finish(WRITE)
    expect((await learningOf(taskId)).line).toBe(LEARNED_LINE)
    expect((await listing()).records.count).toBe(1)
  })

  it('a draft never runs from a matching request, a schedule or a model before a run was called right', async () => {
    const replay = { name: 'recording_run', input: { name: '' } }
    const { computer } = await start([...written, { toolCalls: [replay] }, { text: 'Refused.' }])
    const taskId = await finish(WRITE)
    const recipe = (await learningOf(taskId)).learned!
    replay.input.name = recipe.recording!
    const { learn, runtime, store } = engine!.parts
    computer.actions.length = 0

    // Its name as a request: nothing matches a draft, so it goes to a model as any request.
    expect(learn.match(`run ${recipe.name}`)).toBeNull()
    // A schedule can't be made for it.
    const schedule = await call(engine!, 'POST', '/v1/automations/schedule', {
      name: 'daily-note',
      when: 'every day at 9:00',
      action: { kind: 'recipe', recipe: recipe.name }
    })
    expect(schedule.status).toBe(400)
    // A schedule of the recording itself starts nothing in the app.
    const scheduled = runtime.runDirect({
      title: 'Replay',
      agent: 'Recorder',
      text: `Replay the recording "${recipe.recording}".`,
      call: { name: 'recording_run', input: { name: recipe.recording } },
      allow: ['recording_run']
    })
    store.markStartedFrom(scheduled.id, 'automation')
    await runtime.settled(scheduled.id)
    // Nor does a model that asks for it.
    const asked = await finish('Replay my note recording')
    const said = [scheduled.id, asked]
      .flatMap((id) => store.listMessages(id))
      .map(({ message }) => (message.role === 'tool' ? message.output : ''))
      .join('\n')
    expect(said.match(/still a draft: run it with its button/g)).toHaveLength(2)
    expect(computer.actions).toEqual([])
    expect(learn.draftOf(recipe.recording!, scheduled.id)).toMatch(/still a draft/)

    // Its own button runs it; a run called right makes it ready.
    const run = await call(engine!, 'POST', `/v1/recipes/${recipe.id}/run`, { values: {} })
    await settle(run.body.task.id)
    expect(computer.actions).toEqual(['fill Text Hello', 'press Save'])
    expect(learn.get(recipe.id)!.state).toBe('draft')
    await call(engine!, 'POST', `/v1/recipes/${run.body.task.id}/verdict`, { right: true })
    expect(learn.get(recipe.id)!.state).toBe('ready')
    expect(learn.match(`run ${recipe.name}`)?.recipe.id).toBe(recipe.id)
    expect(learn.draftOf(recipe.recording!, scheduled.id)).toBeNull()
  })

  it('an alike request updates the draft instead of adding one', async () => {
    await start([...written, ...turns(plan, controls, type('Hello', 1), click(2), click(2))])
    const first = await finish(WRITE)
    const before = (await learningOf(first)).learned!
    const second = await finish(
      'In the desktop app Notes, write "Hello" in the text and save it 2.'
    )
    const { recipes } = await listing()
    expect(recipes).toHaveLength(1)
    expect(recipes[0]).toMatchObject({ id: before.id, fromTask: second, state: 'draft' })
    expect(recipes[0].recording).toBe(before.recording)
    // The newer steps: Save is pressed twice now.
    expect(recipes[0].stepsText.filter((s) => s === 'Click the button "Save"')).toHaveLength(2)
    expect(engine!.parts.automation.recordings.list()).toHaveLength(1)
  })

  it('a step that deletes stops and asks on every replay', async () => {
    const { computer } = await start(turns(plan, controls, type('Hello', 1), click(3)))
    // With AI, deleting asked too: that card was answered yes.
    const taskId = await finish('In the desktop app Notes, write "Hello" and delete the note.')
    expect(computer.actions).toEqual(['fill Text Hello', 'press Delete note'])
    const recipe = (await learningOf(taskId)).learned!
    const { store } = engine!.parts
    for (const answer of ['deny', 'approve'] as const) {
      computer.actions.length = 0
      const run = await call(engine!, 'POST', `/v1/recipes/${recipe.id}/run`, { values: {} })
      const runId = run.body.task.id as string
      const pending = (): ReturnType<typeof store.listApprovals>[number] | undefined =>
        store.listApprovals({ taskId: runId, status: 'pending' })[0]
      // The replay itself asks, as any call that acts on an app does: no approval is stored.
      const replay = await until(pending)
      expect(replay.summary).toMatch(/^Replay the recording/)
      await call(engine!, 'POST', `/v1/approvals/${replay.id}`, { answer: 'approve' })
      const card = await until(() => (pending()?.id !== replay.id ? pending() : undefined))
      expect(card.summary).toMatch(/Click "Delete note" in Notes\? This is a final step/)
      // Nothing was deleted while it waited.
      expect(computer.actions).toEqual(['fill Text Hello'])
      await call(engine!, 'POST', `/v1/approvals/${card.id}`, { answer })
      await settle(runId)
      expect(computer.actions).toEqual(
        answer === 'deny' ? ['fill Text Hello'] : ['fill Text Hello', 'press Delete note']
      )
    }
    // No approval was stored: the run that was stopped counts nothing.
    expect((await listing()).savings.recipes[0]).toMatchObject({ runs: 2, right: 1 })
  })
})

describe('the check and the saving (decisions §101.6, §101.8)', () => {
  it('counts a saving only from right runs, per learned task and for the month', async () => {
    const { computer } = await start(written)
    const taskId = await finish(WRITE)
    const recipe = (await learningOf(taskId)).learned!
    const { db, learn, store } = engine!.parts
    // What the first run with AI was measured at.
    db.prepare('update recipes set ai_cost = 0.06, ai_ms = 125000 where id = ?').run(recipe.id)
    expect((await listing()).savings).toMatchObject({
      line: null,
      recipes: [{ recipeId: recipe.id, firstCostUsd: 0.06, runs: 0, right: 0, savedUsd: 0 }]
    })
    const run = async (): Promise<string> => {
      const started = await call(engine!, 'POST', `/v1/recipes/${recipe.id}/run`, { values: {} })
      await settle(started.body.task.id)
      return started.body.task.id as string
    }

    // A right run: free this time, and the first run's cost is saved.
    const right = await run()
    expect((await learningOf(right)).line).toBe('Free this time. $0.06 the first time.')
    let { savings } = await listing()
    expect(savings.recipes[0]).toMatchObject({ runs: 1, right: 1 })
    expect(savings.recipes[0].savedUsd).toBeCloseTo(0.06)
    expect(savings.recipes[0].savedMs).toBeGreaterThan(120_000)
    expect(savings.line).toBe('Saved $0.06 and 2 minutes this month')
    expect(savingLine(savings.recipes[0])).toBe(
      '$0.06 the first time with AI · 1 run, 1 right · saved $0.06 and 2 minutes'
    )

    // The result is wrong: the app ended somewhere else. Its check fails, nothing is counted,
    // and it hands over as the task says: AI asks first, since the replay clicked already.
    computer.windows[0].title = 'Couldn’t save - Notes'
    const failed = await run()
    expect(computer.actions.slice(-2)).toEqual(['fill Text Hello', 'press Save'])
    expect(store.getTask(failed)).toMatchObject({ status: 'stopped', model: 'none' })
    expect(store.getTask(failed)!.note).toMatch(
      /did not pass its check.*AI can carry on; it uses credits\./
    )
    expect((await learningOf(failed)).line).toBeNull()
    expect((await learningOf(failed)).run).toMatchObject({ result: 'failed' })
    savings = (await listing()).savings
    expect(savings.recipes[0]).toMatchObject({ runs: 2, right: 1 })
    expect(savings.month.right).toBe(1)
    expect(savings.line).toBe('Saved $0.06 and 2 minutes this month')

    // A run the user calls wrong counts nothing either.
    computer.windows[0].title = 'Notes'
    const wrong = await run()
    expect((await listing()).savings.recipes[0]).toMatchObject({ runs: 3, right: 2 })
    await call(engine!, 'POST', `/v1/recipes/${wrong}/verdict`, { right: false })
    savings = (await listing()).savings
    expect(savings.recipes[0]).toMatchObject({ runs: 3, right: 1 })
    expect(savings.recipes[0].savedUsd).toBeCloseTo(0.06)
    expect((await learningOf(wrong)).line).toBeNull()

    // Last month's runs are not this month's.
    db.prepare('update recipe_runs set at = ? where task_id = ?').run(Date.now() - 40 * DAY, right)
    savings = (await listing()).savings
    expect(savings).toMatchObject({ line: null, month: { right: 0, savedUsd: 0 } })
    expect(savings.recipes[0]).toMatchObject({ right: 1 })
    // The recording made for it goes with the learned task.
    learn.remove(recipe.id)
    expect(engine!.parts.automation.recordings.list()).toEqual([])
  })

  it('hands a failed check over to AI when the task says AI carries on, and still counts nothing', async () => {
    const { computer, model } = await start([...written, { text: 'I looked: it is saved now.' }])
    const taskId = await finish(WRITE)
    const recipe = (await learningOf(taskId)).learned!
    await call(engine!, 'PUT', `/v1/recipes/${recipe.id}`, { takeover: 'auto' })
    await call(engine!, 'PUT', '/v1/settings', { defaultModel: MODEL })
    const asked = model.requests.length
    computer.windows[0].title = 'Error'
    const started = await call(engine!, 'POST', `/v1/recipes/${recipe.id}/run`, { values: {} })
    const runId = started.body.task.id as string
    await settle(runId)
    expect(model.requests.length).toBe(asked + 1)
    expect((await learningOf(runId)).run).toMatchObject({ result: 'rescued' })
    expect((await listing()).savings.recipes[0]).toMatchObject({ runs: 1, right: 0, savedUsd: 0 })
  })

  it('says a time in words', () => {
    expect(timeWords(40_000)).toBe('40 seconds')
    expect(timeWords(60_000)).toBe('1 minute')
    expect(timeWords(6 * 3_600_000)).toBe('6 hours')
    expect(timeWords(5_400_000)).toBe('1.5 hours')
  })
})
