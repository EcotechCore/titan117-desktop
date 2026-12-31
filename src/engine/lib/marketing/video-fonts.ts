/**
 * OFL fonts shipped with the Video maker (decisions §118). The scene's page
 * may load nothing from the network, so each face is handed over as data.
 * A laptop without the files keeps the system fonts named after them.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FACES: { family: string; file: string; weight: string }[] = [
  { family: 'Inter', file: 'Inter.ttf', weight: '100 900' },
  { family: 'Source Serif 4', file: 'SourceSerif4.ttf', weight: '200 900' },
  { family: 'IBM Plex Mono', file: 'IBMPlexMono-Regular.ttf', weight: '400' },
  { family: 'IBM Plex Mono', file: 'IBMPlexMono-Bold.ttf', weight: '700' },
  { family: 'Barlow Condensed', file: 'BarlowCondensed-Bold.ttf', weight: '700' }
]

function fontDir(): string | null {
  const here = dirname(fileURLToPath(import.meta.url))
  const candidates = [
    process.env.TITAN117_FONTS_DIR,
    join(process.cwd(), 'resources', 'fonts'),
    join(here, '..', '..', '..', '..', 'resources', 'fonts'),
    join(here, '..', '..', '..', 'resources', 'fonts')
  ]
  for (const dir of candidates) {
    if (dir && existsSync(join(dir, 'Inter.ttf'))) return dir
  }
  return null
}

let cached: string | null = null

/** `@font-face` rules for the shipped faces, or empty when the files are not here. */
export function videoFontCss(): string {
  if (cached !== null) return cached
  const dir = fontDir()
  if (!dir) {
    cached = ''
    return cached
  }
  cached = FACES.map((face) => {
    const path = join(dir, face.file)
    if (!existsSync(path)) return ''
    const data = readFileSync(path).toString('base64')
    return `@font-face{font-family:'${face.family}';src:url(data:font/ttf;base64,${data}) format('truetype');font-weight:${face.weight};font-style:normal;font-display:block}`
  }).join('')
  return cached
}
