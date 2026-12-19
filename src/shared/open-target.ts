/**
 * What `open "…"` names (decisions §100.10, §100.11): one of the task's apps, a folder, a
 * web address or a mail draft. Pure: no network, no lookup of apps or files. What is
 * opened is decided by the computer tool and its checks; this only reads the words.
 *
 *   - a web address is http or https only; a bare domain ("example.com") gets https://;
 *   - a mail draft is `mailto:` with one address and a subject and a body only, never any
 *     other field: opening it shows a draft and never sends it;
 *   - every other scheme (file:, javascript:, ms-settings: …) is refused;
 *   - a folder is a full Windows path (C:\…, \\server\share is not taken);
 *   - anything else is an app's name.
 *
 * The rules come from freefall's `open_links.py` (MIT; see SOURCES.md): ideas only, written
 * anew, with a short list of top-level domains instead of the whole root zone.
 */

export type OpenTarget =
  | { kind: 'web'; url: string; host: string }
  | { kind: 'mail'; url: string; to: string }
  | { kind: 'folder'; path: string }
  | { kind: 'app'; name: string }
  | { kind: 'refused'; why: string }

/** The longest thing `open` takes. */
export const MAX_OPEN = 600

const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i
/** Common top-level domains. Two letters (a country) count too, except file endings. */
const TLDS = new Set(
  (
    'com org net edu gov mil int info biz name pro io ai co app dev page site online store shop ' +
    'tech cloud blog news media live xyz top club design agency studio digital email link me tv ' +
    'eu asia africa berlin london paris nyc tokyo amsterdam bank insurance health'
  ).split(' ')
)
/** Two-letter endings that are files far more often than countries. */
const FILE_ENDINGS = new Set([
  'md',
  'py',
  'js',
  'ts',
  'cs',
  'rs',
  'sh',
  'ps',
  'db',
  'gz',
  'so',
  'rb',
  'pl',
  'go'
])
/** Names that end like a file or a program are never read as a web address. */
const LOCAL_ENDING = /\.(?:exe|lnk|txt|pdf|docx?|xlsx?|pptx?|csv|json|png|jpe?g|zip)$/i
const FOLDER = /^[a-zA-Z]:\\(?:[^<>:"/|?*\r\n]+\\?)*$/

function webHost(url: string): string | null {
  if (/[\s\\"<>]|%(?![0-9a-fA-F]{2})/.test(url)) return null
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  if (!parsed.hostname || parsed.username || parsed.password || parsed.port === '0') return null
  return parsed.hostname.toLowerCase()
}

/** A mail draft: one address, and only a subject and a body. Null: not a draft we open. */
function mailTo(url: string): string | null {
  if (/[\s\\"<>#]/.test(url) || url.slice(7).startsWith('//')) return null
  const [path, query = ''] = url.slice(7).split(/\?(.*)/s)
  let to: string
  try {
    to = decodeURIComponent(path)
  } catch {
    return null
  }
  if (!/^[^@/:,;?&%\s]+@[\w.-]+\.[a-z]{2,63}$/i.test(to)) return null
  if (query)
    for (const field of query.split('&')) {
      const [name, value] = [field.split('=')[0].toLowerCase(), field.includes('=')]
      if (!value || (name !== 'subject' && name !== 'body')) return null
    }
  return to
}

/** Reads what `open` was given. */
export function readOpenTarget(said: string): OpenTarget {
  const text = typeof said === 'string' ? said.trim() : ''
  if (!text) return { kind: 'refused', why: 'Say what to open.' }
  if (text.length > MAX_OPEN || /[\r\n]/.test(text))
    return { kind: 'refused', why: 'That is too long to be something to open.' }
  if (FOLDER.test(text)) return { kind: 'folder', path: text }
  // Another machine's share, or a path Windows reads in its own way: never opened.
  if (/^[\\/]{2}/.test(text) || /^[a-zA-Z]:\//.test(text))
    return {
      kind: 'refused',
      why: 'Only a folder on this laptop is opened, by its full path (C:\\…).'
    }
  if (SCHEME.test(text)) {
    const scheme = text.slice(0, text.indexOf(':')).toLowerCase()
    if (scheme === 'mailto') {
      const to = mailTo(text)
      return to
        ? { kind: 'mail', url: text, to }
        : {
            kind: 'refused',
            why: 'A mail draft is mailto: with one address, and only a subject and a body.'
          }
    }
    if (scheme === 'http' || scheme === 'https') {
      const host = webHost(text)
      return host
        ? { kind: 'web', url: text, host }
        : { kind: 'refused', why: 'That web address can’t be read. Spaces are written %20.' }
    }
    return {
      kind: 'refused',
      why: 'Only web addresses (http or https) and mailto: drafts are opened, nothing else with a colon.'
    }
  }
  // A bare domain, maybe with a path: example.com, example.com/prices.
  const host = text.split(/[/?#]/, 1)[0]
  const [domain, port] = host.split(':')
  const tld = domain.slice(domain.lastIndexOf('.') + 1).toLowerCase()
  const real = TLDS.has(tld) || (tld.length === 2 && !FILE_ENDINGS.has(tld))
  if (
    !LOCAL_ENDING.test(domain) &&
    DOMAIN.test(domain) &&
    real &&
    (port === undefined || /^\d{1,5}$/.test(port))
  ) {
    const url = `https://${text}`
    const web = webHost(url)
    if (web) return { kind: 'web', url, host: web }
  }
  return { kind: 'app', name: text }
}
