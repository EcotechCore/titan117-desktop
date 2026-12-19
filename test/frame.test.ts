// Layout v3 (decisions §86): where each icon in the column goes, which one is lit,
// which list panel a screen has, and Settings' list and search.
import { describe, expect, it } from 'vitest'

import {
  filterSettings,
  listPanel,
  MORE_ITEMS,
  pinActive,
  railActive,
  railTarget,
  SETTINGS_GROUPS,
  settingsEntryFor,
  settingsLabel,
  tileColor,
  type RailId
} from '../src/renderer/src/frame-lib'
import { initialState, reducer, type View } from '../src/renderer/src/state'

const ids = (query: string): string[] =>
  filterSettings(query).flatMap((g) => g.entries.map((e) => e.id))

describe('the icon column', () => {
  it('points each icon at an existing screen', () => {
    expect(railTarget('chats')).toEqual({ kind: 'start' })
    expect(railTarget('automations')).toEqual({ kind: 'automations' })
    expect(railTarget('recordings')).toEqual({ kind: 'recordings' })
    expect(railTarget('apps')).toEqual({ kind: 'apps' })
    expect(railTarget('library')).toEqual({ kind: 'library' })
    expect(railTarget('marketplace')).toEqual({ kind: 'marketplace' })
    expect(railTarget('credits')).toEqual({ kind: 'settings', page: 'plan' })
    expect(railTarget('settings')).toEqual({ kind: 'settings' })
    expect(railTarget('account')).toEqual({ kind: 'settings', page: 'profile' })
    // More and Help open a menu instead.
    expect(railTarget('more')).toBeNull()
    expect(railTarget('help')).toBeNull()
  })

  it('lights the icon of the screen it opens, and only that one', () => {
    const icons: RailId[] = [
      'chats',
      'automations',
      'recordings',
      'apps',
      'library',
      'marketplace',
      'credits',
      'settings',
      'account'
    ]
    for (const id of icons) expect(railActive(railTarget(id)!)).toBe(id)
  })

  it('keeps Chats lit inside a task and on approvals', () => {
    expect(railActive({ kind: 'task', id: 't1' })).toBe('chats')
    expect(railActive({ kind: 'approvals' })).toBe('chats')
  })

  it('lights a pinned app by its id', () => {
    expect(railActive({ kind: 'sidebar-app', id: 'crm' })).toBe('app:crm')
  })

  it('lists Learning, Code, Marketing, Team, Remote control, Compare and Agents under More', () => {
    expect(MORE_ITEMS.map((m) => m.title)).toEqual([
      'Learning',
      'Code',
      'Marketing',
      'Team',
      'Remote control',
      'Compare models',
      'Agents'
    ])
    for (const kind of ['code', 'marketing', 'team', 'compare', 'agents'] as const)
      expect(railActive({ kind } as View)).toBe('more')
  })

  it('lights Learning for Memory and Skills, which moved out of Settings (§100.1)', () => {
    const pins = ['screen:learning']
    for (const view of [
      { kind: 'learning' },
      { kind: 'learning', tab: 'notes' },
      { kind: 'memory' },
      { kind: 'skills' }
    ] as View[])
      expect(pinActive(view, pins)).toBe('screen:learning')
    // Unpinned, Learning is under More.
    expect(railActive({ kind: 'learning' })).toBe('more')
    expect(listPanel({ kind: 'learning' })).toBeNull()
  })

  it('lights Settings for the old Customize screens, which now open inside Settings', () => {
    for (const kind of ['setup', 'connectors', 'models', 'keys', 'search', 'remote'] as const)
      expect(railActive({ kind } as View)).toBe('settings')
  })

  it('gives each pinned app the same tile colour every time', () => {
    expect(tileColor('crm')).toBe(tileColor('crm'))
    expect(tileColor('crm')).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('the list panel', () => {
  it('shows tasks beside Chats, the pages beside Settings, and nothing elsewhere', () => {
    expect(listPanel({ kind: 'start' })).toBe('chats')
    expect(listPanel({ kind: 'task', id: 't1' })).toBe('chats')
    expect(listPanel({ kind: 'settings', page: 'sound' })).toBe('settings')
    expect(listPanel({ kind: 'setup' })).toBe('settings')
    expect(listPanel({ kind: 'automations' })).toBe('automations')
    expect(listPanel({ kind: 'recordings' })).toBe('recordings')
    expect(listPanel({ kind: 'recordings', name: 'monthly-report' })).toBe('recordings')
    expect(railActive({ kind: 'recordings', page: 'logins' })).toBe('recordings')
    expect(listPanel({ kind: 'library' })).toBe('library')
    expect(listPanel({ kind: 'library', tab: 'skills' })).toBe('library')
    // The full screens the Library links to keep its panel and its icon lit.
    expect(listPanel({ kind: 'documents' })).toBe('library')
    expect(listPanel({ kind: 'artifacts' })).toBe('library')
    expect(railActive({ kind: 'library', tab: 'made', agent: 'SEO' })).toBe('library')
    expect(railActive({ kind: 'documents' })).toBe('library')
    expect(railActive({ kind: 'artifacts' })).toBe('library')
    // Skills moved to the Learning screen (§100.1), which has no list panel.
    expect(listPanel({ kind: 'skills' })).toBeNull()
    expect(listPanel({ kind: 'apps' })).toBeNull()
    expect(listPanel({ kind: 'addons' })).toBeNull()
    // Our own marketplace (§86.9), and Add-ons under the same icon.
    expect(listPanel({ kind: 'marketplace', shelf: 'connectors' })).toBeNull()
    expect(railActive({ kind: 'marketplace', shelf: 'templates' })).toBe('marketplace')
    expect(railActive({ kind: 'addons' })).toBe('marketplace')
  })
})

describe('Settings', () => {
  it('has the groups of §86.10 in order', () => {
    expect(SETTINGS_GROUPS.map((g) => [g.title, g.entries.map((e) => e.label)])).toEqual([
      ['', ['General', 'Appearance', 'Avatars', 'Notifications and sound', 'Voice', 'Keyboard']],
      ['Account', ['Profile', 'Plan and credits', 'Remote control']],
      [
        'This computer',
        [
          'Engine and health',
          'Ask about the screen',
          'Browser profiles',
          'Computer use',
          'Protections',
          'Updates'
        ]
      ],
      ['Customize', ['Connectors', 'Models and keys', 'Web search', 'Add-ons']]
    ])
  })

  it('opens General when no page is named', () => {
    expect(settingsEntryFor({ kind: 'settings' })).toBe('general')
    expect(settingsLabel({ kind: 'settings' })).toBe('General')
  })

  it('lights the entry of a screen that moved into Settings', () => {
    expect(settingsEntryFor({ kind: 'setup' })).toBe('engine')
    expect(settingsLabel({ kind: 'setup' })).toBe('Engine and health')
    expect(settingsEntryFor({ kind: 'keys' })).toBe('models')
    expect(settingsEntryFor({ kind: 'remote' })).toBe('remote')
    expect(settingsEntryFor({ kind: 'apps' })).toBeNull()
    // Add-ons is a link to its own screen (under the Marketplace icon), not a Settings page.
    expect(settingsEntryFor({ kind: 'addons' })).toBeNull()
    expect(settingsLabel({ kind: 'addons' })).toBeNull()
  })

  it('every entry opens the page that lights it', () => {
    for (const e of SETTINGS_GROUPS.flatMap((g) => g.entries)) {
      if (e.link) continue
      expect(settingsEntryFor(e.view)).toBe(e.id)
    }
  })

  it('shows everything when the search is empty', () => {
    expect(filterSettings('')).toEqual(SETTINGS_GROUPS)
    expect(filterSettings('   ')).toEqual(SETTINGS_GROUPS)
  })

  it('finds a page by its name, whatever the case', () => {
    expect(ids('APPEAR')).toEqual(['appearance'])
    expect(ids('browser profiles')).toEqual(['profiles'])
  })

  it('finds a page by what is on it', () => {
    expect(ids('awake')).toEqual(['general'])
    expect(ids('volume')).toEqual(['sound'])
    expect(ids('telegram')).toEqual(['remote'])
    expect(ids('health check')).toEqual(['engine'])
  })

  it('needs every word typed', () => {
    expect(ids('sound volume')).toEqual(['sound'])
    expect(ids('sound telegram')).toEqual([])
  })

  it('keeps only the groups that still have a match, with their titles', () => {
    const groups = filterSettings('microphone')
    expect(groups.map((g) => g.title)).toEqual([''])
    expect(groups[0].entries.map((e) => e.id)).toEqual(['voice'])
  })

  it('matches a group by its title', () => {
    expect(ids('this computer')).toEqual([
      'engine',
      'screen',
      'profiles',
      'computer',
      'protections',
      'updates'
    ])
  })

  it('returns nothing for a word no page has', () => {
    expect(filterSettings('zebra')).toEqual([])
  })
})

describe('navigation through the reducer', () => {
  it('goes from a settings page to another and back', () => {
    let s = reducer(initialState, { type: 'view', view: railTarget('settings')! })
    s = reducer(s, { type: 'view', view: { kind: 'settings', page: 'sound' } })
    expect(railActive(s.view)).toBe('settings')
    expect(settingsEntryFor(s.view)).toBe('sound')
    s = reducer(s, { type: 'back' })
    expect(s.view).toEqual({ kind: 'settings' })
    s = reducer(s, { type: 'back' })
    expect(railActive(s.view)).toBe('chats')
  })

  it('treats Automations and Recordings as two places in the history', () => {
    let s = reducer(initialState, { type: 'view', view: railTarget('automations')! })
    s = reducer(s, { type: 'view', view: railTarget('recordings')! })
    expect(s.back.at(-1)).toEqual({ kind: 'automations' })
    expect(railActive(s.view)).toBe('recordings')
  })
})
