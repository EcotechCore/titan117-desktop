/** A small MCP server over HTTP with its own sign-in (OAuth, PKCE, registration), for tests. */
import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

export interface FakeService {
  url: string
  /** What its reading tool lists. */
  rows: { id: string; title: string; from?: string; note?: string }[]
  registered: Record<string, unknown>[]
  /** Forget every access token, as when they expire. */
  expire(): void
  /** Refuse renewing too, as when the user revokes the app. */
  revoke(): void
  close(): Promise<void>
}

export async function fakeService(): Promise<FakeService> {
  const tokens = new Set<string>()
  const refresh = new Set<string>()
  const codes = new Map<string, { challenge: string; redirect: string }>()
  const registered: Record<string, unknown>[] = []
  const state: Pick<FakeService, 'rows'> = { rows: [] }
  let base = ''
  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString()
      const url = new URL(req.url ?? '/', base)
      const json = (status: number, value: unknown, headers: Record<string, string> = {}): void => {
        res.writeHead(status, { 'Content-Type': 'application/json', ...headers })
        res.end(value === null ? '' : JSON.stringify(value))
      }
      const grant = (): unknown => {
        const access_token = `access-${randomUUID()}`
        const refresh_token = `refresh-${randomUUID()}`
        tokens.add(access_token)
        refresh.add(refresh_token)
        return { access_token, refresh_token, token_type: 'Bearer', expires_in: 3600 }
      }
      if (url.pathname.startsWith('/.well-known/oauth-protected-resource'))
        return json(200, { resource: `${base}/mcp`, authorization_servers: [base] })
      if (url.pathname.startsWith('/.well-known/oauth-authorization-server'))
        return json(200, {
          issuer: base,
          authorization_endpoint: `${base}/authorize`,
          token_endpoint: `${base}/token`,
          registration_endpoint: `${base}/register`,
          response_types_supported: ['code'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['none']
        })
      if (url.pathname === '/register') {
        const given = JSON.parse(body) as Record<string, unknown>
        registered.push(given)
        return json(201, { ...given, client_id: `client-${registered.length}` })
      }
      if (url.pathname === '/authorize') {
        const code = randomUUID()
        const redirect = url.searchParams.get('redirect_uri')!
        codes.set(code, { challenge: url.searchParams.get('code_challenge')!, redirect })
        const back = new URL(redirect)
        back.searchParams.set('code', code)
        back.searchParams.set('state', url.searchParams.get('state')!)
        res.writeHead(302, { Location: back.toString() })
        return res.end()
      }
      if (url.pathname === '/token') {
        const form = new URLSearchParams(body)
        if (form.get('grant_type') === 'refresh_token')
          return refresh.delete(form.get('refresh_token') ?? '')
            ? json(200, grant())
            : json(400, { error: 'invalid_grant' })
        const code = codes.get(form.get('code') ?? '')
        const challenge = createHash('sha256')
          .update(form.get('code_verifier') ?? '')
          .digest('base64url')
        codes.delete(form.get('code') ?? '')
        return code && code.challenge === challenge && code.redirect === form.get('redirect_uri')
          ? json(200, grant())
          : json(400, { error: 'invalid_grant' })
      }
      if (url.pathname !== '/mcp') return json(404, { error: 'not found' })
      if (!tokens.has((req.headers.authorization ?? '').replace('Bearer ', '')))
        return json(
          401,
          { error: 'invalid_token' },
          {
            'WWW-Authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`
          }
        )
      if (req.method !== 'POST') return json(405, { error: 'no' })
      const message = JSON.parse(body) as {
        id?: number
        method: string
        params?: { protocolVersion?: string }
      }
      if (message.id === undefined) return json(202, null)
      const result =
        message.method === 'initialize'
          ? {
              protocolVersion: message.params?.protocolVersion,
              capabilities: { tools: {} },
              serverInfo: { name: 'fake', version: '1' }
            }
          : message.method === 'tools/list'
            ? {
                tools: [
                  {
                    name: 'list_rows',
                    inputSchema: { type: 'object', properties: {} },
                    annotations: { readOnlyHint: true }
                  },
                  { name: 'delete_row', inputSchema: { type: 'object', properties: {} } }
                ]
              }
            : { content: [{ type: 'text', text: JSON.stringify({ rows: state.rows }) }] }
      json(200, { jsonrpc: '2.0', id: message.id, result })
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    url: `${base}/mcp`,
    registered,
    get rows() {
      return state.rows
    },
    set rows(next) {
      state.rows = next
    },
    expire: () => tokens.clear(),
    revoke() {
      tokens.clear()
      refresh.clear()
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      })
  }
}
