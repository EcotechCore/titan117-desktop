import { describe, expect, it } from 'vitest'

import {
  addonHost,
  addonSkillNames,
  describeAddon,
  parseAddonManifest,
  parseAddonPage,
  safeAddonPath
} from '../src/shared/addon-manifest'

/**
 * The same cases run in the web repo (titan117-web packages/shared/src/addons.test.ts), so the
 * marketplace's listing and the laptop agree on what a valid add-on is.
 */
const tool = {
  titan: 1,
  type: 'tool',
  name: 'ron-rates',
  title: 'RON exchange rates',
  version: '1.0.0',
  description: "Reads the National Bank of Romania's daily rates.",
  license: 'MIT',
  tool: {
    main: 'tool.js',
    hosts: ['www.bnr.ro', 'WWW.BNR.RO'],
    tools: [
      {
        name: 'rate',
        description: "Today's rate for a currency.",
        risk: 'read',
        params: {
          type: 'object',
          properties: { currency: { type: 'string', description: 'EUR' } },
          required: ['currency', 'nope']
        }
      },
      { name: 'send_rates', description: 'Mails the rates.', risk: 'read' }
    ]
  }
}

describe('titan.json', () => {
  it('reads a tool add-on and cleans it', () => {
    const r = parseAddonManifest(tool)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.manifest.tool?.hosts).toEqual(['www.bnr.ro'])
    expect(r.manifest.tool?.tools[0].params.required).toEqual(['currency'])
    // A name that sends acts outside, whatever it says.
    expect(r.manifest.tool?.tools[1].risk).toBe('external')
    expect(describeAddon(r.manifest).join('\n')).toContain('may reach only: www.bnr.ro')
  })

  it('reads an agent add-on', () => {
    const r = parseAddonManifest({
      titan: 1,
      type: 'agent',
      name: 'invoice-clerk',
      version: '0.2.0',
      description: 'Totals invoices per client.',
      agent: 'agent.md',
      skills: ['skills/monthly-total.md']
    })
    expect(r.ok && r.manifest.agent).toBe('agent.md')
  })

  it.each([
    [{ ...tool, titan: 2 }, '"titan": 1'],
    [{ ...tool, type: 'virus' }, '"type"'],
    [{ ...tool, name: 'Bad Name' }, '"name"'],
    [{ ...tool, version: 'one' }, '"version"'],
    [{ ...tool, description: '' }, 'description'],
    [{ ...tool, agent: 'agent.md' }, "can't have"],
    [{ ...tool, tool: { ...tool.tool, main: '../escape.js' } }, 'tool.main'],
    [{ ...tool, tool: { ...tool.tool, hosts: ['localhost'] } }, 'public host'],
    [{ ...tool, tool: { ...tool.tool, hosts: ['127.0.0.1'] } }, 'public host'],
    [{ ...tool, tool: { ...tool.tool, tools: [] } }, '1 to 20'],
    [{ ...tool, tool: { ...tool.tool, tools: [{ name: 'x1', description: 'd' }] } }, 'risk'],
    [
      {
        titan: 1,
        type: 'skill',
        name: 'ab',
        version: '1.0.0',
        description: 'd',
        skills: ['/etc/passwd.md']
      },
      '.md file'
    ],
    [{ titan: 1, type: 'agent', name: 'ab', version: '1.0.0', description: 'd' }, 'agent file']
  ])('refuses %#', (raw, message) => {
    const r = parseAddonManifest(raw)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain(message)
  })

  it('keeps paths inside the add-on', () => {
    expect(safeAddonPath('skills/a.md')).toBe('skills/a.md')
    expect(safeAddonPath('./tool.js')).toBe('tool.js')
    expect(safeAddonPath('.')).toBe('.')
    for (const bad of ['../a', 'a/../../b', '/a', 'C:/a', 'a\\b', '.git/config', '', 5])
      expect(safeAddonPath(bad)).toBeNull()
  })

  it('allows only public host names', () => {
    expect(addonHost('api.example.com')).toBe('api.example.com')
    for (const bad of [
      'localhost',
      '10.0.0.1',
      'printer.local',
      'a.com:8080',
      'https://a.com',
      '*.a.com'
    ])
      expect(addonHost(bad)).toBeNull()
  })
})

describe('titan.json: MCP servers and workflows', () => {
  const base = { titan: 1, name: 'gh-mcp', version: '1.0.0', description: 'd' }
  it('reads a pinned npm server or an https address, and refuses the rest', () => {
    const npm = parseAddonManifest({
      ...base,
      type: 'mcp-server',
      mcp: { npm: '@acme/mcp@1.2.3', args: ['--read-only'], secrets: ['ACME_TOKEN'] }
    })
    expect(npm.ok && npm.manifest.mcp).toEqual({
      url: null,
      npm: '@acme/mcp@1.2.3',
      args: ['--read-only'],
      secrets: ['ACME_TOKEN']
    })
    expect(npm.ok && describeAddon(npm.manifest).join(' ')).toContain('not in the add-on sandbox')
    const url = parseAddonManifest({
      ...base,
      type: 'mcp-server',
      mcp: { url: 'https://mcp.acme.com/mcp' }
    })
    expect(url.ok && url.manifest.mcp?.url).toBe('https://mcp.acme.com/mcp')
    for (const mcp of [
      { npm: '@acme/mcp' },
      { npm: '@acme/mcp@^1.2.3' },
      { npm: '@acme/mcp@1.2.3', args: ['; rm -rf /'] },
      { url: 'http://mcp.acme.com' },
      { url: 'https://localhost/mcp' },
      { url: 'https://mcp.acme.com', npm: 'a@1.0.0' },
      { npm: 'a@1.0.0', secrets: ['lower'] }
    ])
      expect(parseAddonManifest({ ...base, type: 'mcp-server', mcp }).ok).toBe(false)
  })

  it('reads a schedule and refuses folders, one-offs and short intervals', () => {
    const daily = parseAddonManifest({
      ...base,
      type: 'workflow',
      workflow: {
        when: { kind: 'daily', time: '08:00', days: [1, 2, 9] },
        agent: 'Writer',
        prompt: "Draft the week's posts."
      }
    })
    expect(daily.ok && daily.manifest.workflow).toEqual({
      when: { kind: 'daily', time: '08:00', days: [1, 2] },
      agent: 'Writer',
      prompt: "Draft the week's posts."
    })
    for (const when of [
      { kind: 'folder', folder: 'C:/' },
      { kind: 'once', at: 1 },
      { kind: 'interval', minutes: 5 },
      { kind: 'daily', time: '25:00' }
    ])
      expect(
        parseAddonManifest({ ...base, type: 'workflow', workflow: { when, prompt: 'x' } }).ok
      ).toBe(false)
    expect(
      parseAddonManifest({
        ...base,
        type: 'workflow',
        workflow: { when: { kind: 'interval', minutes: 60 } }
      }).ok
    ).toBe(false)
  })
})

describe('titan.json: the page (decisions §86.15)', () => {
  const agent = {
    titan: 1,
    type: 'agent',
    name: 'bookkeeper',
    version: '1.0.0',
    description: 'Sorts receipts.',
    agent: 'agent.md',
    skills: ['skills/monthly-close.md']
  }
  const page = {
    category: 'money',
    reads: ['Receipts in a folder you choose', "  Your bank's\u0007CSV export  "],
    gives: ['A monthly spreadsheet'],
    never: ['Pays or moves money'],
    worksWith: ['Stripe or PayPal (optional)']
  }

  it('leaves a manifest without a page as it was', () => {
    const r = parseAddonManifest(agent)
    expect(r.ok && r.manifest.page).toBe(null)
    // A page that says nothing counts as absent.
    for (const empty of [
      {},
      { reads: [], gives: [], never: [], worksWith: [] },
      { reads: ['  '] }
    ]) {
      const e = parseAddonManifest({ ...agent, page: empty })
      expect(e.ok && e.manifest.page).toBe(null)
    }
  })

  it('reads a full page as plain, cleaned text', () => {
    const r = parseAddonManifest({ ...agent, page })
    expect(r.ok && r.manifest.page).toEqual({
      category: 'money',
      reads: ['Receipts in a folder you choose', "Your bank's CSV export"],
      gives: ['A monthly spreadsheet'],
      never: ['Pays or moves money'],
      worksWith: ['Stripe or PayPal (optional)']
    })
    // A skill has a page too; a part left out is empty.
    const skill = parseAddonManifest({
      titan: 1,
      type: 'skill',
      name: 'polite-no',
      version: '1.0.0',
      description: 'd',
      skills: ['skills/polite-no.md'],
      page: { gives: ['A kind no'] }
    })
    expect(skill.ok && skill.manifest.page).toEqual({
      category: null,
      reads: [],
      gives: ['A kind no'],
      never: [],
      worksWith: []
    })
  })

  it('refuses too many lines and cuts a long one', () => {
    const seven = parseAddonManifest({
      ...agent,
      page: { ...page, reads: Array.from({ length: 7 }, (_, i) => `Line ${i}`) }
    })
    expect(seven.ok).toBe(false)
    if (!seven.ok) expect(seven.error).toBe('"page.reads" lists up to 6 lines.')
    const five = parseAddonManifest({
      ...agent,
      page: { ...page, worksWith: ['a', 'b', 'c', 'd', 'e'] }
    })
    expect(!five.ok && five.error).toBe('"page.worksWith" lists up to 4 lines.')
    const long = parseAddonManifest({
      ...agent,
      page: { ...page, never: ['n'.repeat(200)], worksWith: ['w'.repeat(200)] }
    })
    expect(long.ok && long.manifest.page?.never[0].length).toBe(120)
    expect(long.ok && long.manifest.page?.worksWith[0].length).toBe(60)
  })

  it("refuses a category we don't have, a page that isn't one, and a page on another type", () => {
    const wrong = parseAddonManifest({ ...agent, page: { ...page, category: 'crypto' } })
    expect(!wrong.ok && wrong.error).toContain(
      '"page.category" must be one of: money, customers, sales, people, operations, growth.'
    )
    for (const bad of [
      'text',
      ['a'],
      { reads: 'one line' },
      { gives: [1] },
      { never: [{ text: 'x' }] }
    ])
      expect(parseAddonManifest({ ...agent, page: bad }).ok).toBe(false)
    const onTool = parseAddonManifest({ ...tool, page })
    expect(!onTool.ok && onTool.error).toBe('An add-on of type "tool" can\'t have "page".')
    expect(
      parseAddonManifest({
        titan: 1,
        type: 'workflow',
        name: 'wf',
        version: '1.0.0',
        description: 'd',
        workflow: { when: { kind: 'daily', time: '08:00' }, prompt: 'x' },
        page
      }).ok
    ).toBe(false)
  })

  it("reads a listing's page with the same limits", () => {
    expect(parseAddonPage(undefined)).toEqual({ ok: true, page: null })
    expect(parseAddonPage(null)).toEqual({ ok: true, page: null })
    expect(parseAddonPage({ category: 'sales' })).toEqual({
      ok: true,
      page: { category: 'sales', reads: [], gives: [], never: [], worksWith: [] }
    })
    expect(parseAddonPage({ reads: new Array(7).fill('x') }).ok).toBe(false)
  })

  it('names the skills an add-on comes with from its own files', () => {
    expect(
      addonSkillNames([
        'skills/monthly-close.md',
        'skills/receipt_sorting.md',
        'ro-tax-calendar.MD',
        'skills/monthly-close.md'
      ])
    ).toEqual(['Monthly close', 'Receipt sorting', 'Ro tax calendar'])
    expect(addonSkillNames([])).toEqual([])
  })
})
