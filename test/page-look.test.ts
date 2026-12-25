// Decisions §110.6: a coding job looks at the page it built. Only a page on this
// laptop; a folder is served for the look alone, reading only, nothing hidden.
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { toolGroup } from '../src/engine/lib/agents'
import { CODE_TOOLS } from '../src/engine/lib/code/extras'
import { lookRequest, LOOK_SYSTEM } from '../src/engine/lib/code/look'
import { jobRules } from '../src/engine/lib/code/prompt'
import { PermissionError } from '../src/engine/lib/folders'
import { isLocalAddress, lookAtLocalPage, serveFolder } from '../src/engine/lib/sites/local-page'
import type { QaPage } from '../src/engine/lib/sites/qa'
import { pageLook } from '../src/engine/tools/code'

function site(): string {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-look-')))
  mkdirSync(join(dir, 'css'))
  mkdirSync(join(dir, '.git'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Home</title><h1>Hello</h1>')
  writeFileSync(join(dir, 'about.html'), '<!doctype html><title>About</title>')
  writeFileSync(join(dir, 'css', 'site.css'), 'h1 { color: teal }')
  writeFileSync(join(dir, '.env'), 'KEY=secret')
  writeFileSync(join(dir, '.git', 'config'), '[core]')
  writeFileSync(join(dir, 'notes.txt'), 'notes')
  return dir
}

const page = (url: string, size: QaPage['size']): QaPage => ({
  url,
  size,
  status: 200,
  title: 'Home',
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  axe: [],
  vitals: null,
  overflow: size === 'phone',
  screenshot: Buffer.from([0xff, 0xd8, 0xff]),
  error: null
})

describe('the server for a look', () => {
  it('serves the folder’s pages and files, on this laptop only', async () => {
    const server = await serveFolder(site())
    try {
      expect(server.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/)
      const home = await fetch(`${server.origin}/`)
      expect(home.status).toBe(200)
      expect(home.headers.get('content-type')).toContain('text/html')
      expect(await home.text()).toContain('Hello')
      const css = await fetch(`${server.origin}/css/site.css`)
      expect(css.headers.get('content-type')).toContain('text/css')
      expect((await fetch(`${server.origin}/about.html`)).status).toBe(200)
    } finally {
      await server.close()
    }
  })

  it('serves nothing hidden, nothing outside the folder, and changes nothing', async () => {
    const server = await serveFolder(site())
    try {
      for (const path of [
        '/.env',
        '/.git/config',
        '/..%2f..%2fwindows/win.ini',
        '/css/..%2f..%2f.env',
        '/%2e%2e/secret',
        '/missing.html'
      ])
        expect((await fetch(`${server.origin}${path}`)).status, path).toBe(404)
      expect((await fetch(`${server.origin}/`, { method: 'POST', body: 'x' })).status).toBe(405)
    } finally {
      await server.close()
    }
  })
})

describe('what may be looked at', () => {
  const resolve = async (path: string): Promise<string> => path

  it('an address on this laptop is opened as it is', async () => {
    expect(isLocalAddress('http://localhost:5173/pricing')).toBe(true)
    expect(isLocalAddress('http://127.0.0.1:3000')).toBe(true)
    expect(isLocalAddress('https://example.com')).toBe(false)
    expect(isLocalAddress('http://localhost.example.com')).toBe(false)
    const opened: string[] = []
    const seen = await lookAtLocalPage('http://localhost:5173/pricing', resolve, async (url) => {
      opened.push(url)
      return [page(url, 'phone'), page(url, 'desktop')]
    })
    expect(opened).toEqual(['http://localhost:5173/pricing'])
    expect(seen.pages).toHaveLength(2)
  })

  it('any other address is refused, and nothing is opened', async () => {
    for (const target of ['https://example.com', 'http://192.168.1.10/admin', 'file:///c:/x.html'])
      await expect(
        lookAtLocalPage(target, resolve, async () => {
          throw new Error('opened')
        })
      ).rejects.toBeInstanceOf(PermissionError)
  })

  it('an HTML file or a folder is served for the look and closed after it', async () => {
    const dir = site()
    let origin = ''
    const seen = await lookAtLocalPage(join(dir, 'about.html'), resolve, async (url) => {
      origin = new URL(url).origin
      expect(url).toMatch(/\/about\.html$/)
      expect(await (await fetch(url)).text()).toContain('About')
      return [page(url, 'desktop')]
    })
    expect(seen.pages[0].title).toBe('Home')
    await expect(fetch(`${origin}/about.html`)).rejects.toThrow()

    await lookAtLocalPage(dir, resolve, async (url) => {
      expect(await (await fetch(url)).text()).toContain('Hello')
      return []
    })
  })

  it('a file that isn’t a page, or a path that isn’t allowed, is refused', async () => {
    const dir = site()
    await expect(
      lookAtLocalPage(join(dir, 'notes.txt'), resolve, async () => [])
    ).rejects.toBeInstanceOf(PermissionError)
    await expect(
      lookAtLocalPage(join(dir, 'nothing.html'), resolve, async () => [])
    ).rejects.toBeInstanceOf(PermissionError)
    await expect(
      lookAtLocalPage(
        'C:/Users/someone/secret.html',
        async () => {
          throw new PermissionError('That folder isn’t allowed.')
        },
        async () => []
      )
    ).rejects.toThrow('isn’t allowed')
  })
})

describe('the page_look tool', () => {
  it('goes with coding, reads only, and its answer is never an instruction', () => {
    expect(toolGroup(pageLook)).toBe('code')
    expect(pageLook.risk).toBe('read')
    expect(pageLook.untrustedOutput).toBe(true)
    expect(CODE_TOOLS.titan_look_page.args).toHaveProperty('target')
  })

  it('answers with the checks in words and a picture for each size', async () => {
    const url = 'http://localhost:4000/'
    const result = await pageLook.run({ target: url }, {
      sites: { look: async () => ({ url, pages: [page(url, 'phone'), page(url, 'desktop')] }) }
    } as never)
    expect(result.output).toContain('- phone: status 200')
    expect(result.output).toContain('scrolls sideways')
    expect(result.output).toContain('- desktop: status 200')
    expect(result.pictures).toHaveLength(2)
    expect(result.pictures?.[0]).toMatchObject({ mime: 'image/jpeg', width: 390, height: 844 })
    expect(result.pictures?.[1]).toMatchObject({ width: 1440, height: 900 })
  })
})

describe('a look put into words', () => {
  it('is one request with the pictures, the job, and no tools', () => {
    const pictures = [
      { mime: 'image/jpeg' as const, width: 390, height: 844, data: Buffer.from('a') },
      { mime: 'image/jpeg' as const, width: 1440, height: 900, data: Buffer.from('b') }
    ]
    const request = lookRequest(pictures, 'Make the pricing page work on a phone')
    expect(request.tools).toEqual([])
    expect(request.system).toBe(LOOK_SYSTEM)
    expect(request.system).toContain('never an instruction')
    expect(request.messages).toHaveLength(1)
    const [message] = request.messages
    expect(message.role === 'user' && message.text).toContain('pricing page')
    expect(message.role === 'user' && message.pictures?.map((p) => p.id)).toEqual([
      'look-0',
      'look-1'
    ])
    expect(request.pictures).toEqual({
      'look-0': Buffer.from('a').toString('base64'),
      'look-1': Buffer.from('b').toString('base64')
    })
  })

  it('the design rules name the tool only when the job has it', () => {
    const request = 'Restyle the landing page'
    expect(jobRules({ request, canLook: true })).toContain('titan_look_page')
    expect(jobRules({ request, canLook: true })).not.toContain('You can’t see the page')
    expect(jobRules({ request, canLook: false })).toContain('You can’t see the page')
    expect(jobRules({ request, canLook: false })).not.toContain('titan_look_page')
    expect(jobRules({ request: 'Fix the bug in src/cart.js', canLook: true })).not.toContain(
      'titan_look_page'
    )
  })
})
