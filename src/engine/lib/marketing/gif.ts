/**
 * A GIF writer of our own (GIF89a; decisions §117.3): no library, no FFmpeg.
 *
 * One palette of 255 colours for the whole file, found by median cut over the
 * colours of sampled frames, and one colour kept for "the same as before": a
 * frame holds only the box of pixels that changed since the last, which is
 * most of the saving for a video whose ground stays still. Loops for ever.
 *
 * `gifEncoder` is self-contained on purpose: the engine sends it to its
 * drawing page as text, so it may use nothing from outside its own body.
 */
export interface GifEncoder {
  /** Count a frame's colours towards the palette. Call for some frames, before the first `add`. */
  sample(rgba: Uint8Array | Uint8ClampedArray): void
  /** Add the next frame: `width * height * 4` bytes, red, green, blue, alpha. */
  add(rgba: Uint8Array | Uint8ClampedArray): void
  /** The parts of the file written since the last call; the last one after `finish`. */
  take(): Uint8Array[]
  finish(): void
  frames(): number
}

export function gifEncoder(width: number, height: number, fps: number): GifEncoder {
  const CLEAR = 255
  const pixels = width * height
  /** How often each colour was seen, with 5 bits a channel. */
  const seen = new Uint32Array(32768)
  /** A colour's place in the palette, or -1 when not worked out yet. */
  const place = new Int16Array(32768).fill(-1)
  let palette: Uint8Array | null = null
  let colours = 0
  let before: Uint8Array | null = null
  let count = 0
  let done = false
  const parts: Uint8Array[] = []

  let buffer = new Uint8Array(1 << 16)
  let at = 0
  const room = (n: number): void => {
    if (at + n <= buffer.length) return
    const next = new Uint8Array(Math.max(buffer.length * 2, at + n))
    next.set(buffer.subarray(0, at))
    buffer = next
  }
  const byte = (v: number): void => {
    room(1)
    buffer[at++] = v & 255
  }
  const word = (v: number): void => {
    byte(v)
    byte(v >> 8)
  }
  const flush = (): void => {
    if (at) parts.push(buffer.slice(0, at))
    at = 0
  }

  const count5 = (rgba: Uint8Array | Uint8ClampedArray): void => {
    for (let i = 0; i < pixels * 4; i += 4)
      seen[((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3)]++
  }

  /** Median cut: boxes of colours split along their longest side until there are 255. */
  const build = (): void => {
    const list: number[] = []
    for (let c = 0; c < 32768; c++) if (seen[c]) list.push(c)
    if (!list.length) list.push(0)
    type Box = { from: number; to: number; side: number; span: number; weight: number }
    const channel = (c: number, side: number): number =>
      (c >> (side === 0 ? 10 : side === 1 ? 5 : 0)) & 31
    const measure = (from: number, to: number): Box => {
      const lo = [31, 31, 31]
      const hi = [0, 0, 0]
      let weight = 0
      for (let i = from; i < to; i++) {
        const c = list[i]
        weight += seen[c] || 1
        for (let s = 0; s < 3; s++) {
          const v = channel(c, s)
          if (v < lo[s]) lo[s] = v
          if (v > hi[s]) hi[s] = v
        }
      }
      // Green counts most to the eye, then red, then blue.
      const spans = [(hi[0] - lo[0]) * 1.2, (hi[1] - lo[1]) * 1.6, hi[2] - lo[2]]
      const side = spans[1] >= spans[0] && spans[1] >= spans[2] ? 1 : spans[0] >= spans[2] ? 0 : 2
      return { from, to, side, span: spans[side], weight }
    }
    const boxes: Box[] = [measure(0, list.length)]
    while (boxes.length < CLEAR) {
      let pick = -1
      let best = 0
      boxes.forEach((box, i) => {
        // A wide box with many pixels in it is where a split helps most.
        const score = box.to - box.from > 1 ? box.span * Math.sqrt(box.weight) : 0
        if (score > best) {
          best = score
          pick = i
        }
      })
      if (pick < 0) break
      const box = boxes[pick]
      const slice = list
        .slice(box.from, box.to)
        .sort((a, b) => channel(a, box.side) - channel(b, box.side))
      for (let i = 0; i < slice.length; i++) list[box.from + i] = slice[i]
      // Cut where half the pixels are on each side, never leaving a side empty.
      let half = 0
      let cut = box.from + 1
      for (let i = box.from; i < box.to - 1; i++) {
        half += seen[list[i]] || 1
        cut = i + 1
        if (half * 2 >= box.weight) break
      }
      boxes.splice(pick, 1, measure(box.from, cut), measure(cut, box.to))
    }
    colours = boxes.length
    palette = new Uint8Array(256 * 3)
    boxes.forEach((box, n) => {
      let r = 0
      let g = 0
      let b = 0
      let weight = 0
      for (let i = box.from; i < box.to; i++) {
        const c = list[i]
        const w = seen[c] || 1
        r += channel(c, 0) * w
        g += channel(c, 1) * w
        b += channel(c, 2) * w
        weight += w
        place[c] = n
      }
      const wide = (v: number): number => {
        const five = Math.round(v / weight)
        return (five << 3) | (five >> 2)
      }
      palette![n * 3] = wide(r)
      palette![n * 3 + 1] = wide(g)
      palette![n * 3 + 2] = wide(b)
    })
  }

  /** The palette's nearest colour to one that was never sampled. */
  const nearest = (c: number): number => {
    const r = (((c >> 10) & 31) << 3) | 4
    const g = (((c >> 5) & 31) << 3) | 4
    const b = ((c & 31) << 3) | 4
    let best = 0
    let least = Infinity
    for (let n = 0; n < colours; n++) {
      const dr = palette![n * 3] - r
      const dg = palette![n * 3 + 1] - g
      const db = palette![n * 3 + 2] - b
      const d = dr * dr * 1.2 + dg * dg * 1.6 + db * db
      if (d < least) {
        least = d
        best = n
      }
    }
    return best
  }

  const head = (): void => {
    for (const ch of 'GIF89a') byte(ch.charCodeAt(0))
    word(width)
    word(height)
    // A palette of 256 colours for the whole file.
    byte(0xf7)
    byte(0)
    byte(0)
    room(768)
    buffer.set(palette!, at)
    at += 768
    // Play it again, for ever (the NETSCAPE2.0 block).
    byte(0x21)
    byte(0xff)
    byte(11)
    for (const ch of 'NETSCAPE2.0') byte(ch.charCodeAt(0))
    byte(3)
    byte(1)
    word(0)
    byte(0)
  }

  // ------------------------------------------------------------------ LZW
  const SLOTS = 16384
  const keys = new Int32Array(SLOTS)
  const codes = new Int16Array(SLOTS)
  const pack = (data: Uint8Array): void => {
    const clear = 256
    const end = 257
    let size = 9
    let next = 258
    let bits = 0
    let held = 0
    let block = at
    const open = (): void => {
      room(256)
      block = at
      at++
    }
    const shut = (): void => {
      buffer[block] = at - block - 1
    }
    const emit = (code: number): void => {
      held |= code << bits
      bits += size
      while (bits >= 8) {
        if (at - block - 1 === 255) {
          shut()
          open()
        }
        buffer[at++] = held & 255
        held >>>= 8
        bits -= 8
      }
    }
    byte(8)
    open()
    keys.fill(-1)
    emit(clear)
    let prefix = data[0]
    for (let i = 1; i < data.length; i++) {
      const c = data[i]
      const key = (prefix << 8) | c
      let slot = (Math.imul(key, 0x9e3779b1) >>> 18) & (SLOTS - 1)
      while (keys[slot] !== -1 && keys[slot] !== key) slot = (slot + 1) & (SLOTS - 1)
      if (keys[slot] === key) {
        prefix = codes[slot]
        continue
      }
      emit(prefix)
      if (next === 4096) {
        emit(clear)
        keys.fill(-1)
        size = 9
        next = 258
      } else {
        if (next >= 1 << size) size++
        keys[slot] = key
        codes[slot] = next++
      }
      prefix = c
    }
    emit(prefix)
    emit(end)
    if (bits > 0) {
      if (at - block - 1 === 255) {
        shut()
        open()
      }
      buffer[at++] = held & 255
    }
    shut()
    // An empty block left open by a full one is the end mark itself.
    if (buffer[block] !== 0) byte(0)
  }

  return {
    sample(rgba) {
      if (!palette) count5(rgba)
    },
    add(rgba) {
      if (done) return
      if (!palette) {
        // Nobody sampled: the first frame's colours are the palette's.
        let any = false
        for (let c = 0; c < 32768 && !any; c++) any = seen[c] > 0
        if (!any) count5(rgba)
        build()
        head()
      }
      const now = new Uint8Array(pixels)
      for (let i = 0, p = 0; p < pixels; i += 4, p++) {
        const c = ((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3)
        let n = place[c]
        if (n < 0) n = place[c] = nearest(c)
        now[p] = n
      }
      // Only the box that changed is written, and inside it what stayed is see-through.
      let left = 0
      let top = 0
      let right = width - 1
      let bottom = height - 1
      let data = now
      if (before) {
        left = width
        top = height
        right = -1
        bottom = -1
        for (let y = 0, p = 0; y < height; y++)
          for (let x = 0; x < width; x++, p++)
            if (now[p] !== before[p]) {
              if (x < left) left = x
              if (x > right) right = x
              if (y < top) top = y
              if (y > bottom) bottom = y
            }
        if (right < 0) left = top = right = bottom = 0
        const w = right - left + 1
        const h = bottom - top + 1
        data = new Uint8Array(w * h)
        for (let y = 0, q = 0; y < h; y++)
          for (let x = 0, p = (top + y) * width + left; x < w; x++, p++, q++)
            data[q] = now[p] === before[p] ? CLEAR : now[p]
      }
      // Hundredths of a second, spread so the whole keeps time (15 a second is 7, 7, 6).
      const delay = Math.round(((count + 1) * 100) / fps) - Math.round((count * 100) / fps)
      byte(0x21)
      byte(0xf9)
      byte(4)
      byte(before ? 0x05 : 0x04)
      word(Math.max(2, delay))
      byte(CLEAR)
      byte(0)
      byte(0x2c)
      word(left)
      word(top)
      word(right - left + 1)
      word(bottom - top + 1)
      byte(0)
      pack(data)
      before = now
      count++
      flush()
    },
    take() {
      return parts.splice(0)
    },
    finish() {
      if (done) return
      done = true
      if (!palette) {
        build()
        head()
      }
      byte(0x3b)
      flush()
    },
    frames: () => count
  }
}

/** A whole GIF from frames already in hand (tests, and small pictures). */
export function writeGif(
  frames: (Uint8Array | Uint8ClampedArray)[],
  width: number,
  height: number,
  fps: number
): Buffer {
  const encoder = gifEncoder(width, height, fps)
  for (const frame of frames) encoder.sample(frame)
  for (const frame of frames) encoder.add(frame)
  encoder.finish()
  return Buffer.concat(encoder.take())
}
