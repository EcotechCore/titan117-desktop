// The computer-use panel in the chat (decisions §92.4): its state is read only from what
// the window already has, a task's status, its waiting cards and its computer_ calls.
import { describe, expect, it } from 'vitest'

import {
  canStop,
  computerPanel,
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
