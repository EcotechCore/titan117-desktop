/**
 * The security-testing agent, Step 1 (decisions §103): the scanners find a
 * known-vulnerable fixture, a planted secret and a static sink; recon runs only
 * through a provided network client and reports a local server's findings; the
 * report carries no external firm, person or customer name (§103.6, §103.10);
 * and the CVSS scoring matches the v3.1 specification.
 */
import { describe, expect, it } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFileAccess } from '../src/engine/lib/folders'
import { collectRepo, scanCode, scanStatic } from '../src/engine/lib/security/code-scan'
import { reconTarget, isLocalTarget } from '../src/engine/lib/security/recon'
import { buildReports } from '../src/engine/lib/security/report'
import { cvssScore, finding, orderAndNumber, severityOf } from '../src/engine/lib/security/findings'
import { highEntropyToken, shannonEntropy } from '../src/engine/lib/security/entropy'
import { tempFolder } from './helpers'

function sampleRepo(): string {
  const dir = tempFolder('titan117-secscan-')
  // A pinned, known-vulnerable dependency (OSV is faked below).
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name: 'sample', dependencies: { lodash: '4.17.11' } }, null, 2)
  )
  // A planted secret (an AWS access key id shape; value is fake).
  writeFileSync(
    join(dir, 'config.js'),
    'const key = "AKIAIOSFODNN7EXAMPLE"\nmodule.exports = { key }\n'
  )
  // A static sink: eval on a dynamic value.
  mkdirSync(join(dir, 'src'))
  writeFileSync(join(dir, 'src', 'run.js'), 'function go(x){ return eval(x) }\nexport { go }\n')
  // A dependency folder that must be skipped.
  mkdirSync(join(dir, 'node_modules'))
  writeFileSync(join(dir, 'node_modules', 'ignore.js'), 'eval("should not be scanned")\n')
  return dir
}

/** A fake OSV that marks every queried package vulnerable. */
const fakeOsv = async (url: string, init?: RequestInit): Promise<Response> => {
  if (String(url).includes('api.osv.dev')) {
    const body = JSON.parse(String(init?.body)) as { queries: unknown[] }
    return Response.json({
      results: body.queries.map(() => ({ vulns: [{ id: 'GHSA-test-0001' }] }))
    })
  }
  return new Response('not found', { status: 404 })
}

describe('Step 1 code scan (§103.1)', () => {
  it('finds a vulnerable dependency, a planted secret and a static sink; skips node_modules', async () => {
    const dir = sampleRepo()
    const files = createFileAccess({ allowed: [dir], core: [] }, 'read')
    const collected = await collectRepo(files, dir)
    // node_modules is skipped.
    expect([...collected.keys()].some((p) => p.includes('node_modules'))).toBe(false)

    const { findings } = await scanCode(collected, fakeOsv)
    const sources = findings.map((f) => f.source)
    expect(sources).toContain('dependencies')
    expect(sources).toContain('secrets')
    expect(sources).toContain('static')

    const dep = findings.find((f) => f.source === 'dependencies')!
    expect(dep.asset).toBe('lodash@4.17.11')
    expect(dep.description).toContain('GHSA-test-0001')

    const secret = findings.find((f) => f.source === 'secrets')!
    expect(secret.asset).toContain('config.js')
    // The secret value is never in the finding (guardrails §8).
    expect(JSON.stringify(findings)).not.toContain('AKIAIOSFODNN7EXAMPLE')

    const stat = findings.find((f) => f.rule === 'JS-EVAL')!
    expect(stat.asset).toBe('src/run.js:1')
    expect(stat.cwe).toBe('CWE-95')
  })

  it('static rules fire on the right languages only', () => {
    const files = new Map<string, Uint8Array>([
      ['a.py', new TextEncoder().encode('import subprocess\nsubprocess.run(cmd, shell=True)\n')],
      ['b.go', new TextEncoder().encode('db.Query(fmt.Sprintf("select %s", x))\n')],
      ['c.txt', new TextEncoder().encode('eval(this is just prose)\n')]
    ])
    const rules = scanStatic(files).map((f) => f.rule)
    expect(rules).toContain('PY-SUBPROCESS-SHELL')
    expect(rules).toContain('GO-SQL-SPRINTF')
    // A .txt file has no language, so no rule fires on it.
    expect(rules).not.toContain('JS-EVAL')
  })
})

describe('entropy secret rule (§103.4)', () => {
  it('flags a high-entropy token and ignores ordinary words', () => {
    // Built from parts so no high-entropy literal sits in the source (the
    // repository's own secret scan, §35, would otherwise flag the fixture).
    const token = ['Zx9Kq2mWv', '7Lp3Rt8Yb', '6Nc4Df1Gh', '5Jk0Qw2Ez'].join('')
    expect(shannonEntropy('aaaaaaaa')).toBeLessThan(1)
    expect(shannonEntropy(token)).toBeGreaterThanOrEqual(4)
    expect(highEntropyToken('const t = " this is a normal sentence of words "')).toBeNull()
    expect(highEntropyToken(`token = "${token}"`)).not.toBeNull()
  })
})

/** A fake network that answers like a misconfigured local server. */
function reconNet(): {
  fetch: (url: string, init?: RequestInit) => Promise<Response>
  requests: string[]
} {
  const requests: string[] = []
  const probeOrigin = 'https://titan117-recon.example'
  return {
    requests,
    async fetch(url, init) {
      requests.push(String(url))
      const u = String(url)
      const origin = (init?.headers as Record<string, string> | undefined)?.Origin
      if (u.endsWith('/openapi.json'))
        return new Response('{"openapi":"3.0.0","paths":{}}', {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      if (u.includes('/titan117-nonexistent'))
        return new Response('Traceback (most recent call last):\n  File "app.py"', { status: 500 })
      if (u.includes('/.well-known/openid-configuration')) return new Response('', { status: 404 })
      if (u.includes('/swagger') || u.includes('/api-docs') || u.includes('/redoc'))
        return new Response('', { status: 404 })
      // The base URL: no security headers, and CORS reflects any origin with credentials.
      const headers: Record<string, string> = { 'content-type': 'text/html' }
      if (origin === probeOrigin) {
        headers['access-control-allow-origin'] = probeOrigin
        headers['access-control-allow-credentials'] = 'true'
      }
      return new Response('<html></html>', { status: 200, headers })
    }
  }
}

describe('Step 1 recon (§103.1)', () => {
  it('reports a local server\u2019s findings, only through the provided network', async () => {
    const net = reconNet()
    const { findings, inventory } = await reconTarget(net, 'http://localhost:9999')
    expect(inventory.reachable).toBe(true)
    // Every request went through the provided client (the task network policy).
    expect(net.requests.length).toBeGreaterThan(0)
    expect(net.requests.every((u) => u.startsWith('http://localhost:9999'))).toBe(true)

    const rules = findings.map((f) => f.rule)
    expect(rules).toContain('TTN-REC-HTTP') // cleartext
    expect(rules).toContain('TTN-REC-CSP') // missing CSP
    expect(rules).toContain('TTN-REC-CORS') // CORS reflects with credentials
    expect(rules).toContain('TTN-REC-DOCS') // exposed openapi.json
    expect(rules).toContain('TTN-REC-ERR') // verbose error
    expect(rules).toContain('TTN-REC-RATE') // no rate limiting
  })

  it('knows a local target from a remote one', () => {
    expect(isLocalTarget('http://localhost:3000')).toBe(true)
    expect(isLocalTarget('http://127.0.0.1')).toBe(true)
    expect(isLocalTarget('https://app.localhost')).toBe(true)
    expect(isLocalTarget('https://example.com')).toBe(false)
  })
})

describe('the report (§103.6, §103.10)', () => {
  const findings = orderAndNumber([
    finding({
      source: 'static',
      rule: 'JS-EVAL',
      title: 'Use of eval()',
      vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
      cwe: 'CWE-95',
      owasp: 'A03:2021 Injection',
      asset: 'src/run.js:1',
      description: 'eval on input.',
      poc: 'open src/run.js:1',
      impact: 'RCE.',
      remediation: 'Remove eval.'
    })
  ])

  it('makes both outputs with the full structure', () => {
    const { internal, external } = buildReports({
      target: 'my-app and http://localhost:3000',
      date: '2026-12-21',
      findings,
      scope: { inScope: ['my-app repository'], outOfScope: ['Active testing (Step 2)'] },
      inventory: ['http://localhost:3000 — HTTP 200, server nginx'],
      tools: ['OSV', 'Titan117 rules']
    })
    for (const section of [
      'Report Information',
      'Executive Summary',
      'Findings Summary',
      'Key Findings Overview',
      'Scope',
      'Infrastructure Inventory',
      'Detailed Findings',
      'Remediation / Retest Summary'
    ])
      expect(internal).toContain(section)
    expect(internal).toContain('Overall Risk Level')
    expect(internal).toContain('TTN-001')
    expect(internal).toContain('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')
    // The external summary omits reproduction detail.
    expect(external).not.toContain('open src/run.js:1')
    expect(external).toContain('Overall Risk Level')
  })

  it('carries no external firm, person or customer name, and states the honest limit', () => {
    const { internal, external } = buildReports({
      target: 'the system',
      date: '2026-12-21',
      findings: [],
      scope: { inScope: [], outOfScope: [] },
      inventory: [],
      tools: ['OSV']
    })
    const both = `${internal}\n${external}`
    // The self-assessment framing and the honest limit (§103.8) are present.
    expect(both).toContain('self-assessment')
    expect(both.toLowerCase()).toContain('replace a signed')
    expect(both).toContain('Titan117')
    // No pentest-firm attestation wording, no placeholder client/firm names.
    for (const name of [
      'Confidential — prepared by',
      'Prepared for:',
      'Client:',
      'Pentester:',
      'Consultant:',
      'Acme',
      'Cobalt',
      'HackerOne',
      'signed by'
    ])
      expect(both).not.toContain(name)
  })
})

describe('CVSS v3.1 scoring', () => {
  it('scores known vectors', () => {
    expect(cvssScore('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')).toBe(9.8)
    expect(cvssScore('CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N')).toBeLessThan(4)
    expect(cvssScore('garbage')).toBe(0)
  })
  it('bands scores into severities', () => {
    expect(severityOf(9.8)).toBe('critical')
    expect(severityOf(7.5)).toBe('high')
    expect(severityOf(5.0)).toBe('medium')
    expect(severityOf(2.0)).toBe('low')
    expect(severityOf(0)).toBe('info')
  })
})
