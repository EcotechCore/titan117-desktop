/**
 * The user's calendar by its private iCal address (decisions §76): read-only,
 * and the address is a secret, so it lives in the keychain.
 */
import type { EventItem } from '../automation/events'
import { SourceError } from './mail'

const MAX_BYTES = 10_000_000
const MAX_EVENTS = 500

export function checkCalendarAddress(raw: unknown): string {
  const text = String(raw ?? '')
    .trim()
    .replace(/^webcals?:/i, 'https:')
  let u: URL
  try {
    u = new URL(text)
  } catch {
    throw new SourceError('That is not a calendar address.')
  }
  if (u.protocol !== 'https:')
    throw new SourceError('A calendar address must start with https:// (or webcal://).')
  return u.toString()
}

export async function fetchCalendar(
  address: string,
  fetcher: typeof fetch = fetch
): Promise<string> {
  let url = checkCalendarAddress(address)
  for (let hop = 0; hop < 4; hop++) {
    let res: Response
    try {
      res = await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(30_000) })
    } catch {
      // Never the address: it is the secret.
      throw new SourceError('The calendar could not be reached.')
    }
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (next) {
      url = checkCalendarAddress(new URL(next, url).toString())
      continue
    }
    if (!res.ok) throw new SourceError(`The calendar answered ${res.status}. Is its address right?`)
    if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES)
      throw new SourceError('That calendar is too large.')
    const text = await res.text()
    if (text.length > MAX_BYTES) throw new SourceError('That calendar is too large.')
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000)))
      throw new SourceError("That address doesn't give a calendar.")
    return text
  }
  throw new SourceError('The calendar sent us round in circles.')
}

export interface CalendarEvent extends EventItem {
  uid: string
  end: number | null
}

const said = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : value && typeof value === 'object' && 'val' in value
      ? String((value as { val: unknown }).val)
      : ''

/** What happens between two times, repeats included, in order. */
export async function eventsBetween(
  text: string,
  from: number,
  to: number
): Promise<CalendarEvent[]> {
  const { default: ical } = await import('node-ical')
  let parsed: Record<string, unknown>
  try {
    parsed = ical.sync.parseICS(text) as Record<string, unknown>
  } catch {
    throw new SourceError('The calendar could not be read.')
  }
  const out: CalendarEvent[] = []
  for (const part of Object.values(parsed)) {
    const event = part as import('node-ical').VEvent
    if (event?.type !== 'VEVENT' || !event.start || event.status === 'CANCELLED') continue
    let list: { start: Date; end: Date; summary: unknown }[]
    try {
      list = ical.expandRecurringEvent(event, { from: new Date(from), to: new Date(to) })
    } catch {
      continue
    }
    for (const instance of list) {
      const at = instance.start.getTime()
      if (at < from || at > to) continue
      const organizer = said(event.organizer).replace(/^mailto:/i, '')
      out.push({
        uid: String(event.uid ?? ''),
        id: `${event.uid}@${at}`,
        title: (said(instance.summary) || '(no title)').slice(0, 300),
        ...(organizer ? { from: organizer.slice(0, 200) } : {}),
        at,
        end: instance.end ? instance.end.getTime() : null,
        text: [said(event.location), said(event.description)]
          .filter(Boolean)
          .join('\n')
          .slice(0, 4000)
      })
      if (out.length >= MAX_EVENTS) break
    }
    if (out.length >= MAX_EVENTS) break
  }
  return out.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
}
