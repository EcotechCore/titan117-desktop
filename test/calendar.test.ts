// Layout v3 (decisions §86.6): Automations as a calendar. Which runs fall in
// the days on screen, where they sit in a day, what a clicked slot becomes,
// and the engine's short history of past runs.
import { describe, expect, it } from 'vitest'

import { createAgentStore } from '../src/engine/lib/agents'
import { RUN_HISTORY_DAYS } from '../src/engine/lib/automation/schedule'
import { createAutomation } from '../src/engine/lib/automation/service'
import { openDb } from '../src/engine/lib/db'
import type { Runtime } from '../src/engine/runtime'
import {
  addDays,
  calendarEvents,
  dateText,
  dayChips,
  defaultSlot,
  EVENT_MINUTES,
  fromInputs,
  kindCounts,
  kindOf,
  layoutDay,
  monthDays,
  occurrences,
  range,
  rangeTitle,
  repeatLabel,
  step,
  timeText,
  triggers,
  weekStart,
  whenFor,
  type CalEvent,
  type RunRow,
  type ScheduleRow,
  type When
} from '../src/renderer/src/calendar-lib'
import { MODEL } from './helpers'

const at = (text: string): number => new Date(text).getTime()

/** Wednesday 16 Dec 2026, 14:40. */
const NOW = at('2026-12-16T14:40:00')
const WEEK = { from: at('2026-12-14T00:00:00'), to: at('2026-12-21T00:00:00') }

function schedule(
  id: string,
  when: When,
  action: ScheduleRow['action'] = { kind: 'task', agent: 'Titan' },
  more: Partial<ScheduleRow> = {}
): ScheduleRow {
  return {
    id,
    name: id,
    enabled: true,
    nextAt: null,
    lastAt: null,
    lastTaskId: null,
    lastNote: null,
    whenText: 'when',
    actionText: 'what',
    source: 'you',
    when,
    action,
    ...more
  }
}

describe('the days on screen', () => {
  it('starts a week on Monday and keeps to whole days', () => {
    expect(weekStart(NOW)).toBe(WEEK.from)
    // A Sunday belongs to the week that began six days before.
    expect(weekStart(at('2026-12-20T23:59:00'))).toBe(WEEK.from)
    expect(weekStart(WEEK.from)).toBe(WEEK.from)
    expect(range('week', NOW)).toEqual(WEEK)
    expect(range('day', NOW)).toEqual({
      from: at('2026-12-16T00:00:00'),
      to: at('2026-12-17T00:00:00')
    })
  })

  it('lays a month out in whole weeks around it', () => {
    const days = monthDays(NOW)
    // December 2026 starts on a Tuesday: 30 Nov to 3 Jan, five weeks.
    expect(days).toHaveLength(35)
    expect(days[0]).toEqual({ at: at('2026-11-30T00:00:00'), inMonth: false })
    expect(days[1]).toEqual({ at: at('2026-12-01T00:00:00'), inMonth: true })
    expect(days[34]).toEqual({ at: at('2027-01-03T00:00:00'), inMonth: false })
    expect(range('month', NOW)).toEqual({
      from: at('2026-11-30T00:00:00'),
      to: at('2027-01-04T00:00:00')
    })
    // A month that needs six weeks gets them (August 2026 starts on a Saturday).
    expect(monthDays(at('2026-08-10T00:00:00'))).toHaveLength(42)
    // February 2027 starts on a Monday and fits four.
    expect(monthDays(at('2027-02-10T00:00:00'))).toHaveLength(28)
  })

  it('steps by a day, a week or a month', () => {
    expect(step('day', NOW, 1)).toBe(at('2026-12-17T00:00:00'))
    expect(step('week', NOW, -1)).toBe(at('2026-12-07T00:00:00'))
    expect(step('month', NOW, 1)).toBe(at('2027-01-01T00:00:00'))
    // From the 31st, the next month is the next month, not the one after.
    expect(step('month', at('2027-01-31T10:00:00'), 1)).toBe(at('2027-02-01T00:00:00'))
  })

  it('names what is on screen', () => {
    expect(rangeTitle('week', NOW, 'en-GB')).toBe('14 – 20 December 2026')
    expect(rangeTitle('week', at('2026-12-01T00:00:00'), 'en-GB')).toBe('30 Nov – 6 Dec 2026')
    expect(rangeTitle('week', at('2026-12-30T00:00:00'), 'en-GB')).toBe('28 Dec 2026 – 3 Jan 2027')
    expect(rangeTitle('month', NOW, 'en-GB')).toBe('December 2026')
    expect(rangeTitle('day', NOW, 'en-GB')).toContain('16 December 2026')
  })
})

describe('when a schedule runs', () => {
  it('finds every clock time in the days on screen', () => {
    expect(
      occurrences({ kind: 'daily', time: '08:00', days: [1, 2, 3, 4, 5] }, WEEK.from, WEEK.to)
    ).toEqual([14, 15, 16, 17, 18].map((d) => at(`2026-12-${d}T08:00:00`)))
    expect(occurrences({ kind: 'daily', time: '10:30' }, WEEK.from, WEEK.to)).toHaveLength(7)
    expect(occurrences({ kind: 'daily', time: '09:00', days: [1] }, WEEK.from, WEEK.to)).toEqual([
      at('2026-12-14T09:00:00')
    ])
    expect(occurrences({ kind: 'once', at: NOW }, WEEK.from, WEEK.to)).toEqual([NOW])
    expect(occurrences({ kind: 'once', at: WEEK.to }, WEEK.from, WEEK.to)).toEqual([])
    // Things that happen have no clock time.
    expect(occurrences({ kind: 'folder' }, WEEK.from, WEEK.to)).toEqual([])
    expect(occurrences({ kind: 'event' }, WEEK.from, WEEK.to)).toEqual([])
  })

  it('runs a monthly one on the last day of a month without its day, like the scheduler', () => {
    const month = range('month', at('2027-02-10T00:00:00'))
    expect(occurrences({ kind: 'monthly', day: 31, time: '09:00' }, month.from, month.to)).toEqual([
      at('2027-02-28T09:00:00')
    ])
    expect(occurrences({ kind: 'monthly', day: 16, time: '09:00' }, WEEK.from, WEEK.to)).toEqual([
      at('2026-12-16T09:00:00')
    ])
    expect(occurrences({ kind: 'monthly', day: 1, time: '09:00' }, WEEK.from, WEEK.to)).toEqual([])
  })
})

describe('what the calendar draws', () => {
  const brief = schedule('Morning brief', { kind: 'daily', time: '08:00', days: [1, 2, 3, 4, 5] })
  const prices = schedule('Prices', { kind: 'daily', time: '10:00' }, { kind: 'watch' })
  const invoices = schedule(
    'Export invoices',
    { kind: 'daily', time: '11:30', days: [2] },
    { kind: 'recording' }
  )
  const runs: RunRow[] = [
    {
      scheduleId: brief.id,
      at: at('2026-12-14T08:00:20'),
      taskId: 't1',
      note: 'Started.',
      status: 'done'
    },
    {
      scheduleId: brief.id,
      at: at('2026-12-15T08:00:10'),
      taskId: 't2',
      note: 'Started.',
      status: 'done'
    },
    {
      scheduleId: invoices.id,
      at: at('2026-12-15T11:30:05'),
      taskId: null,
      note: 'Not run: choose a model on the Models screen.',
      status: 'failed'
    },
    {
      scheduleId: brief.id,
      at: at('2026-12-16T08:00:10'),
      taskId: 't3',
      note: 'Started.',
      status: 'running'
    },
    // A schedule that was removed since, and a run from another week.
    {
      scheduleId: 'gone',
      at: at('2026-12-15T09:00:00'),
      taskId: null,
      note: 'Started.',
      status: 'done'
    },
    {
      scheduleId: brief.id,
      at: at('2026-12-11T08:00:00'),
      taskId: 't0',
      note: 'Started.',
      status: 'done'
    }
  ]
  const all = { schedules: [brief, prices, invoices], runs, ...WEEK, now: NOW }

  it('shows past runs as they happened and the rest of the week as still to come', () => {
    const events = calendarEvents(all)
    const of = (id: string): CalEvent[] => events.filter((e) => e.scheduleId === id)
    expect(of(brief.id).map((e) => [new Date(e.at).getDate(), e.state])).toEqual([
      [14, 'done'],
      [15, 'done'],
      [16, 'running'],
      [17, 'next'],
      [18, 'next']
    ])
    // Today at 10:00 has passed without a run kept: nothing is made up for it.
    expect(of(prices.id).map((e) => new Date(e.at).getDate())).toEqual([17, 18, 19, 20])
    const failed = of(invoices.id)
    expect(failed).toHaveLength(1)
    expect(failed[0]).toMatchObject({ state: 'failed', kind: 'recording', taskId: null })
    expect(failed[0].sub).toContain('choose a model')
    expect(events.every((e) => e.at >= WEEK.from && e.at < WEEK.to)).toBe(true)
    expect([...events].sort((a, b) => a.at - b.at)).toEqual(events)
    // A past run opens its task.
    expect(of(brief.id)[0].taskId).toBe('t1')
  })

  it('hides the kinds that are switched off', () => {
    const events = calendarEvents({ ...all, hidden: ['task', 'recording'] })
    expect(new Set(events.map((e) => e.kind))).toEqual(new Set(['watch']))
    expect(calendarEvents({ ...all, hidden: ['task', 'watch', 'recording'] })).toEqual([])
  })

  it('draws a paused schedule as paused, and nothing for a one-off that is over', () => {
    const paused = schedule('Paused', { kind: 'daily', time: '18:00' }, undefined, {
      enabled: false
    })
    const over = schedule('Once', { kind: 'once', at: at('2026-12-15T09:00:00') })
    const later = schedule('Launch post', { kind: 'once', at: at('2026-12-17T14:00:00') })
    const events = calendarEvents({ schedules: [paused, over, later], runs: [], ...WEEK, now: NOW })
    expect(events.filter((e) => e.scheduleId === 'Paused').every((e) => e.state === 'paused')).toBe(
      true
    )
    expect(events.filter((e) => e.scheduleId === 'Paused')).toHaveLength(5)
    expect(events.filter((e) => e.scheduleId === 'Once')).toHaveLength(0)
    expect(events.filter((e) => e.scheduleId === 'Launch post')).toHaveLength(1)
  })

  it('counts "every N hours" from the engine’s next time, and draws only the next of a frequent one', () => {
    const next = at('2026-12-16T16:00:00')
    const hours = schedule('Every 6 hours', { kind: 'interval', minutes: 360 }, undefined, {
      nextAt: next
    })
    const often = schedule('Every 15 minutes', { kind: 'interval', minutes: 15 }, undefined, {
      nextAt: at('2026-12-16T14:45:00')
    })
    const off = schedule('Off', { kind: 'interval', minutes: 120 }, undefined, {
      nextAt: next,
      enabled: false
    })
    const day = range('day', NOW)
    const events = calendarEvents({ schedules: [hours, often, off], runs: [], ...day, now: NOW })
    expect(events.map((e) => [e.scheduleId, timeText(e.at)])).toEqual([
      ['Every 15 minutes', '14:45'],
      ['Every 6 hours', '16:00'],
      ['Every 6 hours', '22:00']
    ])
  })

  it('gives the month view one line per schedule, with how often it runs that day', () => {
    const next = at('2026-12-17T03:00:00')
    const hours = schedule('Every 6 hours', { kind: 'interval', minutes: 360 }, undefined, {
      nextAt: next
    })
    const day = range('day', next)
    const chips = dayChips(
      calendarEvents({ schedules: [hours, brief], runs: [], ...day, now: NOW })
    )
    expect(chips.map((c) => [c.event.title, timeText(c.event.at), c.count])).toEqual([
      ['Every 6 hours', '03:00', 4],
      ['Morning brief', '08:00', 1]
    ])
  })

  it('lists what runs on an event apart, and counts each kind', () => {
    const folder = schedule('New invoices', { kind: 'folder' })
    const mail = schedule('Client mail', { kind: 'event' }, { kind: 'notify' })
    const list = [brief, prices, invoices, folder, mail]
    expect(triggers(list).map((s) => s.id)).toEqual(['New invoices', 'Client mail'])
    expect(calendarEvents({ schedules: [folder, mail], runs: [], ...WEEK, now: NOW })).toEqual([])
    expect(kindCounts(list)).toEqual({ task: 3, watch: 1, recording: 1 })
    expect(kindOf({ kind: 'recipe' })).toBe('task')
  })
})

describe('a day’s column', () => {
  const event = (key: string, time: string): CalEvent => ({
    key,
    scheduleId: key,
    title: key,
    sub: '',
    kind: 'task',
    at: at(`2026-12-16T${time}:00`),
    state: 'next',
    taskId: null,
    note: null
  })

  it('puts runs that overlap side by side, and gives the rest the full width', () => {
    const placed = layoutDay([
      event('a', '08:00'),
      event('b', '08:15'),
      event('c', '08:50'),
      event('d', '12:00')
    ])
    const by = Object.fromEntries(placed.map((p) => [p.event.key, p]))
    expect(by.a).toMatchObject({ minute: 480, lane: 0, lanes: 2 })
    expect(by.b).toMatchObject({ minute: 495, lane: 1, lanes: 2 })
    // c starts after a ended, so it takes a's column; it still overlaps b.
    expect(by.c).toMatchObject({ lane: 0, lanes: 2 })
    expect(by.d).toMatchObject({ minute: 720, lane: 0, lanes: 1 })
  })

  it('keeps the last run of the day inside the day', () => {
    const [late] = layoutDay([event('late', '23:50')])
    expect(late.minute).toBe(24 * 60 - EVENT_MINUTES)
  })
})

describe('a clicked time slot', () => {
  const slot = at('2026-12-16T11:00:00')

  it('becomes a "when" the scheduler accepts', () => {
    expect(whenFor('once', slot)).toEqual({ kind: 'once', at: slot })
    expect(whenFor('daily', slot)).toEqual({ kind: 'daily', time: '11:00' })
    expect(whenFor('weekdays', slot)).toEqual({
      kind: 'daily',
      time: '11:00',
      days: [1, 2, 3, 4, 5]
    })
    expect(whenFor('weekly', slot)).toEqual({ kind: 'daily', time: '11:00', days: [3] })
    expect(whenFor('monthly', slot)).toEqual({ kind: 'monthly', day: 16, time: '11:00' })
    expect(repeatLabel('weekly', slot)).toBe('Every week on Wednesday')
    expect(repeatLabel('monthly', slot)).toBe('Every month on day 16')
  })

  it('fills the form’s date and time, and reads them back', () => {
    expect(dateText(slot)).toBe('2026-12-16')
    expect(timeText(slot)).toBe('11:00')
    expect(fromInputs('2026-12-16', '11:00')).toBe(slot)
    expect(fromInputs('', '11:00')).toBeNull()
    expect(fromInputs('2026-12-16', '')).toBeNull()
  })

  it('starts New automation at a time still to come', () => {
    // Today on screen: the next full hour.
    expect(defaultSlot(NOW, NOW)).toBe(at('2026-12-16T15:00:00'))
    // Another day: 09:00 there.
    expect(defaultSlot(addDays(NOW, 2), NOW)).toBe(at('2026-12-18T09:00:00'))
    // A day already gone: the next full hour from now.
    expect(defaultSlot(addDays(NOW, -3), NOW)).toBe(at('2026-12-16T15:00:00'))
  })
})

describe('the engine’s history of past runs', () => {
  function scheduler(): {
    auto: ReturnType<typeof createAutomation>
    clock: { now: number }
    running: Set<string>
  } {
    const clock = { now: at('2026-11-24T10:00:00') }
    const running = new Set<string>()
    let started = 0
    const runtime = {
      isRunning: (id: string) => running.has(id),
      start: () => ({ id: `t${++started}` }),
      runDirect: () => ({ id: `t${++started}` })
    } as unknown as Runtime
    let model: string | null = MODEL
    const auto = createAutomation({
      db: openDb(':memory:'),
      dataDir: null,
      runtime: () => runtime,
      agents: createAgentStore({ dir: null }),
      defaultModel: () => model,
      locked: () => null,
      onChange: () => undefined,
      now: () => clock.now
    })
    return Object.assign({ auto, clock, running }, { noModel: () => (model = null) })
  }

  it('keeps each run with its task, and a run that could not start without one', () => {
    const s = scheduler() as ReturnType<typeof scheduler> & { noModel(): void }
    const { auto, clock, running } = s
    const made = auto.schedules.create({
      name: 'Hourly',
      when: { kind: 'interval', minutes: 60 },
      action: { kind: 'task', agent: 'Titan', prompt: 'Check.' },
      source: 'you'
    })
    clock.now += 3600_000
    auto.tick()
    const first = clock.now
    // The next one is skipped while the first is still going.
    running.add('t1')
    clock.now += 3600_000
    auto.tick()
    running.clear()
    // Then no model is chosen.
    s.noModel()
    clock.now += 3600_000
    auto.tick()
    expect(auto.schedules.runs(0)).toEqual([
      { scheduleId: made.id, at: first, taskId: 't1', note: 'Started.', started: true },
      expect.objectContaining({
        taskId: null,
        started: false,
        note: expect.stringContaining('Skipped')
      }),
      expect.objectContaining({
        taskId: null,
        started: false,
        note: expect.stringContaining('Not run')
      })
    ])
    // Only what is asked for comes back.
    expect(auto.schedules.runs(first + 1)).toHaveLength(2)
  })

  it('keeps Run now, forgets runs after 90 days, and removes them with the schedule', () => {
    const { auto, clock } = scheduler()
    const made = auto.schedules.create({
      name: 'Morning briefing',
      when: { kind: 'daily', time: '08:00' },
      action: { kind: 'task', agent: 'Titan', prompt: 'Brief me.' },
      source: 'you'
    })
    auto.schedules.runNow(made.id)
    expect(auto.schedules.runs(0)).toHaveLength(1)
    clock.now += (RUN_HISTORY_DAYS + 1) * 86_400_000
    auto.tick()
    // The old one went when the new one was kept.
    expect(auto.schedules.runs(0).map((r) => r.at)).toEqual([clock.now])
    auto.schedules.remove(made.id)
    expect(auto.schedules.runs(0)).toEqual([])
  })
})
