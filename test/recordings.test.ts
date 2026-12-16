// Layout v3 (decisions §86.7): Recordings as its own screen. Steps as lines a
// person edits, the parts that change each run marked as variables, each step
// marked with how the last replay went, and the engine's record of replays.
import { describe, expect, it } from 'vitest'

import { createReplayStore, RUNS_KEPT } from '../src/engine/lib/automation/replays'
import { RUN_HISTORY_DAYS } from '../src/engine/lib/automation/schedule'
import { openDb } from '../src/engine/lib/db'
import {
  addStep,
  canMark,
  changeVariable,
  clock,
  draftOf,
  markPositions,
  markVariable,
  missingValues,
  moveStep,
  recordingName,
  recordingSub,
  removeStep,
  runWords,
  sameDraft,
  segments,
  stepStates,
  unmarkVariable,
  variableName,
  withTargetWords,
  type Draft,
  type ReplayRun
} from '../src/renderer/src/recordings-lib'
import { fakeBrowser } from './fakes'
import { call, testEngine, until } from './helpers'

const report = (): Draft => ({
  name: 'monthly-report',
  title: 'Download the monthly report',
  url: 'https://portal.example/reports',
  variables: [],
  steps: [
    { action: 'click', target: { role: 'link', name: 'Reports', text: 'Reports' } },
    { action: 'select', target: { role: 'combobox', name: 'Month', label: 'Month' }, value: 'May' },
    {
      action: 'fill',
      target: { role: 'textbox', name: 'Folder', label: 'Folder' },
      value: 'Finance'
    },
    { action: 'click', target: { role: 'button', name: 'Send report', text: 'Send report' } }
  ]
})

const run = (patch: Partial<ReplayRun>): ReplayRun => ({
  id: 1,
  recording: 'monthly-report',
  taskId: 't1',
  startedAt: 1000,
  endedAt: null,
  status: 'running',
  step: 0,
  done: 0,
  total: 4,
  marks: [],
  error: null,
  url: null,
  ...patch
})

describe('steps as lines', () => {
  it('marks a value as one that changes each run, and unmarks it', () => {
    const marked = markVariable(report(), 1, 'Month')
    expect(marked.steps[1]).toMatchObject({ action: 'select', value: '{{month}}' })
    expect(marked.variables).toEqual([{ name: 'month', label: 'Month', default: 'May' }])
    // The same label twice gets its own name.
    const twice = markVariable(marked, 2, 'Month')
    expect(twice.variables.map((v) => v.name)).toEqual(['month', 'month_2'])
    // A step already using a variable, and a click, can't be marked.
    expect(canMark(marked.steps[1])).toBe(false)
    expect(canMark(marked.steps[0])).toBe(false)
    expect(markVariable(marked, 0)).toBe(marked)
    // Unmarking puts the default back.
    const back = unmarkVariable(changeVariable(marked, 'month', { default: 'June' }), 'month')
    expect(back.variables).toEqual([])
    expect(back.steps[1]).toMatchObject({ value: 'June' })
  })

  it('shows a value with its variables as chips', () => {
    const vars = [{ name: 'month', label: 'Month', default: 'last month' }]
    expect(segments('Report for {{month}}.', vars)).toEqual([
      { kind: 'text', text: 'Report for ' },
      { kind: 'var', name: 'month', label: 'Month', value: 'last month' },
      { kind: 'text', text: '.' }
    ])
    expect(segments('plain', vars)).toEqual([{ kind: 'text', text: 'plain' }])
  })

  it('names variables and recordings in the engine’s own way', () => {
    expect(variableName('Invoice number', [])).toBe('invoice_number')
    expect(variableName('2026 total', [])).toBe('value_2026_total')
    expect(variableName('', [])).toBe('value')
    expect(variableName('Month', ['month', 'month_2'])).toBe('month_3')
    expect(recordingName('Download the Monthly report!', [])).toBe('download-the-monthly-report')
    expect(recordingName('', [])).toBe('recording')
    expect(recordingName('Export', ['export'])).toBe('export-2')
    expect(recordingName('x'.repeat(90), [])).toHaveLength(50)
  })

  it('edits an element’s words where replay looks for them first', () => {
    expect(
      withTargetWords({ role: 'button', name: 'Send', text: 'Send', css: '#s' }, 'Send now')
    ).toEqual({
      role: 'button',
      name: 'Send now',
      text: 'Send now',
      css: '#s'
    })
    expect(withTargetWords({ label: 'Folder', css: '#f' }, 'Target folder')).toEqual({
      label: 'Target folder',
      css: '#f'
    })
    expect(withTargetWords({ css: '#x' }, 'Export')).toEqual({ css: '#x', text: 'Export' })
    // Empty words change nothing.
    expect(withTargetWords({ text: 'A' }, '  ')).toEqual({ text: 'A' })
  })

  it('moves, adds and removes steps; a variable no step uses goes too', () => {
    const d = markVariable(report(), 2, 'Folder')
    expect(moveStep(d, 0, -1)).toBe(d)
    expect(moveStep(d, 0, 1).steps[0]).toMatchObject({ action: 'select' })
    const added = addStep(d, 'pause', 0)
    expect(added.steps[1]).toMatchObject({ action: 'pause' })
    expect(addStep(d, 'wait_text').steps.at(-1)).toEqual({ action: 'wait_text', text: '' })
    const gone = removeStep(d, 2)
    expect(gone.steps).toHaveLength(3)
    expect(gone.variables).toEqual([])
  })

  it('knows an unchanged edit, and the values a run still needs', () => {
    const d = report()
    expect(sameDraft(draftOf(d), d)).toBe(true)
    expect(sameDraft(markVariable(d, 1), d)).toBe(false)
    // Titan's profile isn't written; another one is kept.
    expect(draftOf({ ...d, profile: 'default' }).profile).toBeUndefined()
    expect(draftOf({ ...d, profile: 'p-client-sites' }).profile).toBe('p-client-sites')
    const vars = [
      { name: 'month', label: 'Month', default: '' },
      { name: 'folder', label: 'Folder', default: 'Finance' }
    ]
    expect(missingValues(vars, {}).map((v) => v.name)).toEqual(['month'])
    expect(missingValues(vars, { month: 'June' })).toEqual([])
  })
})

describe('the last run, step by step', () => {
  it('marks each step with how the run went', () => {
    expect(stepStates(null, 3)).toEqual(['none', 'none', 'none'])
    expect(stepStates(run({ status: 'passed', done: 4, step: 4 }), 4)).toEqual([
      'done',
      'done',
      'done',
      'done'
    ])
    expect(stepStates(run({ status: 'running', step: 2, done: 1 }), 4)).toEqual([
      'done',
      'current',
      'todo',
      'todo'
    ])
    expect(stepStates(run({ status: 'waiting', step: 4, done: 3 }), 4)[3]).toBe('waiting')
    expect(stepStates(run({ status: 'failed', step: 3, done: 2 }), 4)).toEqual([
      'done',
      'done',
      'failed',
      'todo'
    ])
    expect(stepStates(run({ status: 'stopped', step: 4, done: 3 }), 4)[3]).toBe('stopped')
  })

  it('places the marks by when each step began, in order and apart', () => {
    // Never run: spread evenly.
    expect(markPositions(null, 4)).toEqual([14, 38, 62, 86])
    expect(markPositions(null, 0)).toEqual([])
    const done = markPositions(
      run({ status: 'passed', done: 4, step: 4, marks: [0, 1000, 1000, 9000], endedAt: 11_000 }),
      4
    )
    expect(done[0]).toBe(2)
    // Two steps at the same moment still get two marks.
    expect(done[2]).toBeGreaterThan(done[1])
    expect(done[3]).toBeGreaterThan(done[2])
    expect(Math.max(...done)).toBeLessThanOrEqual(98)
    // Waiting for you after the last step doesn't stretch the line: the last step ends it.
    const waited = markPositions(
      run({ status: 'passed', done: 2, step: 2, total: 2, marks: [0, 1000], endedAt: 900_000 }),
      2
    )
    expect(waited).toEqual([2, 98])
    // Many steps at once stay apart and on the line.
    const crowd = markPositions(run({ status: 'passed', done: 9, marks: Array(9).fill(5) }), 9)
    for (let i = 1; i < 9; i++) expect(crowd[i] - crowd[i - 1]).toBeGreaterThanOrEqual(2.9)
    expect(crowd[8]).toBeLessThanOrEqual(98)
    // Half way: the steps not reached follow evenly after the last one reached.
    const half = markPositions(run({ step: 2, done: 1, marks: [0, 2000] }), 4)
    expect(half).toHaveLength(4)
    expect(half[2]).toBeGreaterThan(half[1])
    expect(half[3]).toBeGreaterThan(half[2])
  })

  it('says how a run went in a line', () => {
    expect(clock(41_200)).toBe('0:41')
    expect(clock(72_000)).toBe('1:12')
    expect(runWords(run({ step: 0 }))).toBe('Running: opening the first page')
    expect(runWords(run({ step: 2 }))).toBe('Running: step 2 of 4')
    expect(runWords(run({ status: 'waiting', step: 4 }))).toBe('Waiting for you at step 4 of 4')
    expect(runWords(run({ status: 'passed', done: 4, step: 4, endedAt: 13_000 }))).toBe(
      'Ran to the end in 0:12: 4 steps'
    )
    expect(
      runWords(run({ status: 'failed', step: 3, error: 'Couldn’t find Month on the page.' }))
    ).toBe('Stopped at step 3 of 4: Couldn’t find Month on the page.')
    expect(runWords(run({ status: 'failed', step: 0, error: 'net::ERR' }))).toBe(
      'Couldn’t open the first page: net::ERR'
    )
    expect(runWords(run({ status: 'stopped', step: 4, error: 'You didn’t approve it.' }))).toBe(
      'Stopped at step 4 of 4: You didn’t approve it.'
    )
  })

  it('sums a recording up in the list', () => {
    const r = {
      steps: [1, 2, 3],
      runs: [] as ReplayRun[],
      scheduled: [] as { enabled: boolean; nextAt: number | null }[]
    }
    expect(recordingSub(r)).toBe('3 steps · not scheduled')
    expect(recordingSub({ ...r, scheduled: [{ enabled: true, nextAt: 5 }] })).toBe(
      '3 steps · scheduled'
    )
    // A once that already ran has nothing to come.
    expect(recordingSub({ ...r, scheduled: [{ enabled: true, nextAt: null }] })).toBe(
      '3 steps · not scheduled'
    )
    expect(recordingSub({ ...r, runs: [run({ status: 'failed' })] })).toBe(
      '3 steps · last run stopped'
    )
    expect(recordingSub({ ...r, runs: [run({ status: 'waiting' })] })).toBe(
      '3 steps · waiting for you'
    )
  })
})

describe('the engine’s record of replays (decisions §86.7)', () => {
  it('writes each step as it begins and how the run ended', () => {
    const clockNow = { now: 1_000_000 }
    let changes = 0
    const replays = createReplayStore({
      db: openDb(':memory:'),
      now: () => clockNow.now,
      onChange: () => void changes++
    })
    const note = replays.start('export', 't1', 3)
    expect(replays.list('export')[0]).toMatchObject({ status: 'running', step: 0, total: 3 })
    clockNow.now += 500
    note.step(1)
    clockNow.now += 1500
    note.step(2)
    expect(replays.list('export')[0]).toMatchObject({ step: 2, done: 1, marks: [500, 2000] })
    clockNow.now += 100
    note.end({
      status: 'failed',
      step: 2,
      done: 1,
      error: 'Couldn’t find Export.',
      url: 'https://x'
    })
    // A second end changes nothing.
    note.end({ status: 'passed', step: null, done: 3, error: null })
    expect(replays.list('export')[0]).toMatchObject({
      status: 'failed',
      step: 2,
      done: 1,
      error: 'Couldn’t find Export.',
      url: 'https://x',
      endedAt: 1_002_100
    })
    expect(changes).toBe(4)
    replays.forget('export')
    expect(replays.list('export')).toEqual([])
  })

  it('keeps the last 20 per recording, for 90 days', () => {
    const clockNow = { now: 1_000_000_000_000 }
    const replays = createReplayStore({ db: openDb(':memory:'), now: () => clockNow.now })
    replays.start('old', null, 1)
    for (let i = 0; i < RUNS_KEPT + 5; i++) {
      clockNow.now += 1000
      replays.start('busy', null, 1)
    }
    expect(replays.list('busy', 100)).toHaveLength(RUNS_KEPT)
    expect(replays.list('old')).toHaveLength(1)
    clockNow.now += RUN_HISTORY_DAYS * 86_400_000 + 1
    replays.start('new', null, 1)
    expect(replays.list('old')).toEqual([])
  })
})

describe('Recordings through the engine', () => {
  it('lists each step’s outcome, the steps that ask, its schedules and its profile', async () => {
    const browser = fakeBrowser()
    const engine = await testEngine({ browser: browser.host })
    try {
      await call(engine, 'POST', '/v1/automations/recording-save', {
        recording: {
          name: 'send-report',
          title: 'Send the monthly report',
          url: 'https://portal.example/reports',
          variables: [{ name: 'month', label: 'Month', default: 'May' }],
          steps: [
            { action: 'fill', label: 'Month', value: '{{month}}' },
            { action: 'click', role: 'button', text: 'Export' },
            { action: 'pause', note: 'Enter the code from your phone' },
            { action: 'click', role: 'button', text: 'Send report' }
          ]
        }
      })
      const listed = await call(engine, 'GET', '/v1/automations')
      const r = listed.body.recordings[0]
      expect(r.asks).toEqual([null, null, 'pause', 'final'])
      expect(r.profile).toBe('default')
      expect(r.runs).toEqual([])
      expect(r.scheduled).toEqual([])

      await call(engine, 'POST', '/v1/automations/schedule', {
        name: 'Report on Mondays',
        when: { kind: 'daily', time: '09:00', days: [1] },
        action: { kind: 'recording', recording: 'send-report' }
      })
      const ran = await call(engine, 'POST', '/v1/automations/recording-run', {
        name: 'send-report',
        values: { month: 'June' }
      })
      const taskId: string = ran.body.task.id
      expect(ran.body.recordings[0].scheduled).toEqual([
        expect.objectContaining({ name: 'Report on Mondays', whenText: 'Every Monday at 09:00' })
      ])
      // The pause hands over: the run waits for the user at step 3.
      const pause = await until(
        () => engine.parts.store.listApprovals({ taskId, status: 'pending' })[0]
      )
      const waiting = (await call(engine, 'GET', '/v1/automations')).body.recordings[0].runs[0]
      expect(waiting).toMatchObject({ status: 'waiting', step: 3, done: 2, total: 4, taskId })
      await call(engine, 'POST', `/v1/approvals/${pause.id}`, { answer: 'approve' })
      // The final step asks too; the user says no, and the run says where it stopped.
      const final = await until(() =>
        engine.parts.store
          .listApprovals({ taskId, status: 'pending' })
          .find((a) => a.summary.includes('Send report'))
      )
      await call(engine, 'POST', `/v1/approvals/${final.id}`, { answer: 'deny' })
      await engine.parts.runtime.settled(taskId)
      const stopped = (await call(engine, 'GET', '/v1/automations')).body.recordings[0].runs[0]
      expect(stopped).toMatchObject({ status: 'stopped', step: 4, done: 3 })
      expect(stopped.error).toContain('Send report')
      expect(stopped.marks).toHaveLength(4)
      expect(browser.clicked).toEqual(['Export'])

      // Removing the recording forgets its runs.
      await call(engine, 'POST', '/v1/automations/recording-remove', { name: 'send-report' })
      expect(engine.parts.automation.replays.list('send-report')).toEqual([])
    } finally {
      await engine.close()
    }
  })

  it('a run that ends marks every step done', async () => {
    const browser = fakeBrowser()
    const engine = await testEngine({ browser: browser.host })
    try {
      await call(engine, 'POST', '/v1/automations/recording-save', {
        recording: {
          name: 'export',
          url: 'https://portal.example',
          steps: [
            { action: 'click', role: 'link', text: 'Reports' },
            { action: 'click', role: 'button', text: 'Export' }
          ]
        }
      })
      const ran = await call(engine, 'POST', '/v1/automations/recording-run', { name: 'export' })
      await engine.parts.runtime.settled(ran.body.task.id)
      const last = (await call(engine, 'GET', '/v1/automations')).body.recordings[0].runs[0]
      expect(last).toMatchObject({ status: 'passed', step: 2, done: 2, total: 2, error: null })
      expect(last.endedAt).toBeGreaterThanOrEqual(last.startedAt)
    } finally {
      await engine.close()
    }
  })
})
