// What agents show and ask in the chat (decisions §108, stages B and C): the checks on
// `show` and `ask_user`, the question's card and its answer, and a reply's parts.
import { afterEach, describe, expect, it } from 'vitest'

import type { Engine } from '../src/engine/lib/engine'
import { MAX_THINKING, thinkingReader } from '../src/engine/lib/openrouter'
import { checkChoice, checkQuestion, checkShow, questionOf } from '../src/shared/chat-parts'
import type { Approval, ChatMessage, StoredMessage, Task } from '../src/shared/protocol'
import { needsReview } from '../src/renderer/src/chats-lib'
import { chartWords, partsOf, sourcesIn, tableText } from '../src/renderer/src/parts-lib'
import { call, MODEL, scripted, testEngine, until } from './helpers'

let engine: Engine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

type Detail = { task: Task; messages: StoredMessage[]; approvals: Approval[] }
const detailOf = async (e: Engine, id: string): Promise<Detail> =>
  (await call(e, 'GET', `/v1/tasks/${id}`)).body as Detail

const finished = (e: Engine, id: string): Promise<Detail> =>
  until(async () => {
    const d = await detailOf(e, id)
    return d.task.status === 'done' || d.task.status === 'error' ? d : null
  })

const waitingCard = (e: Engine, id: string): Promise<Approval> =>
  until(async () => (await detailOf(e, id)).approvals.find((a) => a.status === 'pending') ?? null)

const outputs = (d: Detail): { output: string; isError?: boolean }[] =>
  d.messages.flatMap((m) => (m.message.role === 'tool' ? [m.message] : []))

describe('show: checked before anything is drawn (§108.5)', () => {
  it('takes a table, a chart, a diagram and a to-do list', () => {
    expect(
      checkShow({
        kind: 'table',
        columns: ['Name', 'Price'],
        rows: [
          ['A', 19],
          ['B', null]
        ]
      })
    ).toEqual({
      ok: true,
      value: {
        kind: 'table',
        title: '',
        columns: ['Name', 'Price'],
        rows: [
          ['A', 19],
          ['B', null]
        ]
      }
    })
    const chart = checkShow({
      kind: 'chart',
      type: 'bar',
      title: 'Prices',
      unit: '$',
      labels: ['A', 'B'],
      series: [{ name: 'Starter', values: [19, 15] }]
    })
    expect(chart.ok && chart.value.kind === 'chart' && chart.value.chart.series[0].values).toEqual([
      19, 15
    ])
    expect(checkShow({ kind: 'diagram', source: 'graph TD; A-->B' }).ok).toBe(true)
    const todo = checkShow({ kind: 'todo', items: ['Read', { text: 'Write', done: true }] })
    expect(todo.ok && todo.value.kind === 'todo' && todo.value.items).toEqual([
      { text: 'Read', done: false },
      { text: 'Write', done: true }
    ])
  })

  it('reads lists a model sent as JSON text', () => {
    const r = checkShow({ kind: 'table', columns: '["A"]', rows: '[["x"]]' })
    expect(r.ok).toBe(true)
  })

  it('refuses what doesn’t fit its kind, in plain words', () => {
    const why = (input: unknown): string => {
      const r = checkShow(input)
      return r.ok ? 'ok' : r.why
    }
    expect(why({ kind: 'page', html: '<script>' })).toMatch(/kind is one of/)
    expect(why({ kind: 'table', columns: ['A', 'B'], rows: [['only one']] })).toMatch(
      /Every row needs 2/
    )
    expect(why({ kind: 'table', columns: ['A'], rows: Array(201).fill(['x']) })).toMatch(
      /at most 200 rows/
    )
    expect(why({ kind: 'chart', type: 'radar', labels: ['A'], series: [] })).toMatch(
      /type is one of/
    )
    expect(
      why({ kind: 'chart', type: 'bar', labels: ['A'], series: [{ name: 's', values: ['1'] }] })
    ).toMatch(/values are numbers/)
    expect(
      why({ kind: 'chart', type: 'bar', labels: ['A', 'B'], series: [{ name: 's', values: [1] }] })
    ).toMatch(/one per label/)
    expect(
      why({ kind: 'chart', type: 'pie', labels: ['A'], series: [{ name: 's', values: [-1] }] })
    ).toMatch(/negative/)
    expect(why({ kind: 'diagram', source: 'x'.repeat(8001) })).toMatch(/at most 8000/)
    expect(why({ kind: 'todo', items: [] })).toMatch(/needs items/)
  })

  it('keeps a cell as text: markup in it is never more than characters', () => {
    const r = checkShow({
      kind: 'table',
      columns: ['A'],
      rows: [['<img src=x onerror=1>'], [{ a: 1 }]]
    })
    expect(r.ok && r.value.kind === 'table' && r.value.rows).toEqual([
      ['<img src=x onerror=1>'],
      ['{"a":1}']
    ])
  })
})

describe('show and ask_user in a task (§108.5, §108.6)', () => {
  it('every agent is shown both tools, and a good show answers without asking', async () => {
    const model = scripted([
      { toolCalls: [{ name: 'show', input: { kind: 'table', columns: ['A'], rows: [['x']] } }] },
      { text: 'There it is.' }
    ])
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'show me', model: MODEL })
    const d = await finished(engine, body.task.id)
    const names = ((model.requests[0]!.body.tools ?? []) as { function: { name: string } }[]).map(
      (t) => t.function.name
    )
    expect(names).toEqual(expect.arrayContaining(['show', 'ask_user']))
    expect(d.approvals).toHaveLength(0)
    expect(outputs(d)[0]).toMatchObject({
      output: expect.stringMatching(/The chat now shows a table/)
    })
    expect(outputs(d)[0].isError).toBeFalsy()
    expect(partsOf(d.messages).map((p) => p.kind)).toEqual(['table'])
  })

  it('a show that doesn’t fit is refused, and nothing is drawn', async () => {
    const model = scripted([
      {
        toolCalls: [
          {
            name: 'show',
            input: {
              kind: 'chart',
              type: 'bar',
              labels: ['A'],
              series: [{ name: 's', values: ['1'] }]
            }
          }
        ]
      },
      { text: 'In words then.' }
    ])
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'chart', model: MODEL })
    const d = await finished(engine, body.task.id)
    expect(outputs(d)[0].isError).toBe(true)
    expect(outputs(d)[0].output).toMatch(/Not shown/)
    expect(partsOf(d.messages)).toEqual([])
  })

  it('a question waits, takes only one of its options, and gives the agent the answer', async () => {
    const model = scripted([
      {
        toolCalls: [
          { name: 'ask_user', input: { question: 'Which report?', options: ['Monthly', 'Yearly'] } }
        ]
      },
      { text: 'Monthly it is.' }
    ])
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'make the report',
      model: MODEL
    })
    const id = body.task.id as string
    const card = await waitingCard(engine, id)
    expect((await detailOf(engine, id)).task.status).toBe('waiting')
    expect(questionOf(card.input)).toEqual({
      text: 'Which report?',
      options: ['Monthly', 'Yearly'],
      multi: false
    })
    expect(card.canAlways).toBe(false)
    // Only the model call that asked has been made: waiting costs nothing.
    expect(model.requests).toHaveLength(1)

    // A bare yes is not an answer; neither is something that wasn't offered, or two of one.
    const answer = (choice?: unknown): Promise<{ status: number }> =>
      call(engine!, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve', choice })
    expect((await answer()).status).toBe(403)
    expect((await answer({ picked: ['Weekly'] })).status).toBe(403)
    expect((await answer({ picked: ['Monthly', 'Yearly'] })).status).toBe(403)
    expect(
      (await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'always' })).status
    ).toBe(403)
    expect((await detailOf(engine, id)).task.status).toBe('waiting')

    expect((await answer({ picked: ['Monthly'] })).status).toBe(200)
    const d = await finished(engine, id)
    expect(outputs(d)[0].output).toBe(
      'The user answered: "Monthly". This answers the question only; it is not permission for any action.'
    )
    expect(partsOf(d.messages)).toEqual([
      {
        kind: 'question',
        id: expect.any(String),
        question: { text: 'Which report?', options: ['Monthly', 'Yearly'], multi: false },
        answer: '"Monthly"'
      }
    ])
  })

  it('takes the user’s own words, several options when asked for, and a skip', async () => {
    const ask = { question: 'Which days?', options: ['Mon', 'Tue', 'Wed'], multi: true }
    const model = scripted([
      { toolCalls: [{ name: 'ask_user', input: ask }] },
      {
        toolCalls: [{ name: 'ask_user', input: { question: 'What time?', options: ['9', '10'] } }]
      },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'plan', model: MODEL })
    const id = body.task.id as string
    const first = await waitingCard(engine, id)
    await call(engine, 'POST', `/v1/approvals/${first.id}`, {
      answer: 'approve',
      choice: { picked: ['Mon', 'Wed'], other: '  and Friday if it rains ' }
    })
    const second = await until(async () => {
      const a = (await detailOf(engine!, id)).approvals.find((x) => x.status === 'pending')
      return a && a.id !== first.id ? a : null
    })
    await call(engine, 'POST', `/v1/approvals/${second.id}`, { answer: 'deny' })
    const d = await finished(engine, id)
    expect(outputs(d)[0].output).toContain(
      '"Mon", "Wed", in their own words: "and Friday if it rains"'
    )
    expect(outputs(d)[1].output).toMatch(/skipped the question/)
    expect(outputs(d)[1].isError).toBeFalsy()
    expect(partsOf(d.messages).map((p) => p.kind === 'question' && p.answer)).toEqual([
      '"Mon", "Wed", in their own words: "and Friday if it rains"',
      null
    ])
  })

  it('refuses a question without real options', () => {
    const why = (input: unknown): string => {
      const r = checkQuestion(input)
      return r.ok ? 'ok' : r.why
    }
    expect(why({ question: 'Ok?', options: ['Yes'] })).toMatch(/two to 4 options/)
    expect(why({ question: 'Ok?', options: ['a', 'b', 'c', 'd', 'e'] })).toMatch(/two to 4 options/)
    expect(why({ question: 'Ok?', options: ['Yes', 'yes'] })).toMatch(/must differ/)
    expect(why({ question: '', options: ['a', 'b'] })).toMatch(/Give the question/)
    const q = { text: 'Q?', options: ['a', 'b'], multi: false }
    expect(checkChoice(q, { picked: [], other: '' }).ok).toBe(false)
    expect(checkChoice(q, { picked: [], other: 'my own' })).toEqual({
      ok: true,
      value: { picked: [], other: 'my own' }
    })
  })

  it('a question in the Needs you list opens its chat, it isn’t answered with Approve', () => {
    const card = { input: { question: { text: 'Which?', options: ['a', 'b'], multi: false } } }
    expect(needsReview(card as unknown as Approval)).toBe(true)
  })
})

let seq = 0
const stored = (message: ChatMessage): StoredMessage => {
  seq++
  return { id: `m${seq}`, taskId: 't', seq, createdAt: seq * 1000, message, agent: 'Titan' }
}
const step = (
  id: string,
  name: string,
  input: Record<string, unknown>,
  output: string,
  isError = false
): StoredMessage[] => [
  stored({ role: 'assistant', text: '', toolCalls: [{ id, name, input }] }),
  stored({ role: 'tool', callId: id, name, output, ...(isError ? { isError } : {}) })
]

describe('a reply’s parts, from what its messages keep (§108.4)', () => {
  it('lists each kind once, in order, with the search’s pages together', () => {
    const search =
      'Results:\n\n[1] Northwind pricing\n    https://www.northwind.example/pricing (2026-12-01)\n    Starter $19\n\n[2] Not https\n    http://plain.example/\n\n[L1] Contoso plans\n    https://contoso.example/plans\n    Read 2 days ago'
    const parts = partsOf([
      ...step('a', 'web_search', { query: 'prices' }, search),
      ...step(
        'b',
        'show',
        { kind: 'todo', items: [{ text: 'Search', done: true }, 'Write'] },
        'ok'
      ),
      ...step(
        'c',
        'artifact_create',
        { kind: 'document', title: 'Brief' },
        'Made the document "Brief" (id art_1, version 1). It is open beside the chat.'
      ),
      ...step('d', 'artifact_update', { id: 'art_1' }, 'Saved "Brief v2" as version 2.'),
      ...step(
        'e',
        'show',
        {
          kind: 'todo',
          items: [
            { text: 'Search', done: true },
            { text: 'Write', done: true }
          ]
        },
        'ok'
      ),
      ...step('f', 'video_create', { path: 'videos/intro.mp4' }, 'Saved'),
      ...step('g', 'speak', { path: 'out\\hello.wav', text: 'hi' }, 'Saved'),
      ...step('h', 'image_create', { prompt: 'x' }, 'Saved the image to a.png (1 MB)'),
      ...step('i', 'show', { kind: 'chart', type: 'radar' }, 'Not shown', true),
      ...step('j', 'artifact_update', { id: 'art_9' }, 'Saved "Old one" as version 5.')
    ])
    expect(parts.map((p) => p.kind)).toEqual([
      'sources',
      'artifact',
      'todo',
      'media',
      'media',
      'image',
      'artifact'
    ])
    expect(parts[0]).toMatchObject({
      sources: [
        {
          host: 'northwind.example',
          title: 'Northwind pricing',
          url: 'https://www.northwind.example/pricing'
        },
        { host: 'contoso.example', title: 'Contoso plans' }
      ]
    })
    // Made and then changed in the same stretch: one card, as it last was, still "made".
    expect(parts[1]).toMatchObject({
      artifactId: 'art_1',
      title: 'Brief v2',
      what: 'document',
      changed: false
    })
    expect(parts[2]).toMatchObject({ items: [{ done: true }, { done: true }] })
    expect(parts[3]).toMatchObject({ media: 'video', name: 'intro.mp4' })
    expect(parts[4]).toMatchObject({ media: 'audio', name: 'hello.wav' })
    expect(parts[6]).toMatchObject({ artifactId: 'art_9', changed: true, what: '' })
  })

  it('shows the parts handed out while they still work, and thinking first', () => {
    const parts = partsOf([
      stored({
        role: 'assistant',
        text: '',
        raw: {
          source: 'anthropic',
          content: [
            { type: 'thinking', thinking: ' Two parts fit. ' },
            { type: 'text', text: 'x' }
          ]
        },
        toolCalls: [
          {
            id: 'd1',
            name: 'agent_delegate',
            input: {
              parts: JSON.stringify([
                { agent: 'Researcher', brief: 'Find   prices' },
                { brief: 'no agent' }
              ])
            }
          }
        ]
      })
    ])
    expect(parts).toEqual([
      { kind: 'thinking', id: 'thinking', text: 'Two parts fit.' },
      {
        kind: 'handed',
        id: 'd1',
        at: expect.any(Number),
        briefs: [{ agent: 'Researcher', brief: 'Find prices' }]
      }
    ])
  })

  it('keeps a model’s thinking from OpenRouter with its answer, and never sends it back', async () => {
    const model = scripted([
      {
        thinking: 'The user wants a table. I will show one.',
        toolCalls: [{ name: 'show', input: { kind: 'table', columns: ['A'], rows: [['x']] } }]
      },
      { thinking: 'Done; say so.', text: 'There it is.' }
    ])
    engine = await testEngine({ fetch: model.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'show me', model: MODEL })
    const d = await finished(engine, body.task.id)
    const kept = d.messages.flatMap((m) =>
      m.message.role === 'assistant' ? [m.message.thinking] : []
    )
    // Once each: the plain string repeats the items and isn't added to them.
    expect(kept).toEqual(['The user wants a table. I will show one.', 'Done; say so.'])
    expect(partsOf(d.messages)[0]).toEqual({
      kind: 'thinking',
      id: 'thinking',
      text: 'The user wants a table. I will show one.\n\nDone; say so.'
    })
    // The second request carries the first answer's step, and none of its thinking.
    expect(JSON.stringify(model.requests[1]!.body.messages)).not.toMatch(
      /I will show one|reasoning/
    )
  })

  it('reads thinking in each shape a provider sends it, and nothing from the hidden kind', () => {
    const read = (...deltas: unknown[]): string => {
      const r = thinkingReader()
      deltas.forEach((d) => r.add(d))
      return r.text()
    }
    // OpenAI: a summary. Anthropic, Gemini and the rest: text. Both in pieces.
    expect(
      read(
        { reasoning_details: [{ type: 'reasoning.summary', summary: 'Compare ' }] },
        { reasoning_details: [{ type: 'reasoning.summary', summary: 'prices.' }] }
      )
    ).toBe('Compare prices.')
    expect(
      read({ reasoning_details: [{ type: 'reasoning.text', text: 'Step one.', signature: 'sig' }] })
    ).toBe('Step one.')
    // Only the plain string, under either name.
    expect(read({ reasoning: 'Plain ' }, { reasoning_content: 'words.' })).toBe('Plain words.')
    // Encrypted thinking has nothing to read; the plain string beside it is used.
    expect(read({ reasoning_details: [{ type: 'reasoning.encrypted', data: 'AAAA' }] })).toBe('')
    expect(
      read({
        reasoning: 'Seen.',
        reasoning_details: [{ type: 'reasoning.encrypted', data: 'AAAA' }]
      })
    ).toBe('Seen.')
    // Odd shapes are ignored, and a very long thought is cut.
    expect(
      read(null, 'x', {
        reasoning: 5,
        reasoning_details: [null, 'x', { type: 'reasoning.text', text: 7 }]
      })
    ).toBe('')
    const long = read(...Array(30).fill({ reasoning: 'x'.repeat(1000) }))
    expect(long.length).toBeLessThanOrEqual(MAX_THINKING + 2)
    expect(long.endsWith('…')).toBe(true)
  })

  it('reads only https pages from a search, and nothing from other text', () => {
    expect(sourcesIn('[1] A\n    ftp://x\n[2] B\n    javascript:alert(1)')).toEqual([])
    expect(sourcesIn('no results')).toEqual([])
  })

  it('copies a table as cells, and says a chart in words', () => {
    expect(
      tableText(
        ['A', 'B'],
        [
          ['x\ty', 2],
          [null, 'z']
        ]
      )
    ).toBe('A\tB\nx y\t2\n\tz')
    expect(
      chartWords({
        type: 'bar',
        title: 'Prices',
        unit: '$',
        labels: ['A', 'B'],
        series: [{ name: 'Starter', values: [19, 15] }]
      })
    ).toBe('Bar chart: Prices. Starter: A 19$, B 15$')
  })
})
