/**
 * Saved promo videos (15.15; decisions §63): a video's scenes kept as data on
 * the laptop, so the timeline editor can open it again. Every save is a new
 * version, and an older one can be opened and saved again. Local only: the
 * `videos` and `video_versions` tables never reach our cloud.
 */
import { randomUUID } from 'node:crypto'

import type { Db } from '../db'
import { MarketingError } from './brand'
import type { VideoProject } from '../../../shared/video'
import { VIDEO_FORMATS, checkVideo, type VideoFormat, type VideoLook } from './video'

export type { VideoProject } from '../../../shared/video'

/** How many versions of one video are kept; the oldest go first. */
export const MAX_VERSIONS = 40
export const MAX_VIDEOS = 200

export interface VideoVersion {
  n: number
  /** "you" for the editor, or the agent that made it. */
  by: string
  at: number
  scenes: number
  /** The scenes' own lengths added up (a voiceover may make it longer). */
  seconds: number
}

export interface SavedVideoRow {
  id: string
  title: string
  formats: VideoFormat[]
  scenes: number
  seconds: number
  version: number
  createdAt: number
  updatedAt: number
}

export interface SavedVideo extends SavedVideoRow {
  project: VideoProject
  versions: VideoVersion[]
}

export interface VideoStore {
  list(): SavedVideoRow[]
  get(id: string): SavedVideo | null
  /** One version's project, to look at or go back to. */
  version(id: string, n: number): VideoProject | null
  /**
   * Save as a new version. With `id`, of that video; without, of the video
   * with the same title, or a new video. Saving what is already the latest
   * version adds nothing.
   */
  save(project: VideoProject, by: string, id?: string): SavedVideo
  remove(id: string): void
}

/** Check a video the editor or an agent sends; returns it cleaned, or throws saying what's wrong. */
export function checkProject(input: unknown, brand: Partial<VideoLook> = {}): VideoProject {
  const value = (input ?? {}) as Record<string, unknown>
  const asked = (Array.isArray(value.formats) ? value.formats : []).map(String)
  const formats = [...new Set(asked)].filter((f): f is VideoFormat => f in VIDEO_FORMATS)
  if (asked.length && !formats.length)
    throw new MarketingError(
      `A video's format is one of: ${Object.keys(VIDEO_FORMATS).join(', ')}.`
    )
  if (!formats.length) formats.push('landscape')
  const spec = checkVideo({ ...value, format: formats[0] }, brand)
  const folder = typeof value.folder === 'string' ? value.folder.trim().slice(0, 300) : ''
  return {
    title: spec.title,
    formats: formats.slice(0, 3),
    scenes: spec.scenes,
    voiceover: spec.voiceover,
    captions: spec.captions,
    look: spec.look,
    folder
  }
}

interface VideoRow {
  id: string
  title: string
  created_at: number
  updated_at: number
}
interface VersionRow {
  n: number
  by: string
  at: number
  project: string
}

export function createVideoStore(deps: {
  db: Db
  onChange?: () => void
  now?: () => number
}): VideoStore {
  const { db } = deps
  const now = deps.now ?? Date.now
  const changed = deps.onChange ?? (() => undefined)

  const versionsOf = (id: string): VersionRow[] =>
    db
      .prepare('select n, by, at, project from video_versions where video_id = ? order by n desc')
      .all(id) as unknown as VersionRow[]

  const describe = (row: VersionRow): { version: VideoVersion; project: VideoProject } => {
    const project = JSON.parse(row.project) as VideoProject
    return {
      project,
      version: {
        n: row.n,
        by: row.by,
        at: row.at,
        scenes: project.scenes.length,
        seconds: project.scenes.reduce((sum, s) => sum + s.seconds, 0)
      }
    }
  }

  const build = (row: VideoRow): SavedVideo | null => {
    const versions = versionsOf(row.id).map(describe)
    const latest = versions[0]
    if (!latest) return null
    return {
      id: row.id,
      title: row.title,
      formats: latest.project.formats,
      scenes: latest.version.scenes,
      seconds: latest.version.seconds,
      version: latest.version.n,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      project: latest.project,
      versions: versions.map((v) => v.version)
    }
  }

  const rowOf = (id: string): VideoRow | undefined =>
    db.prepare('select * from videos where id = ?').get(String(id)) as unknown as
      VideoRow | undefined

  return {
    list() {
      const rows = db
        .prepare('select * from videos order by updated_at desc')
        .all() as unknown as VideoRow[]
      return rows
        .map(build)
        .filter((v): v is SavedVideo => !!v)
        .map((v) => ({
          id: v.id,
          title: v.title,
          formats: v.formats,
          scenes: v.scenes,
          seconds: v.seconds,
          version: v.version,
          createdAt: v.createdAt,
          updatedAt: v.updatedAt
        }))
    },

    get(id) {
      const row = rowOf(id)
      return row ? build(row) : null
    },

    version(id, n) {
      const row = db
        .prepare('select project from video_versions where video_id = ? and n = ?')
        .get(String(id), Math.round(Number(n)) || 0) as { project: string } | undefined
      return row ? (JSON.parse(row.project) as VideoProject) : null
    },

    save(project, by, id) {
      const at = now()
      let row = id
        ? rowOf(id)
        : (db
            .prepare('select * from videos where lower(title) = lower(?) order by updated_at desc')
            .get(project.title) as unknown as VideoRow | undefined)
      if (id && !row) throw new MarketingError('That video isn’t saved here any more.')
      const json = JSON.stringify(project)
      db.exec('begin')
      try {
        if (!row) {
          const count = (db.prepare('select count(*) as n from videos').get() as { n: number }).n
          if (count >= MAX_VIDEOS)
            throw new MarketingError(`There are ${MAX_VIDEOS} saved videos. Remove some first.`)
          row = { id: randomUUID(), title: project.title, created_at: at, updated_at: at }
          db.prepare(
            'insert into videos (id, title, created_at, updated_at) values (?, ?, ?, ?)'
          ).run(row.id, row.title, at, at)
        }
        const last = versionsOf(row.id)[0]
        if (!last || last.project !== json) {
          db.prepare(
            'insert into video_versions (video_id, n, by, at, project) values (?, ?, ?, ?, ?)'
          ).run(row.id, (last?.n ?? 0) + 1, String(by).slice(0, 80) || 'you', at, json)
          db.prepare('update videos set title = ?, updated_at = ? where id = ?').run(
            project.title,
            at,
            row.id
          )
          db.prepare('delete from video_versions where video_id = ? and n <= ?').run(
            row.id,
            (last?.n ?? 0) + 1 - MAX_VERSIONS
          )
        }
        db.exec('commit')
      } catch (error) {
        db.exec('rollback')
        throw error
      }
      changed()
      return build(rowOf(row.id)!)!
    },

    remove(id) {
      db.prepare('delete from videos where id = ?').run(String(id))
      changed()
    }
  }
}
