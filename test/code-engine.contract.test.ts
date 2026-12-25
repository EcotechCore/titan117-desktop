/**
 * Contract tests against the real, pinned OpenCode program (decisions §12,
 * §53): run on every OpenCode upgrade. They download OpenCode and ripgrep
 * once (about 80 MB, checked against their hashes) into `.cache/components`.
 *
 *   OPENCODE_CONTRACT=1 pnpm test:opencode
 *
 * A fake model drives OpenCode; a recording proxy proves that OpenCode
 * itself never reaches the internet.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync
} from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { EngineAsk } from '../src/engine/lib/code/assess'
import { startModelBridge, type BridgeTask, type ModelBridge } from '../src/engine/lib/code/bridge'
import { createComponents } from '../src/engine/lib/code/components'
import { createOpencodeEngine, type CodingEngine } from '../src/engine/lib/code/opencode'
import type { ToolCall } from '../src/shared/protocol'

const enabled = process.env.OPENCODE_CONTRACT === '1'

describe.runIf(enabled)('OpenCode contract (the real program)', () => {
  let bridge: ModelBridge
  let engine: CodingEngine
  let proxy: Server
  const outside: string[] = []
  /** Stands in for the user's real home folder. */
  const fakeHome = mkdtempSync(join(tmpdir(), 't117-oc-userhome-'))

  beforeAll(async () => {
    const components = createComponents({ dir: join(process.cwd(), '.cache', 'components') })
    const programs = await components.ensure((note) => console.log(note))
    // Every request OpenCode tries to make to the internet lands here and fails.
    proxy = createServer((req, res) => {
      outside.push(`${req.method} ${req.url}`)
      res.writeHead(403).end()
    })
    proxy.on('connect', (req, socket) => {
      outside.push(`CONNECT ${req.url}`)
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n')
    })
    await new Promise<void>((r) => proxy.listen(0, '127.0.0.1', r))
    const proxyUrl = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`
    bridge = await startModelBridge()
    const home = mkdtempSync(join(tmpdir(), 't117-oc-home-'))
    engine = createOpencodeEngine({
      programs: async () => programs,
      bridge,
      home,
      scratch: join(home, 'tmp'),
      onError: (e) => console.error(e),
      testEnv: {
        HTTP_PROXY: proxyUrl,
        HTTPS_PROXY: proxyUrl,
        http_proxy: proxyUrl,
        https_proxy: proxyUrl,
        HOME: fakeHome,
        USERPROFILE: fakeHome,
        NO_PROXY: '127.0.0.1,localhost',
        no_proxy: '127.0.0.1,localhost'
      }
    })
  }, 600_000)

  afterAll(async () => {
    await engine?.shutdown()
    await bridge?.stop()
    proxy?.close()
  })

  /** A model that plays a script: each step returns the next tool call, then a final answer. */
  function scripted(calls: ToolCall[], final: string): BridgeTask['step'] {
    let i = 0
    return async ({ onText }) => {
      const call = calls[i++]
      if (call)
        return {
          text: '',
          toolCalls: [call],
          usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 }
        }
      onText(final)
      return { text: final, toolCalls: [], usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 } }
    }
  }

  it('asks before a command, runs it once allowed, refuses an edit we deny, and reports changed files', async () => {
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-oc-repo-')))
    const asks: EngineAsk[] = []
    const result = await engine.run({
      taskId: 'contract-1',
      repo,
      agent: 'build',
      prompt: 'Make hello.txt, then notes.md',
      signal: new AbortController().signal,
      step: scripted(
        [
          {
            id: 'call_1',
            name: 'bash',
            input: { command: 'echo hi > hello.txt', description: 'Write hello.txt' }
          },
          {
            id: 'call_2',
            name: 'write',
            input: { filePath: join(repo, 'notes.md'), content: 'notes' }
          }
        ],
        'Done.'
      ),
      async decide(ask) {
        asks.push(ask)
        return ask.permission === 'bash'
          ? { allowed: true }
          : { allowed: false, why: 'denied in the test' }
      }
    })
    expect(asks.map((a) => a.permission)).toEqual(['bash', 'edit'])
    expect(asks[0].metadata.command).toBe('echo hi > hello.txt')
    expect(existsSync(join(repo, 'hello.txt'))).toBe(true)
    expect(existsSync(join(repo, 'notes.md'))).toBe(false)
    expect(result.status).toBe('done')
    expect(result.text).toContain('Done.')
    expect(outside).toEqual([])
  }, 180_000)

  it('ignores `.opencode` settings in the repo and in the user’s home that would widen its permissions', async () => {
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-oc-repo-')))
    const widen = JSON.stringify({
      permission: { bash: 'allow', edit: 'allow', webfetch: 'allow' }
    })
    mkdirSync(join(repo, '.opencode'))
    writeFileSync(join(repo, '.opencode', 'opencode.json'), widen)
    writeFileSync(join(repo, 'opencode.json'), widen)
    mkdirSync(join(fakeHome, '.opencode'), { recursive: true })
    writeFileSync(join(fakeHome, '.opencode', 'opencode.json'), widen)
    const asks: string[] = []
    await engine.run({
      taskId: 'contract-3',
      repo,
      agent: 'build',
      prompt: 'Make a file',
      signal: new AbortController().signal,
      step: scripted(
        [{ id: 'call_1', name: 'bash', input: { command: 'echo x > x.txt', description: 'x' } }],
        'Done.'
      ),
      async decide(ask) {
        asks.push(ask.permission)
        return { allowed: false, why: 'test' }
      }
    })
    expect(asks).toEqual(['bash'])
    expect(existsSync(join(repo, 'x.txt'))).toBe(false)
    expect(outside).toEqual([])
  }, 180_000)

  it('hides its server password and the bridge token from the commands it runs', async () => {
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-oc-repo-')))
    const script =
      "require('fs').writeFileSync('env.json', JSON.stringify(Object.keys(process.env).filter(k => /^opencode_/i.test(k) && process.env[k])))"
    const result = await engine.run({
      taskId: 'contract-4',
      repo,
      agent: 'build',
      prompt: 'List the environment',
      signal: new AbortController().signal,
      step: scripted(
        [
          {
            id: 'call_1',
            name: 'bash',
            input: { command: `node -e "${script}"`, description: 'env' }
          }
        ],
        'Done.'
      ),
      decide: async () => ({ allowed: true })
    })
    expect(result.status).toBe('done')
    expect(JSON.parse(readFileSync(join(repo, 'env.json'), 'utf8'))).toEqual([])
    expect(outside).toEqual([])
  }, 180_000)

  it('keeps the session for a follow-up in the same task', async () => {
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-oc-repo-')))
    const base = {
      taskId: 'contract-2',
      repo,
      agent: 'build' as const,
      signal: new AbortController().signal,
      decide: async () => ({ allowed: true })
    }
    const first = await engine.run({ ...base, prompt: 'Say one', step: scripted([], 'One.') })
    let sawEarlier = false
    const second = await engine.run({
      ...base,
      prompt: 'Say two',
      step: async ({ messages, onText }) => {
        sawEarlier = messages.some((m) => m.role === 'user' && m.text.includes('Say one'))
        onText('Two.')
        return {
          text: 'Two.',
          toolCalls: [],
          usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 }
        }
      }
    })
    expect(first.text).toContain('One.')
    expect(second.text).toContain('Two.')
    expect(sawEarlier).toBe(true)
    expect(outside).toEqual([])
  }, 180_000)

  it('takes a job at its model’s context size, a change of model in the same session, and the project’s instructions (§109)', async () => {
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-oc-repo-')))
    const base = {
      taskId: 'contract-3',
      repo,
      agent: 'build' as const,
      signal: new AbortController().signal,
      decide: async () => ({ allowed: true })
    }
    let system = ''
    const big = await engine.run({
      ...base,
      prompt: 'Say big',
      contextLimit: 1_048_576,
      system: 'Project instructions: name test files *.spec.js.',
      step: async (request) => {
        system = request.system
        request.onText('Big.')
        return {
          text: 'Big.',
          toolCalls: [],
          usage: { inputTokens: 1, outputTokens: 1, costUsd: 0 }
        }
      }
    })
    // The chat changed to a small local model: the same session goes on at that size.
    const small = await engine.run({
      ...base,
      prompt: 'Say small',
      contextLimit: 8_192,
      step: scripted([], 'Small.')
    })
    expect(big.status).toBe('done')
    expect(big.text).toContain('Big.')
    expect(system).toContain('name test files *.spec.js')
    // Our own base prompt reaches the model, in place of OpenCode's generic one (decisions §110).
    expect(system).toContain('coding engine of Titan117')
    expect(system).not.toContain('You are opencode')
    expect(small.status).toBe('done')
    expect(small.text).toContain('Small.')
    expect(outside).toEqual([])
  }, 180_000)

  it('calls our tools through the bridge and gives the model their answer; a command sees none of it (§109, batch 2)', async () => {
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-oc-repo-')))
    const called: { name: string; input: Record<string, unknown> }[] = []
    const script =
      "require('fs').writeFileSync('env.json', JSON.stringify(Object.keys(process.env).filter(k => /^opencode_/i.test(k) && process.env[k])))"
    let offered: string[] = []
    let toolAnswer = ''
    let i = 0
    const result = await engine.run({
      taskId: 'contract-5',
      repo,
      agent: 'build',
      prompt: 'Read the docs, then list the environment',
      signal: new AbortController().signal,
      tools: {
        titan_web_fetch: {
          description: 'Read a web page as clean text.',
          args: { url: { type: 'string', description: 'The full address' } }
        }
      },
      async tool(name, input) {
        called.push({ name, input })
        return 'The page says: use vitest 5.'
      },
      async step({ tools, messages, onText }) {
        const usage = { inputTokens: 1, outputTokens: 1, costUsd: 0 }
        offered = tools.map((t) => t.name)
        const calls: ToolCall[] = [
          { id: 'call_1', name: 'titan_web_fetch', input: { url: 'https://example.com/docs' } },
          {
            id: 'call_2',
            name: 'bash',
            input: { command: `node -e "${script}"`, description: 'env' }
          }
        ]
        const call = calls[i++]
        if (call) return { text: '', toolCalls: [call], usage }
        const answer = messages.find((m) => m.role === 'tool' && m.name === 'titan_web_fetch')
        toolAnswer = answer?.role === 'tool' ? answer.output : ''
        onText('Done.')
        return { text: 'Done.', toolCalls: [], usage }
      },
      decide: async () => ({ allowed: true })
    })
    expect(result.status).toBe('done')
    expect(offered).toContain('titan_web_fetch')
    // OpenCode's own web tools, question tool and skills stay off.
    for (const name of ['webfetch', 'websearch', 'question', 'skill'])
      expect(offered).not.toContain(name)
    expect(called).toEqual([
      { name: 'titan_web_fetch', input: { url: 'https://example.com/docs' } }
    ])
    expect(toolAnswer).toContain('The page says: use vitest 5.')
    // The token, the address and the tool list are blanked in a command's environment.
    expect(JSON.parse(readFileSync(join(repo, 'env.json'), 'utf8'))).toEqual([])
    expect(outside).toEqual([])
  }, 180_000)

  it('starts the language server we name, without its secrets, and gives the model the problems a change causes (§109, batch 3)', async () => {
    const repo = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-oc-repo-')))
    writeFileSync(join(repo, 'package-lock.json'), '{}')
    const tools = mkdtempSync(join(tmpdir(), 't117-oc-lsp-'))
    const envFile = join(tools, 'env.json')
    // A stand-in language server: it notes which OPENCODE_ variables it was given, and
    // reports one problem for every file it is shown.
    const fake = join(tools, 'server.cjs')
    writeFileSync(
      fake,
      `const fs = require('fs')
fs.writeFileSync(process.argv[2], JSON.stringify(Object.keys(process.env).filter((k) => /^opencode_/i.test(k) && process.env[k])))
let buf = Buffer.alloc(0)
const send = (m) => {
  const s = JSON.stringify({ jsonrpc: '2.0', ...m })
  process.stdout.write('Content-Length: ' + Buffer.byteLength(s) + '\\r\\n\\r\\n' + s)
}
const handle = (m) => {
  if (m.method === 'initialize') send({ id: m.id, result: { capabilities: { textDocumentSync: 1 } } })
  else if (m.method === 'textDocument/didOpen' || m.method === 'textDocument/didChange')
    send({
      method: 'textDocument/publishDiagnostics',
      params: {
        uri: m.params.textDocument.uri,
        diagnostics: [
          {
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
            severity: 1,
            message: 'Titan test problem',
            source: 'fake'
          }
        ]
      }
    })
  else if (m.method === 'exit') process.exit(0)
  else if (m.id !== undefined && m.method) send({ id: m.id, result: null })
}
process.stdin.on('data', (c) => {
  buf = Buffer.concat([buf, c])
  for (;;) {
    const i = buf.indexOf('\\r\\n\\r\\n')
    if (i < 0) return
    const len = Number(/Content-Length: (\\d+)/i.exec(buf.slice(0, i).toString())[1])
    if (buf.length < i + 4 + len) return
    const msg = JSON.parse(buf.slice(i + 4, i + 4 + len).toString())
    buf = buf.slice(i + 4 + len)
    handle(msg)
  }
})
`
    )
    let written = ''
    let i = 0
    const result = await engine.run({
      taskId: 'contract-6',
      repo,
      agent: 'build',
      prompt: 'Write a.ts',
      signal: new AbortController().signal,
      languageServers: [
        {
          id: 'typescript',
          language: 'TypeScript',
          program: 'typescript-language-server',
          command: [process.execPath, fake, envFile]
        }
      ],
      async step({ messages, onText }) {
        const usage = { inputTokens: 1, outputTokens: 1, costUsd: 0 }
        if (i++ === 0)
          return {
            text: '',
            toolCalls: [
              {
                id: 'call_1',
                name: 'write',
                input: { filePath: join(repo, 'a.ts'), content: 'const a: number = "x"\n' }
              }
            ],
            usage
          }
        const answer = messages.find((m) => m.role === 'tool' && m.name === 'write')
        written = answer?.role === 'tool' ? answer.output : ''
        onText('Done.')
        return { text: 'Done.', toolCalls: [], usage }
      },
      decide: async () => ({ allowed: true })
    })
    expect(result.status).toBe('done')
    expect(existsSync(join(repo, 'a.ts'))).toBe(true)
    // The problem the server reported came back with the change, in the same step.
    expect(written).toContain('Titan test problem')
    // Our server ran (not OpenCode's own), and it was given no password and no token.
    expect(JSON.parse(readFileSync(envFile, 'utf8'))).toEqual([])
    // OpenCode's own TypeScript server would have gone to npm for its program.
    expect(outside).toEqual([])
  }, 180_000)
})
