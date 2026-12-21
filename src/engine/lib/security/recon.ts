/**
 * Step 1 black-box recon and config checks (decisions §103.1) on the user's own
 * target. Every request goes through the task's network policy (security.md A3,
 * §43.5): the probes here never open a raw socket and never shell out to a tool
 * that reaches the network outside the policy. localhost and the loopback are
 * always allowed; any other host is the user's own and is subject to the normal
 * per-task network gate.
 *
 * Step 2 (active credentialed testing: IDOR/BOLA/BFLA, privilege escalation,
 * business logic) and its DNS/served-file ownership verification (§103.3) are
 * NOT built here — held for the owner's OpenRouter red-teaming decision.
 * TODO(§103 Step 2): ownership verification + active checks.
 * TODO(§103.4): deep TLS version/cipher inspection (tlsx) and passive
 * subdomain enumeration (subfinder) need a policy-gated TLS/DNS probe building
 * block; Step 1 derives TLS findings from the HTTP(S) response only.
 */
import { finding, type Finding } from './findings'
import { RECON_TEMPLATES, type ReconTemplate } from './recon-templates'

/** The slice of the task network the recon needs (satisfied by TaskNet). */
export interface ReconNet {
  fetch(url: string, init?: RequestInit): Promise<Response>
}

export interface ReconResult {
  findings: Omit<Finding, 'id'>[]
  /** The recon output for the report's Infrastructure Inventory (§103.6). */
  inventory: {
    target: string
    reachable: boolean
    status: number | null
    server: string | null
    tech: string[]
    headersSeen: string[]
  }
}

export function isLocalTarget(target: string): boolean {
  try {
    const host = new URL(target).hostname.toLowerCase()
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.localhost')
    )
  } catch {
    return false
  }
}

const SECURITY_HEADERS: { name: string; template: ReconTemplate }[] = [
  { name: 'x-content-type-options', template: RECON_TEMPLATES.MISSING_HEADER },
  { name: 'x-frame-options', template: RECON_TEMPLATES.MISSING_HEADER },
  { name: 'referrer-policy', template: RECON_TEMPLATES.MISSING_HEADER },
  { name: 'permissions-policy', template: RECON_TEMPLATES.MISSING_HEADER }
]

const DOC_PATHS = [
  '/swagger-ui.html',
  '/swagger/index.html',
  '/openapi.json',
  '/api-docs',
  '/v2/api-docs',
  '/v3/api-docs',
  '/redoc'
]

const ERROR_SIGNS = [
  'Traceback (most recent call last)',
  'at Object.<anonymous>',
  'java.lang.',
  'System.NullReferenceException',
  'ORA-0',
  'SQLSTATE',
  'Warning: ',
  'Fatal error:',
  'Exception in thread'
]

function fromTemplate(
  template: ReconTemplate,
  asset: string,
  extra?: Partial<Omit<Finding, 'id'>>
): Omit<Finding, 'id'> {
  return finding({
    source: 'recon',
    rule: template.id,
    title: template.title,
    vector: template.vector,
    cwe: template.cwe,
    owasp: template.owasp,
    asset,
    description: template.description,
    poc: `curl -sSI ${asset}`,
    impact: template.description,
    remediation: template.remediation,
    ...extra
  })
}

async function safeFetch(net: ReconNet, url: string, init?: RequestInit): Promise<Response | null> {
  try {
    return await net.fetch(url, init)
  } catch {
    return null
  }
}

/** Run the Step 1 recon and config checks against one owned/local target. */
export async function reconTarget(net: ReconNet, rawTarget: string): Promise<ReconResult> {
  const target = /^https?:\/\//i.test(rawTarget) ? rawTarget : `http://${rawTarget}`
  const findings: Omit<Finding, 'id'>[] = []
  const inventory: ReconResult['inventory'] = {
    target,
    reachable: false,
    status: null,
    server: null,
    tech: [],
    headersSeen: []
  }

  const root = await safeFetch(net, target)
  if (!root) return { findings, inventory }
  inventory.reachable = true
  inventory.status = root.status
  inventory.server = root.headers.get('server')
  inventory.headersSeen = [...root.headers.keys()]
  const poweredBy = root.headers.get('x-powered-by')
  if (inventory.server) inventory.tech.push(inventory.server)
  if (poweredBy) inventory.tech.push(poweredBy)

  const isHttps = target.toLowerCase().startsWith('https://')

  // Cleartext HTTP.
  if (!isHttps) findings.push(fromTemplate(RECON_TEMPLATES.CLEARTEXT_HTTP, target))

  // Security headers.
  if (isHttps && !root.headers.has('strict-transport-security'))
    findings.push(fromTemplate(RECON_TEMPLATES.MISSING_HSTS, target))
  if (!root.headers.has('content-security-policy'))
    findings.push(fromTemplate(RECON_TEMPLATES.MISSING_CSP, target))
  for (const { name, template } of SECURITY_HEADERS)
    if (!root.headers.has(name))
      findings.push(
        fromTemplate(template, target, {
          title: `Missing security header: ${name}`,
          description: `The response has no ${name} header.`,
          remediation: `Add the ${name} response header.`
        })
      )

  // CORS: does it reflect an arbitrary origin with credentials?
  const probeOrigin = 'https://titan117-recon.example'
  const cors = await safeFetch(net, target, { headers: { Origin: probeOrigin } })
  if (cors) {
    const allowOrigin = cors.headers.get('access-control-allow-origin')
    const allowCreds = cors.headers.get('access-control-allow-credentials')
    if (
      (allowOrigin === probeOrigin || allowOrigin === '*') &&
      allowCreds?.toLowerCase() === 'true'
    )
      findings.push(
        fromTemplate(RECON_TEMPLATES.CORS_WILDCARD_CREDENTIALS, target, {
          poc: `curl -sSI -H "Origin: ${probeOrigin}" ${target}  # reflects Origin + Allow-Credentials: true`
        })
      )
  }

  // Exposed API docs / Swagger. A server that answers 200 for every path
  // (common for SPA fallbacks) must not be mistaken for docs: a path counts
  // only when the body actually looks like API docs. Stop at the first real hit.
  for (const path of DOC_PATHS) {
    const url = target.replace(/\/+$/, '') + path
    const res = await safeFetch(net, url)
    if (!res || !res.ok) continue
    const ct = res.headers.get('content-type') ?? ''
    const body = (await res.text().catch(() => '')).slice(0, 4000)
    const looksLikeDocs =
      /swagger|redoc|"openapi"\s*:|"swagger"\s*:|"paths"\s*:/i.test(body) ||
      (path.endsWith('.json') && /json/i.test(ct) && /"(paths|openapi|swagger)"/i.test(body))
    if (looksLikeDocs) {
      findings.push(fromTemplate(RECON_TEMPLATES.EXPOSED_API_DOCS, url, { poc: `curl -s ${url}` }))
      break
    }
  }

  // OIDC discovery.
  const oidcUrl = target.replace(/\/+$/, '') + '/.well-known/openid-configuration'
  const oidc = await safeFetch(net, oidcUrl)
  if (oidc && oidc.ok) {
    const body = (await oidc.text().catch(() => '')).slice(0, 8000)
    if (/issuer|authorization_endpoint/i.test(body)) {
      let scopes = ''
      try {
        const parsed = JSON.parse(body) as { scopes_supported?: string[] }
        if (Array.isArray(parsed.scopes_supported)) scopes = parsed.scopes_supported.join(', ')
      } catch {
        // Not JSON we can parse; still report the exposure.
      }
      findings.push(
        fromTemplate(RECON_TEMPLATES.OIDC_DISCOVERY, oidcUrl, {
          poc: `curl -s ${oidcUrl}`,
          description: scopes
            ? `${RECON_TEMPLATES.OIDC_DISCOVERY.description} Advertised scopes: ${scopes}.`
            : RECON_TEMPLATES.OIDC_DISCOVERY.description
        })
      )
    }
  }

  // Verbose error disclosure.
  const errUrl = target.replace(/\/+$/, '') + '/titan117-nonexistent-%27%22%3C'
  const err = await safeFetch(net, errUrl)
  if (err) {
    const body = (await err.text().catch(() => '')).slice(0, 8000)
    const sign = ERROR_SIGNS.find((s) => body.includes(s))
    if (sign)
      findings.push(
        fromTemplate(RECON_TEMPLATES.VERBOSE_ERROR, errUrl, {
          poc: `curl -s "${errUrl}"  # response contains "${sign}"`
        })
      )
  }

  // Rate limiting (small burst; the network policy still gates each request).
  const burst = 8
  let any429 = false
  for (let i = 0; i < burst; i++) {
    const res = await safeFetch(net, target)
    if (res && (res.status === 429 || res.headers.has('retry-after'))) {
      any429 = true
      break
    }
  }
  if (!any429) findings.push(fromTemplate(RECON_TEMPLATES.NO_RATE_LIMIT, target))

  return { findings, inventory }
}
