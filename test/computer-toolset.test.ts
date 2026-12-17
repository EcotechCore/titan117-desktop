// Claude's own computer toolset on the user's Anthropic key (decisions §89.7):
// what is sent, how each of Claude's calls becomes a call of ours for the
// permission layer, and how the answers go back.
import { afterEach, describe, expect, it } from 'vitest'

import { createAnthropic, toAnthropic } from '../src/engine/lib/anthropic'
import {
  acceptsToolset,
  fromToolset,
  NOT_EXECUTED,
  TOOLSET_OFF,
  TOOLSET_REPLACES
} from '../src/engine/lib/computer/toolset'
import { heldKeys, type ComputerAccess } from '../src/engine/lib/computer/service'
import { PermissionError } from '../src/engine/lib/folders'
import { engineFetch } from '../src/engine/lib/net'
import type { ToolSpec, TurnRequest } from '../src/engine/models/types'
import { builtInTools as allTools } from '../src/engine/tools'
import { checkInput } from '../src/engine/tools/lib/define-tool'
import type { ChatMessage } from '../src/shared/protocol'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

const KEY = 'sk-ant-test-' + 'k'.repeat(30)

const spec = (name: string): ToolSpec => {
  const tool = allTools.find((t) => t.name === name)!
  return { name, description: tool.description, params: tool.params }
}

describe("Claude's calls as calls of ours", () => {
  it('maps every member we offer onto a tool that exists, with input that tool accepts', () => {
    const calls: [string, Record<string, unknown>, string, Record<string, unknown>][] = [
      ['screenshot', {}, 'computer_screenshot', {}],
      ['left_click', { coordinate: [500, 300] }, 'computer_click', { x: 500, y: 300 }],
      [
        'left_click',
        { coordinate: [500, 300], text: 'shift' },
        'computer_click',
        { x: 500, y: 300, hold: 'shift' }
      ],
      ['right_click', { coordinate: [1, 2] }, 'computer_click', { x: 1, y: 2, button: 'right' }],
      ['middle_click', { coordinate: [1, 2] }, 'computer_click', { x: 1, y: 2, button: 'middle' }],
      ['double_click', { coordinate: [1, 2] }, 'computer_click', { x: 1, y: 2, clicks: 2 }],
      ['triple_click', { coordinate: [1, 2] }, 'computer_click', { x: 1, y: 2, clicks: 3 }],
      [
        'left_click_drag',
        { start_coordinate: [200, 300], coordinate: [600, 300] },
        'computer_drag',
        { from_x: 200, from_y: 300, to_x: 600, to_y: 300 }
      ],
      [
        'scroll',
        { coordinate: [500, 400], scroll_direction: 'down', scroll_amount: 3 },
        'computer_scroll',
        { x: 500, y: 400, direction: 'down', amount: 3 }
      ],
      ['type', { text: 'Dear Ana,' }, 'computer_type', { text: 'Dear Ana,' }],
      ['key', { text: 'Tab', repeat: 4 }, 'computer_key', { keys: 'Tab', repeat: 4 }],
      ['key', { text: 'ctrl+s' }, 'computer_key', { keys: 'ctrl+s' }],
      ['wait', { duration: 2 }, 'computer_wait', { seconds: 2 }]
    ]
    for (const [member, input, name, mapped] of calls) {
      const ours = fromToolset(member, input)
      expect(ours).toEqual({ name, input: mapped })
      expect(TOOLSET_REPLACES.has(ours.name)).toBe(true)
      expect(checkInput(spec(ours.name).params, ours.input)).toBeNull()
    }
  })

  it('gives a member we do not offer a name no tool has, so it can never run', () => {
    for (const member of [...TOOLSET_OFF, 'something_new']) {
      const ours = fromToolset(member, { coordinate: [1, 2] })
      expect(allTools.some((t) => t.name === ours.name)).toBe(false)
    }
  })

  it('leaves what is missing to our own tools to say', () => {
    // A click with no point: Claude means "where the pointer is", which we never guess.
    expect(fromToolset('left_click', {})).toEqual({ name: 'computer_click', input: {} })
    expect(fromToolset('scroll', { scroll_direction: 'up' }).input).toEqual({ direction: 'up' })
  })

  it('is for the Claude 5 models only', () => {
    for (const model of [
      'claude-sonnet-5-5',
      'claude-opus-5-5',
      'claude-haiku-5-5',
      'claude-fable-5-2',
      'claude-opus-5',
      'claude-sonnet-5'
    ])
      expect(acceptsToolset(model)).toBe(true)
    for (const model of ['claude-opus-4-8', 'claude-sonnet-4-6', 'claude-haiku-4-5', 'gpt-5'])
      expect(acceptsToolset(model)).toBe(false)
  })
})

/** A fake Messages API stream whose turn is these tool calls. */
function stream(calls: { id: string; name: string; input: object; toolset?: boolean }[]): Response {
  const events: object[] = [
    {
      type: 'message_start',
      message: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude-sonnet-5-5',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 1 }
      }
    }
  ]
  calls.forEach((c, index) =>
    events.push(
      {
        type: 'content_block_start',
        index,
        content_block: {
          type: 'tool_use',
          id: c.id,
          name: c.name,
          input: {},
          ...(c.toolset ? { toolset_name: 'computer' } : {})
        }
      },
      {
        type: 'content_block_delta',
        index,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(c.input) }
      },
      { type: 'content_block_stop', index }
    )
  )
  events.push(
    {
      type: 'message_delta',
      delta: { stop_reason: 'tool_use', stop_sequence: null },
      usage: { output_tokens: 9 }
    },
    { type: 'message_stop' }
  )
  const body = events
    .map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`)
    .join('')
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } })
}

function fakeApi(answer: () => Response): {
  fetch: typeof fetch
  requests: { headers: Headers; body: Record<string, unknown> }[]
} {
  const requests: { headers: Headers; body: Record<string, unknown> }[] = []
  const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init)
    requests.push({ headers: req.headers, body: JSON.parse((await req.text()) || '{}') })
    return answer()
  }) as typeof fetch
  return { fetch: fake, requests }
}

const turn = (model: string, tools: string[], messages?: ChatMessage[]): TurnRequest => ({
  model,
  system: 'You are Titan.',
  messages: messages ?? [{ role: 'user', text: 'Save the note in Notes' }],
  tools: tools.map(spec),
  signal: new AbortController().signal,
  onText: () => undefined
})

const SHOWN = [
  'read_file',
  'computer_apps',
  'computer_plan',
  'computer_screenshot',
  'computer_controls',
  'computer_click',
  'computer_type',
  'computer_key',
  'computer_scroll',
  'computer_drag',
  'computer_wait',
  'computer_open_app'
].filter((name) => allTools.some((t) => t.name === name))

describe('a turn on the user’s Anthropic key', () => {
  it('offers Claude its toolset in place of our action tools, with no beta header', async () => {
    const api = fakeApi(() =>
      stream([
        { id: 'c1', name: 'left_click', input: { coordinate: [200, 150] }, toolset: true },
        { id: 'c2', name: 'key', input: { text: 'ctrl+s' }, toolset: true },
        { id: 'c3', name: 'computer_controls', input: { app: 'Notes' } }
      ])
    )
    const provider = createAnthropic({ fetch: engineFetch(api.fetch), key: () => KEY })
    const result = await provider.turn(turn('claude-sonnet-5-5', SHOWN))

    const sent = api.requests[0].body.tools as Record<string, unknown>[]
    const toolset = sent.filter((t) => t['type'] === 'computer_toolset_20260801')
    expect(toolset).toHaveLength(1)
    // No name and no screen size; the members nothing of ours stands behind are off.
    expect(Object.keys(toolset[0]).sort()).toEqual(['configs', 'type'])
    expect(toolset[0]['configs']).toEqual(
      Object.fromEntries(TOOLSET_OFF.map((member) => [member, { enabled: false }]))
    )
    const names = sent.map((t) => t['name']).filter(Boolean)
    for (const replaced of TOOLSET_REPLACES) expect(names).not.toContain(replaced)
    // The plan, the app list and the controls have no member: they stay our own tools.
    expect(names).toEqual(expect.arrayContaining(['computer_plan', 'computer_controls']))
    // It stands where the first of them stood.
    expect(sent.findIndex((t) => t['type'] === 'computer_toolset_20260801')).toBe(
      SHOWN.indexOf('computer_screenshot')
    )
    expect(api.requests[0].headers.get('anthropic-beta')).toBeNull()

    // What the permission layer is handed: our own tools, by name.
    expect(result.toolCalls).toEqual([
      { id: 'c1', name: 'computer_click', input: { x: 200, y: 150 } },
      { id: 'c2', name: 'computer_key', input: { keys: 'ctrl+s' } },
      { id: 'c3', name: 'computer_controls', input: { app: 'Notes' } }
    ])
    // The turn itself is kept as Claude wrote it, for the next request.
    expect((result.raw!.content as { name: string }[]).map((b) => b.name)).toEqual([
      'left_click',
      'key',
      'computer_controls'
    ])
  })

  it('keeps our own tools for an older Claude, and for a task without computer use', async () => {
    const api = fakeApi(() => stream([]))
    const provider = createAnthropic({ fetch: engineFetch(api.fetch), key: () => KEY })
    await provider.turn(turn('claude-opus-4-8', SHOWN))
    await provider.turn(turn('claude-sonnet-5-5', ['computer_apps', 'computer_plan']))
    for (const request of api.requests)
      expect(JSON.stringify(request.body.tools)).not.toContain('computer_toolset')
    expect((api.requests[0].body.tools as { name: string }[]).map((t) => t.name)).toContain(
      'computer_click'
    )
  })

  const talk: ChatMessage[] = [
    { role: 'user', text: 'Save the note' },
    {
      role: 'assistant',
      text: '',
      toolCalls: [
        { id: 'c1', name: 'computer_click', input: { x: 200, y: 150 } },
        { id: 'c2', name: 'computer_controls', input: {} }
      ],
      raw: {
        source: 'anthropic',
        prefix: 'p',
        content: [
          {
            type: 'tool_use',
            id: 'c1',
            name: 'left_click',
            toolset_name: 'computer',
            input: { coordinate: [200, 150] }
          },
          { type: 'tool_use', id: 'c2', name: 'computer_controls', input: {} }
        ]
      }
    },
    { role: 'tool', callId: 'c1', name: 'computer_click', output: 'Clicked "Text" in Notes.' },
    { role: 'tool', callId: 'c2', name: 'computer_controls', output: 'x', isError: true }
  ]

  it('names the toolset on the answer to a toolset call, and only there', () => {
    const wire = toAnthropic(talk, 'p', {}, true)
    expect(wire[1].content).toEqual((talk[1] as { raw: { content: unknown } }).raw.content)
    expect(wire[2].content).toEqual([
      {
        type: 'tool_result',
        tool_use_id: 'c1',
        content: 'Clicked "Text" in Notes.',
        toolset_name: 'computer'
      },
      { type: 'tool_result', tool_use_id: 'c2', content: 'x', is_error: true }
    ])
  })

  it('sends the same turn as our own calls when the toolset is not offered', () => {
    const wire = toAnthropic(talk, 'p', {})
    expect(wire[1].content).toEqual([
      { type: 'tool_use', id: 'c1', name: 'computer_click', input: { x: 200, y: 150 } },
      { type: 'tool_use', id: 'c2', name: 'computer_controls', input: {} }
    ])
    expect(JSON.stringify(wire)).not.toContain('toolset_name')
  })
})

function task(computer: FakeComputer): { access: ComputerAccess; answers: boolean[] } {
  const answers: boolean[] = []
  const access = computer.host.forTask('t1', async () => answers.shift() ?? false)
  return { access, answers }
}

const refused = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work
  } catch (error) {
    expect(error).toBeInstanceOf(PermissionError)
    return (error as Error).message
  }
  throw new Error('It was not refused.')
}

describe('what the toolset brought to every model', () => {
  it('holds Ctrl, Alt or Shift during a click, in an app with full use only', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Pick two lines', ['Notes', 'Visual Studio Code'])
    expect((await t.access.click({ x: 200, y: 150 }, 'left', 1, 'Shift')).text).toMatch(
      /holding shift/
    )
    expect(computer.actions).toEqual(['click 400,300 holding shift'])
    // A code editor is click only: no key is held there.
    expect(await refused(t.access.click({ x: 25, y: 310 }, 'left', 1, 'ctrl'))).toMatch(
      /click only: keys can't be held/
    )
    expect(computer.actions).toHaveLength(1)
  })

  it('never holds the Windows key, or a key that is not Ctrl, Alt or Shift', () => {
    expect(heldKeys(undefined)).toBe('')
    expect(heldKeys('shift+CTRL')).toBe('ctrl+shift')
    expect(() => heldKeys('super')).toThrow(/Windows key/)
    expect(() => heldKeys('ctrl+a')).toThrow(/Only Ctrl, Alt and Shift/)
  })

  it('clicks three times, and still asks before a final step', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Tidy up', ['Notes'])
    expect((await t.access.click({ x: 200, y: 150 }, 'left', 3)).text).toMatch(/^Triple-clicked/)
    // "Delete note" is at (150, 20) on the screen: (75, 10) in the picture.
    expect(await refused(t.access.click({ x: 75, y: 10 }, 'left', 3))).toMatch(/Delete note/)
    expect(computer.actions).toHaveLength(1)
  })

  it('waits only inside a task with an approved plan', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    expect(await refused(t.access.wait(0.01))).toMatch(/computer_plan/)
    t.answers.push(true)
    await t.access.plan('Wait for it', ['Notes'])
    expect(await t.access.wait(0.01)).toBe('Waited 0.01 seconds')
  })
})

describe('several desktop actions in one turn', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  it('stops at the first that fails: the rest are answered, not run', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Write', apps: ['Notes'] } }] },
      {
        toolCalls: [
          { name: 'computer_type', input: { text: 'one\ntwo' } },
          { name: 'computer_click', input: { x: 200, y: 150 } },
          { name: 'list_folder', input: { path: '.' } }
        ]
      },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Write two lines in Notes',
      model: MODEL
    })
    const taskId = body.task.id as string
    const approval = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${approval.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)

    const answers = engine.parts.store
      .listMessages(taskId)
      .map((m) => m.message)
      .filter((m) => m.role === 'tool')
    const click = answers.find((m) => m.name === 'computer_click')!
    expect(click.output).toBe(NOT_EXECUTED)
    expect(click.isError).toBe(true)
    expect(computer.actions).toEqual([])
    // A tool that isn't a desktop action still runs.
    expect(answers.find((m) => m.name === 'list_folder')!.isError).toBeUndefined()
  })
})
