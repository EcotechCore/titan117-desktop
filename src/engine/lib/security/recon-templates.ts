/**
 * Our own recon and config templates (decisions §103.4), the nuclei-style
 * owned asset that grows with every finding — not the community template set,
 * so no licence is inherited. Each template is metadata (id, CWE, OWASP,
 * severity, CVSS vector); `recon.ts` runs the probe and raises a finding from
 * the template. nuclei/httpx/tlsx (MIT) are the model; the probes themselves go
 * through the task's network policy (security.md A3), never a shelled-out tool
 * reaching the network outside it.
 */
import type { Severity } from './findings'

export interface ReconTemplate {
  id: string
  title: string
  severity: Severity
  cwe: string
  owasp: string
  vector: string
  description: string
  remediation: string
}

export const RECON_TEMPLATES = {
  CLEARTEXT_HTTP: {
    id: 'TTN-REC-HTTP',
    title: 'Service served over plain HTTP',
    severity: 'medium',
    cwe: 'CWE-319',
    owasp: 'A02:2021 Cryptographic Failures',
    vector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N',
    description:
      'The target answers over HTTP, so traffic (including credentials and tokens) can be read or altered in transit.',
    remediation: 'Serve over HTTPS only and redirect HTTP to HTTPS.'
  },
  MISSING_HSTS: {
    id: 'TTN-REC-HSTS',
    title: 'Missing Strict-Transport-Security header',
    severity: 'low',
    cwe: 'CWE-319',
    owasp: 'WSTG-CONF-07',
    vector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:L/A:N',
    description: 'Without HSTS a browser can be downgraded to HTTP on the first or a later visit.',
    remediation: 'Add Strict-Transport-Security with a long max-age (and preload when ready).'
  },
  MISSING_CSP: {
    id: 'TTN-REC-CSP',
    title: 'Missing Content-Security-Policy header',
    severity: 'low',
    cwe: 'CWE-693',
    owasp: 'WSTG-CONF-12',
    vector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:L/A:N',
    description:
      'No Content-Security-Policy, so the browser applies no restriction on where scripts and other resources may load from — the main defence-in-depth against XSS is absent.',
    remediation:
      'Add a Content-Security-Policy that whitelists trusted sources and forbids inline script where possible.'
  },
  MISSING_HEADER: {
    id: 'TTN-REC-HDR',
    title: 'Missing security response header',
    severity: 'info',
    cwe: 'CWE-693',
    owasp: 'WSTG-CONF-12',
    vector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:L/A:N',
    description: 'A recommended security header is absent.',
    remediation: 'Add the header with a safe value.'
  },
  CORS_WILDCARD_CREDENTIALS: {
    id: 'TTN-REC-CORS',
    title: 'CORS reflects any origin with credentials',
    severity: 'high',
    cwe: 'CWE-942',
    owasp: 'A05:2021 Security Misconfiguration',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:H/I:L/A:N',
    description:
      'The service reflects the request Origin (or uses *) together with Access-Control-Allow-Credentials: true, so any site can read authenticated responses on the user\u2019s behalf.',
    remediation:
      'Reflect only an allow-list of trusted origins, and never combine a wildcard origin with credentials.'
  },
  EXPOSED_API_DOCS: {
    id: 'TTN-REC-DOCS',
    title: 'API documentation exposed',
    severity: 'medium',
    cwe: 'CWE-200',
    owasp: 'WSTG-CONF-05',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
    description:
      'Interactive API docs (Swagger/OpenAPI/Redoc) are reachable without authentication, mapping the whole API surface for an attacker.',
    remediation: 'Restrict docs to authenticated internal users, or remove them from production.'
  },
  OIDC_DISCOVERY: {
    id: 'TTN-REC-OIDC',
    title: 'OpenID Connect configuration exposed',
    severity: 'info',
    cwe: 'CWE-200',
    owasp: 'WSTG-CONF-05',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
    description:
      'The OIDC discovery document is public (normal for an IdP). Review the advertised scopes and endpoints for anything broader than intended.',
    remediation: 'Confirm the advertised scopes, grant types and endpoints are the minimum needed.'
  },
  VERBOSE_ERROR: {
    id: 'TTN-REC-ERR',
    title: 'Verbose error / stack trace disclosed',
    severity: 'medium',
    cwe: 'CWE-209',
    owasp: 'WSTG-ERRH-01',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
    description:
      'An error response leaks a stack trace or internal details (framework, paths, SQL), helping an attacker understand and target the system.',
    remediation: 'Return a generic error page in production; log details server-side only.'
  },
  NO_RATE_LIMIT: {
    id: 'TTN-REC-RATE',
    title: 'No rate limiting observed',
    severity: 'low',
    cwe: 'CWE-770',
    owasp: 'A04:2021 Insecure Design',
    vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:L',
    description:
      'A short burst of requests was answered without any 429 or Retry-After, suggesting no rate limiting — brute force and abuse are not slowed.',
    remediation: 'Add rate limiting on authentication and other sensitive or expensive endpoints.'
  }
} as const satisfies Record<string, ReconTemplate>

export type ReconTemplateId = keyof typeof RECON_TEMPLATES
