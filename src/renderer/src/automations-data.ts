// Automations' data, shared by the calendar's list panel and its sheet
// (decisions §86.6): the engine's listing, the calendar's own state, and the
// time moving on. Kept apart from the components.
import { useCallback, useEffect, useState } from 'react'

import type { CalView, Kind, RunRow, ScheduleRow } from './calendar-lib'
import type { EngineClient } from './engine'
import type { SourceRow } from './event-draft'
import type { ReplayRun, Step, Variable } from './recordings-lib'

export interface WatchRow {
  id: string
  name: string
  urls: string[]
  about: string
  lastCheckedAt: number | null
  lastChangedAt: number | null
  changes: { url: string; at: number; added: string[]; removed: string[] }[]
}

export interface RecordingRow {
  name: string
  title: string
  url: string
  variables: Variable[]
  steps: Step[]
  stepsText: string[]
  /** The browser profile that recorded it (decisions §82): `default` is Titan's. */
  profile: string
  /** The desktop app it was made in (decisions §89.9); a browser recording has none. */
  app?: { path: string; name: string }
  /** Replays with AI: computer use follows the steps. Without AI is the default. */
  ai?: boolean
  /** Which steps stop for the user: a final step (send, pay, delete…) or a pause. */
  asks: ('final' | 'pause' | null)[]
  missingLogins: string[]
  source: string
  updatedAt: number
  /** Its last replays, newest first (decisions §86.7). */
  runs: ReplayRun[]
  /** The schedules that replay it. */
  scheduled: {
    id: string
    name: string
    whenText: string
    nextAt: number | null
    enabled: boolean
  }[]
}

export interface Listing {
  schedules: ScheduleRow[]
  /** Past runs, oldest first (90 days). */
  runs: RunRow[]
  watches: WatchRow[]
  recordings: RecordingRow[]
  session: { url: string; startedAt: number; events: number } | null
  /** A recording being made in a desktop app; `stopped` after "Stop and save" on its bar. */
  appSession: {
    app: string
    path: string
    startedAt: number
    events: number
    stopped: boolean
  } | null
  agents: string[]
  /** Learned tasks that are ready to schedule. */
  recipes: string[]
  /** The folders the user allowed (a folder trigger looks inside one). */
  folders: string[]
  /** Connectors an event can come from. */
  sources: SourceRow[]
}

/** What the list panel and the sheet share: the view, the day looked at, hidden kinds, the open form. */
export interface CalState {
  view: CalView
  cursor: number
  hidden: Kind[]
  draft: CalDraft | null
}

/** The short form's start: a time, a kind, and for Schedule on Recordings the recording. */
export interface CalDraft {
  at: number
  kind: Kind
  recording?: string
}

export const initialCal = (): CalState => ({
  view: 'week',
  cursor: Date.now(),
  hidden: [],
  draft: null
})

export type Post = <T extends object = Listing>(action: string, body: unknown) => Promise<T | null>
export type Send = <T extends object = Listing>(
  action: string,
  body: unknown
) => Promise<T & Listing>

/** The automations listing, read again whenever `changed` does. */
export function useAutomations(
  client: EngineClient | null,
  changed: number | string,
  onProblem: (error: unknown) => void
): { data: Listing | null; load(): void; post: Post; send: Send } {
  const [data, setData] = useState<Listing | null>(null)
  const load = useCallback(() => {
    client?.get<Listing>('/v1/automations').then(setData).catch(onProblem)
  }, [client, onProblem])
  useEffect(load, [load, changed])
  /** Throws, so a form can show the engine's own words beside its fields. */
  const send = useCallback(
    async <T extends object = Listing>(action: string, body: unknown): Promise<T & Listing> => {
      const result = await client!.send<T & Listing>('POST', `/v1/automations/${action}`, body)
      setData(result)
      return result
    },
    [client]
  )
  const post = useCallback(
    async <T extends object = Listing>(action: string, body: unknown): Promise<T | null> => {
      try {
        return await send<T>(action, body)
      } catch (error) {
        onProblem(error)
        return null
      }
    },
    [send, onProblem]
  )
  return { data, load, post, send }
}

/** The time, moving on once a minute (the "now" line, and what counts as past). */
export function useMinute(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
