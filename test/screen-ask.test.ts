// Ask about the screen (decisions §80): the picture checks, the three ways a
// picture reaches a model, the local API end to end, and the overlay's and
// shortcut's plain parts (the Electron glue itself needs a display).
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

import type { Engine } from '../src/engine/lib/engine'
import { toAnthropic } from '../src/engine/lib/anthropic'
import { toHistory } from '../src/engine/lib/llama'
import { toWire } from '../src/engine/lib/openrouter'
import {
  latestPictures,
  MAX_PICTURE_BYTES,
  parsePicture,
  parsePictures,
  PictureError
} from '../src/engine/lib/pictures'
import {
  changeScreenAsk,
  DEFAULT_SCREEN_ASK,
  isCropDataUrl,
  readScreenAsk,
  writeScreenAsk
} from '../src/main/lib/screen-ask-settings'
import { clampRect, outputSize, rectBetween, toPicture } from '../src/shared/crop'
import type { ChatMessage, PictureRef, TaskDetail } from '../src/shared/protocol'
import {
  DEFAULT_SCREEN_SHORTCUT,
  isScreenShortcut,
  shortcutFromKeys,
  shortcutLabel
} from '../src/shared/shortcut'
import { call, MODEL, scripted, tempFolder, testEngine, until } from './helpers'

/** The start of a PNG: enough for the size check, and what a model's fake gets. */
function png(width: number, height: number): Buffer {
  const out = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(out, 0)
  out.writeUInt32BE(13, 8)
  out.write('IHDR', 12, 'latin1')
  out.writeUInt32BE(width, 16)
  out.writeUInt32BE(height, 20)
  return out
}

/** The start of a JPEG: SOI, an APP0 segment, then a baseline frame header. */
function jpeg(width: number, height: number): Buffer {
  const app0 = Buffer.from([
    0xff,
    0xe0,
    0x00,
    0x10,
    ...Buffer.from('JFIF\0'),
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0
  ])
  const sof = Buffer.alloc(19)
  sof.writeUInt16BE(0xffc0, 0)
  sof.writeUInt16BE(17, 2)
  sof[4] = 8
  sof.writeUInt16BE(height, 5)
  sof.writeUInt16BE(width, 7)
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof])
}

const dataUrl = (mime: string, data: Buffer): string =>
  `data:${mime};base64,${data.toString('base64')}`

describe('picture checks', () => {
  it('reads the size from a PNG and a JPEG', () => {
    expect(parsePicture(dataUrl('image/png', png(640, 480)))).toMatchObject({
      mime: 'image/png',
      width: 640,
      height: 480
    })
    expect(parsePicture(dataUrl('image/jpeg', jpeg(1200, 700)))).toMatchObject({
      mime: 'image/jpeg',
      width: 1200,
      height: 700
    })
  })

  it('refuses what isn’t a PNG or JPEG, or is too big', () => {
    expect(() => parsePicture('https://example.com/a.png')).toThrow(PictureError)
    expect(() => parsePicture(dataUrl('image/gif', Buffer.from('GIF89a')))).toThrow(PictureError)
    // Says PNG, isn't one.
    expect(() => parsePicture(dataUrl('image/png', jpeg(10, 10)))).toThrow(PictureError)
    expect(() => parsePicture(dataUrl('image/png', png(5000, 10)))).toThrow(/too big/)
    const huge = Buffer.concat([png(10, 10), Buffer.alloc(MAX_PICTURE_BYTES)])
    expect(() => parsePicture(dataUrl('image/png', huge))).toThrow(/too big/)
    expect(() => parsePictures(Array(4).fill(dataUrl('image/png', png(1, 1))))).toThrow(/At most 3/)
    expect(parsePictures(undefined)).toEqual([])
  })

  it('sends only the latest three pictures of a conversation', () => {
    const ref = (id: string): PictureRef => ({ id, mime: 'image/png', width: 1, height: 1 })
    const messages: ChatMessage[] = [
      { role: 'user', text: 'a', pictures: [ref('1'), ref('2')] },
      { role: 'assistant', text: 'ok' },
      { role: 'user', text: 'b', pictures: [ref('3'), ref('4')] }
    ]
    expect(latestPictures(messages)).toEqual(['4', '3', '2'])
  })
})

describe('pictures to each kind of model', () => {
  const ref: PictureRef = { id: 'p1', mime: 'image/png', width: 800, height: 600 }
  const gone: PictureRef = { id: 'p2', mime: 'image/jpeg', width: 10, height: 10 }
  const messages: ChatMessage[] = [{ role: 'user', text: 'What is this?', pictures: [ref, gone] }]

  it('OpenRouter, OpenAI and Google: text first, then image_url parts', () => {
    const wire = toWire('system', messages, { p1: 'AAAA' })
    expect(wire[1]).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: 'What is this?' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
        { type: 'text', text: expect.stringContaining('10×10 picture') }
      ]
    })
  })

  it('Anthropic: base64 image blocks', () => {
    const out = toAnthropic(messages, undefined, { p1: 'AAAA' })
    expect(out[0].content).toEqual([
      { type: 'text', text: 'What is this?' },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
      { type: 'text', text: expect.stringContaining("isn't included") }
    ])
  })

  it('a local model is told a picture is there, and that it can’t see it', () => {
    const history = toHistory('system', messages)
    expect(history[1]).toMatchObject({ type: 'user' })
    expect((history[1] as { text: string }).text).toMatch(/800×600 picture; this model can't see/)
  })
})

let engine: Engine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

async function finished(taskId: string): Promise<TaskDetail> {
  await until(() => !engine!.parts.runtime.isRunning(taskId))
  return (await call(engine!, 'GET', `/v1/tasks/${taskId}`)).body
}

describe('pictures through the local API', () => {
  it('keeps the picture with the task, sends it to the model, and shows it in the chat', async () => {
    const or = scripted([{ text: 'A login form.' }, { text: 'Still a login form.' }])
    engine = await testEngine({ fetch: or.fetch })
    const picture = dataUrl('image/png', png(320, 200))
    const { status, body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'What is this?',
      model: MODEL,
      pictures: [picture]
    })
    expect(status).toBe(200)
    const done = await finished(body.task.id)
    const sent = done.messages[0].message
    expect(sent).toMatchObject({
      role: 'user',
      text: 'What is this?',
      pictures: [{ mime: 'image/png', width: 320, height: 200 }]
    })
    // The model got the picture itself, not only its id.
    const user = (or.requests[0].body.messages as { role: string; content: unknown }[])[1]
    expect(user.content).toEqual([
      { type: 'text', text: 'What is this?' },
      { type: 'image_url', image_url: { url: picture } }
    ])
    // The chat shows it from the laptop's database.
    const id = sent.role === 'user' ? sent.pictures![0].id : ''
    const shown = await call(engine, 'GET', `/v1/tasks/${body.task.id}/picture?id=${id}`)
    expect(shown.body).toEqual({ dataUrl: picture })
    expect((await call(engine, 'GET', `/v1/tasks/${body.task.id}/picture?id=nope`)).status).toBe(
      404
    )

    // A picture with no words, in the same task.
    await call(engine, 'POST', `/v1/tasks/${body.task.id}/messages`, {
      text: '',
      pictures: [dataUrl('image/jpeg', jpeg(100, 50))]
    })
    const again = await finished(body.task.id)
    expect(again.messages[2].message).toMatchObject({
      text: 'Here is part of my screen.',
      pictures: [{ mime: 'image/jpeg', width: 100, height: 50 }]
    })
    // Both pictures went with the second call: the earlier one is still among the latest three.
    const second = JSON.stringify(or.requests[1].body.messages)
    expect(second.match(/"type":"image_url"/g)).toHaveLength(2)
  })

  it('refuses pictures for a local model, a model that can’t see, and bad pictures', async () => {
    const or = scripted([{ text: 'ok' }])
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).endsWith('/models')
        ? Response.json({
            data: [
              {
                id: 'test/blind',
                pricing: { prompt: '0.000001', completion: '0.000001' },
                supported_parameters: ['tools'],
                architecture: { input_modalities: ['text'] }
              }
            ]
          })
        : or.fetch(input, init)) as typeof globalThis.fetch
    engine = await testEngine({ fetch })
    const picture = dataUrl('image/png', png(10, 10))
    const local = await call(engine, 'POST', '/v1/tasks', {
      text: 'What is this?',
      model: 'local:some-model',
      pictures: [picture]
    })
    expect(local.status).toBe(400)
    expect(local.body.message).toMatch(/Local models can’t see pictures/)
    const blind = await call(engine, 'POST', '/v1/tasks', {
      text: 'What is this?',
      model: 'openrouter:test/blind',
      pictures: [picture]
    })
    expect(blind.status).toBe(400)
    expect(blind.body.message).toMatch(/can’t see pictures/)
    const bad = await call(engine, 'POST', '/v1/tasks', {
      text: 'What is this?',
      model: MODEL,
      pictures: ['data:image/png;base64,AAAA']
    })
    expect(bad.status).toBe(400)
    // Nothing was started for any of them.
    expect(or.requests).toHaveLength(0)
    expect((await call(engine, 'GET', '/v1/state')).body.tasks).toHaveLength(0)
  })
})

describe('the shortcut', () => {
  it('takes modifiers and one key, and not Shift alone', () => {
    expect(isScreenShortcut(DEFAULT_SCREEN_SHORTCUT)).toBe(true)
    expect(isScreenShortcut('Alt+Shift+S')).toBe(true)
    expect(isScreenShortcut('CommandOrControl+F5')).toBe(true)
    expect(isScreenShortcut('Shift+S')).toBe(false)
    expect(isScreenShortcut('S')).toBe(false)
    expect(isScreenShortcut('Alt+Alt+S')).toBe(false)
    expect(isScreenShortcut('Alt+S+T')).toBe(false)
    expect(isScreenShortcut('Alt++')).toBe(false)
    expect(isScreenShortcut('Hyper+S')).toBe(false)
  })

  it('is recorded from a key press, Ctrl on Windows and ⌘ on a Mac', () => {
    const press = { code: 'KeyS', ctrlKey: true, metaKey: false, altKey: false, shiftKey: true }
    expect(shortcutFromKeys(press, false)).toBe('CommandOrControl+Shift+S')
    expect(shortcutFromKeys({ ...press, ctrlKey: false, metaKey: true }, true)).toBe(
      'CommandOrControl+Shift+S'
    )
    expect(shortcutFromKeys({ ...press, ctrlKey: false }, false)).toBeNull()
    expect(shortcutFromKeys({ ...press, code: 'ShiftLeft' }, false)).toBeNull()
    expect(shortcutLabel(DEFAULT_SCREEN_SHORTCUT, false)).toBe('Ctrl + Shift + Space')
    expect(shortcutLabel(DEFAULT_SCREEN_SHORTCUT, true)).toBe('⌘ + Shift + Space')
  })

  it('keeps its settings in a file, and a broken file means the defaults', () => {
    const dir = tempFolder()
    expect(readScreenAsk(dir)).toEqual(DEFAULT_SCREEN_ASK)
    const next = changeScreenAsk(DEFAULT_SCREEN_ASK, { shortcut: 'Alt+Shift+S' })
    expect(next).toEqual({ on: true, shortcut: 'Alt+Shift+S' })
    writeScreenAsk(dir, next as typeof DEFAULT_SCREEN_ASK)
    expect(readScreenAsk(dir)).toEqual({ on: true, shortcut: 'Alt+Shift+S' })
    expect(changeScreenAsk(DEFAULT_SCREEN_ASK, { shortcut: 'Shift+S' })).toHaveProperty('error')
    expect(changeScreenAsk(DEFAULT_SCREEN_ASK, { on: 'yes' })).toHaveProperty('error')
    expect(changeScreenAsk(DEFAULT_SCREEN_ASK, { on: false })).toEqual({
      on: false,
      shortcut: DEFAULT_SCREEN_SHORTCUT
    })
  })

  it('hands on only PNG or JPEG data URLs from the overlay', () => {
    expect(isCropDataUrl(dataUrl('image/png', png(1, 1)))).toBe(true)
    expect(isCropDataUrl('data:image/svg+xml;base64,AAAA')).toBe(false)
    expect(isCropDataUrl('file:///etc/passwd')).toBe(false)
    expect(isCropDataUrl(`data:image/png;base64,${'A'.repeat(2_600_000)}`)).toBe(false)
  })
})

describe('the overlay’s crop', () => {
  it('turns a drag in window points into the picture’s pixels', () => {
    const drag = rectBetween({ x: 300, y: 200 }, { x: 100, y: 50 })
    expect(drag).toEqual({ x: 100, y: 50, width: 200, height: 150 })
    expect(clampRect({ x: -10, y: 10, width: 50, height: 2000 }, 1000, 800)).toEqual({
      x: 0,
      y: 10,
      width: 40,
      height: 790
    })
    // A display at 150%: one point is 1.5 pixels.
    expect(toPicture(drag, 1.5, 1.5)).toEqual({ x: 150, y: 75, width: 300, height: 225 })
  })

  it('scales a big crop down to 2000 pixels on its longest side', () => {
    expect(outputSize(1200, 800)).toEqual({ width: 1200, height: 800 })
    expect(outputSize(3840, 2160)).toEqual({ width: 2000, height: 1125 })
    expect(outputSize(500, 4000)).toEqual({ width: 250, height: 2000 })
  })
})

describe('the overlay window', () => {
  const root = join(__dirname, '..')
  const read = (path: string): string => readFileSync(join(root, path), 'utf8')

  it('has the window’s locked-down settings and only four calls', () => {
    const main = read('src/main/lib/screen-ask.ts')
    expect(main).toContain('webPreferences: windowWebPreferences(deps.overlayPreload)')
    // Its answers come only from the overlay window itself.
    expect(main.match(/fromOverlay\(event\)/g)).toHaveLength(4)
    const preload = read('src/preload/overlay.ts')
    expect(preload.match(/ipcRenderer\.invoke\('/g)).toHaveLength(4)
    expect(preload).not.toMatch(/ipcRenderer\.(send|on)\(/)
  })

  it('has a page with no network', () => {
    const html = read('src/renderer/overlay.html')
    expect(html).toContain("default-src 'none'")
    expect(html).toContain('img-src data:')
    expect(html).not.toMatch(/https?:\/\//)
  })
})
