/**
 * Pictures in a user's message (decisions §80): a crop of the screen from
 * "Ask about the screen". The window sends each one as a data URL; the engine
 * checks it is really a PNG or JPEG of a sane size, reading the size from the
 * file itself, and keeps it in the local database with its task.
 */
import { MAX_PICTURES, type ChatMessage, type PictureRef } from '../../shared/protocol'

/** Bytes one picture may have. Three of them, in base64, stay under the 8 MB a request may carry. */
export const MAX_PICTURE_BYTES = 1_800_000
/** Pixels on the longest side (the overlay scales a crop to 2000). */
export const MAX_PICTURE_SIDE = 4096

export interface Picture {
  mime: PictureRef['mime']
  width: number
  height: number
  data: Buffer
}

export class PictureError extends Error {}

function pngSize(data: Buffer): { width: number; height: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (data.length < 24 || signature.some((b, i) => data[i] !== b)) return null
  if (data.toString('latin1', 12, 16) !== 'IHDR') return null
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
}

function jpegSize(data: Buffer): { width: number; height: number } | null {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return null
  let at = 2
  while (at + 9 < data.length) {
    if (data[at] !== 0xff) return null
    const marker = data[at + 1]
    // Markers with no length.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2
      continue
    }
    const length = data.readUInt16BE(at + 2)
    // Start of frame (baseline, progressive and the rest), but not DHT, JPG or DAC.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) }
    at += 2 + length
  }
  return null
}

/** One picture from the window, or a PictureError saying what is wrong with it. */
export function parsePicture(value: unknown): Picture {
  if (typeof value !== 'string') throw new PictureError('A picture must be a data URL.')
  const match = /^data:(image\/png|image\/jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  if (!match) throw new PictureError('Only PNG and JPEG pictures can be sent.')
  if ((match[2].length * 3) / 4 > MAX_PICTURE_BYTES + 3)
    throw new PictureError('That picture is too big. Choose a smaller part of the screen.')
  const mime = match[1] as Picture['mime']
  const data = Buffer.from(match[2], 'base64')
  const size = mime === 'image/png' ? pngSize(data) : jpegSize(data)
  if (!size) throw new PictureError('That picture isn’t a PNG or JPEG file.')
  if (
    size.width < 1 ||
    size.height < 1 ||
    size.width > MAX_PICTURE_SIDE ||
    size.height > MAX_PICTURE_SIDE
  )
    throw new PictureError('That picture is too big. Choose a smaller part of the screen.')
  return { mime, ...size, data }
}

/** The pictures of one message: none, or up to MAX_PICTURES. */
export function parsePictures(value: unknown): Picture[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new PictureError('Pictures must be a list.')
  if (value.length > MAX_PICTURES)
    throw new PictureError(`At most ${MAX_PICTURES} pictures in one message.`)
  return value.map(parsePicture)
}

/** What a model is told in place of a picture it can't be given. */
export function pictureNote(p: PictureRef): string {
  return `[The user attached a ${p.width}×${p.height} picture here; it isn't included in this step.]`
}

/** What a model is told in place of a screenshot that is no longer sent (decisions §89.7). */
export function screenshotNote(p: PictureRef): string {
  return `[An earlier ${p.width}×${p.height} screenshot was here; it is no longer included. Take a new one if you need to see the screen.]`
}

/** The ids of the latest pictures in a conversation: only these are sent to the model. */
export function latestPictures(messages: ChatMessage[], count = MAX_PICTURES): string[] {
  const ids: string[] = []
  for (let i = messages.length - 1; i >= 0 && ids.length < count; i--) {
    const m = messages[i]
    if (m.role === 'assistant' || !m.pictures) continue
    for (let j = m.pictures.length - 1; j >= 0 && ids.length < count; j--)
      ids.push(m.pictures[j].id)
  }
  return ids
}
