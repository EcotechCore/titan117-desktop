// An agent from a sentence (decisions §83). Titan's reply becomes an editable
// draft of skill names only. Cancel writes nothing. Save shows the same
// agent_create card as today, and approving does not change a skill file.
import { afterEach, describe, expect, it } from 'vitest'

import { agentCreate } from '../src/engine/tools/agents'
import type { Engine } from '../src/engine/lib/engine'
import {
  agentBody,
  cleanDraft,
  createInput,
  draftProblem,
  extractJson,
  parseDraft,
  readDraftTurn,
  readSaveTurn,
  saveTaskText,
  type AgentDraft
} from '../src/renderer/src/agent-draft'
import type { Approval, Task, TaskDetail } from '../src/shared/protocol'
import { call, MODEL, scripted, testEngine, until } from './helpers'

let engine: Engine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

const DRAFT: AgentDraft = {
  name: 'Invoice clerk',
  role: 'Reads invoices and totals them.',
  team: 'Finance',
  color: '#2f6fed',
  tools: ['files', 'documents'],
  skills: ['monthly-close', 'chase-late'],
  instructions: 'Total every invoice before you answer.'
}

function task(status: Task['status']): Task {
  return {
    id: 't1',
    title: 'Draft an agent',
    agent: 'Titan',
    model: MODEL,
    status,
    note: null,
    steps: 1,
    costUsd: 0,
    mode: 'normal',
    parentId: null,
    createdAt: 0,
    updatedAt: 0
  }
}

function detail(status: Task['status'], text: string, approvals: Approval[] = []): TaskDetail {
  return {
    task: task(status),
    messages: [
      {
        id: 'm1',
        taskId: 't1',
        seq: 1,
        createdAt: 0,
        message: { role: 'assistant', text }
      }
    ],
    approvals,
    activity: []
  }
}

function approval(input: Record<string, unknown>): Approval {
  return {
    id: 'a1',
    taskId: 't1',
    callId: 'c1',
    tool: 'agent_create',
    risk: 'write',
    summary: 'Make a new agent',
    input,
    status: 'pending',
    canAlways: false,
    alwaysLabel: null,
    answeredBy: null,
    createdAt: 0,
    answeredAt: null
  }
}

describe('a sentence becomes an editable draft', () => {
  it('keeps skill names and drops any skill text', () => {
    const parsed = parseDraft(
      extractJson(
        'Here it is:\n```json\n' +
          JSON.stringify({
            ...DRAFT,
            skills: [
              'monthly-close',
              { name: 'chase-late', description: 'When they are late', steps: 'SECRET STEPS' }
            ]
          }) +
          '\n```'
      )
    )
    expect(parsed).toEqual(DRAFT)
    expect(JSON.stringify(parsed)).not.toContain('SECRET')
    const edited = { ...parsed, role: 'Totals invoices for the week.' }
    expect(edited.role).toBe('Totals invoices for the week.')
    expect(draftProblem(edited)).toBeNull()
    expect(createInput(edited).skills).toEqual([])
    expect(agentBody(edited).skills).toEqual(['monthly-close', 'chase-late'])
    expect(JSON.stringify(agentBody(edited))).not.toContain('steps')
    expect(saveTaskText(edited)).toContain('skills must be []')
    expect(saveTaskText(edited)).not.toContain('SECRET')
    expect(cleanDraft({ ...DRAFT, name: '  Invoice   clerk ', tools: [] })).toMatchObject({
      name: 'Invoice clerk',
      tools: []
    })
  })

  it('reads a finished reply, and refuses a save that would write a skill', () => {
    const turn = readDraftTurn(detail('done', JSON.stringify(DRAFT)))
    expect(turn.phase).toBe('take')
    if (turn.phase === 'take') {
      expect(turn.draft.name).toBe('Invoice clerk')
      expect(turn.approvalId).toBeNull()
    }
    const bad = readSaveTurn(
      detail('waiting', '', [
        approval({
          ...createInput(DRAFT),
          skills: [{ name: 'monthly-close', description: 'x', steps: 'SECRET STEPS' }]
        })
      ]),
      DRAFT
    )
    expect(bad.phase).toBe('refuse')
    const card = readSaveTurn(detail('waiting', '', [approval(createInput(DRAFT))]), DRAFT)
    expect(card.phase).toBe('card')
  })
})

describe('cancel writes nothing, and save shows today\u2019s card', () => {
  async function skill(): Promise<{ body: string; updatedAt: number }> {
    const saved = engine!.parts.skills.save({
      name: 'monthly-close',
      description: 'Close the month',
      body: '1. Total the invoices.',
      source: 'you'
    })
    return { body: saved.body, updatedAt: saved.updatedAt }
  }

  function unchanged(before: { body: string; updatedAt: number }): void {
    expect(engine!.parts.skills.get('monthly-close')).toMatchObject(before)
    expect(engine!.parts.skills.get('chase-late')).toBeNull()
    expect(engine!.parts.agents.get('Invoice clerk')).toBeNull()
  }

  it('a sentence produces a draft and writes nothing', async () => {
    const or = scripted([{ text: JSON.stringify(DRAFT) }])
    engine = await testEngine({ fetch: or.fetch })
    const before = await skill()
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Draft an agent: totals invoices',
      model: MODEL,
      agent: 'Titan',
      free: false
    })
    const done = await until(async () => {
      const row = (await call(engine!, 'GET', `/v1/tasks/${body.task.id}`)).body as TaskDetail
      const turn = readDraftTurn(row)
      return turn.phase === 'take' ? turn : null
    })
    expect(done.phase).toBe('take')
    if (done.phase === 'take')
      expect(done.draft).toMatchObject({ name: 'Invoice clerk', skills: DRAFT.skills })
    unchanged(before)
  })

  it('cancel refuses the card and writes nothing', async () => {
    const or = scripted([
      { toolCalls: [{ name: 'agent_create', input: createInput(DRAFT) }] },
      { text: 'OK.' }
    ])
    engine = await testEngine({ fetch: or.fetch })
    const before = await skill()
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: saveTaskText(DRAFT),
      model: MODEL,
      agent: 'Titan',
      free: false
    })
    const approval = await until(async () => {
      const row = (await call(engine!, 'GET', `/v1/tasks/${body.task.id}`)).body as TaskDetail
      const turn = readSaveTurn(row, DRAFT)
      return turn.phase === 'card' ? turn.approval : null
    })
    await call(engine, 'POST', `/v1/approvals/${approval.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(body.task.id))
    unchanged(before)
  })

  it('save shows the agent_create card, then adds skill names without changing the skill', async () => {
    const input = createInput(DRAFT)
    const or = scripted([{ toolCalls: [{ name: 'agent_create', input }] }, { text: 'Made it.' }])
    engine = await testEngine({ fetch: or.fetch })
    const before = await skill()
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: saveTaskText(DRAFT),
      model: MODEL,
      agent: 'Titan',
      free: false
    })
    const approval = await until(async () => {
      const row = (await call(engine!, 'GET', `/v1/tasks/${body.task.id}`)).body as TaskDetail
      const turn = readSaveTurn(row, DRAFT)
      return turn.phase === 'card' ? turn.approval : null
    })
    expect(approval.tool).toBe('agent_create')
    expect(approval.canAlways).toBe(false)
    expect(approval.summary).toBe(agentCreate.describe(input))
    expect(engine.parts.agents.get('Invoice clerk')).toBeNull()
    expect(() => engine!.parts.permissions.answer(approval.id, 'approve', 'remote')).toThrow()
    await call(engine, 'POST', `/v1/approvals/${approval.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(body.task.id))
    const made = engine.parts.agents.get('Invoice clerk')
    expect(made?.skills).toEqual([])
    expect(made?.source).toMatch(/^Titan, in the task/)
    const saved = await call(engine, 'PUT', `/v1/agents/${made!.id}`, agentBody(DRAFT))
    expect(saved.status).toBe(200)
    expect(engine.parts.agents.get('Invoice clerk')?.skills).toEqual([
      'monthly-close',
      'chase-late'
    ])
    expect(engine.parts.skills.get('monthly-close')).toMatchObject(before)
    expect(engine.parts.skills.get('chase-late')).toBeNull()
  })
})
