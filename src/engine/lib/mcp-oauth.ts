/**
 * Signing in to a connector (decisions §76): the service's own sign-in page in
 * the user's own browser, then back to a short-lived address on this laptop.
 * OAuth with PKCE, through the MCP SDK. Tokens go to the keychain through the
 * shell; they never reach the page, a model or our servers.
 */
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

import type {
  OAuthClientProvider,
  OAuthDiscoveryState
} from '@modelcontextprotocol/sdk/client/auth.js'
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens
} from '@modelcontextprotocol/sdk/shared/auth.js'

export interface SavedSignIn {
  client?: OAuthClientInformationMixed
  tokens?: OAuthTokens
  discovery?: OAuthDiscoveryState
  redirect?: string
}

export const SIGN_IN_MS = 5 * 60_000

export class SignInNeeded extends Error {
  constructor() {
    super('Sign in to use this connector.')
    this.name = 'SignInNeededError'
  }
}

export function readSaved(json: string | undefined): SavedSignIn {
  try {
    const value = json ? (JSON.parse(json) as SavedSignIn) : {}
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

/** Every secret inside, so the log's redaction knows them. */
export function secretsIn(json: string | undefined): string[] {
  const saved = readSaved(json)
  return [
    saved.tokens?.access_token,
    saved.tokens?.refresh_token,
    (saved.client as { client_secret?: string } | undefined)?.client_secret
  ].filter((s): s is string => !!s)
}

function isLocal(url: URL): boolean {
  return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
}

/** Only tokens the SDK keeps fresh; `interactive` is absent when nobody is there to sign in. */
export function signInProvider(
  saved: SavedSignIn,
  save: (next: SavedSignIn) => void,
  interactive?: { redirect: string; state: string; open: (url: string) => void }
): OAuthClientProvider {
  let current = { ...saved }
  let verifier = ''
  const redirect = interactive?.redirect ?? saved.redirect ?? 'http://127.0.0.1/callback'
  const metadata: OAuthClientMetadata = {
    client_name: 'Titan117',
    redirect_uris: [redirect],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none'
  }
  const keep = (patch: Partial<SavedSignIn>): void => {
    current = { ...current, ...patch }
    save(current)
  }
  return {
    redirectUrl: redirect,
    clientMetadata: metadata,
    ...(interactive ? { state: () => interactive.state } : {}),
    clientInformation() {
      // Without the user there, nothing is registered anew.
      if (!current.client && !interactive) throw new SignInNeeded()
      return current.client
    },
    saveClientInformation(client) {
      keep({ client })
    },
    tokens: () => current.tokens,
    saveTokens(tokens) {
      keep({ tokens, redirect })
    },
    redirectToAuthorization(url) {
      if (!interactive) throw new SignInNeeded()
      if (url.protocol !== 'https:' && !isLocal(url))
        throw new Error("The service's sign-in page isn't on an encrypted address.")
      interactive.open(url.toString())
    },
    saveCodeVerifier(next) {
      verifier = next
    },
    codeVerifier: () => verifier,
    saveDiscoveryState(discovery) {
      keep({ discovery })
    },
    discoveryState: () => current.discovery,
    invalidateCredentials(scope) {
      if (scope === 'all') keep({ client: undefined, tokens: undefined, discovery: undefined })
      else if (scope === 'tokens') keep({ tokens: undefined })
      else if (scope === 'client') keep({ client: undefined })
      else if (scope === 'discovery') keep({ discovery: undefined })
    }
  }
}

const same = (a: string, b: string): boolean => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

const page = (text: string): string =>
  `<!doctype html><meta charset="utf-8"><title>Titan117</title><body style="font:16px system-ui;padding:48px"><p>${text}</p>`

export interface CodeWait {
  redirect: string
  state: string
  code: Promise<string>
  close(): void
}

/** The address on this laptop the sign-in comes back to: one path, one use, its own state. */
export async function waitForCode(signal: AbortSignal): Promise<CodeWait> {
  const state = randomBytes(24).toString('base64url')
  let done: (code: string) => void = () => undefined
  let fail: (error: Error) => void = () => undefined
  const code = new Promise<string>((resolve, reject) => {
    done = resolve
    fail = reject
  })
  code.catch(() => undefined)
  const server = createServer((req, res) => {
    const answer = (status: number, text: string): void => {
      res.writeHead(status, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        Connection: 'close'
      })
      res.end(page(text))
    }
    let url: URL
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1')
    } catch {
      return answer(404, 'Nothing here.')
    }
    // Anything without our own state is ignored, so another page can't end or fake the sign-in.
    if (
      req.method !== 'GET' ||
      url.pathname !== '/callback' ||
      !same(url.searchParams.get('state') ?? '', state)
    )
      return answer(404, 'Nothing here.')
    const given = url.searchParams.get('code')
    if (!given) {
      answer(200, 'The sign-in was cancelled. You can close this page.')
      return fail(new Error('The sign-in was cancelled.'))
    }
    answer(200, 'Signed in. You can close this page and go back to Titan117.')
    done(given)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const timer = setTimeout(() => fail(new Error('The sign-in took too long.')), SIGN_IN_MS)
  signal.addEventListener('abort', () => fail(new Error('The sign-in was stopped.')), {
    once: true
  })
  return {
    redirect: `http://127.0.0.1:${(server.address() as AddressInfo).port}/callback`,
    state,
    code,
    close() {
      clearTimeout(timer)
      // A moment later, so the last answer reaches the browser.
      setTimeout(() => {
        server.close()
        server.closeAllConnections()
      }, 200)
    }
  }
}
