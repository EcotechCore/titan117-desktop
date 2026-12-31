/**
 * A file the user picked for a video (decisions §117.5): music, a clip or a
 * picture. The shell shows the system's own file dialog and hands the chosen
 * path here; the window never names a path. A file already inside an allowed
 * folder is used where it is. Any other is copied into the first allowed
 * folder, under marketing/media, through the same folder rules a tool's write
 * gets: never the app's own files, never a read-only folder.
 */
import { copyFile, mkdir, realpath, stat } from 'node:fs/promises'
import { basename, dirname, extname, join, relative } from 'node:path'

import { MarketingError } from './brand'
import { checkWritable, isInsideFolder, resolveAllowed, type FolderPolicy } from '../folders'

export type MediaKind = 'music' | 'clip' | 'picture'
export const MEDIA_KINDS: MediaKind[] = ['music', 'clip', 'picture']

/** What each kind may be, where a copy goes, and how large it may be. */
export const MEDIA: Record<
  MediaKind,
  { extensions: string[]; folder: string; bytes: number; what: string }
> = {
  music: {
    extensions: ['wav', 'mp3', 'm4a', 'ogg'],
    folder: 'music',
    bytes: 60_000_000,
    what: 'A sound file for a video is a WAV, MP3, M4A or Ogg'
  },
  clip: {
    extensions: ['mp4', 'm4v', 'webm'],
    folder: 'clips',
    bytes: 40_000_000,
    what: 'A clip for a video is an MP4 or WebM'
  },
  picture: {
    extensions: ['png', 'jpg', 'jpeg', 'webp'],
    folder: 'pictures',
    bytes: 20_000_000,
    what: 'A picture for a video is a PNG, JPEG or WebP'
  }
}

/** A file's name with nothing in it a path could misread. */
export function safeName(name: string): string {
  const ext = extname(name).toLowerCase()
  const stem = basename(name, extname(name))
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9 _-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60)
  return `${stem || 'file'}${ext}`
}

/** The path a video names it by: from the first allowed folder when it is inside it, with forward slashes. */
function named(policy: FolderPolicy, real: string): string {
  const home = policy.allowed[0]
  return home && isInsideFolder(real, home) ? relative(home, real).replace(/\\/g, '/') : real
}

/** Bring a picked file to where a video can use it; returns the path to put in the video. */
export async function importMedia(
  policy: FolderPolicy,
  source: string,
  kind: MediaKind
): Promise<{ path: string; copied: boolean }> {
  const rule = MEDIA[kind]
  if (!rule) throw new MarketingError('That is not a kind of file a video takes.')
  const ext = extname(source).slice(1).toLowerCase()
  if (!rule.extensions.includes(ext))
    throw new MarketingError(`${rule.what} file; “${basename(source)}” is not.`)
  const info = await stat(source).catch(() => null)
  if (!info?.isFile()) throw new MarketingError(`“${basename(source)}” couldn’t be read.`)
  if (info.size > rule.bytes)
    throw new MarketingError(
      `“${basename(source)}” is ${Math.round(info.size / 1_000_000)} MB; ${kind === 'music' ? 'music' : `a ${kind}`} for a video is at most ${rule.bytes / 1_000_000} MB.`
    )
  // The app's own files are never brought into a folder agents can read.
  const real = await realpath(source).catch(() => source)
  if (policy.core.some((folder) => isInsideFolder(real, folder)))
    throw new MarketingError('That file belongs to the app itself and can’t be used in a video.')
  // Already where Titan117 may read it: used as it is, nothing copied.
  const inside = await resolveAllowed(policy, source).catch(() => null)
  if (inside) return { path: named(policy, inside), copied: false }
  const home = policy.allowed[0]
  if (!home)
    throw new MarketingError(
      'Choose a folder Titan117 may work in first (Settings, Folders): the file is copied there.'
    )
  const name = safeName(basename(source))
  const stem = basename(name, extname(name))
  for (let n = 1; n <= 50; n++) {
    const target = join(
      home,
      'marketing',
      'media',
      rule.folder,
      n === 1 ? name : `${stem}-${n}.${ext}`
    )
    const there = await stat(target).catch(() => null)
    // The same file picked again is not copied twice.
    if (there?.isFile() && there.size === info.size)
      return { path: named(policy, await resolveAllowed(policy, target)), copied: false }
    if (there) continue
    await mkdir(dirname(target), { recursive: true })
    const real = await checkWritable(policy, target)
    await copyFile(source, real)
    return { path: named(policy, real), copied: true }
  }
  throw new MarketingError(`There are too many files named “${name}” in marketing/media.`)
}
