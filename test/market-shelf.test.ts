// Our own marketplace (decisions §86.9): only verified items from our listing,
// each on its shelf; today's connectors grouped by what they're for.
import { describe, expect, it } from 'vitest'

import { CATALOGUE } from '../src/shared/connector-catalogue'
import {
  connectorGroup,
  installAddress,
  matches,
  shelfItems,
  shelfOf
} from '../src/shared/market-shelf'
import { call, testEngine } from './helpers'

const SHA = 'a'.repeat(40)
const item = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  fullName: 'titan117-addons/bookkeeper',
  name: 'bookkeeper',
  type: 'agent',
  title: 'Bookkeeper',
  description: 'Sorts receipts\u0000 into a monthly sheet.',
  version: '1.0.0',
  license: 'MIT',
  commit: SHA,
  verified: true,
  verifiedCommit: SHA,
  installs: 12,
  rating: 4.5,
  ...extra
})

describe('the shelf', () => {
  it('keeps only verified items at their verified commit, as plain text', () => {
    const items = shelfItems([
      item(),
      item({ name: 'draft', verified: false }),
      item({ name: 'moved', verifiedCommit: 'b'.repeat(40) }),
      item({ name: 'bad', fullName: '../etc' }),
      item({ name: 'short', commit: 'main', verifiedCommit: 'main' }),
      'nope',
      null
    ])
    expect(items.map((i) => i.name)).toEqual(['bookkeeper'])
    expect(items[0].description).toBe('Sorts receipts  into a monthly sheet.')
    expect(installAddress(items[0])).toBe(`titan117-addons/bookkeeper@${SHA}`)
    expect(shelfItems({ items: [] })).toEqual([])
  })

  it('puts each kind on its shelf', () => {
    const [agent] = shelfItems([item()])
    expect(shelfOf(agent)).toBe('agents')
    expect(shelfOf({ ...agent, type: 'skill' })).toBe('skills')
    expect(shelfOf({ ...agent, type: 'mcp-server' })).toBe('connectors')
    expect(shelfOf({ ...agent, type: 'app-template' })).toBe('templates')
    expect(shelfOf({ ...agent, type: 'tool' })).toBeNull()
  })

  it('groups every connector, mail and calendars together', () => {
    expect(connectorGroup({ id: 'gmail', kind: 'mail' })).toBe('Email and calendar')
    expect(connectorGroup({ id: 'stripe', kind: 'http' })).toBe('Payments')
    expect(connectorGroup({ id: 'github', kind: 'http' })).toBe('Websites and code')
    expect(connectorGroup({ id: 'something-new', kind: 'http' })).toBe('Other')
    // Today's catalogue has a home for each entry.
    expect(CATALOGUE.filter((e) => connectorGroup(e) === 'Other')).toEqual([])
  })

  it('searches by every word', () => {
    expect(matches('month sheet', 'Bookkeeper', 'Sorts receipts into a monthly sheet')).toBe(true)
    expect(matches('payroll', 'Bookkeeper', 'Sorts receipts')).toBe(false)
  })
})

describe('through the engine', () => {
  it('says the shelf is unreachable when signed out, without asking anyone', async () => {
    const engine = await testEngine()
    try {
      expect((await call(engine, 'GET', '/v1/shelf')).body).toEqual({ items: [], reachable: false })
    } finally {
      await engine.close()
    }
  })
})
