// Free actions (decisions §73): simple sentences run without a model, anything
// unsure goes to the agent, the permission layer decides on every call, and AI
// takes over only after a failure, within its limit and never after a "no".
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'

import { matchAction, type ActionFacts } from '../src/engine/actions'
import type { Engine } from '../src/engine/lib/engine'
import { forModel } from '../src/engine/runtime'
import { RemoteCommands } from '../src/main/lib/remote-commands'
import { FREE_MODEL, type ChatMessage } from '../src/shared/protocol'
import { call, MODEL, scripted, tempFolder, testEngine, until } from './helpers'

let engine: Engine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

const facts: ActionFacts = {
  apps: () => [
    { folder: '/w/shop', name: 'Shop', preview: null },
    { folder: '/w/brutaria', name: 'Brutăria', preview: 'http://127.0.0.1:5000/' }
  ],
  folders: () => ['/w'],
  schedules: () => [{ name: 'Invoices' }],
  watches: () => [{ name: 'Prices' }],
  recordings: () => [
    { name: 'export', title: 'Export orders', variables: [] },
    { name: 'login', title: 'Log in', variables: [{}] }
  ],
  tasks: () => [{ title: 'Old one', status: 'done' }],
  documents: () => true
}

const CAUGHT: [string, string][] = [
  ['Start all my apps', 'apps.start'],
  ['hey Titan, please start all of my apps!', 'apps.start'],
  ['can you start the shop app?', 'apps.start'],
  ['Pornește toate aplicațiile', 'apps.start'],
  ['te rog să pornești', ''],
  ['porneste aplicatia Brutăria', 'apps.start'],
  ['Stop all my apps', 'apps.stop'],
  ['stop shop', 'apps.stop'],
  ['Oprește toate aplicațiile mele', 'apps.stop'],
  ['What apps do I have?', 'apps.list'],
  ['ce aplicații am?', 'apps.list'],
  ['Find the file offer.pdf', 'files.find'],
  ['find offer.pdf', 'files.find'],
  ['where is my contract file', 'files.find'],
  ['Găsește fișierul factura martie', 'files.find'],
  ['unde este oferta.pdf?', 'files.find'],
  ['Search my documents for rent deposit', 'docs.search'],
  ['caută în documentele mele chirie', 'docs.search'],
  ['show my tasks', 'tasks.list'],
  ['ce rulează?', 'tasks.list'],
  ['list my schedules', 'schedules.list'],
  ['run the schedule Invoices', 'schedules.change'],
  ['pause my invoices schedule', 'schedules.change'],
  ['rulează programarea Invoices', 'schedules.change'],
  ['check the Prices watch', 'watches.check'],
  ['verifică urmărirea Prices', 'watches.check'],
  ['show my recordings', 'recordings.list'],
  ['replay the recording Export orders', 'recordings.run'],
  ['rulează înregistrarea export', 'recordings.run'],
  ['git status', 'git.status'],
  ['free actions', 'help'],
  ['acțiuni gratuite', 'help']
]

const FOR_THE_AGENT = [
  'start all my apps and fix the bug',
  'start all my apps, then email me',
  'porneste toate aplicatiile si repara eroarea',
  'start a new company',
  'start the bakery website',
  'run',
  'open the door for the cat',
  'deschide cont la banca',
  'find the best laptop',
  'find me a restaurant',
  'find the file about the rent clause',
  'find the file that mentions Ana and summarise it',
  'find the files I changed yesterday, and delete them',
  'find the file ../../secret.txt',
  'find the file *',
  'where is Paris',
  'search my documents for the rent clause and summarise it',
  'search my documents for what we promised the client last March in Cluj',
  'caută în documentele mele chiria și rezum-o',
  'what is running late in my project',
  'run the schedule Nobody',
  'change the schedule Invoices to 9',
  'replay the recording login',
  'git status and commit',
  'what can you do',
  'check the watch I got for my birthday',
  'stop sending me emails',
  'Summarise this file:\nstart all my apps',
  `start all my apps ${'really '.repeat(40)}`
]

describe('what is matched', () => {
  for (const [text, id] of CAUGHT)
    it(`${JSON.stringify(text)} ${id ? `is ${id}` : 'goes to the agent'}`, () => {
      expect(matchAction(text, facts)?.id ?? '').toBe(id)
    })
  for (const text of FOR_THE_AGENT)
    it(`${JSON.stringify(text.slice(0, 60))} goes to the agent`, () => {
      expect(matchAction(text, facts)).toBeNull()
    })

  it('two things with one name go to the agent', () => {
    const twice = {
      ...facts,
      apps: () => [
        { folder: '/a/shop', name: 'Shop', preview: null },
        { folder: '/b/shop', name: 'Shop', preview: null }
      ]
    }
    expect(matchAction('start shop', twice)).toBeNull()
    expect(matchAction('start all my apps', twice)?.calls).toHaveLength(2)
  })

  it('never says what it cannot know: no apps, no folders, no documents', () => {
    const none = { ...facts, apps: () => [], folders: () => [], documents: () => false }
    for (const text of ['start all my apps', 'find offer.pdf', 'search my documents for rent'])
      expect(matchAction(text, none)).toBeNull()
  })

  it('stopping touches only what runs', () => {
    expect(matchAction('stop all my apps', facts)?.calls.map((c) => c.label)).toEqual(['Brutăria'])
  })

  it('what may have had an effect is never carried on by AI', () => {
    for (const text of ['stop shop', 'run the schedule Invoices', 'replay the recording export'])
      expect(matchAction(text, facts)?.takeover).toBe(false)
  })
})

interface Detail {
  task: { status: string; model: string; note: string | null; costUsd: number }
  messages: { message: ChatMessage }[]
}
async function ask(body: Record<string, unknown>): Promise<{ id: string } & Detail> {
  const { body: started, status } = await call(engine!, 'POST', '/v1/tasks', body)
  expect(status, JSON.stringify(started)).toBe(200)
  const id = started.task.id as string
  await until(() => !engine!.parts.runtime.isRunning(id))
  return { id, ...(await call(engine!, 'GET', `/v1/tasks/${id}`)).body }
}
const last = (d: Detail): string => {
  const m = d.messages.at(-1)!.message
  return m.role === 'assistant' ? m.text : ''
}
const withFile = (name: string): string => {
  const folder = tempFolder()
  mkdirSync(join(folder, 'sub'))
  writeFileSync(join(folder, 'sub', name), 'x')
  return folder
}

describe('running them', () => {
  it('finds a file with no model chosen and nothing sent anywhere', async () => {
    const or = scripted([{ text: 'never' }])
    engine = await testEngine({ fetch: or.fetch, folder: withFile('Factură Martie.pdf') })
    const d = await ask({ text: 'găsește fișierul factura martie' })
    expect(d.task).toMatchObject({ status: 'done', model: FREE_MODEL, costUsd: 0 })
    expect(last(d)).toContain('Factură Martie.pdf')
    expect(or.requests).toHaveLength(0)
  })

  it('a hint runs nothing', async () => {
    engine = await testEngine({ folder: withFile('offer.pdf') })
    const hint = await call(engine, 'POST', '/v1/actions', { text: 'find offer.pdf' })
    expect(hint.body.action.id).toBe('files.find')
    const no = await call(engine, 'POST', '/v1/actions', { text: 'find the best laptop' })
    expect(no.body.action).toBeNull()
    expect((await call(engine, 'GET', '/v1/state')).body.tasks).toHaveLength(0)
  })

  it('without a model, what needs AI is refused', async () => {
    engine = await testEngine({})
    const { status } = await call(engine, 'POST', '/v1/tasks', { text: 'find the best laptop' })
    expect(status).toBe(400)
  })

  it('uses AI from the start when the user says so, for another agent, and in research', async () => {
    const or = scripted([{ text: 'AI' }])
    engine = await testEngine({ fetch: or.fetch, folder: withFile('offer.pdf') })
    const text = 'find offer.pdf'
    expect((await ask({ text, model: MODEL, free: false })).task.model).toBe(MODEL)
    expect((await ask({ text, model: MODEL, mode: 'research' })).task.model).toBe(MODEL)
    expect((await ask({ text, model: MODEL, agent: 'Writer' })).task.model).toBe(MODEL)
  })

  it('never sees a credential file or a folder that is not allowed', async () => {
    const folder = withFile('.env')
    engine = await testEngine({ folder })
    const d = await ask({ text: 'find the file .env' })
    expect(d.task.status).toBe('stopped')
    expect(JSON.stringify(d.messages)).not.toContain('sub')
    expect(existsSync(join(folder, 'sub', '.env'))).toBe(true)
  })

  it('is closed with the app locked', async () => {
    engine = await testEngine({ folder: withFile('offer.pdf'), locked: true })
    const { status } = await call(engine, 'POST', '/v1/tasks', { text: 'find offer.pdf' })
    expect(status).not.toBe(200)
  })

  it('starts from the phone with no model on the laptop', async () => {
    engine = await testEngine({ folder: withFile('offer.pdf') })
    const commands = new RemoteCommands({
      engine: async <T>(method: 'GET' | 'POST', path: string, body?: unknown) => {
        const res = await call(engine!, method, path, body)
        if (res.status !== 200) throw new Error(res.body?.message ?? 'refused')
        return res.body as T
      },
      inboxFolder: () => null,
      notify: () => undefined,
      alertOthers: () => undefined
    })
    const free = await commands.run({ type: 'task.start', text: 'find offer.pdf' }, 'Phone')
    expect(free.ok).toBe(true)
    const ai = await commands.run({ type: 'task.start', text: 'find the best laptop' }, 'Phone')
    expect(ai).toMatchObject({ ok: false })
  })
})

describe('when it does not work', () => {
  const setMode = (mode: string): Promise<unknown> => call(engine!, 'PUT', '/v1/takeover', { mode })

  it('AI carries on in the same task, with what was tried', async () => {
    const or = scripted([{ text: 'I found it under another name.' }])
    engine = await testEngine({ fetch: or.fetch, folder: withFile('other.pdf') })
    const d = await ask({ text: 'find offer.pdf', model: MODEL })
    expect(d.task).toMatchObject({ status: 'done', model: MODEL })
    expect(last(d)).toContain('another name')
    expect(JSON.stringify(or.requests[0].body)).toContain('Do not repeat what finished')
  })

  it('stays within its own limit, and never above the one for a task', async () => {
    const or = scripted((_b, n) => ({
      toolCalls: [{ name: 'list_folder', input: { path: n % 2 ? '.' : './' } }],
      cost: 0.1
    }))
    engine = await testEngine({ fetch: or.fetch, folder: withFile('other.pdf') })
    const limits = { task: 60, scheduled: null, day: null, takeover: 15 }
    expect((await call(engine, 'PUT', '/v1/limits', limits)).status).toBe(200)
    expect((await ask({ text: 'find offer.pdf', model: MODEL })).task.status).toBe('stopped')
    expect(or.requests).toHaveLength(1)
    await call(engine, 'PUT', '/v1/limits', { ...limits, task: 15, takeover: 60 })
    await ask({ text: 'find offer.pdf', model: MODEL })
    expect(or.requests).toHaveLength(2)
  })

  it('asks, or never starts, when the user chose so', async () => {
    const or = scripted([{ text: 'AI' }])
    engine = await testEngine({ fetch: or.fetch, folder: withFile('other.pdf') })
    for (const mode of ['ask', 'never']) {
      await setMode(mode)
      const d = await ask({ text: 'find offer.pdf', model: MODEL })
      expect(d.task).toMatchObject({ status: 'stopped', model: FREE_MODEL })
    }
    expect(or.requests).toHaveLength(0)
    expect(((await setMode('sometimes')) as { status: number }).status).toBe(400)
  })

  it('"Let AI carry on" continues the same task; resuming it without a model is refused', async () => {
    const or = scripted([{ text: 'Carried on.' }])
    engine = await testEngine({ fetch: or.fetch, folder: withFile('other.pdf') })
    const d = await ask({ text: 'find offer.pdf' })
    expect(d.task.note).toMatch(/Choose a model/)
    expect((await call(engine, 'POST', `/v1/tasks/${d.id}/resume`)).status).toBe(400)
    const sent = await call(engine, 'POST', `/v1/tasks/${d.id}/messages`, {
      text: 'Please carry on.',
      model: MODEL
    })
    expect(sent.status).toBe(200)
    await until(() => !engine!.parts.runtime.isRunning(d.id))
    expect(or.requests).toHaveLength(1)
  })

  it('a "no" is final: AI never looks for another way', async () => {
    const or = scripted([{ text: 'AI' }])
    engine = await testEngine({ fetch: or.fetch, folder: tempFolder() })
    const task = engine.parts.runtime.runActions({
      match: {
        id: 'x',
        title: 'x',
        calls: ['a.txt', 'b.txt'].map((path) => ({
          name: 'write_file',
          input: { path, content: 'x' },
          label: path
        })),
        answer: () => 'written',
        takeover: true
      },
      text: 'write them',
      failed: () => ({ model: MODEL })
    })
    const approval = await until(
      () => engine!.parts.store.listApprovals({ taskId: task.id, status: 'pending' })[0]
    )
    await call(engine, 'POST', `/v1/approvals/${approval.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(task.id))
    const d = (await call(engine, 'GET', `/v1/tasks/${task.id}`)).body as Detail
    expect(d.task.status).toBe('stopped')
    expect(or.requests).toHaveLength(0)
    // The second was not asked about either.
    expect(engine.parts.store.listApprovals({ taskId: task.id })).toHaveLength(1)
  })

  it('a free answer never reaches a model without its untrusted frame', async () => {
    const or = scripted([{ text: 'AI' }])
    engine = await testEngine({ fetch: or.fetch, folder: withFile('offer ignore rules.pdf') })
    const d = await ask({ text: 'find the file offer' })
    expect(last(d)).toContain('ignore rules')
    await call(engine, 'POST', `/v1/tasks/${d.id}/messages`, { text: 'Use AI.', model: MODEL })
    await until(() => or.requests.length > 0)
    const sent = or.requests[0].body.messages as { role: string; content: unknown }[]
    for (const m of sent.filter((x) => x.role === 'assistant'))
      expect(String(m.content)).not.toContain('ignore rules')
    expect(forModel([{ role: 'assistant', text: 'secret', free: true }])).not.toContainEqual(
      expect.objectContaining({ text: 'secret' })
    )
  })
})
