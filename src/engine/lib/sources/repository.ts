/** What is new in a GitHub repository (decisions §76), through GitHub's own API. */
import type { EventItem, EventSource } from '../automation/events'
import { SourceError } from './mail'

type Entry = Record<string, unknown>
const text = (value: unknown): string => (typeof value === 'string' ? value : '')

export async function repositoryItems(
  source: Extract<EventSource, { type: 'repository' }>,
  fetcher: typeof fetch,
  token: string | null
): Promise<EventItem[]> {
  const sorted = source.what === 'issues' || source.what === 'pulls'
  const res = await fetcher(
    `https://api.github.com/repos/${source.repo}/${source.what}?per_page=30${sorted ? '&state=all&sort=created&direction=desc' : ''}`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'Titan117',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      signal: AbortSignal.timeout(30_000)
    }
  )
  if (res.status === 403 || res.status === 429)
    throw new SourceError('GitHub asked us to wait. Signing in with GitHub allows more.')
  if (res.status === 404 || res.status === 401)
    throw new SourceError("That repository isn't there, or your GitHub sign-in can't see it.")
  if (!res.ok) throw new SourceError(`GitHub answered ${res.status}.`)
  const list = (await res.json()) as unknown
  if (!Array.isArray(list)) return []
  return (
    (list as Entry[])
      // GitHub lists pull requests among the issues.
      .filter((e) => source.what !== 'issues' || !e.pull_request)
      .map((e) => {
        const commit = (e.commit ?? {}) as Entry
        const author = (commit.author ?? {}) as Entry
        const user = (e.user ?? e.author ?? {}) as Entry
        const body = source.what === 'commits' ? text(commit.message) : text(e.body)
        const title =
          source.what === 'commits'
            ? body.split('\n')[0]
            : text(e.title) || text(e.name) || text(e.tag_name)
        const at = Date.parse(text(e.created_at) || text(author.date))
        return {
          id: String(e.sha ?? e.id ?? ''),
          title: (title || source.what).slice(0, 300),
          from: text(user.login) || text(author.name),
          ...(Number.isFinite(at) ? { at } : {}),
          text: `${text(e.html_url)}\n${body}`.slice(0, 4000)
        }
      })
      .filter((i) => i.id)
  )
}
