// What a step costs (decisions §72): an agent with many tools is shown a core
// set and finds the rest, what is shown changes no right, and the fixed start
// of the conversation is marked for reuse where a provider needs the mark.
import { afterEach, describe, expect, it } from 'vitest'
import { writeFileSync } from 'fs'
import { join } from 'path'

import type { ChatMessage } from '../src/shared/protocol'
import type { Engine } from '../src/engine/lib/engine'
import { agentMayUse, BUILT_IN_AGENTS, TITAN } from '../src/engine/lib/agents'
import { cachesWhenMarked, markCache, toWire } from '../src/engine/lib/openrouter'
import { systemParts } from '../src/engine/runtime'
import { createToolChoice, FIND_TOOL, SHOW_ALL_CHARS_LOCAL } from '../src/engine/tool-choice'
import { builtInTools } from '../src/engine/tools'
import { call, MODEL, scripted, tempFolder, testEngine, until } from './helpers'

let engine: Engine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

const offeredTo = (name: string): typeof builtInTools => {
  const def = BUILT_IN_AGENTS.find((a) => a.name === name)!
  return builtInTools.filter((t) => agentMayUse(def, t, { isPart: false }))
}
const user = (text: string): ChatMessage => ({ role: 'user', text })
const asks = (input: Record<string, unknown>): ChatMessage => ({
  role: 'assistant',
  text: '',
  toolCalls: [{ id: 'x', name: FIND_TOOL, input }]
})
const toolNames = (body: Record<string, unknown>): string[] =>
  ((body.tools as { function: { name: string } }[] | undefined) ?? []).map((t) => t.function.name)

describe('fewer tools on each step', () => {
  const titan = offeredTo(TITAN)
  const choice = createToolChoice(titan, { local: false })
  const size = (messages: ChatMessage[]): number => JSON.stringify(choice.specs(messages)).length

  it('shows Titan less than a third of its tool text, and every tool is named somewhere', () => {
    const everything = JSON.stringify(createToolChoice(titan, { local: false }).specs([])).length
    const before = titan.reduce((n, t) => n + t.description.length, 0)
    expect(everything).toBeLessThan(24_000)
    expect(before).toBeGreaterThan(20_000)
    const text = JSON.stringify(choice.specs([user('hello')]))
    for (const tool of titan) expect(text, tool.name).toContain(tool.name)
  })

  it('fits a local model', () => {
    const local = createToolChoice(titan, { local: true })
    expect(
      JSON.stringify(local.specs([user('make me a website with images')])).length
    ).toBeLessThan(SHOW_ALL_CHARS_LOCAL + 4_000)
  })

  it('leaves an agent with few tools as it was', () => {
    const few = createToolChoice(offeredTo('Researcher'), { local: false })
    expect(few.all).toBe(true)
    expect(few.specs([]).map((t) => t.name)).not.toContain(FIND_TOOL)
  })

  it("loads what the user's words need, in English and Romanian, without asking the model", () => {
    const has = (text: string, name: string): boolean =>
      choice.specs([user(text)]).some((t) => t.name === name)
    expect(has('Remind me every Monday to send invoices', 'schedule_create')).toBe(true)
    expect(has('Amintește-mi în fiecare luni', 'schedule_create')).toBe(true)
    expect(has('Deschide aplicațiile mele', 'app_preview')).toBe(true)
    expect(has('How many invoices are in my folder?', 'schedule_create')).toBe(false)
  })

  it('finds by name, by group and by description, and only grows at the end', () => {
    const start = choice.specs([user('hello')]).map((t) => t.name)
    const messages = [user('hello'), asks({ tools: ['browser', 'git_status'] })]
    const after = choice.specs(messages).map((t) => t.name)
    expect(after.slice(0, start.length)).toEqual(start)
    expect(after).toEqual(expect.arrayContaining(['browser_open', 'git_status']))
    expect(choice.find({ about: 'pause a schedule' }).names.join()).toContain('schedule')
    expect(choice.find({ tools: ['nothing_like_this'] })).toMatchObject({ names: [] })
    // The same messages always give the same tools: a resumed task carries on as it was.
    expect(choice.specs(messages).map((t) => t.name)).toEqual(after)
    expect(size(messages)).toBeLessThan(40_000)
  })

  it('never adds a tool the agent may not use', () => {
    const few = offeredTo(TITAN).filter((t) => !t.name.startsWith('browser_'))
    const limited = createToolChoice(few, { local: false })
    expect(
      limited.find({ tools: ['browser_open', 'browser'], about: 'browser' }).names
    ).not.toContain('browser_open')
  })

  it('a task gets more tools, and a tool that was never shown still goes through the permissions', async () => {
    const or = scripted([
      { toolCalls: [{ name: FIND_TOOL, input: { tools: ['git_status'] } }] },
      { toolCalls: [{ name: 'browser_open', input: {} }] },
      { text: 'Done.' }
    ])
    const folder = tempFolder()
    writeFileSync(join(folder, 'a.txt'), 'a')
    engine = await testEngine({ fetch: or.fetch, folder })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Hello', model: MODEL })
    await until(() => !engine!.parts.runtime.isRunning(body.task.id), 8000)
    const sent = or.requests.filter((r) => r.body.messages).map((r) => toolNames(r.body))
    expect(sent[0]).toContain(FIND_TOOL)
    expect(sent[0]).not.toContain('git_status')
    expect(sent[1]).toContain('git_status')
    expect(sent[1].slice(0, sent[0].length)).toEqual(sent[0])
    const detail = (await call(engine, 'GET', `/v1/tasks/${body.task.id}`)).body
    const answers = detail.messages
      .map((m: { message: ChatMessage }) => m.message)
      .filter((m: ChatMessage) => m.role === 'tool')
    expect(answers[0].output).toContain('git_status')
    // Not shown, called anyway with a bad input: the permission layer refused it.
    expect(answers[1].output).toMatch(/^Refused/)
    expect(sent[2]).toContain('browser_open')
  })
})

describe('prompt caching', () => {
  it('keeps what changes between tasks after what stays the same', () => {
    const a = systemParts(['C:/work'], { memories: ['Likes tea'] })
    const b = systemParts(['C:/work'], { memories: ['Lives in Cluj'], pastTasks: ['x'] })
    expect(a.text.slice(0, a.stable)).toBe(b.text.slice(0, b.stable))
    expect(a.text.slice(a.stable)).toContain('Likes tea')
  })

  it('marks the start and the end for Claude and the Qwen models that need it, and nothing else', () => {
    expect(cachesWhenMarked('anthropic/claude-opus-5.5')).toBe(true)
    expect(cachesWhenMarked('qwen/qwen3-max')).toBe(true)
    expect(cachesWhenMarked('qwen/qwen3.5-plus-02-15')).toBe(false)
    expect(cachesWhenMarked('openai/gpt-6-luna')).toBe(false)
    const wire = markCache(
      toWire('FIXED and changing', [
        user('hi'),
        { role: 'assistant', text: '', toolCalls: [{ id: '1', name: 'a', input: {} }] },
        { role: 'tool', callId: '1', name: 'a', output: 'result' }
      ]),
      5
    )
    const cache_control = { type: 'ephemeral' }
    expect(wire[0].content).toEqual([
      { type: 'text', text: 'FIXED', cache_control },
      { type: 'text', text: ' and changing', cache_control }
    ])
    expect(wire[1].content).toBe('hi')
    expect(wire[3].content).toEqual([{ type: 'text', text: 'result', cache_control }])
  })
})
