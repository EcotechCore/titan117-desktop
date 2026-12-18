/**
 * Connectors through MCP (feature 3.6, decisions §28): the user adds a
 * service's MCP server (a program on the laptop, or an address), signed in
 * as the user with their own token. Its tools join Titan's tools behind the
 * same permission layer:
 *
 *   - a tool that says it only reads, and whose name doesn't send, post,
 *     delete or pay, runs without asking;
 *   - a tool that sends, posts, publishes, deletes or pays (by name or by
 *     its own "destructive" flag) always asks;
 *   - everything else asks, with "always in this task".
 *
 * Their output is private and untrusted (mail, documents, records). Tokens
 * live in the keychain; the shell hands them to the engine, never to a page.
 */
import { randomUUID } from 'node:crypto'

import type { Connector, Risk } from '../../shared/protocol'
import { defineTool, type ParamSchema, type ToolDefinition } from '../tools/lib/define-tool'
import { AutomationError } from './automation/error'
import { itemsFrom, type EventItem, type EventSource } from './automation/events'
import { readSaved, secretsIn, signInProvider, waitForCode } from './mcp-oauth'
import { eventsBetween, fetchCalendar } from './sources/calendar'
import { openMail, parseMailbox, SourceError, type OpenMail } from './sources/mail'
import { repositoryItems } from './sources/repository'
import type { Db } from './db'
import type { Logger } from './log'
import { cleanEnv } from './shell'

/** Names of tools that act outside: they always ask (feature 4.5). */
const EXTERNAL_VERB =
  /(^|_|-|\b)(send|post|publish|delete|remove|destroy|pay|charge|refund|transfer|invite|share|reply|forward|archive|trash|merge|push|tweet|comment|cancel)(_|-|\b|$)/i
/** Names of tools that pay, order or delete (decisions §93.3). */
const LOSS_VERB =
  /(^|_|-|\b)(delete|remove|destroy|trash|erase|purge|wipe|drop|pay|charge|refund|transfer|purchase|buy|order|checkout|subscribe)(_|-|\b|$)/i

/**
 * Whether a connector's tool pays, orders or deletes: by its name, or by its own
 * "destructive" mark, which is how a connector says it removes or overwrites.
 */
export function connectorLoss(name: string, annotations?: { destructiveHint?: boolean }): boolean {
  return LOSS_VERB.test(name) || annotations?.destructiveHint === true
}

/** Names of tools that only look. */
const READ_VERB =
  /(^|_|-|\b)(get|list|search|read|find|fetch|query|describe|show|view|lookup|count)(_|-|\b|$)/i

export function connectorRisk(
  name: string,
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean }
): Risk {
  if (EXTERNAL_VERB.test(name) || annotations?.destructiveHint === true) return 'external'
  if (annotations?.readOnlyHint === true && READ_VERB.test(name)) return 'read'
  return 'write'
}

/** A model-safe tool name: `<connector>_<tool>`, letters, digits and underscores. */
export function connectorToolName(connector: string, tool: string): string {
  const clean = (s: string): string =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
  const name = `${clean(connector).slice(0, 20) || 'connector'}_${clean(tool)}`.slice(0, 64)
  return /^[a-z]/.test(name) ? name : `c_${name}`.slice(0, 64)
}

const JSON_TYPES: Record<string, ParamSchema['properties'][string]['type']> = {
  string: 'string',
  number: 'number',
  integer: 'number',
  boolean: 'boolean',
  object: 'object',
  array: 'array'
}

/** The checkable part of an MCP input schema; the full schema goes to the model as is. */
export function toParams(schema: unknown): { params: ParamSchema; raw: Record<string, unknown> } {
  const raw = (
    schema && typeof schema === 'object' ? schema : { type: 'object', properties: {} }
  ) as Record<string, unknown>
  const props = (raw.properties ?? {}) as Record<string, { type?: unknown; description?: unknown }>
  const properties: ParamSchema['properties'] = {}
  for (const [name, prop] of Object.entries(props)) {
    const type = typeof prop?.type === 'string' ? JSON_TYPES[prop.type] : undefined
    // A property with a union or no type is passed through unchecked.
    properties[name] = {
      type: type ?? 'string',
      description: typeof prop?.description === 'string' ? prop.description : name,
      ...(type ? {} : { unchecked: true })
    }
  }
  return {
    params: {
      type: 'object',
      properties,
      required: Array.isArray(raw.required)
        ? (raw.required as string[]).filter((r) => typeof r === 'string')
        : []
    },
    raw: { type: 'object', ...raw }
  }
}

/** What a tool call answered, before it is put into words. */
interface Answer {
  content?: { type: string; text?: string }[]
  structuredContent?: unknown
  isError?: boolean
}

const DAY = 86_400_000
/** How far back a mailbox is looked through for new mail, and how many messages at most. */
const MAIL_DAYS = 3
const MAIL_LIMIT = 50
const CALENDAR_DAYS = 60

interface Live {
  status: Connector['status']
  error: string | null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any | null
  tools: ToolDefinition[]
  /** The server's own name for each tool, and whether it only reads. */
  names: Map<string, { name: string; risk: Risk }>
}

type Row = Record<string, unknown>

export interface ConnectorInput {
  name: string
  kind: Connector['kind']
  command?: string | null
  args?: string[]
  url?: string | null
}

export interface ConnectorHub {
  list(): Connector[]
  add(input: ConnectorInput): Connector
  remove(id: string): Promise<void>
  setEnabled(id: string, enabled: boolean): Promise<Connector>
  /** Secrets from the keychain, per connector id (environment variables or a bearer token). */
  setSecrets(secrets: Record<string, Record<string, string>>): void
  /** The tools of every connected connector. */
  tools(): ToolDefinition[]
  connectAll(): Promise<void>
  /** Open the service's own sign-in page (decisions §76); the user's click only. */
  signIn(id: string): Promise<void>
  /** Throws when an event's source isn't there or doesn't only read. */
  check(source: EventSource): void
  /** What an event's source holds now, without AI. */
  poll(source: EventSource, seen: Set<string>): Promise<EventItem[]>
  close(): Promise<void>
}

export class ConnectorError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConnectorError'
  }
}

export function createConnectorHub(deps: {
  db: Db
  log: Logger
  onChange: () => void
  /** Where a program connector starts (the first allowed folder, or the user's home). */
  cwd: () => string | undefined
  /** Open a sign-in page in the user's own browser. */
  openBrowser?: (url: string) => void
  /** Keep a connector's sign-in in the keychain. */
  saveSignIn?: (id: string, value: string) => void
  onSecret?: (value: string) => void
  openMail?: OpenMail
  /** For calendars; only ever the address the user gave. */
  fetch?: typeof fetch
  /** For GitHub's API. */
  github?: { fetch: typeof fetch; token: () => string | null }
  now?: () => number
}): ConnectorHub {
  const { db, log } = deps
  const now = deps.now ?? Date.now
  const mailer = deps.openMail ?? openMail
  let signingIn: AbortController | null = null
  const live = new Map<string, Live>()
  let secrets: Record<string, Record<string, string>> = {}

  function rows(): Row[] {
    return db.prepare('select * from connectors order by created_at').all() as Row[]
  }

  function view(r: Row): Connector {
    const state = live.get(r.id as string)
    return {
      id: r.id as string,
      name: r.name as string,
      kind: r.kind as Connector['kind'],
      command: (r.command as string | null) ?? null,
      args: JSON.parse((r.args as string) || '[]') as string[],
      url: (r.url as string | null) ?? null,
      enabled: r.enabled === 1,
      secretNames: Object.keys(secrets[r.id as string] ?? {}).filter((n) => n !== 'OAUTH'),
      signedIn: !!readSaved(secrets[r.id as string]?.OAUTH).tokens,
      status: r.enabled === 1 ? (state?.status ?? 'connecting') : 'off',
      error: state?.error ?? null,
      tools: (state?.tools ?? []).map((t) => ({
        name: t.name,
        description: t.description,
        risk: t.risk
      })),
      createdAt: r.created_at as number
    }
  }

  async function disconnect(id: string): Promise<void> {
    const state = live.get(id)
    live.delete(id)
    await state?.client?.close().catch(() => undefined)
  }

  /** Keep a sign-in: ours is the newest, so a later push of the same secrets changes nothing. */
  function keepSignIn(id: string, value: string): void {
    for (const secret of secretsIn(value)) deps.onSecret?.(secret)
    secrets = { ...secrets, [id]: { ...(secrets[id] ?? {}), OAUTH: value } }
    deps.saveSignIn?.(id, value)
  }

  async function withMail<T>(
    r: Row,
    look: (reader: Awaited<ReturnType<OpenMail>>) => Promise<T>
  ): Promise<T> {
    const password = secrets[r.id as string]?.PASSWORD
    if (!password) throw new SourceError('Give its app password.')
    const reader = await mailer(parseMailbox(r.url as string), password)
    try {
      return await look(reader)
    } finally {
      await reader.close()
    }
  }

  async function calendar(r: Row, from: number, to: number): ReturnType<typeof eventsBetween> {
    const address = secrets[r.id as string]?.ADDRESS
    if (!address) throw new SourceError('Give its private address.')
    return eventsBetween(await fetchCalendar(address, deps.fetch), from, to)
  }

  /** The reading tools of a mailbox or a calendar: our own, under the connectors group. */
  function ownTools(r: Row): ToolDefinition[] {
    const name = r.name as string
    const make = <I>(
      tool: string,
      description: string,
      properties: ParamSchema['properties'],
      required: string[],
      run: (input: I) => Promise<string>
    ): ToolDefinition => {
      const params: ParamSchema = { type: 'object', properties, required }
      return defineTool<I>({
        name: connectorToolName(name, tool),
        description: `[${name}] ${description}`,
        params,
        // Marks it as a connector's tool, for the agents that have those.
        rawSchema: params as unknown as Record<string, unknown>,
        risk: 'read',
        permissions: {},
        untrustedOutput: true,
        privateOutput: true,
        describe: () => `${name}: ${tool}`,
        async run(input) {
          return { output: (await run(input)) || '(nothing)', summary: `${name}: ${tool}` }
        }
      }) as ToolDefinition
    }
    const days = (value: unknown, usual: number): number =>
      Math.min(365, Math.max(1, Math.round(Number(value ?? usual)) || usual))
    if (r.kind === 'mail')
      return [
        make<{ days?: number; contains?: string }>(
          'mail_recent',
          'List the newest mail in the inbox: subject, sender, date and id. Reading only.',
          {
            days: { type: 'number', description: 'How many days back (default 7)' },
            contains: { type: 'string', description: 'Only where the sender or subject has this' }
          },
          [],
          (input) =>
            withMail(r, async (mail) => {
              const needle = (input.contains ?? '').toLowerCase()
              const list = await mail.recent(new Date(now() - days(input.days, 7) * DAY), 200)
              return list
                .filter((m) => `${m.from} ${m.title}`.toLowerCase().includes(needle))
                .slice(0, 50)
                .map(
                  (m) =>
                    `- [${m.uid}] ${m.at ? new Date(m.at).toISOString() : ''} ${m.from}: ${m.title}`
                )
                .join('\n')
            })
        ),
        make<{ id: number }>(
          'mail_read',
          'Read one message by its id from the list. It stays unread.',
          { id: { type: 'number', description: "The message's id" } },
          ['id'],
          (input) => {
            const uid = Math.round(Number(input.id))
            if (!(uid > 0)) throw new SourceError('Give the id from the list.')
            return withMail(r, (mail) => mail.text(uid))
          }
        )
      ]
    return [
      make<{ days?: number }>(
        'calendar_list',
        'List what is on in the calendar, from now. Reading only.',
        { days: { type: 'number', description: 'How many days ahead (default 7)' } },
        [],
        async (input) =>
          (await calendar(r, now() - 3_600_000, now() + days(input.days, 7) * DAY))
            .slice(0, 100)
            .map(
              (e) =>
                `- ${new Date(e.at ?? 0).toISOString()}${e.end ? ` to ${new Date(e.end).toISOString()}` : ''}: ${e.title}${e.text ? ` (${e.text.slice(0, 300).replace(/\s+/g, ' ')})` : ''}`
            )
            .join('\n')
      )
    ]
  }

  async function connect(r: Row): Promise<void> {
    const id = r.id as string
    await disconnect(id)
    if (r.enabled !== 1) return
    const state: Live = {
      status: 'connecting',
      error: null,
      client: null,
      tools: [],
      names: new Map()
    }
    live.set(id, state)
    deps.onChange()
    if (r.kind === 'mail' || r.kind === 'calendar') {
      try {
        // One look, to say now whether it works.
        if (r.kind === 'mail') await withMail(r, async () => undefined)
        else await calendar(r, now(), now() + DAY)
        state.tools = ownTools(r)
        state.status = 'ready'
      } catch (error) {
        state.status = 'error'
        state.error = error instanceof Error ? error.message.slice(0, 300) : 'It did not answer.'
      }
      deps.onChange()
      return
    }
    try {
      const { Client } = await import('@modelcontextprotocol/sdk/client/index.js')
      const client = new Client({ name: 'Titan117', version: '0.1.0' })
      const own = secrets[id] ?? {}
      if (r.kind === 'stdio') {
        const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js')
        await client.connect(
          new StdioClientTransport({
            command: r.command as string,
            args: JSON.parse((r.args as string) || '[]') as string[],
            // The same scrubbed environment as the shell, plus this connector's own secrets.
            env: {
              ...cleanEnv(process.env, process.env.TEMP ?? process.env.TMPDIR ?? '.'),
              ...own
            },
            cwd: deps.cwd(),
            stderr: 'ignore'
          })
        )
      } else {
        const { StreamableHTTPClientTransport } =
          await import('@modelcontextprotocol/sdk/client/streamableHttp.js')
        const token = own.TOKEN ?? own.token
        const saved = readSaved(own.OAUTH)
        await client.connect(
          new StreamableHTTPClientTransport(new URL(r.url as string), {
            requestInit: token ? { headers: { Authorization: `Bearer ${token}` } } : {},
            ...(saved.tokens && !token
              ? {
                  authProvider: signInProvider(saved, (next) => {
                    // Removed or signed in anew meanwhile: this one no longer counts.
                    if (live.get(id) === state) keepSignIn(id, JSON.stringify(next))
                  })
                }
              : {})
          })
        )
      }
      const listed = await client.listTools()
      const connectorName = r.name as string
      state.tools = listed.tools
        .slice(0, 100)
        .map(
          (tool: {
            name: string
            description?: string
            inputSchema?: unknown
            annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean }
          }) => {
            const { params, raw } = toParams(tool.inputSchema)
            const risk = connectorRisk(tool.name, tool.annotations)
            state.names.set(connectorToolName(connectorName, tool.name), { name: tool.name, risk })
            return defineTool<Record<string, unknown>>({
              name: connectorToolName(connectorName, tool.name),
              description: `[${connectorName}] ${(tool.description ?? tool.name).slice(0, 900)}`,
              params,
              rawSchema: raw,
              risk,
              permissions: {},
              untrustedOutput: true,
              privateOutput: true,
              laptopOnly: risk === 'external',
              connector: true,
              ...(connectorLoss(tool.name, tool.annotations) ? { loss: true } : {}),
              describe: (input) =>
                `${connectorName}: ${tool.name} ${JSON.stringify(input).slice(0, 300)}`,
              async run(input, ctx) {
                const result = await client.callTool(
                  { name: tool.name, arguments: input },
                  undefined,
                  { signal: ctx.signal, timeout: 120_000 }
                )
                const parts = (result.content ?? []) as { type: string; text?: string }[]
                const text = parts
                  .map((p) => (p.type === 'text' ? (p.text ?? '') : `[${p.type} content]`))
                  .join('\n')
                  .slice(0, 50_000)
                if (result.isError)
                  throw new Error(text.slice(0, 500) || 'The connector reported an error.')
                return { output: text || '(no output)', summary: `${connectorName}: ${tool.name}` }
              }
            })
          }
        )
      state.client = client
      state.status = 'ready'
    } catch (error) {
      const e = error as { code?: unknown; name?: string }
      const refused =
        e.code === 401 || e.name === 'SignInNeededError' || e.name === 'UnauthorizedError'
      if (r.kind === 'http' && refused && !secrets[id]?.TOKEN) {
        // Not a fault: the service wants the user to sign in.
        state.status = 'signin'
      } else {
        state.status = 'error'
        state.error = error instanceof Error ? error.message.slice(0, 300) : 'It could not connect.'
        log.capture('connector', error, { connector: r.name })
      }
    }
    deps.onChange()
  }

  function check(input: ConnectorInput): void {
    if (typeof input.name !== 'string' || !/^[\p{L}\p{N} ._-]{1,40}$/u.test(input.name.trim()))
      throw new ConnectorError('Give the connector a short name.')
    if (input.kind === 'stdio') {
      if (typeof input.command !== 'string' || !input.command.trim())
        throw new ConnectorError('Which program starts the connector?')
      if (
        input.args &&
        (!Array.isArray(input.args) || input.args.some((a) => typeof a !== 'string'))
      )
        throw new ConnectorError('Arguments must be text.')
    } else if (input.kind === 'http') {
      let url: URL
      try {
        url = new URL(String(input.url))
      } catch {
        throw new ConnectorError('That is not an address.')
      }
      const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
      if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
        throw new ConnectorError('A connector address must start with https://')
    } else if (input.kind === 'mail') {
      try {
        parseMailbox(String(input.url ?? ''))
      } catch (error) {
        throw new ConnectorError((error as Error).message)
      }
    } else if (input.kind !== 'calendar')
      throw new ConnectorError('A connector is a program, an address, a mailbox or a calendar.')
  }

  /** The connector an event names, when it is of the right kind. */
  function sourceRow(source: Exclude<EventSource, { type: 'repository' }>): Row {
    const r = rows().find(
      (x) => (x.name as string).toLowerCase() === source.connector.toLowerCase()
    )
    if (!r) throw new AutomationError(`There is no connector called "${source.connector}".`)
    const right =
      source.type === 'connector'
        ? r.kind === 'stdio' || r.kind === 'http'
        : (r.kind as string) === source.type
    if (!right)
      throw new AutomationError(
        `"${r.name}" isn't a ${source.type === 'mail' ? 'mailbox' : source.type === 'calendar' ? 'calendar' : "service's connector"}.`
      )
    if (r.enabled !== 1) throw new AutomationError(`"${r.name}" is turned off.`)
    return r
  }

  function sourceTool(
    source: Extract<EventSource, { type: 'connector' }>,
    r: Row
  ): { state: Live; name: string } {
    const state = live.get(r.id as string)
    if (state?.status !== 'ready')
      throw new AutomationError(`"${r.name}" isn't connected at the moment.`)
    const tool = state.names.get(source.tool)
    if (!tool) throw new AutomationError(`"${r.name}" has no tool called "${source.tool}".`)
    // Looked at on its own every few minutes, so it may only read.
    if (tool.risk !== 'read')
      throw new AutomationError(`"${source.tool}" doesn't only read, so it can't be watched.`)
    return { state, name: tool.name }
  }

  return {
    list: () => rows().map(view),

    add(input) {
      check(input)
      const id = randomUUID()
      db.prepare(
        'insert into connectors (id, name, kind, command, args, url, enabled, created_at) values (?, ?, ?, ?, ?, ?, 1, ?)'
      ).run(
        id,
        input.name.trim(),
        input.kind,
        input.kind === 'stdio' ? input.command!.trim() : null,
        JSON.stringify(input.kind === 'stdio' ? (input.args ?? []) : []),
        input.kind === 'http' || input.kind === 'mail' ? String(input.url) : null,
        Date.now()
      )
      const row = db.prepare('select * from connectors where id = ?').get(id) as Row
      void connect(row)
      deps.onChange()
      return view(row)
    },

    async remove(id) {
      await disconnect(id)
      const { [id]: _gone, ...rest } = secrets
      void _gone
      secrets = rest
      db.prepare('delete from connectors where id = ?').run(id)
      deps.onChange()
    },

    async setEnabled(id, enabled) {
      db.prepare('update connectors set enabled = ? where id = ?').run(enabled ? 1 : 0, id)
      const row = db.prepare('select * from connectors where id = ?').get(id) as Row | undefined
      if (!row) throw new ConnectorError('No such connector.')
      if (enabled) void connect(row)
      else await disconnect(id)
      deps.onChange()
      return view(row)
    },

    setSecrets(next) {
      // A sign-in is renewed here, so ours is the newest; only its being there or not is a change.
      const mark = (s: Record<string, string> = {}): string =>
        JSON.stringify(
          Object.entries(s)
            .map(([k, v]) => [k, k === 'OAUTH' ? true : v])
            .sort()
        )
      const changed = Object.keys({ ...secrets, ...next }).filter(
        (id) => mark(secrets[id]) !== mark(next[id])
      )
      const ours = secrets
      secrets = Object.fromEntries(
        Object.entries(next).map(([id, s]) => {
          const OAUTH = s.OAUTH && (ours[id]?.OAUTH ?? s.OAUTH)
          return [id, OAUTH ? { ...s, OAUTH } : s]
        })
      )
      for (const s of Object.values(secrets))
        for (const value of secretsIn(s.OAUTH)) deps.onSecret?.(value)
      for (const r of rows()) if (changed.includes(r.id as string)) void connect(r)
    },

    tools() {
      return [...live.values()].flatMap((s) => (s.status === 'ready' ? s.tools : []))
    },

    async connectAll() {
      await Promise.all(rows().map((r) => connect(r)))
    },

    async signIn(id) {
      const r = db.prepare('select * from connectors where id = ?').get(id) as Row | undefined
      if (!r || r.kind !== 'http') throw new ConnectorError('That connector has no sign-in.')
      if (!deps.openBrowser) throw new ConnectorError('Sign in from the Titan117 app.')
      signingIn?.abort()
      const abort = (signingIn = new AbortController())
      const wait = await waitForCode(abort.signal)
      const fail = (error: unknown): void => {
        const text = error instanceof Error ? error.message.slice(0, 200) : 'It did not work.'
        live.set(id, {
          status: 'signin',
          error: `The sign-in did not finish: ${text}`,
          client: null,
          tools: [],
          names: new Map()
        })
        deps.onChange()
      }
      const { auth } = await import('@modelcontextprotocol/sdk/client/auth.js')
      let saved = {}
      const provider = signInProvider({}, (next) => (saved = next), {
        redirect: wait.redirect,
        state: wait.state,
        open: deps.openBrowser
      })
      const serverUrl = r.url as string
      try {
        await auth(provider, { serverUrl })
      } catch (error) {
        wait.close()
        fail(error)
        throw new ConnectorError(
          "The service didn't offer its sign-in. A token may work instead (Add another service)."
        )
      }
      // The user signs in meanwhile; the window hears when it is done.
      void (async () => {
        try {
          const authorizationCode = await wait.code
          await auth(provider, { serverUrl, authorizationCode })
          const row = db.prepare('select * from connectors where id = ?').get(id) as Row | undefined
          if (!row) return
          keepSignIn(id, JSON.stringify(saved))
          await connect(row)
        } catch (error) {
          if (!abort.signal.aborted) fail(error)
        } finally {
          wait.close()
        }
      })()
    },

    check(source) {
      if (source.type === 'repository') return
      const r = sourceRow(source)
      if (source.type === 'connector') sourceTool(source, r)
    },

    async poll(source, seen) {
      if (source.type === 'repository') {
        if (!deps.github) throw new SourceError('GitHub is not available.')
        return repositoryItems(source, deps.github.fetch, deps.github.token())
      }
      const r = sourceRow(source)
      if (source.type === 'mail')
        return withMail(r, async (mail) => {
          const list = await mail.recent(new Date(now() - MAIL_DAYS * DAY), MAIL_LIMIT)
          // The first look reads no mail at all.
          if (seen.size) for (const m of list) if (!seen.has(m.id)) m.text = await mail.text(m.uid)
          return list
        })
      if (source.type === 'calendar') {
        if (source.what === 'starting')
          return calendar(r, now(), now() + (source.minutes ?? 30) * 60_000)
        // One item per event, however often it repeats.
        const list = await calendar(r, now(), now() + CALENDAR_DAYS * DAY)
        const byUid = new Map<string, EventItem>()
        for (const e of list) if (!byUid.has(e.uid)) byUid.set(e.uid, { ...e, id: e.uid })
        return [...byUid.values()]
      }
      const { state, name } = sourceTool(source, r)
      const result = (await state.client.callTool(
        { name, arguments: source.input ?? {} },
        undefined,
        { timeout: 60_000 }
      )) as Answer
      const text = (result.content ?? []).map((p) => p.text ?? '').join('\n')
      if (result.isError)
        throw new SourceError(text.slice(0, 200) || 'The connector reported an error.')
      return itemsFrom(result.structuredContent ?? text.slice(0, 500_000))
    },

    async close() {
      signingIn?.abort()
      await Promise.all([...live.keys()].map((id) => disconnect(id)))
    }
  }
}
