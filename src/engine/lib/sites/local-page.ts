/**
 * A page on this laptop, for a look at what a coding job built (decisions §110.6).
 *
 * Two kinds of target: an address on this laptop that something already serves
 * (a dev or preview server), or an HTML file or folder inside an allowed
 * folder, which is served for the length of the look by a small server of our
 * own: on 127.0.0.1 only, on a port the system picks, reading only, and never
 * a file outside the folder or one whose name starts with a dot.
 */
import { createServer, type Server } from 'node:http'
import { readFile, realpath, stat } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { basename, dirname, extname, join, sep } from 'node:path'

import { PermissionError } from '../folders'
import type { QaPage } from './qa'

const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '[::1]']

/** Whether an address is a page served on this laptop. */
export function isLocalAddress(target: string): boolean {
  if (!/^https?:\/\//i.test(target.trim())) return false
  try {
    return LOCAL_HOSTS.includes(new URL(target.trim()).hostname)
  } catch {
    return false
  }
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
}

const MAX_FILE_BYTES = 30_000_000

/** The file a request's path means inside the folder, or null when it may not be read. */
async function fileFor(root: string, path: string): Promise<string | null> {
  let decoded: string
  try {
    decoded = decodeURIComponent(path)
  } catch {
    return null
  }
  const parts = decoded.split(/[\\/]+/).filter(Boolean)
  // No way up, and nothing hidden: `.env`, `.git` and the like are never served.
  if (parts.some((part) => part === '..' || part.startsWith('.'))) return null
  let file = join(root, ...parts)
  let info = await stat(file).catch(() => null)
  if (info?.isDirectory()) {
    file = join(file, 'index.html')
    info = await stat(file).catch(() => null)
  }
  if (!info?.isFile() || info.size > MAX_FILE_BYTES) return null
  // A link that leads out of the folder is not followed.
  const real = await realpath(file).catch(() => null)
  if (!real || !(real === root || real.startsWith(root + sep))) return null
  return real
}

export interface LocalServer {
  /** `http://127.0.0.1:<port>`, without a slash at the end. */
  origin: string
  close(): Promise<void>
}

/** Serve one folder (already checked to be allowed) on this laptop only, until closed. */
export async function serveFolder(folder: string): Promise<LocalServer> {
  const root = await realpath(folder)
  const server: Server = createServer((request, response) => {
    void (async () => {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405).end()
        return
      }
      const path = (request.url ?? '/').split(/[?#]/)[0]
      const file = await fileFor(root, path)
      if (!file) {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found')
        return
      }
      const body = await readFile(file)
      response.writeHead(200, {
        'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      })
      response.end(request.method === 'HEAD' ? undefined : body)
    })().catch(() => {
      if (!response.headersSent) response.writeHead(500)
      response.end()
    })
  })
  await new Promise<void>((done, failed) => {
    server.once('error', failed)
    server.listen(0, '127.0.0.1', done)
  })
  const { port } = server.address() as AddressInfo
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((done) => {
        server.closeAllConnections()
        server.close(() => done())
      })
  }
}

/**
 * Check one page on this laptop and take its picture at each size. `resolve` checks a
 * path against the allowed folders; `look` opens an address and checks it.
 */
export async function lookAtLocalPage(
  target: string,
  resolve: (path: string) => Promise<string>,
  look: (url: string) => Promise<QaPage[]>
): Promise<{ url: string; pages: QaPage[] }> {
  const text = String(target ?? '').trim()
  if (!text) throw new PermissionError('Say which page: an address on localhost, or a file.')
  if (isLocalAddress(text)) return { url: text, pages: await look(text) }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text))
    throw new PermissionError(
      'Only a page on this laptop can be looked at here: an address on localhost, or an HTML file or folder in the project.'
    )
  const real = await resolve(text)
  const info = await stat(real).catch(() => null)
  if (!info) throw new PermissionError(`There is nothing at ${text}.`)
  if (info.isFile() && !/\.html?$/i.test(real))
    throw new PermissionError('Give an HTML file, or the folder the site is in.')
  const server = await serveFolder(info.isFile() ? dirname(real) : real)
  try {
    const url = `${server.origin}/${info.isFile() ? encodeURIComponent(basename(real)) : ''}`
    return { url, pages: await look(url) }
  } finally {
    await server.close()
  }
}
