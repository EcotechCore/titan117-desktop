// Layout v3's icon column (decisions §86.4): sidebar apps and More's screens
// pinned below the line, unpinned with a right-click, reordered by dragging,
// and first launch pinning Code or Marketing from what you want to do first.
import { afterEach, describe, expect, it } from 'vitest'

import type { Engine } from '../src/engine/lib/engine'
import { pinActive, screenPin } from '../src/renderer/src/frame-lib'
import {
  cleanPins,
  movePin,
  NO_PINS,
  pinItem,
  pinnedList,
  pinsForInterests,
  unpinItem
} from '../src/shared/rail-pins'
import { call, testEngine } from './helpers'

describe('the pins', () => {
  const apps = ['crm', 'stock']
  // Learning is pinned by default (decisions §100.1); these start with it unpinned.
  const NONE = { order: [], off: ['screen:learning'] }

  it('pins Learning by default, first, until you unpin it (§100.1)', () => {
    expect(pinnedList(NO_PINS, apps)).toEqual(['screen:learning', 'app:crm', 'app:stock'])
    const off = unpinItem(NO_PINS, 'screen:learning', apps)
    expect(off.off).toEqual(['screen:learning'])
    expect(pinnedList(off, apps)).toEqual(['app:crm', 'app:stock'])
    expect(cleanPins(off)).toEqual(off)
    expect(pinnedList(pinItem(off, 'screen:learning', apps), apps)).toEqual([
      'app:crm',
      'app:stock',
      'screen:learning'
    ])
  })

  it('shows every sidebar app until you unpin it, new ones too', () => {
    expect(pinnedList(NONE, apps)).toEqual(['app:crm', 'app:stock'])
    const off = unpinItem(NONE, 'app:crm', apps)
    expect(pinnedList(off, apps)).toEqual(['app:stock'])
    // An app added later shows by itself; the unpinned one stays off.
    expect(pinnedList(off, [...apps, 'invoices'])).toEqual(['app:stock', 'app:invoices'])
    // A removed app leaves the column.
    expect(pinnedList(off, ['crm'])).toEqual([])
    expect(pinnedList(pinItem(off, 'app:crm', apps), apps)).toEqual(['app:stock', 'app:crm'])
  })

  it('pins More screens at the end, and only those', () => {
    const code = pinItem(NONE, 'screen:code', apps)
    expect(pinnedList(code, apps)).toEqual(['app:crm', 'app:stock', 'screen:code'])
    expect(pinItem(code, 'screen:code', apps)).toEqual(code)
    expect(pinnedList(pinItem(NONE, 'screen:settings', apps), apps)).not.toContain(
      'screen:settings'
    )
    expect(pinnedList(unpinItem(code, 'screen:code', apps), apps)).toEqual(['app:crm', 'app:stock'])
  })

  it('moves a pin, dragged or moved up and down', () => {
    const p = pinItem(NONE, 'screen:marketing', apps)
    expect(pinnedList(movePin(p, 'screen:marketing', 0, apps), apps)).toEqual([
      'screen:marketing',
      'app:crm',
      'app:stock'
    ])
    expect(pinnedList(movePin(p, 'app:crm', 1, apps), apps)).toEqual([
      'app:stock',
      'app:crm',
      'screen:marketing'
    ])
    expect(pinnedList(movePin(p, 'app:crm', 99, apps), apps)).toEqual([
      'app:stock',
      'screen:marketing',
      'app:crm'
    ])
    expect(movePin(p, 'app:gone', 0, apps)).toEqual(p)
  })

  it('keeps only valid pins from what was stored or sent', () => {
    expect(
      cleanPins({
        order: ['app:crm', 'app:crm', 'screen:code', 'screen:nope', 'x', 3, 'app:../etc'],
        off: ['app:crm', 'app:stock', 'screen:team']
      })
    ).toEqual({ order: ['app:crm', 'screen:code'], off: ['app:stock'] })
    expect(cleanPins(null)).toEqual(NO_PINS)
    expect(cleanPins({ order: 'app:crm' })).toEqual(NO_PINS)
  })

  it('first launch pins Code for apps and Marketing for marketing, and nothing else', () => {
    expect(pinnedList(pinsForInterests(NONE, ['apps', 'marketing'], []), [])).toEqual([
      'screen:code',
      'screen:marketing'
    ])
    expect(
      pinnedList(pinsForInterests(NONE, ['everyday', 'documents', 'research'], []), [])
    ).toEqual([])
  })

  it('lights a pinned More screen in place of More', () => {
    expect(screenPin('screen:code')?.title).toBe('Code')
    expect(screenPin('app:crm')).toBeNull()
    expect(pinActive({ kind: 'code' }, ['screen:code'])).toBe('screen:code')
    expect(pinActive({ kind: 'code' }, [])).toBeNull()
    expect(pinActive({ kind: 'sidebar-app', id: 'crm' }, ['app:crm'])).toBe('app:crm')
  })
})

describe('through the engine', () => {
  let engine: Engine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  it('keeps the pins, and first launch pins what you chose, once', async () => {
    engine = await testEngine()
    expect((await call(engine, 'GET', '/v1/rail')).body.pins).toEqual(NO_PINS)
    await call(engine, 'PUT', '/v1/setup', { interests: ['apps', 'marketing'], done: true })
    expect((await call(engine, 'GET', '/v1/rail')).body.pins.order).toEqual([
      'screen:learning',
      'screen:code',
      'screen:marketing'
    ])
    const saved = await call(engine, 'PUT', '/v1/rail', {
      pins: { order: ['screen:team', 'screen:bogus'], off: [] }
    })
    expect(saved.body.pins).toEqual({ order: ['screen:team'], off: [] })
    // Saving setup again later doesn't pin anything again.
    await call(engine, 'PUT', '/v1/setup', { interests: ['apps'], done: true })
    expect((await call(engine, 'GET', '/v1/rail')).body.pins.order).toEqual(['screen:team'])
  })
})
