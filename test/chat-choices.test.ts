// What a chat chooses for itself (decisions §102): how hard the model thinks, which folders
// it works in, which agent has it (and Titan handing it over), waiting for the user in the
// browser, each agent's icon, and what the Chats list says a chat used.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { Engine } from '../src/engine/lib/engine'
import { effortField } from '../src/engine/lib/openrouter'
import { narrowAllowed } from '../src/engine/permissions'
import {
  checkEnvironment,
  EnvironmentError,
  narrowFolders,
  readEnvironments
} from '../src/shared/environments'
import { shortModelName, vendorOf } from '../src/shared/model-vendors'
import {
  ALL_PROTECTIONS,
  askLevelChange,
  askLevelLabel,
  askLevelOf
} from '../src/shared/protections'
import type { Activity, Task } from '../src/shared/protocol'
import { filterModels, modelChoices } from '../src/renderer/src/chat-controls-lib'
import { chatUse } from '../src/renderer/src/chats-lib'
import { handOverOf } from '../src/renderer/src/layout-lib'
import { call, MODEL, scripted, tempFolder, testEngine, until } from './helpers'

let engine: Engine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

async function finished(e: Engine, id: string): Promise<Task> {
  return until(async () => {
    const { body } = await call(e, 'GET', `/v1/tasks/${id}`)
    const task = body.task as Task
    return task.status === 'done' || task.status === 'error' ? task : null
  })
}

const toolOutputs = async (e: Engine, id: string): Promise<string[]> => {
  const { body } = await call(e, 'GET', `/v1/tasks/${id}`)
  return (body.messages as { message: { role: string; output?: string } }[])
    .filter((m) => m.message.role === 'tool')
    .map((m) => m.message.output ?? '')
}

describe('effort (decisions §102.1)', () => {
  it('is sent the way each provider reads it', () => {
    expect(effortField('openrouter', 'high')).toEqual({ reasoning: { effort: 'high' } })
    expect(effortField('openai', 'low')).toEqual({ reasoning_effort: 'low' })
    expect(effortField('google', 'medium')).toEqual({ reasoning_effort: 'medium' })
    expect(effortField('openrouter', undefined)).toEqual({})
  })

  it('reaches the model with the task, and a chat without one sends nothing', async () => {
    const model = scripted([{ text: 'ok' }])
    engine = await testEngine({ fetch: model.fetch })
    const plain = await call(engine, 'POST', '/v1/tasks', { text: 'hi', model: MODEL })
    await finished(engine, plain.body.task.id)
    expect(model.requests[0]!.body.reasoning).toBeUndefined()

    const hard = await call(engine, 'POST', '/v1/tasks', {
      text: 'hi',
      model: MODEL,
      effort: 'high'
    })
    expect(hard.body.task.effort).toBe('high')
    await finished(engine, hard.body.task.id)
    expect(model.requests.at(-1)!.body.reasoning).toEqual({ effort: 'high' })
  })

  it('refuses a level that is not one of the three', async () => {
    engine = await testEngine({ fetch: scripted([{ text: 'ok' }]).fetch })
    const bad = await call(engine, 'POST', '/v1/tasks', { text: 'hi', model: MODEL, effort: 'max' })
    expect(bad.status).toBe(400)
  })

  it('changes between turns, and the next message uses it', async () => {
    const model = scripted([{ text: 'ok' }])
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'hi', model: MODEL })
    const id = body.task.id as string
    await finished(engine, id)
    const changed = await call(engine, 'PUT', `/v1/tasks/${id}/choices`, { effort: 'low' })
    expect(changed.body.task.effort).toBe('low')
    await call(engine, 'POST', `/v1/tasks/${id}/messages`, { text: 'again', model: MODEL })
    await until(() => model.requests.length >= 2)
    await finished(engine, id)
    expect(model.requests.at(-1)!.body.reasoning).toEqual({ effort: 'low' })
    // Back to the model's own.
    const cleared = await call(engine, 'PUT', `/v1/tasks/${id}/choices`, { effort: null })
    expect(cleared.body.task.effort ?? null).toBeNull()
  })

  it('a model that refuses the setting is asked again without it', async () => {
    const model = scripted((body) => (body.reasoning ? { status: 400 } : { text: 'done anyway' }))
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'hi',
      model: MODEL,
      effort: 'medium'
    })
    const task = await finished(engine, body.task.id)
    expect(task.status).toBe('done')
    expect(model.requests).toHaveLength(2)
    expect(model.requests[0]!.body.reasoning).toEqual({ effort: 'medium' })
    expect(model.requests[1]!.body.reasoning).toBeUndefined()
  })
})

describe('environments (decisions §102.2)', () => {
  it('hold only folders that are already allowed', () => {
    const allowed = ['C:\\work\\a', 'C:\\work\\b']
    expect(checkEnvironment({ name: ' Clients ', folders: ['C:\\work\\a'] }, allowed)).toEqual({
      name: 'Clients',
      folders: ['C:\\work\\a']
    })
    expect(() => checkEnvironment({ name: 'X', folders: ['C:\\elsewhere'] }, allowed)).toThrow(
      EnvironmentError
    )
    expect(() => checkEnvironment({ name: 'X', folders: [] }, allowed)).toThrow(EnvironmentError)
    expect(() => checkEnvironment({ name: '', folders: allowed }, allowed)).toThrow(
      EnvironmentError
    )
  })

  it('only ever narrow what a chat may reach', () => {
    const allowed = ['/a', '/b', '/c']
    const envs = [{ id: 'env_abcdef', name: 'Two', folders: ['/b', '/gone', '/a'] }]
    // No environment: every allowed folder. One: its folders that are still allowed.
    expect(narrowFolders(allowed, null, envs)).toEqual(allowed)
    expect(narrowFolders(allowed, 'env_abcdef', envs).sort()).toEqual(['/a', '/b'])
    // A folder taken away in Settings leaves the environment too.
    expect(narrowFolders(['/c'], 'env_abcdef', envs)).toEqual([])
    // An environment that was deleted gives a chat nothing, never everything.
    expect(narrowFolders(allowed, 'env_zzzzzz', envs)).toEqual([])
    expect(narrowAllowed(allowed, ['/b', '/nope'])).toEqual(['/b'])
    expect(readEnvironments('not json')).toEqual([])
  })

  it('are made from allowed folders, and a chat in one cannot read outside it', async () => {
    const a = tempFolder('titan117-env-a-')
    const b = tempFolder('titan117-env-b-')
    mkdirSync(join(a, 'docs'))
    writeFileSync(join(a, 'docs', 'in.txt'), 'inside the environment')
    writeFileSync(join(b, 'out.txt'), 'allowed, but not in this environment')
    const model = scripted([
      {
        toolCalls: [
          { name: 'read_file', input: { path: join(b, 'out.txt') } },
          { name: 'read_file', input: { path: join(a, 'docs', 'in.txt') } }
        ]
      },
      { text: 'done' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: a })
    engine.addFolder(b)

    const outside = await call(engine, 'POST', '/v1/environments', {
      name: 'Bad',
      folders: [tempFolder('titan117-env-x-')]
    })
    expect(outside.status).toBe(400)

    const made = await call(engine, 'POST', '/v1/environments', { name: 'Only A', folders: [a] })
    expect(made.status).toBe(200)
    const env = made.body.environment.id as string
    expect((await call(engine, 'GET', '/v1/state')).body.environments).toEqual([
      { id: env, name: 'Only A', folders: [a] }
    ])

    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'read both',
      model: MODEL,
      environment: env
    })
    expect(body.task.environment).toBe(env)
    await finished(engine, body.task.id)
    const [refused, read] = await toolOutputs(engine, body.task.id)
    expect(refused).not.toContain('allowed, but not in this environment')
    expect(read).toContain('inside the environment')

    // An environment that doesn't exist is refused, not ignored.
    const none = await call(engine, 'POST', '/v1/tasks', {
      text: 'hi',
      model: MODEL,
      environment: 'env_nosuchone'
    })
    expect(none.status).not.toBe(200)

    // Deleted while a chat uses it: that chat reaches nothing, not everything.
    await call(engine, 'DELETE', `/v1/environments/${env}`)
    await call(engine, 'POST', `/v1/tasks/${body.task.id}/messages`, {
      text: 'again',
      model: MODEL
    })
    await finished(engine, body.task.id)
    expect((await call(engine, 'GET', '/v1/state')).body.environments).toEqual([])
  })
})

describe('handing a chat to another agent (decisions §102.3)', () => {
  it('Titan hands over, it is logged, and the user switches back', async () => {
    const model = scripted([
      {
        toolCalls: [
          { name: 'agent_hand_over', input: { agent: 'Researcher', why: 'It is research.' } }
        ]
      },
      { text: 'Here is what I found.' }
    ])
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'research x', model: MODEL })
    const id = body.task.id as string
    const task = await finished(engine, id)
    expect(task.agent).toBe('Researcher')

    // The first call was Titan's, with the hand-over tool; the next is the Researcher's,
    // with its own tools only: it can't hand the chat on, or touch files or the shell.
    const names = (n: number): string[] =>
      ((model.requests[n]!.body.tools ?? []) as { function: { name: string } }[]).map(
        (t) => t.function.name
      )
    expect(names(0)).toContain('agent_hand_over')
    expect(names(1)).not.toContain('agent_hand_over')
    expect(names(1)).not.toContain('write_file')
    expect(names(1)).not.toContain('run_command')

    const detail = (await call(engine, 'GET', `/v1/tasks/${id}`)).body
    const note = (detail.activity as Activity[]).find((a) => a.tool === 'agent_hand_over')
    expect(note?.summary).toBe('Titan handed this chat to Researcher: It is research.')
    expect(handOverOf(task, detail.activity)).toMatchObject({ tool: 'agent_hand_over' })
    // The Chats list knows both worked here.
    expect((await call(engine, 'GET', '/v1/state')).body.usage[id].agents).toEqual(
      expect.arrayContaining(['Titan', 'Researcher'])
    )

    const back = await call(engine, 'PUT', `/v1/tasks/${id}/agent`, { agent: 'Titan' })
    expect(back.body.task.agent).toBe('Titan')
    const after = (await call(engine, 'GET', `/v1/tasks/${id}`)).body
    expect(handOverOf(after.task, after.activity)).toBeNull()
    expect(
      (after.activity as Activity[]).some((a) => /You switched this chat/.test(a.summary))
    ).toBe(true)
  })

  it('only Titan can, and only to an agent that exists', async () => {
    const model = scripted([
      { toolCalls: [{ name: 'agent_hand_over', input: { agent: 'Nobody', why: 'x' } }] },
      { text: 'ok' }
    ])
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'x', model: MODEL })
    expect((await finished(engine, body.task.id)).agent).toBe('Titan')

    // Another agent isn't offered the tool at all.
    const other = await call(engine, 'POST', '/v1/tasks', {
      text: 'x',
      model: MODEL,
      agent: 'Researcher'
    })
    await finished(engine, other.body.task.id)
    const tools = (model.requests.at(-1)!.body.tools ?? []) as { function: { name: string } }[]
    expect(tools.map((t) => t.function.name)).not.toContain('agent_hand_over')
    expect(
      (await call(engine, 'PUT', `/v1/tasks/${other.body.task.id}/agent`, { agent: 'Nobody' }))
        .status
    ).not.toBe(200)
  })

  it('the window shows the hand-over only while that agent has the chat', () => {
    const task = { agent: 'Researcher', parentId: null } as Task
    const act = (tool: string | null, agent: string, summary: string): Activity =>
      ({ kind: 'task', tool, agent, summary }) as Activity
    const handed = act('agent_hand_over', 'Researcher', 'Titan handed this chat to Researcher: x')
    expect(handOverOf(task, [handed])).toBe(handed)
    expect(handOverOf({ ...task, agent: 'Titan' }, [handed])).toBeNull()
    expect(handOverOf({ ...task, parentId: 'p' }, [handed])).toBeNull()
    // The user chose an agent themself afterwards: nothing was handed over.
    const chose = act(null, 'Researcher', 'You switched this chat from Titan to Researcher')
    expect(handOverOf(task, [handed, chose])).toBeNull()
    expect(handOverOf({ ...task, agent: 'Writer' }, [handed])).toBeNull()
  })
})

describe('waiting for you in the browser (decisions §102.7)', () => {
  it('the browser comes back only for a task that is working', async () => {
    engine = await testEngine({ fetch: scripted([{ text: 'ok' }]).fetch })
    expect((await call(engine, 'POST', '/v1/tasks/nope/browser', {})).status).toBe(404)
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'hi', model: MODEL })
    await finished(engine, body.task.id)
    expect((await call(engine, 'POST', `/v1/tasks/${body.task.id}/browser`, {})).status).toBe(409)
  })
})

describe('an agent’s icon (decisions §102.6)', () => {
  it('is one of your avatars, kept for the agent, and goes when the avatar does', async () => {
    engine = await testEngine({ fetch: scripted([{ text: 'ok' }]).fetch })
    const draft = { name: 'Ledger', shape: 'nuage', color: 'violet', face: 'fier', finish: 'glow' }
    const id = (await call(engine, 'POST', '/v1/avatars', draft)).body.avatar.id as string
    const worn = await call(engine, 'PUT', '/v1/avatars/agents/Researcher', { avatar: id })
    expect(worn.body).toEqual({ agents: { Researcher: id } })
    expect(
      (await call(engine, 'PUT', '/v1/avatars/agents/Researcher', { avatar: 'av_nosuch000' }))
        .status
    ).not.toBe(200)
    expect((await call(engine, 'DELETE', `/v1/avatars/${id}`)).body.agents).toEqual({})
  })
})

describe('when it asks, from the chat (decisions §102.4)', () => {
  it('names the level and never switches the last ask off', () => {
    expect(askLevelOf(ALL_PROTECTIONS)).toBe('changes')
    expect(askLevelOf({ ...ALL_PROTECTIONS, approvals: false })).toBe('loss')
    expect(askLevelOf({ ...ALL_PROTECTIONS, approvals: false, payOrderDelete: false })).toBe('none')
    expect(askLevelLabel('changes')).toBe('Asks before changes')
    expect(askLevelChange('loss')).toEqual({ approvals: false, payOrderDelete: true })
    expect(askLevelChange('changes')).toEqual({ approvals: true, payOrderDelete: true })
  })
})

describe('the model menu (decisions §102.1)', () => {
  it('knows whose model it is', () => {
    expect(vendorOf('openrouter:anthropic/claude-sonnet-5.5').name).toBe('Anthropic')
    expect(vendorOf('openrouter:openai/gpt-5').name).toBe('OpenAI')
    expect(vendorOf('openrouter:google/gemini-3-pro').name).toBe('Google')
    expect(vendorOf('openrouter:meta-llama/llama-4').name).toBe('Meta')
    expect(vendorOf('anthropic:claude-opus-5-5').name).toBe('Anthropic')
    expect(vendorOf('local:qwen3-4b', 'Qwen 3 4B').name).toBe('Alibaba')
    expect(vendorOf('local:mystery').name).toBe('On this laptop')
    expect(vendorOf('openrouter:newco/model-1').name).toBe('Newco')
    expect(shortModelName('Anthropic: Claude Sonnet 5.5')).toBe('Claude Sonnet 5.5')
  })

  it('lists local models, your keys, then the cloud; and finds by any word', () => {
    const local = [{ id: 'qwen3', name: 'Qwen 3', state: 'ready' }] as never
    const own = [
      { id: 'anthropic:claude-opus-5-5', name: 'claude-opus-5-5', provider: 'anthropic' }
    ]
    const cloud = [
      { id: 'openai/gpt-5', name: 'OpenAI: GPT-5' },
      { id: 'google/gemini-3', name: 'Google: Gemini 3' }
    ] as never
    const all = modelChoices(local, own as never, cloud, true)
    expect(all.map((c) => c.group)).toEqual(['laptop', 'keys', 'cloud', 'cloud'])
    expect(all[2]).toMatchObject({ id: 'openrouter:openai/gpt-5', name: 'GPT-5' })
    // Without a cloud key the cloud models aren't offered.
    expect(modelChoices(local, own as never, cloud, false)).toHaveLength(2)
    expect(filterModels(all, 'google').map((c) => c.name)).toEqual(['Gemini 3'])
    expect(filterModels(all, 'gpt openai')).toHaveLength(1)
    expect(filterModels(all, '  ')).toHaveLength(4)
    expect(filterModels(all, 'nothing like it')).toEqual([])
  })
})

describe('a chat’s usage in the list (decisions §102.9)', () => {
  const task = { agent: 'Titan', model: 'openrouter:test/model', costUsd: 0.042 } as Task
  const cloud = [{ id: 'test/model', name: 'Test: Model One', contextLength: 8000 }] as never

  it('says context, money, model and agents', () => {
    const use = chatUse(task, { chars: 6400, agents: ['Researcher', 'Titan'] }, cloud, null)
    expect(use).toEqual({
      percent: 20,
      level: 'ok',
      tokens: 1600,
      cost: '$0.042',
      model: 'Model One',
      agents: ['Titan', 'Researcher']
    })
    expect(chatUse(task, { chars: 31_000, agents: [] }, cloud, null).level).toBe('full')
  })

  it('has no percentage for a model whose size is unknown, and is fine with nothing yet', () => {
    const use = chatUse(
      { ...task, model: 'local:qwen', costUsd: 0 } as Task,
      undefined,
      cloud,
      null
    )
    expect(use.percent).toBeNull()
    expect(use.cost).toBe('free')
    expect(use.agents).toEqual(['Titan'])
  })

  it('the engine counts it for each chat', async () => {
    engine = await testEngine({ fetch: scripted([{ text: 'a short answer' }]).fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'hello there', model: MODEL })
    await finished(engine, body.task.id)
    const usage = (await call(engine, 'GET', '/v1/state')).body.usage[body.task.id]
    expect(usage.chars).toBeGreaterThan(20)
    expect(usage.agents).toEqual(['Titan'])
  })
})
