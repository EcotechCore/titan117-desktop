// Downloads the instruments the Video maker's moods are played with
// (MuseScore_General.sf3, MIT; decisions §117.9, resources/music/PROVENANCE.md)
// and keeps the file only if it is exactly the one that was checked: the same
// size and the same SHA-256. Run before a build; the file is not committed.
// Without it the app still works: a mood is played with the app's own simple sound.
//
//   node scripts/fetch-music-font.mjs
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const URL =
  'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf3'
const BYTES = 39_900_972
const SHA256 = '5b85b6c2c61d10b2b91cddd41efcce7b25cd31c8271d511c73afafbef20b6fa3'
const dir = join('resources', 'music')
const file = join(dir, 'MuseScore_General.sf3')

const sum = (bytes) => createHash('sha256').update(bytes).digest('hex')

if (existsSync(file) && sum(readFileSync(file)) === SHA256) {
  console.log(`${file} is already here and is the checked file.`)
  process.exit(0)
}
mkdirSync(dir, { recursive: true })
const response = await fetch(URL, { redirect: 'follow' })
if (!response.ok) {
  console.error(`The download answered ${response.status}.`)
  process.exit(1)
}
const bytes = Buffer.from(await response.arrayBuffer())
if (bytes.length !== BYTES || sum(bytes) !== SHA256) {
  console.error(
    `The download is not the checked file (${bytes.length} bytes, SHA-256 ${sum(bytes)}). Not kept.`
  )
  process.exit(1)
}
writeFileSync(file, bytes)
console.log(`Kept ${file}: ${BYTES} bytes, the checked file.`)
