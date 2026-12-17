// The model of a computer-use task (decisions §89.7, §89.17): Claude Sonnet 5.5 on the
// user's own Anthropic key when they picked none, and their pick wins, from any provider.
import { afterEach, describe, expect, it } from 'vitest'
import { COMPUTER_MODEL_OF_TASK } from '../src/shared/protocol'
import { readSettings } from '../src/engine/lib/computer/levels'
import { COMPUTER_DEFAULT_MODEL, computerModel, isModelId } from '../src/engine/lib/computer/model'
import {
  checkChange,
  ComputerSettingsError,
  createComputerSettings
} from '../src/engine/lib/computer/settings'
import { fakeComputer, someWindows } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

const OPUS = 'anthropic:claude-opus-5-5'
const SONNET = 'anthropic:claude-sonnet-5-5'
const LUNA = 'openrouter:openai/gpt-6-luna'
const OPENAI = 'openai:gpt-6-luna'
// Not a real key: only its shape.
const ANTHROPIC_KEY = ['sk', 'ant', 'api03', 'x'.repeat(40)].join('-')

describe('which model a computer-use task uses', () => {
  const choose = (
    over: Partial<Parameters<typeof computerModel>[0]>
  ): ReturnType<typeof computerModel> =>
    computerModel({
      taskModel: OPUS,
      picked: null,
      agentModel: null,
      hasAnthropicKey: true,
      reachable: () => true,
      ...over
    })

  it('is Claude Sonnet 5.5 on the Anthropic key when nothing was picked', () => {
    expect(COMPUTER_DEFAULT_MODEL).toBe(SONNET)
    expect(choose({})).toEqual({ model: SONNET, why: 'default' })
    expect(choose({ taskModel: 'anthropic:claude-fable-5-2' })).toEqual({
      model: SONNET,
      why: 'default'
    })
    // Already on it: nothing changes.
    expect(choose({ taskModel: SONNET })).toEqual({ model: SONNET, why: 'kept' })
  })

  it('keeps the pick of another Claude model, an OpenRouter model and an OpenAI model', () => {
    for (const picked of [OPUS, LUNA, OPENAI, 'google:gemini-3-pro', 'local:some-model'])
      for (const taskModel of [OPUS, SONNET, LUNA, OPENAI])
        expect(choose({ picked, taskModel })).toEqual({ model: picked, why: 'picked' })
    // "The model of the task": whatever the task was started with stays.
    for (const taskModel of [OPUS, LUNA, OPENAI])
      expect(choose({ picked: COMPUTER_MODEL_OF_TASK, taskModel })).toEqual({
        model: taskModel,
        why: 'kept'
      })
  })

  it('never moves a task off another provider by default', () => {
    for (const taskModel of [LUNA, MODEL, OPENAI, 'google:gemini-3-pro', 'local:some-model'])
      expect(choose({ taskModel })).toEqual({ model: taskModel, why: 'kept' })
  })

  it('keeps the model the user gave an agent', () => {
    expect(choose({ agentModel: OPUS })).toEqual({ model: OPUS, why: 'kept' })
    // A pick in Settings is the user's word about desktop apps, so it still counts.
    expect(choose({ agentModel: OPUS, picked: LUNA })).toEqual({ model: LUNA, why: 'picked' })
  })

  it('breaks nothing without an Anthropic key, or with a pick that can no longer be reached', () => {
    expect(choose({ hasAnthropicKey: false })).toEqual({ model: OPUS, why: 'kept' })
    expect(choose({ hasAnthropicKey: false, taskModel: LUNA })).toEqual({
      model: LUNA,
      why: 'kept'
    })
    expect(choose({ picked: OPENAI, taskModel: LUNA, reachable: () => false })).toEqual({
      model: LUNA,
      why: 'kept'
    })
    expect(choose({ reachable: () => false })).toEqual({ model: OPUS, why: 'kept' })
  })

  it('knows a model id by its source', () => {
    expect(isModelId(SONNET)).toBe(true)
    expect(isModelId(LUNA)).toBe(true)
    expect(isModelId('local:x')).toBe(true)
    expect(isModelId('anthropic:')).toBe(false)
    expect(isModelId('claude-sonnet-5-5')).toBe(false)
    expect(isModelId(7)).toBe(false)
  })
})

describe('Settings → Computer use: the model', () => {
  function page(key: boolean): ReturnType<typeof createComputerSettings> {
    let saved: unknown = null
    return createComputerSettings({
      read: () => saved,
      write: (next) => (saved = next),
      host: fakeComputer(someWindows()).host,
      problem: () => null,
      hasAnthropicKey: () => key
    })
  }

  it('shows the default: Claude Sonnet 5.5 with an Anthropic key, none without', async () => {
    expect((await page(true).view()).defaultModel).toEqual({
      id: SONNET,
      name: 'Claude Sonnet 5.5'
    })
    expect((await page(false).view()).defaultModel).toBeNull()
    expect(readSettings(null).model).toBeNull()
    expect(readSettings({ model: 7 }).model).toBeNull()
  })

  it('saves any model the user picks, and the default again', async () => {
    const service = page(true)
    for (const model of [OPUS, LUNA, OPENAI, COMPUTER_MODEL_OF_TASK]) {
      await service.change(checkChange({ action: 'model', model }))
      expect(service.get().model).toBe(model)
    }
    await service.change(checkChange({ action: 'model', model: null }))
    expect(service.get().model).toBeNull()
    expect(() => checkChange({ action: 'model', model: 'anything' })).toThrow(ComputerSettingsError)
    // The limit and the lists are untouched by it.
    expect(service.get()).toMatchObject({ taskLimitUsd: 1, raised: [], never: [] })
  })
})

/** Claude's answer as the Messages API streams it: tool calls, or a last line of text. */
function claude(calls: { name: string; input: object }[], text = ''): Response {
  const events: object[] = [
    {
      type: 'message_start',
      message: {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 1 }
      }
    }
  ]
  let index = 0
  if (text) {
    events.push(
      { type: 'content_block_start', index, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index, delta: { type: 'text_delta', text } },
      { type: 'content_block_stop', index }
    )
    index += 1
  }
  for (const c of calls) {
    events.push(
      {
        type: 'content_block_start',
        index,
        content_block: {
          type: 'tool_use',
          id: `c${index}_${Math.random()}`,
          name: c.name,
          input: {}
        }
      },
      {
        type: 'content_block_delta',
        index,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(c.input) }
      },
      { type: 'content_block_stop', index }
    )
    index += 1
  }
  events.push(
    {
      type: 'message_delta',
      delta: { stop_reason: calls.length ? 'tool_use' : 'end_turn', stop_sequence: null },
      usage: { output_tokens: 9 }
    },
    { type: 'message_stop' }
  )
  const body = events
    .map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`)
    .join('')
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } })
}

describe('a task that starts using desktop apps', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  const plan = { name: 'computer_plan', input: { plan: 'Read the note', apps: ['Notes'] } }
  const look = { name: 'computer_controls', input: { app: 'Notes' } }

  /**
   * A task on `model` that plans, looks once and ends. Gives the model each call to
   * Anthropic and to OpenRouter was made with, and the task as it ended.
   */
  async function run(
    model: string,
    options: { key?: boolean; picked?: string | null } = {}
  ): Promise<{ anthropic: string[]; openrouter: string[]; model: string; log: string[] }> {
    const anthropic: string[] = []
    const openrouter: string[] = []
    const turns = [{ toolCalls: [plan] }, { toolCalls: [look] }, { text: 'Read it.' }]
    // One conversation, whichever provider takes the next step.
    const next = (): (typeof turns)[number] =>
      turns[Math.min(anthropic.length + openrouter.length - 1, turns.length - 1)]
    const cloud = scripted(() => next())
    const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.includes('api.anthropic.com')) {
        const body = JSON.parse(
          input instanceof Request ? await input.clone().text() : String(init?.body ?? '{}')
        ) as { model: string }
        anthropic.push(body.model)
        const turn = next()
        return claude(turn.toolCalls ?? [], turn.text)
      }
      if (!url.endsWith('/models'))
        openrouter.push((JSON.parse(String(init?.body ?? '{}')) as { model: string }).model)
      return cloud.fetch(input, init)
    }) as typeof fetch
    engine = await testEngine({
      fetch: fake,
      folder: tempFolder(),
      computer: fakeComputer(someWindows()).host
    })
    if (options.key !== false) engine.setKeys({ anthropic: ANTHROPIC_KEY })
    if (options.picked !== undefined)
      await call(engine, 'PUT', '/v1/computer-settings', {
        action: 'model',
        model: options.picked
      })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Read the note that is open in Notes',
      model
    })
    const taskId = body.task.id as string
    const card = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    const task = engine.parts.store.getTask(taskId)!
    expect(task.status).toBe('done')
    return {
      anthropic,
      openrouter,
      model: task.model,
      log: engine.parts.store.listActivity(taskId).map((a) => a.summary)
    }
  }

  it('goes on with Claude Sonnet 5.5 once the plan is approved, and says so', async () => {
    const done = await run(OPUS)
    // The plan was made on the task's own model; every step after it on the default.
    expect(done.anthropic).toEqual(['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-sonnet-5-5'])
    expect(done.model).toBe(SONNET)
    expect(done.log.join('\n')).toMatch(
      /Using Claude Sonnet 5\.5 from here, the default for desktop apps.*Settings, under Computer use/
    )
  })

  it('keeps another Claude model the user picked', async () => {
    const done = await run(OPUS, { picked: OPUS })
    expect(done.anthropic).toEqual(['claude-opus-5-5', 'claude-opus-5-5', 'claude-opus-5-5'])
    expect(done.model).toBe(OPUS)
    expect(done.log.join('\n')).not.toMatch(/Sonnet/)
  })

  it('keeps the model of the task when the user chose that', async () => {
    const done = await run(OPUS, { picked: COMPUTER_MODEL_OF_TASK })
    expect(done.anthropic).toEqual(['claude-opus-5-5', 'claude-opus-5-5', 'claude-opus-5-5'])
  })

  it('uses an OpenRouter model the user picked, even for a task started on Claude', async () => {
    const done = await run(OPUS, { picked: MODEL })
    expect(done.anthropic).toEqual(['claude-opus-5-5'])
    expect(done.openrouter).toEqual(['test/model', 'test/model'])
    expect(done.model).toBe(MODEL)
    expect(done.log.join('\n')).toMatch(/Using the model you picked for desktop apps/)
  })

  it('leaves a task on OpenRouter alone, with an Anthropic key and without one', async () => {
    const withKey = await run(MODEL)
    expect(withKey.anthropic).toEqual([])
    expect(withKey.openrouter).toEqual(['test/model', 'test/model', 'test/model'])
    expect(withKey.model).toBe(MODEL)
    await engine!.close()
    const without = await run(MODEL, { key: false })
    expect(without.anthropic).toEqual([])
    expect(without.model).toBe(MODEL)
    expect(without.log.join('\n')).not.toMatch(/Sonnet/)
  })

  it('goes on as it is when the picked model has no key any more', async () => {
    const done = await run(MODEL, { key: false, picked: OPUS })
    expect(done.openrouter).toEqual(['test/model', 'test/model', 'test/model'])
    expect(done.model).toBe(MODEL)
  })
})

describe('the model named in the task panel', () => {
  it('names a model on the user’s own key in full', async () => {
    const { modelName } = await import('../src/renderer/src/format')
    expect(modelName(SONNET, null)).toBe('claude-sonnet-5-5')
    expect(modelName(OPENAI, null)).toBe('gpt-6-luna')
    expect(modelName(LUNA, null)).toBe('openai/gpt-6-luna')
  })
})
