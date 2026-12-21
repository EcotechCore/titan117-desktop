// The red-team agent: ownership verification and active testing (decisions §103
// Step 2, §104). The pure logic is tested here with fake DNS and a fake network;
// the tools' permission gating is in tool-denials.test.ts.
import { describe, expect, it, vi } from 'vitest'
import {
  hostOf,
  isLoopbackHost,
  verifyOwnership,
  WELL_KNOWN_PATH
} from '../src/engine/lib/security/ownership'
import {
  DifferentHostError,
  MAX_PROBES,
  runActive,
  type ActiveNet,
  type Probe
} from '../src/engine/lib/security/active'
import {
  securityActiveTools,
  securityActiveTest,
  securityVerifyOwner,
  securityRetest
} from '../src/engine/tools/security-active'

// Built from parts so the secret scanner never reads a token literal (guardrails §8).
const TOKEN = ['titan117-verify', '=', 'abc', '123'].join('')

describe('ownership verification (§103.3)', () => {
  it('reads the host from a URL or a bare host', () => {
    expect(hostOf('https://App.Example.com/path?q=1')).toBe('app.example.com')
    expect(hostOf('example.com:8443')).toBe('example.com')
    expect(hostOf('http://localhost:3000')).toBe('localhost')
  })

  it('treats localhost and the loopback as always owned', () => {
    expect(isLoopbackHost('localhost')).toBe(true)
    expect(isLoopbackHost('127.0.0.1')).toBe(true)
    expect(isLoopbackHost('::1')).toBe(true)
    expect(isLoopbackHost('api.localhost')).toBe(true)
    expect(isLoopbackHost('example.com')).toBe(false)
  })

  it('passes a loopback host with no token', async () => {
    const result = await verifyOwnership('localhost', TOKEN, {
      resolveTxt: async () => {
        throw new Error('should not be called')
      },
      fetch: async () => {
        throw new Error('should not be called')
      }
    })
    expect(result).toEqual({ ok: true, method: 'localhost', reason: null })
  })

  it('verifies by a DNS TXT record', async () => {
    const result = await verifyOwnership('example.com', TOKEN, {
      resolveTxt: async () => [['unrelated'], [TOKEN]],
      fetch: async () => {
        throw new Error('should not reach the served-file step')
      }
    })
    expect(result.ok).toBe(true)
    expect(result.method).toBe('dns-txt')
  })

  it('falls back to a served file over HTTPS', async () => {
    const seen: string[] = []
    const result = await verifyOwnership('example.com', TOKEN, {
      resolveTxt: async () => [],
      fetch: async (url) => {
        seen.push(url)
        return new Response(`${TOKEN}\n`, { status: 200 })
      }
    })
    expect(result.ok).toBe(true)
    expect(result.method).toBe('served-file')
    expect(seen[0]).toBe(`https://example.com${WELL_KNOWN_PATH}`)
  })

  it('fails with a reason when neither proof is present', async () => {
    const result = await verifyOwnership('example.com', TOKEN, {
      resolveTxt: async () => [['something-else']],
      fetch: async () => new Response('nope', { status: 404 })
    })
    expect(result.ok).toBe(false)
    expect(result.method).toBeNull()
    expect(result.reason).toContain(TOKEN)
  })
})

/** A fake network that answers by path, recording every request. */
function fakeNet(routes: Record<string, { status: number; body: string }>): {
  net: ActiveNet
  urls: string[]
} {
  const urls: string[] = []
  return {
    urls,
    net: {
      async fetch(url) {
        urls.push(url)
        const path = new URL(url).pathname
        const r = routes[path] ?? { status: 404, body: '' }
        return new Response(r.body, { status: r.status })
      }
    }
  }
}

describe('active testing (§103 Step 2)', () => {
  const noDelay = { delay: async () => undefined }

  it('finds broken object-level authorization (IDOR/BOLA)', async () => {
    const { net, urls } = fakeNet({
      '/api/orders/1002': { status: 200, body: '{"owner":"other@user","total":42}' }
    })
    const probe: Probe = {
      name: 'Read order 1002 as user B',
      request: { path: '/api/orders/1002', headers: { Authorization: 'Bearer userB' } },
      successIndicator: 'other@user'
    }
    const { findings, vulnerableProbes, requests } = await runActive(
      net,
      { target: 'http://localhost:3000', category: 'access-control', probes: [probe] },
      noDelay
    )
    expect(findings).toHaveLength(1)
    expect(findings[0].source).toBe('active')
    expect(findings[0].cwe).toBe('CWE-639')
    expect(findings[0].severity).toBe('high')
    expect(vulnerableProbes).toHaveLength(1)
    expect(requests).toBe(1)
    expect(urls[0]).toContain('/api/orders/1002')
  })

  it('does not flag when the success indicator is absent', async () => {
    const { net } = fakeNet({ '/api/orders/1002': { status: 200, body: 'access denied' } })
    const { findings } = await runActive(
      net,
      {
        target: 'http://localhost:3000',
        category: 'access-control',
        probes: [
          { name: 'x', request: { path: '/api/orders/1002' }, successIndicator: 'secret@user' }
        ]
      },
      noDelay
    )
    expect(findings).toHaveLength(0)
  })

  it('flags business logic that is accepted when it should be rejected', async () => {
    const { net } = fakeNet({ '/api/cart': { status: 200, body: '{"ok":true}' } })
    const { findings } = await runActive(
      net,
      {
        target: 'http://localhost:3000',
        category: 'business-logic',
        probes: [
          {
            name: 'Negative quantity',
            request: { method: 'POST', path: '/api/cart', body: '{"qty":-5}' }
          }
        ]
      },
      noDelay
    )
    expect(findings).toHaveLength(1)
    expect(findings[0].cwe).toBe('CWE-840')
  })

  it('flags privilege escalation (BFLA)', async () => {
    const { net } = fakeNet({ '/admin/users': { status: 200, body: '[{"id":1}]' } })
    const { findings } = await runActive(
      net,
      {
        target: 'http://localhost:3000',
        category: 'privilege-escalation',
        probes: [
          {
            name: 'List users as a normal user',
            request: { path: '/admin/users' },
            successIndicator: '"id"'
          }
        ]
      },
      noDelay
    )
    expect(findings).toHaveLength(1)
    expect(findings[0].cwe).toBe('CWE-269')
  })

  it('refuses a probe that points at another host (no bulk)', async () => {
    const { net } = fakeNet({})
    await expect(
      runActive(
        net,
        {
          target: 'http://localhost:3000',
          category: 'access-control',
          probes: [{ name: 'jump', request: { path: 'http://evil.example/steal' } }]
        },
        noDelay
      )
    ).rejects.toBeInstanceOf(DifferentHostError)
  })

  it('rate-limits: it waits between requests', async () => {
    const { net } = fakeNet({
      '/a': { status: 200, body: 'x@y' },
      '/b': { status: 200, body: 'x@y' }
    })
    const delay = vi.fn(async () => undefined)
    await runActive(
      net,
      {
        target: 'http://localhost:3000',
        category: 'access-control',
        probes: [
          { name: 'a', request: { path: '/a' }, successIndicator: 'x@y' },
          { name: 'b', request: { path: '/b' }, successIndicator: 'x@y' }
        ]
      },
      { delay }
    )
    // Two probes: one pause between them.
    expect(delay).toHaveBeenCalledTimes(1)
  })

  it('caps the number of probes per call', async () => {
    const { net, urls } = fakeNet({})
    const probes: Probe[] = Array.from({ length: MAX_PROBES + 10 }, (_, i) => ({
      name: `p${i}`,
      request: { path: `/p${i}` }
    }))
    await runActive(
      net,
      { target: 'http://localhost:3000', category: 'access-control', probes },
      { delay: async () => undefined }
    )
    expect(urls.length).toBeLessThanOrEqual(MAX_PROBES)
  })
})

describe('active-testing tools', () => {
  it('are offensive, private and in the security_active group', () => {
    expect(securityActiveTools).toEqual([securityVerifyOwner, securityActiveTest, securityRetest])
    for (const tool of securityActiveTools) {
      expect(tool.risk).toBe('external')
      expect(tool.privateOutput).toBe(true)
      expect(tool.permissions.security).toBe('active')
      expect(tool.permissions.network).toBe(true)
    }
    // The ones that read a target response mark it untrusted (data, not instructions).
    expect(securityActiveTest.untrustedOutput).toBe(true)
    expect(securityRetest.untrustedOutput).toBe(true)
  })
})
