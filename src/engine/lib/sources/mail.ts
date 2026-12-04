/**
 * The user's own mailbox over IMAP with an app password (decisions §27, §76),
 * opened read-only: mail is never marked as read, moved, sent or deleted.
 * Straight from the laptop to the mail provider; nothing passes our servers.
 */
import type { EventItem } from '../automation/events'

export interface MailAccount {
  host: string
  port: number
  user: string
}

export class SourceError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SourceError'
  }
}

/** `imaps://name%40gmail.com@imap.gmail.com:993`, always encrypted. */
export function parseMailbox(url: string): MailAccount {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new SourceError('That is not a mailbox.')
  }
  let user = ''
  try {
    user = decodeURIComponent(u.username)
  } catch {
    // Refused below.
  }
  if (u.protocol !== 'imaps:' || !u.hostname || u.password)
    throw new SourceError('A mailbox needs its server, over an encrypted connection.')
  if (!/^[^\s@]{1,64}(@[^\s@]{1,255})?$/.test(user))
    throw new SourceError("Give the mailbox's email address.")
  if (/(^|\.)(outlook|office365|hotmail|live)\.(com|[a-z]{2})$/i.test(u.hostname))
    throw new SourceError(
      'Outlook and Microsoft 365 no longer accept passwords from mail programs. Their sign-in is not built yet.'
    )
  return { host: u.hostname, port: u.port ? Number(u.port) : 993, user }
}

export interface MailMessage extends EventItem {
  uid: number
}

/** The mailbox, for one look. The tests give a fake one. */
export interface MailReader {
  /** The newest messages since a day, without their text. */
  recent(since: Date, limit: number): Promise<MailMessage[]>
  text(uid: number): Promise<string>
  close(): Promise<void>
}

export type OpenMail = (account: MailAccount, password: string) => Promise<MailReader>

const MAX_SOURCE = 400_000

export const openMail: OpenMail = async (account, password) => {
  const { ImapFlow } = await import('imapflow')
  const client = new ImapFlow({
    host: account.host,
    port: account.port,
    secure: true,
    auth: { user: account.user, pass: password },
    logger: false,
    socketTimeout: 60_000,
    connectionTimeout: 20_000
  })
  // Without a listener a dropped connection would stop the engine.
  client.on('error', () => undefined)
  try {
    await client.connect()
    await client.mailboxOpen('INBOX', { readOnly: true })
  } catch (error) {
    client.close()
    const e = error as { authenticationFailed?: boolean; message?: string }
    throw new SourceError(
      e.authenticationFailed
        ? 'The mailbox refused the app password. Make a new one and connect again.'
        : `The mailbox could not be reached: ${String(e.message ?? 'no answer').slice(0, 200)}`
    )
  }
  return {
    async recent(since, limit) {
      const found = (await client.search({ since }, { uid: true })) || []
      const uids = found.slice(-limit)
      if (!uids.length) return []
      const out: MailMessage[] = []
      for await (const m of client.fetch(uids, { envelope: true, uid: true }, { uid: true })) {
        const from = m.envelope?.from?.[0]
        out.push({
          uid: m.uid,
          id: m.envelope?.messageId || `uid:${m.uid}`,
          title: (m.envelope?.subject ?? '(no subject)').slice(0, 300),
          from: from ? `${from.name ?? ''} <${from.address ?? ''}>`.trim().slice(0, 300) : '',
          ...(m.envelope?.date ? { at: new Date(m.envelope.date).getTime() } : {})
        })
      }
      return out.sort((a, b) => b.uid - a.uid)
    },
    async text(uid) {
      const m = await client.fetchOne(
        String(uid),
        { source: { maxLength: MAX_SOURCE } },
        { uid: true }
      )
      if (!m || !m.source) return ''
      const { default: PostalMime } = await import('postal-mime')
      const mail = await PostalMime.parse(m.source)
      const body =
        mail.text ||
        (mail.html ?? '')
          .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/[ \t]+/g, ' ')
      const files = mail.attachments.map((a) => a.filename).filter(Boolean)
      return `${body.trim().slice(0, 20_000)}${files.length ? `\n\nAttachments: ${files.join(', ').slice(0, 500)}` : ''}`
    },
    async close() {
      await client.logout().catch(() => client.close())
    }
  }
}
