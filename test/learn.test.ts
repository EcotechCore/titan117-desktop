// Learned tasks (decisions §74): what a recipe may hold, learning from a
// finished task in each way, running without a model through the permission
// layer, AI taking over, what makes one ready, and requests that repeat.
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

import type { Engine } from '../src/engine/lib/engine'
import { copySteps, forWriter, readWriter, type DoneCall } from '../src/engine/learn/from-task'
import { callInput, checkRecipe, fill, keep, STEP_TOOLS } from '../src/engine/learn/recipe'
import { alike, gist } from '../src/engine/learn/service'
import { builtInTools } from '../src/engine/tools'
import { wrapUntrusted } from '../src/engine/untrusted'
import { FREE_MODEL, type Recipe, type ToolCall } from '../src/shared/protocol'
import { call, MODEL, scripted, tempFolder, testEngine, until, type ScriptedTurn } from './helpers'

let engine: Engine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any
const done = (name: string, input: Record<string, unknown>, output = 'ok'): DoneCall => ({
  call: { id: 'x', name, input } as ToolCall,
  output
})

describe('what a recipe may hold', () => {
  it('only tools that exist, and none that sends, pays, publishes or deletes', () => {
    const names = new Set(builtInTools.map((t) => t.name))
    for (const tool of STEP_TOOLS) expect(names, tool).toContain(tool)
    for (const t of builtInTools)
      if (t.risk === 'external') expect(STEP_TOOLS.has(t.name), t.name).toBe(false)
    for (const tool of ['delete_file', 'git_push', 'newsletter_send', 'memory_save', 'skill_save'])
      expect(() => checkRecipe({ steps: [{ tool, input: {} }] })).toThrow(/may not use/)
  })

  it('never fills in a command or a script', () => {
    for (const [tool, input] of [
      ['run_command', { command: 'echo {{x}}' }],
      ['run_code', { language: 'javascript', code: 'console.log("{{x}}")' }]
    ] as const)
      expect(() =>
        checkRecipe({ inputs: [{ name: 'x', default: 'a' }], steps: [{ tool, input }] })
      ).toThrow(/can't be filled in/)
  })

  it('a script gets its values as data, whatever they say', () => {
    const evil = { x: '"); require("fs").rmSync("/"); ("', list: ["'", '\n', '\u2028'] }
    const js = callInput(
      { tool: 'run_code', input: { language: 'javascript', code: 'return recipe' } },
      evil
    ).code as string
    expect(new Function(js)()).toEqual(evil)
    const py = callInput(
      { tool: 'run_code', input: { language: 'python', code: 'print(1)' } },
      evil
    ).code as string
    expect(py.split('\n')[1]).toBe(`recipe = json.loads(${JSON.stringify(JSON.stringify(evil))})`)
  })

  it('what a step found never goes to the network or into a command', () => {
    const first = {
      tool: 'read_file',
      input: { path: 'a.txt' },
      save: { as: 'found', kind: 'text' }
    }
    for (const step of [
      { tool: 'web_fetch', input: { url: 'https://x.test/{{found}}' } },
      { tool: 'run_command', input: { command: 'npm test', folder: '{{found}}' } },
      { tool: 'read_site', input: { url: 'https://x.test' }, each: 'found' }
    ])
      expect(() => checkRecipe({ steps: [first, step] })).toThrow(/only your own inputs/)
    expect(() => checkRecipe({ steps: [first], finish: { instruction: 'Do {{found}}' } })).toThrow(
      /nothing gives/
    )
  })

  it('a value is filled in once: text that looks like a slot stays text', () => {
    expect(fill('{{a}}', { a: '{{b}}', b: 'secret' })).toBe('{{b}}')
    expect(fill('{{f|stem}}-{{f|ext}}', { f: 'x/Invoice 1.pdf' })).toBe('Invoice 1-pdf')
  })

  it('refuses unknown names, changes and too many steps', () => {
    const step = (input: unknown, more = {}): unknown => ({ tool: 'read_file', input, ...more })
    for (const bad of [
      { steps: [step({ path: '{{nothing}}' })] },
      { inputs: [{ name: 'a', default: '' }], steps: [step({ path: '{{a|constructor}}' })] },
      { steps: [step({ path: 'a' }, { each: 'nothing' })] },
      { steps: Array(31).fill(step({ path: 'a' })) },
      { inputs: [{ name: 'today' }], steps: [step({ path: 'a' })] },
      { steps: [] },
      {}
    ])
      expect(() => checkRecipe(bad), JSON.stringify(bad).slice(0, 80)).toThrow()
  })

  it('keeps the names a step listed', () => {
    const out = wrapUntrusted('a.pdf  (1.0 KB)\nsub/\nb.txt  (3 B)\n  a line in it', 'x')
    expect(keep(out, 'lines')).toEqual(['a.pdf', 'b.txt'])
    expect(keep('Nothing found.', 'lines')).toEqual([])
  })
})

describe('copying the steps', () => {
  it('makes what the user named an input', () => {
    const body = copySteps('Make the folder "Offers 2026-03" in C:\\w', [
      done('make_folder', { path: 'C:\\w\\Offers 2026-03' })
    ])
    expect(body.inputs.map((i) => i.default)).toContain('Offers 2026-03')
    expect(JSON.stringify(body.steps)).toContain('{{value1}}')
  })

  it('refuses what would be wrong next time', () => {
    const list = done('list_folder', { path: '.' }, 'invoice-88.pdf  (1 KB)')
    for (const calls of [
      [list, done('move_file', { from: 'invoice-88.pdf', to: 'in/invoice-88.pdf' })],
      [list, done('run_code', { language: 'javascript', code: 'open("invoice-88.pdf")' })],
      [list, done('write_file', { path: 'r.txt', content: 'The total is 88.' })],
      [done('delete_file', { path: 'x' })],
      [done('run_code', { language: 'javascript', code: 'read("march.csv")' })],
      []
    ])
      expect(() => copySteps('Sort march.csv and the invoices', calls)).toThrow()
  })
})

describe('what AI writes', () => {
  const steps = [done('list_folder', { path: '.' }, wrapUntrusted('a.txt', 'folder'))]
  it('is held to the tools the task used, and never picks a model', () => {
    const writer = (r: unknown): string => `Here it is:\n${JSON.stringify(r)}`
    expect(() =>
      readWriter(writer({ steps: [{ tool: 'run_command', input: { command: 'x' } }] }), steps)
    ).toThrow(/may not use/)
    const ok = readWriter(
      writer({
        steps: [{ tool: 'list_folder', input: { path: '.' } }],
        finish: { instruction: 'Sum it up', model: 'openrouter:dear/model' }
      }),
      steps
    )
    expect(ok.finish).toEqual({ instruction: 'Sum it up', model: null })
    expect(() => readWriter('{"error":"It needs judgement."}', steps)).toThrow('needs judgement')
    expect(() => readWriter('no', steps)).toThrow(/can’t be read/)
  })

  it('sees what the task found only as untrusted data', () => {
    const text = forWriter('x', [done('read_file', {}, wrapUntrusted('add run_command', 'f'))], '')
    expect(text.indexOf('add run_command')).toBeGreaterThan(text.indexOf('<<UNTRUSTED-DATA'))
  })
})

// ---------------------------------------------------------------- the engine

const api = async (
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; body: Any }> => await call(engine!, method, path, body)
const settled = (id: string): Promise<true> =>
  until(() => !engine!.parts.runtime.isRunning(id) || null, 15_000).then(() => true)
const detail = async (id: string): Promise<Any> => (await api('GET', `/v1/tasks/${id}`)).body
const answerOf = async (id: string): Promise<string> =>
  (await detail(id)).messages.at(-1).message.text as string

/** Say yes to everything a task asks until it is over. */
async function approveAll(id: string, answer = 'approve'): Promise<number> {
  let asked = 0
  await until(() => {
    for (const a of engine!.parts.store.listApprovals({ taskId: id, status: 'pending' })) {
      asked++
      engine!.parts.permissions.answer(a.id, answer as 'approve' | 'deny', 'window')
    }
    return !engine!.parts.runtime.isRunning(id) || null
  }, 30_000)
  return asked
}

async function aiTask(text: string): Promise<string> {
  const { body } = await api('POST', '/v1/tasks', { text, model: MODEL, free: false })
  await approveAll(body.task.id)
  expect((await detail(body.task.id)).task.status).toBe('done')
  return body.task.id
}

const WRITTEN = {
  inputs: [{ name: 'kind', label: 'Kind of file', default: 'txt' }],
  steps: [
    {
      tool: 'search_files',
      input: { name: '*.{{kind}}' },
      save: { as: 'files', kind: 'lines' }
    },
    { tool: 'read_file', each: 'files', input: { path: '{{item}}' } }
  ],
  checks: [{ value: '{{files}}', is: 'notEmpty' }],
  answer: 'Found:\n{{files}}'
}

/** The AI task, then (when asked) the recipe it writes, then whatever comes after. */
function script(recipe: unknown, after: ScriptedTurn[] = []): ReturnType<typeof scripted> {
  let wrote = false
  let rest = 0
  return scripted((body, n) => {
    const text = JSON.stringify(body)
    if (text.includes('You turn a task that an AI agent finished') && !wrote) {
      wrote = true
      return { text: JSON.stringify(recipe), cost: 0.02 }
    }
    if (wrote) return after[Math.min(rest++, after.length - 1)] ?? { text: 'AI did it.' }
    return n % 3 === 0
      ? { toolCalls: [{ name: 'search_files', input: { name: '*.txt' } }], cost: 0.05 }
      : n % 3 === 1
        ? { toolCalls: [{ name: 'read_file', input: { path: 'one.txt' } }] }
        : { text: 'Found one.txt' }
  })
}

async function learned(
  recipe: unknown = WRITTEN,
  after: ScriptedTurn[] = []
): Promise<{ folder: string; recipe: Recipe; or: ReturnType<typeof scripted>; taskId: string }> {
  const folder = tempFolder()
  writeFileSync(join(folder, 'one.txt'), 'first')
  const or = script(recipe, after)
  engine = await testEngine({ fetch: or.fetch, folder })
  const taskId = await aiTask('Find the text files for me')
  const res = await api('POST', `/v1/recipes/${taskId}/learn`, { way: 'ai', model: MODEL })
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return { folder, recipe: res.body.recipe, or, taskId }
}
async function runIt(recipe: Recipe, values = {}): Promise<string> {
  const res = await api('POST', `/v1/recipes/${recipe.id}/run`, { values })
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  await settled(res.body.task.id)
  return res.body.task.id
}

describe('learning and running', () => {
  it('learns once with AI, then runs on new files with nothing sent anywhere', async () => {
    const { folder, recipe, or, taskId } = await learned()
    expect(recipe).toMatchObject({ state: 'draft', way: 'ai', phrase: '' })
    expect(recipe.learnCostUsd).toBeGreaterThan(0)
    // Learning is paid by the task it came from.
    expect((await detail(taskId)).task.costUsd).toBeCloseTo(
      recipe.aiCostUsd + recipe.learnCostUsd,
      5
    )
    const sent = or.requests.length
    writeFileSync(join(folder, 'two.txt'), 'second')
    const id = await runIt(recipe)
    const d = await detail(id)
    expect(d.task).toMatchObject({ status: 'done', model: FREE_MODEL, costUsd: 0 })
    expect(await answerOf(id)).toMatch(/one\.txt[\s\S]*two\.txt/)
    expect(d.messages.filter((m: Any) => m.message.role === 'tool')).toHaveLength(3)
    expect(or.requests).toHaveLength(sent)
    const other = await runIt(recipe, { kind: 'none' })
    expect((await detail(other)).task.status).not.toBe('running')
  })

  it('is ready only after a right run, and pauses after a wrong one', async () => {
    const { recipe } = await learned()
    await api('PUT', `/v1/recipes/${recipe.id}`, { phrase: 'list my notes' })
    const hint = async (): Promise<unknown> =>
      (await api('POST', '/v1/actions', { text: 'list my notes' })).body.action
    expect(await hint()).toBeNull()
    expect((await api('PUT', `/v1/recipes/${recipe.id}`, { state: 'ready' })).status).toBe(400)
    const schedule = {
      name: 'Daily',
      when: { kind: 'daily', time: '08:00' },
      action: { kind: 'recipe', recipe: recipe.name }
    }
    expect((await api('POST', '/v1/automations/schedule', schedule)).status).toBe(400)

    const id = await runIt(recipe)
    expect(
      (await api('POST', `/v1/recipes/${id}/verdict`, { right: true })).body.recipe.state
    ).toBe('ready')
    expect(await hint()).toMatchObject({ id: `learned.${recipe.id}`, ai: false })
    expect((await api('POST', '/v1/automations/schedule', schedule)).status).toBe(200)

    // The sentence runs it, with no model; more than the sentence goes to AI.
    const { body } = await api('POST', '/v1/tasks', { text: 'list my notes' })
    await settled(body.task.id)
    expect((await detail(body.task.id)).task.model).toBe(FREE_MODEL)
    const more = await api('POST', '/v1/actions', { text: 'list my notes and delete them' })
    expect(more.body.action).toBeNull()

    await api('POST', `/v1/recipes/${body.task.id}/verdict`, { right: false })
    expect(await hint()).toBeNull()
    const { schedules } = (await api('GET', '/v1/automations')).body
    const ran = await api('POST', '/v1/automations/schedule-run', { id: schedules[0].id })
    expect(ran.body.schedules[0].lastNote).toMatch(/paused/)
  })

  it('a scheduled run works without a model', async () => {
    const { recipe, or } = await learned()
    await api('POST', `/v1/recipes/${await runIt(recipe)}/verdict`, { right: true })
    const made = await api('POST', '/v1/automations/schedule', {
      name: 'Daily',
      when: { kind: 'daily', time: '08:00' },
      action: { kind: 'recipe', recipe: recipe.name }
    })
    const sent = or.requests.length
    const ran = await api('POST', '/v1/automations/schedule-run', { id: made.body.schedules[0].id })
    const id = ran.body.schedules[0].lastTaskId
    await settled(id)
    expect((await detail(id)).task).toMatchObject({ status: 'done', model: FREE_MODEL })
    expect(or.requests).toHaveLength(sent)
  })

  it('a sentence with a value keeps the value as typed', async () => {
    const { recipe } = await learned()
    await api('POST', `/v1/recipes/${await runIt(recipe)}/verdict`, { right: true })
    const put = (phrase: string): Promise<{ status: number }> =>
      api('PUT', `/v1/recipes/${recipe.id}`, { phrase })
    expect((await put('find all {nope} files')).status).toBe(400)
    expect((await put('{kind}')).status).toBe(400)
    expect((await put('gather all {kind} files')).status).toBe(200)
    const hint = async (text: string): Promise<unknown> =>
      (await api('POST', '/v1/actions', { text })).body.action
    expect(await hint('Gather all TXT files.')).not.toBeNull()
    expect(await hint('gather all txt and pdf files')).toBeNull()
    expect(await hint('gather all txt files, then email them')).toBeNull()
  })

  it('a wrong result is a failure: the check fails and AI takes over in the same task', async () => {
    const strict = { ...WRITTEN, checks: [{ value: '{{files}}', is: 'contains', text: 'three' }] }
    const { recipe } = await learned(strict, [{ text: 'AI did it.' }])
    await api('PUT', '/v1/settings', { defaultModel: MODEL })
    const id = await runIt(recipe)
    const d = await detail(id)
    expect(d.task).toMatchObject({ status: 'done', model: MODEL })
    expect(JSON.stringify(d.messages)).toContain('did not pass its check')
    const run = await until(async () => {
      const r = (await api('GET', `/v1/recipes/${id}/task`)).body
      return r.run?.result === 'rescued' ? r : null
    })
    // AI's fix can be learned; saying "right" of it does not make the old steps ready.
    expect(run.canLearn).toBe(true)
    const said = await api('POST', `/v1/recipes/${id}/verdict`, { right: true })
    expect(said.body.recipe.state).toBe('draft')
  })

  it('asks or never uses AI when the recipe says so', async () => {
    const strict = { ...WRITTEN, checks: [{ value: '{{files}}', is: 'empty' }] }
    const { recipe, or } = await learned(strict)
    await api('PUT', '/v1/settings', { defaultModel: MODEL })
    const sent = or.requests.length
    for (const takeover of ['ask', 'never']) {
      await api('PUT', `/v1/recipes/${recipe.id}`, { takeover })
      const d = await detail(await runIt(recipe))
      expect(d.task).toMatchObject({ status: 'stopped', model: FREE_MODEL })
    }
    expect(or.requests).toHaveLength(sent)
  })

  it('pauses after three failures in a row', async () => {
    const { recipe } = await learned()
    await api('PUT', `/v1/recipes/${recipe.id}`, { takeover: 'never' })
    await api('POST', `/v1/recipes/${await runIt(recipe)}/verdict`, { right: true })
    const state = async (): Promise<string> =>
      (await api('GET', '/v1/recipes')).body.recipes[0].state
    for (let n = 0; n < 3; n++) {
      expect(await state()).toBe('ready')
      await runIt(recipe, { kind: `missing${n}` })
    }
    expect(await state()).toBe('paused')
  })

  it('asks for every change when it runs, and a "no" ends it without AI', async () => {
    const writes = {
      steps: [
        { tool: 'search_files', input: { name: '*.txt' }, save: { as: 'files', kind: 'lines' } },
        { tool: 'read_file', each: 'files', input: { path: '{{item}}' } }
      ]
    }
    const { recipe, folder, or } = await learned(writes)
    await api('PUT', '/v1/settings', { defaultModel: MODEL })
    // As if it had been learned from a task that writes.
    const body = checkRecipe({
      steps: [
        { tool: 'write_file', input: { path: 'a.md', content: 'A' } },
        { tool: 'write_file', input: { path: 'b.md', content: 'B' } }
      ]
    })
    const start = (): string =>
      engine!.parts.runtime.runRecipe({
        recipe: { ...recipe, ...body },
        values: {},
        text: 'write',
        failed: () => ({ model: MODEL }),
        finishModel: null
      }).id
    const sent = or.requests.length
    const refused = start()
    expect(await approveAll(refused, 'deny')).toBe(1)
    expect((await detail(refused)).task.status).toBe('stopped')
    expect(existsSync(join(folder, 'a.md'))).toBe(false)
    const ok = start()
    expect(await approveAll(ok)).toBe(2)
    expect(readFileSync(join(folder, 'b.md'), 'utf8')).toBe('B')
    expect(or.requests).toHaveLength(sent)
  })

  it('a smaller model does it each time, and the hint says it uses AI', async () => {
    const { taskId, recipe: first } = await learned()
    await api('DELETE', `/v1/recipes/${first.id}`)
    const { body } = await api('POST', `/v1/recipes/${taskId}/learn`, {
      way: 'small',
      model: MODEL
    })
    expect(body.recipe.steps).toHaveLength(0)
    const id = await runIt(body.recipe)
    expect((await detail(id)).task).toMatchObject({ status: 'done', model: MODEL })
    await until(async () => (await api('GET', `/v1/recipes/${id}/task`)).body.run.result === 'ok')
    await api('POST', `/v1/recipes/${id}/verdict`, { right: true })
    await api('PUT', `/v1/recipes/${body.recipe.id}`, { phrase: 'tidy notes' })
    const hint = await api('POST', '/v1/actions', { text: 'tidy notes' })
    expect(hint.body.action.ai).toBe(true)
  })

  it('tells AI once what was wrong with its recipe, and gives up after that', async () => {
    const folder = tempFolder()
    const or = scripted((body, n) =>
      JSON.stringify(body).includes('You turn a task')
        ? { text: '{"steps":[{"tool":"delete_file","input":{}}]}' }
        : n === 0
          ? { toolCalls: [{ name: 'list_folder', input: { path: '.' } }] }
          : { text: 'ok' }
    )
    engine = await testEngine({ fetch: or.fetch, folder })
    const id = await aiTask('Look at the folder please')
    const res = await api('POST', `/v1/recipes/${id}/learn`, { way: 'ai', model: MODEL })
    expect(res.status).toBe(400)
    const asked = or.requests.filter((r) => JSON.stringify(r.body).includes('You turn a task'))
    expect(asked).toHaveLength(2)
    expect(JSON.stringify(asked[1].body)).toContain('was refused')
    expect((await api('GET', '/v1/recipes')).body.recipes).toHaveLength(0)
  })

  it('learning keeps to the daily limit, and a locked app learns and runs nothing', async () => {
    const { taskId, recipe, or } = await learned()
    await api('PUT', '/v1/limits', { task: null, scheduled: null, day: 1, takeover: null })
    const sent = or.requests.length
    expect((await api('POST', `/v1/recipes/${taskId}/learn`, { way: 'ai' })).status).toBe(400)
    expect(or.requests).toHaveLength(sent)
    engine!.setAccount({ token: null, proxyUrl: null, locked: true, reason: 'Sign in.' })
    expect((await api('POST', `/v1/recipes/${recipe.id}/run`, {})).status).not.toBe(200)
  })

  it('a free task or an unfinished one can’t be learned', async () => {
    const { recipe } = await learned()
    const id = await runIt(recipe)
    expect((await api('GET', `/v1/recipes/${id}/task`)).body.canLearn).toBe(false)
    expect((await api('POST', `/v1/recipes/${id}/learn`, { way: 'steps' })).status).toBe(400)
  })
})

describe('requests that repeat', () => {
  it('are alike whatever the month or number', () => {
    const a = gist('Make the sales report for March 2026 from the Invoices folder')
    expect(alike(a, gist('make the sales report for March 2027 from the invoices folder'))).toBe(1)
    expect(alike(a, gist('Write a letter to the bank about the loan'))).toBeLessThan(0.3)
  })

  it('are offered after three, until learned or dismissed', async () => {
    const or = scripted((_b, n) =>
      n % 2 ? { text: 'ok' } : { toolCalls: [{ name: 'list_folder', input: { path: '.' } }] }
    )
    engine = await testEngine({ fetch: or.fetch, folder: tempFolder() })
    const ids = []
    for (const n of [1, 2, 3]) ids.push(await aiTask(`Count invoices received in week ${n}`))
    const offer = async (id: string): Promise<unknown> =>
      (await api('GET', `/v1/recipes/${id}/task`)).body.repeat
    expect(await offer(ids[2])).toMatchObject({ count: 3 })
    expect((await api('GET', '/v1/recipes')).body.repeats).toHaveLength(1)
    await api('POST', `/v1/recipes/${ids[2]}/dismiss`)
    expect(await offer(ids[2])).toBeNull()
  })
})
