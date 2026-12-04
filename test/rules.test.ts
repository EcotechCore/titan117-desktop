// The user's own rules (decisions §77): who may be written to and money. Off by
// default; they only add a question or a stop; a stop names the rule and tells
// the agent not to retry. Also the measure: the same calls with rules off and on.
import { describe, expect, it } from 'vitest'

import type { Risk, Rules } from '../src/shared/protocol'
import { openDb } from '../src/engine/lib/db'
import { createLogger } from '../src/engine/lib/log'
import { checkRules, createRules, judge, judgeLabel, NO_RULES } from '../src/engine/lib/rules'
import { createPermissionLayer } from '../src/engine/permissions'
import { createStore } from '../src/engine/store'
import { createRegistry } from '../src/engine/tools'
import { defineTool } from '../src/engine/tools/lib/define-tool'
import { call, testEngine, until } from './helpers'

const PEOPLE_ASK: Rules = {
  people: { mode: 'ask', allowed: ['firm.com', 'ana@partner.ro'] },
  money: { mode: 'off', limit: null, currency: 'EUR' }
}
const NEVER: Rules = {
  people: { mode: 'never', allowed: ['firm.com'] },
  money: { mode: 'never', limit: 500, currency: 'EUR' }
}
const ext = { risk: 'external' as Risk, summary: 's' }

function connector(name: string, risk: Risk, ran: string[]): ReturnType<typeof defineTool> {
  return defineTool<Record<string, unknown>>({
    name,
    description: name,
    params: {
      type: 'object',
      properties: Object.fromEntries(
        ['to', 'email', 'name', 'channel', 'amount', 'currency', 'customer'].map((k) => [
          k,
          { type: 'string' as const, description: k, unchecked: true }
        ])
      ),
      required: []
    },
    risk,
    permissions: {},
    connector: true,
    describe: () => name,
    async run() {
      ran.push(name)
      return { output: 'ok', summary: name }
    }
  })
}

function layerWith(rules: Rules): {
  exec(
    name: string,
    input: Record<string, unknown>
  ): ReturnType<ReturnType<typeof createPermissionLayer>['execute']>
  asked: string[]
  ran: string[]
} {
  const db = openDb(':memory:')
  const store = createStore(db, () => undefined)
  const ran: string[] = []
  const service = createRules({ db })
  service.set(rules)
  const layer = createPermissionLayer({
    tools: createRegistry([
      connector('gmail_send_email', 'external', ran),
      connector('crm_create_contact', 'write', ran),
      connector('crm_list_people', 'read', ran),
      connector('stripe_create_refund', 'external', ran),
      connector('stripe_create_invoice', 'write', ran),
      connector('slack_post_message', 'external', ran)
    ]),
    store,
    log: createLogger(db, null),
    folders: () => ({ allowed: [], core: [] }),
    services: { rules: service }
  })
  const task = store.createTask({ title: 't', agent: 'Titan', model: 'm' })
  const asked: string[] = []
  let n = 0
  return {
    asked,
    ran,
    async exec(name, input) {
      const abort = new AbortController()
      const outcome = layer.execute(
        { id: `c${++n}`, name, input },
        { taskId: task.id, agent: 'Titan', model: 'm', signal: abort.signal }
      )
      // Everyone who is asked says yes ("always" where offered); what matters is whether it asked.
      const done = { v: false }
      void outcome.finally(() => (done.v = true))
      await until(
        () => done.v || store.listApprovals({ taskId: task.id, status: 'pending' }).length > 0,
        5000
      )
      const waiting = store.listApprovals({ taskId: task.id, status: 'pending' })[0]
      if (waiting) {
        asked.push(waiting.summary)
        layer.answer(waiting.id, waiting.canAlways ? 'always' : 'approve', 'window')
      }
      return outcome
    }
  }
}

describe('your rules (decisions §77)', () => {
  it('are off by default and checked when saved', async () => {
    expect(createRules({ db: openDb(':memory:') }).get()).toEqual(NO_RULES)
    expect(
      checkRules({ people: { mode: 'ask', allowed: ['@Firm.com', ' ana@x.ro '] } }).people
    ).toEqual({ mode: 'ask', allowed: ['firm.com', 'ana@x.ro'] })
    expect(() => checkRules({ people: { mode: 'maybe' } })).toThrow('off, ask or never')
    expect(() => checkRules({ people: { allowed: ['not an address'] } })).toThrow('domain')
    expect(() => checkRules({ money: { mode: 'ask' } })).toThrow('money limit')
    const engine = await testEngine()
    try {
      expect((await call(engine, 'GET', '/v1/setup')).body.rules).toEqual(NO_RULES)
      const bad = await call(engine, 'PUT', '/v1/rules', { money: { mode: 'never' } })
      expect(bad.status).toBe(400)
      const ok = await call(engine, 'PUT', '/v1/rules', NEVER)
      expect(ok.body.rules).toEqual(NEVER)
      expect((await call(engine, 'GET', '/v1/setup')).body.rules).toEqual(NEVER)
    } finally {
      await engine.close()
    }
  })

  it('who may be written to: addresses and domains, ask or never, and unsure asks', () => {
    const mail = (to: unknown): Parameters<typeof judge>[1] => ({
      tool: 'gmail_send_email',
      input: { to, body: 'hi' },
      assessment: ext,
      connector: true
    })
    expect(judge(PEOPLE_ASK, mail('bob@firm.com'))).toBeNull()
    expect(judge(PEOPLE_ASK, mail('bob@sales.firm.com'))).toBeNull()
    expect(judge(PEOPLE_ASK, mail(['ana@partner.ro']))).toBeNull()
    expect(judge(PEOPLE_ASK, mail('eve@partner.ro'))?.ask).toContain('eve@partner.ro')
    expect(judge(PEOPLE_ASK, mail('x@notfirm.com'))?.ask).toContain('not on your list')
    const refused = judge(NEVER, mail('Eve <eve@other.com>'))?.refuse
    expect(refused).toContain('Who may be written to')
    expect(refused).toContain('Do not try another way')
    expect(refused).toContain('Setup → Your rules')
    // No address in sight: it asks, even under "never".
    const slack = {
      tool: 'slack_post_message',
      input: { channel: 'C1', text: 'hi' },
      assessment: ext,
      connector: true
    }
    expect(judge(NEVER, slack)?.ask).toContain('can’t be seen')
    // A newsletter goes to a whole list.
    expect(
      judge(NEVER, { tool: 'newsletter_send', input: { id: 'n' }, assessment: ext })?.refuse
    ).toBeTruthy()
    expect(
      judge(PEOPLE_ASK, { tool: 'newsletter_send', input: { id: 'n' }, assessment: ext })?.ask
    ).toBeTruthy()
    // Looking is never a rule's business; nor is a command that doesn't go out.
    expect(
      judge(NEVER, {
        tool: 'crm_list_people',
        input: { email: 'x@y.com' },
        assessment: { risk: 'read', summary: '' },
        connector: true
      })
    ).toBeNull()
    expect(
      judge(NEVER, {
        tool: 'run_command',
        input: { command: 'echo x@y.com' },
        assessment: { risk: 'read', summary: '' }
      })
    ).toBeNull()
    expect(
      judge(NEVER, {
        tool: 'run_command',
        input: {},
        assessment: {
          risk: 'write',
          summary: '',
          outgoing: 'Send-MailMessage -To x@y.com -SmtpServer s'
        }
      })?.refuse
    ).toContain('x@y.com')
  })

  it('money: over the limit, cents, other currencies and amounts that can’t be seen', () => {
    const refund = (input: Record<string, unknown>): Parameters<typeof judge>[1] => ({
      tool: 'stripe_create_refund',
      input,
      assessment: ext,
      connector: true
    })
    expect(judge(NEVER, refund({ amount: 120.5, currency: 'eur' }))).toBeNull()
    expect(judge(NEVER, refund({ amount: '900,00 €' }))?.refuse).toContain('"Money"')
    expect(judge(NEVER, refund({ amount: 90000, currency: 'eur' }))?.refuse).toContain('900')
    // 30000 may be 300.00 in cents: it asks, it doesn't refuse.
    expect(judge(NEVER, refund({ amount: 30000, currency: 'eur' }))?.ask).toContain('cents')
    expect(judge(NEVER, refund({ amount: 100, currency: 'usd' }))?.ask).toContain('USD')
    expect(judge(NEVER, refund({ charge: 'ch_1' }))?.ask).toContain('can’t be seen')
    const ask = { ...NEVER, money: { ...NEVER.money, mode: 'ask' as const } }
    expect(judge(ask, refund({ amount: '900 EUR' }))?.ask).toContain('over your limit')
    // A final step in the browser: the label's amount.
    expect(judgeLabel(NEVER, 'Click "Pay €1.200,00"? This is a final step')?.refuse).toBeTruthy()
    expect(judgeLabel(NEVER, 'Click "Pay €20"?')).toBeNull()
    expect(judgeLabel(NEVER, 'Click "Send"?')).toBeNull()
  })

  it('a rule turns "always" into asking every time, and a stop runs nothing', async () => {
    const s = layerWith(NEVER)
    // Allowed: asks as it always did.
    expect((await s.exec('gmail_send_email', { to: 'bob@firm.com' })).status).toBe('done')
    const out = await s.exec('gmail_send_email', { to: 'eve@other.com' })
    expect(out.status).toBe('refused')
    expect(out.output).toContain('Who may be written to')
    expect(s.ran).toEqual(['gmail_send_email'])
    // A write that could be "always": the rule makes it ask, and never offers "always".
    expect((await s.exec('crm_create_contact', { name: 'Ana' })).status).toBe('done')
    const before = s.asked.length
    expect((await s.exec('crm_create_contact', { name: 'Bob' })).status).toBe('done')
    expect(s.asked.length).toBe(before)
    expect((await s.exec('crm_create_contact', { email: 'eve@other.com' })).status).toBe('done')
    expect(s.asked.length).toBe(before + 1)
    expect(s.asked.at(-1)).toContain('not on your list')
    expect((await s.exec('stripe_create_invoice', { amount: '2000 EUR' })).status).toBe('refused')
  })

  it('measure: the same calls with rules off, ask and never', async () => {
    const calls: [string, Record<string, unknown>][] = [
      ['crm_list_people', {}],
      ['gmail_send_email', { to: 'bob@firm.com' }],
      ['gmail_send_email', { to: 'eve@other.com' }],
      ['crm_create_contact', { name: 'Ana' }],
      ['crm_create_contact', { email: 'eve@other.com' }],
      ['slack_post_message', { channel: 'C1' }],
      ['stripe_create_refund', { amount: 40, currency: 'EUR' }],
      ['stripe_create_refund', { amount: '2.000 EUR' }],
      ['stripe_create_invoice', { customer: 'c1' }]
    ]
    const ASK: Rules = {
      people: { mode: 'ask', allowed: ['firm.com'] },
      money: { mode: 'ask', limit: 500, currency: 'EUR' }
    }
    const rows: Record<string, { finished: number; asked: number; refused: number; ms: number }> =
      {}
    for (const [label, rules] of [
      ['off', NO_RULES],
      ['ask', ASK],
      ['never', NEVER]
    ] as const) {
      const s = layerWith(rules)
      const started = performance.now()
      let finished = 0
      let refused = 0
      for (const [name, input] of calls) {
        const out = await s.exec(name, input)
        if (out.status === 'done') finished++
        else refused++
      }
      rows[label] = {
        finished,
        asked: s.asked.length,
        refused,
        ms: Math.round(performance.now() - started)
      }
    }
    console.log('Rules off / ask / never on the same 9 calls:', rows)
    // Off: the usual approvals only (sends and payments ask; a write asks once, then "always").
    expect(rows.off).toMatchObject({ finished: 9, asked: 7, refused: 0 })
    // Ask: nothing is refused, and it asks more.
    expect(rows.ask.finished).toBe(9)
    expect(rows.ask.asked).toBeGreaterThan(rows.off.asked)
    // Never: the clear breaks stop (mail to eve, 2.000 EUR); a contact with eve's address only asks.
    expect(rows.never).toMatchObject({ finished: 7, refused: 2 })
  })
})
