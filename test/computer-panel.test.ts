// The computer-use panel in the chat (decisions §92.4): its state is read only from what
// the window already has, a task's status, its waiting cards and its computer_ calls.
import { describe, expect, it } from 'vitest'

import {
  canSteer,
  canStop,
  computerPanel,
  elapsedWords,
  errorSizes,
  meterWords,
  DONE_SHOWS_MS,
  ERROR_SHOWS_MS,
  SCREEN_DOING,
  STATE_WORDS,
  type ComputerPanelInput
} from '../src/renderer/src/computer-panel-lib'
import { COMPANION_STATES } from '../src/shared/screen-overlay'
import type { ChatMessage, StoredMessage, TaskStatus } from '../src/shared/protocol'

let seq = 0
function msg(message: ChatMessage, createdAt: number): StoredMessage {
  seq++
  return { id: `m${seq}`, taskId: 't', seq, createdAt, message }
}

const ask = (at: number, text = 'Rename the file in Explorer'): StoredMessage =>
  msg({ role: 'user', text }, at)
const calls = (at: number, ...names: string[]): StoredMessage =>
  msg(
    {
      role: 'assistant',
      text: '',
      toolCalls: names.map((name, i) => ({ id: `c${at}-${i}`, name, input: {} }))
    },
    at
  )
const result = (at: number, callId: string, name: string): StoredMessage =>
  msg({ role: 'tool', callId, name, output: 'ok' }, at)

function input(
  over: Partial<ComputerPanelInput> & { status?: TaskStatus } = {}
): ComputerPanelInput {
  return {
    task: { status: over.status ?? 'running', note: null, updatedAt: 1000 },
    messages: [],
    approvals: [],
    activity: [],
    ...over
  }
}

describe('the computer-use panel', () => {
  it('is not there for a task that does not use the computer', () => {
    expect(computerPanel(input({ messages: [ask(1), calls(2, 'read_file')] }), 3)).toBeNull()
  })

  it('is not there when only an earlier turn used the computer', () => {
    const messages = [
      ask(1),
      calls(2, 'computer_click'),
      result(3, 'c2-0', 'computer_click'),
      ask(10, 'Now write me a poem'),
      calls(11, 'write_file')
    ]
    const activity = [
      { at: 2, kind: 'tool' as const, tool: 'computer_click', summary: 'Click Save' }
    ]
    expect(computerPanel(input({ messages, activity }), 12)).toBeNull()
  })

  it('is working while a computer call has no result yet, and says what it does', () => {
    const messages = [ask(1), calls(5, 'computer_click')]
    expect(computerPanel(input({ messages }), 6)).toMatchObject({
      state: 'working',
      words: 'Working',
      doing: 'Clicking',
      stoppable: true
    })
    const activity = [
      { at: 6, kind: 'tool' as const, tool: 'computer_click', summary: 'Click “Save” in Notepad' }
    ]
    expect(computerPanel(input({ messages, activity }), 7)?.doing).toBe('Click “Save” in Notepad')
  })

  it('is thinking between calls, with the last thing it did', () => {
    const messages = [ask(1), calls(5, 'computer_type'), result(6, 'c5-0', 'computer_type')]
    const activity = [
      { at: 5, kind: 'tool' as const, tool: 'computer_type', summary: 'Type the name' }
    ]
    expect(computerPanel(input({ messages, activity }), 7)).toMatchObject({
      state: 'thinking',
      doing: 'Last: Type the name',
      stoppable: true
    })
  })

  it('waits for the user while a card of the task waits, and says what for', () => {
    const approvals = [
      {
        status: 'pending' as const,
        tool: 'computer_plan',
        summary: 'Use Notepad and Explorer to rename the file',
        createdAt: 3
      }
    ]
    const view = computerPanel(input({ messages: [ask(1)], approvals }), 4)
    expect(view).toMatchObject({ state: 'paused', words: 'Waiting for you', stoppable: true })
    expect(view?.doing).toBe('Use Notepad and Explorer to rename the file')
    expect(
      computerPanel(input({ status: 'waiting', messages: [ask(1), calls(2, 'computer_look')] }), 4)
    ).toMatchObject({ state: 'paused' })
  })

  it('shows Done for a moment after the task ended, then goes', () => {
    const detail = input({ status: 'done', messages: [ask(1), calls(2, 'computer_click')] })
    const done = computerPanel(detail, 1000 + 10)
    expect(done).toMatchObject({ state: 'done', stoppable: false, until: 1000 + DONE_SHOWS_MS })
    expect(computerPanel(detail, 1000 + DONE_SHOWS_MS)).toBeNull()
  })

  it('shows an error with the task’s reason, for a while, without Stop', () => {
    const detail = input({ status: 'error', messages: [ask(1), calls(2, 'computer_click')] })
    detail.task = { ...detail.task, note: 'Notepad closed.' }
    expect(computerPanel(detail, 1010)).toMatchObject({
      state: 'error',
      doing: 'Notepad closed.',
      stoppable: false
    })
    expect(computerPanel(detail, 1000 + ERROR_SHOWS_MS)).toBeNull()
  })

  it('just goes when the user stopped the task', () => {
    expect(
      computerPanel(input({ status: 'stopped', messages: [ask(1), calls(2, 'computer_click')] }), 3)
    ).toBeNull()
  })

  it('keeps a long line short', () => {
    const activity = [
      { at: 5, kind: 'tool' as const, tool: 'computer_type', summary: 'x'.repeat(400) }
    ]
    const view = computerPanel(input({ messages: [ask(1)], activity }), 6)
    expect(view?.doing?.length).toBeLessThanOrEqual(160)
  })
})

describe('the steps, the time and the cost (decisions §105.10)', () => {
  const step = (
    at: number,
    tool: string,
    summary: string,
    kind: 'tool' | 'refused' = 'tool',
    costUsd = 0
  ): ComputerPanelInput['activity'][number] => ({ at, kind, tool, summary, costUsd })

  it('lists what was done in the apps this turn, in order, and not the looking', () => {
    const messages = [ask(1000), calls(2000, 'computer_click')]
    const activity = [
      step(500, 'computer_click', 'An earlier turn'),
      step(1100, 'computer_plan', 'Plan: fill the form'),
      step(1200, 'computer_look', 'Looked at the screen'),
      step(1500, 'computer_type', 'Typed “Ana Pop” in “Name”'),
      step(1700, 'computer_select', 'Chose “March” in “Month”'),
      step(1900, 'computer_click', 'Clicked “Pay now”', 'refused')
    ]
    const view = computerPanel(input({ messages, activity }), 13_000)!
    expect(view.steps).toEqual([
      { n: 1, words: 'Typed “Ana Pop” in “Name”', failed: false },
      { n: 2, words: 'Chose “March” in “Month”', failed: false },
      { n: 3, words: 'Clicked “Pay now”', failed: true }
    ])
  })

  it('says the step, the time since the request and the cost so far', () => {
    const messages = [ask(1000), calls(2000, 'computer_click')]
    const activity = [
      { at: 1100, kind: 'model' as const, tool: null, summary: 'Asked the model', costUsd: 0.03 },
      step(1500, 'computer_type', 'Typed “Ana Pop” in “Name”', 'tool', 0.011)
    ]
    // One step is done and a click is running: it is on step 2, twelve seconds in.
    expect(computerPanel(input({ messages, activity }), 13_000)!.meter).toBe(
      'Step 2 · 12 s · $0.04'
    )
    // Once it ended the clock stands where it ended.
    const done = input({ status: 'done', messages, activity })
    done.task = { ...done.task, updatedAt: 9000 }
    expect(computerPanel(done, 9100)!.meter).toBe('Step 1 · 8 s · $0.04')
  })

  it('writes the time and leaves out what there is nothing to say about', () => {
    expect(elapsedWords(59_999)).toBe('59 s')
    expect(elapsedWords(125_000)).toBe('2 min 5 s')
    expect(meterWords(0, 3000, 0)).toBe('3 s')
    expect(meterWords(4, 61_000, 0.129)).toBe('Step 4 · 1 min 1 s · $0.13')
  })
})

describe('an error in two sizes (decisions §105.11)', () => {
  it('shows the first sentence, and keeps the rest for Details', () => {
    const note =
      'Notepad stopped answering. The helper waited 30 seconds for control-press and got no answer; the task was stopped at step 4.'
    expect(errorSizes(note)).toEqual({ short: 'Notepad stopped answering.', detail: note })
    const detail = input({ status: 'error', messages: [ask(1), calls(2, 'computer_click')] })
    detail.task = { ...detail.task, note }
    expect(computerPanel(detail, 1010)).toMatchObject({
      state: 'error',
      doing: 'Notepad stopped answering.',
      detail: note
    })
  })

  it('has no Details when the short size says it all, and cuts a long first sentence', () => {
    expect(errorSizes('Notepad closed.')).toEqual({ short: 'Notepad closed.', detail: null })
    expect(errorSizes(null)).toEqual({ short: null, detail: null })
    const long = errorSizes('x'.repeat(300))
    expect(long.short!.length).toBe(90)
    expect(long.detail).toBe('x'.repeat(300))
    // A version number's dot doesn't end the sentence.
    expect(errorSizes('App 3.2 closed. Open it again.').short).toBe('App 3.2 closed.')
  })
})

describe('a message typed while it works (decisions §105.12)', () => {
  it('is offered only while a computer-use task runs and no card waits', () => {
    const messages = [ask(1), calls(5, 'computer_click')]
    expect(canSteer(input({ messages }), 6)).toBe(true)
    // Thinking between steps too.
    expect(
      canSteer(input({ messages: [...messages, result(6, 'c5-0', 'computer_click')] }), 7)
    ).toBe(true)
    // Not in a task that doesn't use the computer, not once it ended, not while a card waits.
    expect(canSteer(input({ messages: [ask(1), calls(2, 'read_file')] }), 3)).toBe(false)
    expect(canSteer(input({ status: 'done', messages }), 6)).toBe(false)
    expect(canSteer(input({ status: 'waiting', messages }), 6)).toBe(false)
    const approvals = [
      { status: 'pending' as const, tool: 'computer_plan', summary: 'Use Notepad', createdAt: 5 }
    ]
    expect(canSteer(input({ messages, approvals }), 6)).toBe(false)
  })
})

describe('the words', () => {
  it('gives every state but idle words, and on the screen a line under them', () => {
    for (const state of COMPANION_STATES) {
      if (state === 'idle') continue
      expect(STATE_WORDS[state]).toBeTruthy()
      expect(SCREEN_DOING[state]).toBeTruthy()
    }
  })

  it('offers Stop only while the task runs', () => {
    expect(COMPANION_STATES.filter(canStop)).toEqual(['thinking', 'working', 'paused'])
  })

  it('never asks for a password or a code', () => {
    const all = [...Object.values(STATE_WORDS), ...Object.values(SCREEN_DOING)].join(' ')
    expect(all).not.toMatch(/password|passcode|\bcode\b|PIN/i)
  })
})
