// The overlay Titan draws on while a task uses desktop apps (decisions §92.3): what may be
// drawn, how the window is made, and that it is only ever shown without focus. What the
// real window does on a real screen is proven by `pnpm check:overlay`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron'
import { describe, expect, it } from 'vitest'

import { startComputerOverlay, type PageScene } from '../src/main/lib/computer-overlay'
import { overlayWindowOptions } from '../src/main/lib/overlay-window'
import {
  isEmptyScene,
  mapScene,
  MAX_MARKS,
  MAX_MARK_TEXT,
  readScene,
  sceneAnchor
} from '../src/shared/screen-overlay'

/** A window that records everything asked of it. */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- a fake: its shape is what it returns
function fakeWindow(options: BrowserWindowConstructorOptions) {
  const calls: string[] = []
  const sent: (PageScene | null)[] = []
  const handlers = new Map<string, (...args: unknown[]) => void>()
  const state = { visible: false, destroyed: false, bounds: { x: 0, y: 0, width: 0, height: 0 } }
  const note =
    (name: string) =>
    (...args: unknown[]): void => {
      calls.push(`${name}(${args.map((a) => JSON.stringify(a)).join(',')})`)
    }
  const window = {
    options,
    calls,
    sent,
    state,
    handlers,
    setIgnoreMouseEvents: note('setIgnoreMouseEvents'),
    setContentProtection: note('setContentProtection'),
    setFocusable: note('setFocusable'),
    setAlwaysOnTop: note('setAlwaysOnTop'),
    setMenu: note('setMenu'),
    blur: note('blur'),
    focus: note('focus'),
    show: () => {
      calls.push('show()')
      state.visible = true
    },
    showInactive: () => {
      calls.push('showInactive()')
      state.visible = true
    },
    hide: () => {
      calls.push('hide()')
      state.visible = false
    },
    destroy: () => {
      calls.push('destroy()')
      state.destroyed = true
    },
    setBounds: (bounds: typeof state.bounds) => {
      state.bounds = bounds
    },
    isVisible: () => state.visible,
    isDestroyed: () => state.destroyed,
    on: (event: string, handler: (...args: unknown[]) => void) => {
      handlers.set(event, handler)
    },
    loadURL: (url: string) => {
      calls.push(`loadURL(${url})`)
      return Promise.resolve()
    },
    webContents: {
      send: (channel: string, scene: PageScene | null) => {
        expect(channel).toBe('screenOverlay:scene')
        sent.push(scene)
      },
      once: (event: string, handler: (...args: unknown[]) => void) => {
        handlers.set(`page:${event}`, handler)
      },
      on: (event: string, handler: (...args: unknown[]) => void) => {
        handlers.set(`page:${event}`, handler)
      },
      setWindowOpenHandler: (handler: () => { action: string }) => {
        expect(handler()).toEqual({ action: 'deny' })
      }
    }
  }
  return window
}

type Fake = ReturnType<typeof fakeWindow>

/** Two screens side by side: 1.5 times scaled on the left, unscaled on the right. */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- a fake: its shape is what it returns
function desk() {
  const made: Fake[] = []
  const left = { id: 1, bounds: { x: 0, y: 0, width: 1000, height: 600 } }
  const right = { id: 2, bounds: { x: 1000, y: 0, width: 800, height: 600 } }
  const overlay = startComputerOverlay({
    webPreferences: { sandbox: true },
    url: 'titan117://app/screen-overlay.html',
    create: (options) => {
      const window = fakeWindow(options)
      made.push(window)
      return window as unknown as BrowserWindow
    },
    // The left screen is 1500 pixels wide and shown as 1000 points.
    toPoints: (p) => (p.x < 1500 ? { x: p.x / 1.5, y: p.y / 1.5 } : { x: p.x - 500, y: p.y }),
    displayAt: (p) => (p.x < 1000 ? left : right),
    pointer: () => ({ x: 300, y: 200 })
  })
  const loaded = (window: Fake): void => window.handlers.get('page:did-finish-load')?.()
  return { overlay, made, loaded, left, right }
}

const box = (x: number, y: number): Record<string, unknown> => ({
  kind: 'box',
  id: 'a',
  rect: { x, y, width: 150, height: 60 },
  text: 'Here'
})

describe('what may be drawn', () => {
  it('keeps what it knows and drops everything else', () => {
    const scene = readScene({
      companion: { state: 'working', at: { x: 10.4, y: 20.6 }, text: 'Typing the address' },
      marks: [
        box(1, 2),
        { kind: 'arrow', id: 'b', from: { x: 1, y: 1 }, to: { x: 9, y: 9 } },
        { kind: 'step', id: 'c', at: { x: 5, y: 5 }, n: 2, text: 'Then this' },
        { kind: 'label', id: 'd', at: { x: 5, y: 5 }, text: 'Save' },
        { kind: 'card', id: 'e', title: 'How', text: 'Press Save.' },
        { kind: 'script', id: 'f', text: '<script>' },
        { kind: 'box', id: 'g', rect: { x: 'a', y: 0, width: 1, height: 1 } },
        { kind: 'box', id: 'h', rect: { x: 0, y: 0, width: 0, height: 5 } },
        { kind: 'step', id: 'i', at: { x: 1, y: 1 }, n: 0 },
        { kind: 'label', id: 'j', at: { x: 1, y: 1 } },
        { kind: 'box', rect: { x: 0, y: 0, width: 5, height: 5 } },
        { kind: 'box', id: 'a', rect: { x: 0, y: 0, width: 5, height: 5 } },
        null,
        'click 1 2'
      ],
      act: 'click'
    })
    expect(scene.companion).toEqual({
      state: 'working',
      at: { x: 10, y: 21 },
      text: 'Typing the address'
    })
    expect(scene.marks.map((m) => `${m.kind}:${m.id}`)).toEqual([
      'box:a',
      'arrow:b',
      'step:c',
      'label:d',
      'card:e'
    ])
    expect(Object.keys(scene)).toEqual(['companion', 'marks'])
  })

  it('never draws more than the limit, or longer text than a mark holds', () => {
    const many = Array.from({ length: 500 }, (_, n) => ({
      kind: 'label',
      id: `m${n}`,
      at: { x: n, y: n },
      text: 'x'.repeat(5000)
    }))
    const scene = readScene({ marks: many })
    expect(scene.marks).toHaveLength(MAX_MARKS)
    const [first] = scene.marks
    expect(first?.kind === 'label' && first.text.length).toBe(MAX_MARK_TEXT)
  })

  it('takes control characters out of text', () => {
    const scene = readScene({
      marks: [
        { kind: 'label', id: 'a', at: { x: 1, y: 1 }, text: 'Save\u0000\u0007\u001b[31m now' }
      ]
    })
    expect(scene.marks[0]).toMatchObject({ text: 'Save   [31m now' })
  })

  it('knows no companion state it was not taught, and no point that is not a number', () => {
    expect(readScene({ companion: { state: 'clicking' } }).companion).toBeNull()
    expect(
      readScene({ companion: { state: 'done', at: { x: Infinity, y: 1 } } }).companion
    ).toEqual({ state: 'done' })
    expect(readScene({ companion: { state: 'done', at: { x: 1e9, y: 1 } } }).companion).toEqual({
      state: 'done'
    })
    expect(readScene(null)).toEqual({ companion: null, marks: [] })
    expect(readScene('clear')).toEqual({ companion: null, marks: [] })
    expect(isEmptyScene(readScene({ marks: 'all' }))).toBe(true)
  })

  it('moves every point of a scene, and keeps a box a box', () => {
    const scene = readScene({
      companion: { state: 'thinking', at: { x: 30, y: 60 } },
      marks: [
        box(300, 150),
        { kind: 'arrow', id: 'b', from: { x: 0, y: 0 }, to: { x: 30, y: 30 } },
        { kind: 'card', id: 'c', text: 'No spot' }
      ]
    })
    const half = mapScene(scene, (p) => ({ x: p.x / 3, y: p.y / 3 }))
    expect(half.companion?.at).toEqual({ x: 10, y: 20 })
    expect(half.marks[0]).toMatchObject({ rect: { x: 100, y: 50, width: 50, height: 20 } })
    expect(half.marks[1]).toMatchObject({ from: { x: 0, y: 0 }, to: { x: 10, y: 10 } })
    expect(half.marks[2]).toEqual({ kind: 'card', id: 'c', text: 'No spot' })
    expect(sceneAnchor(scene)).toEqual({ x: 30, y: 60 })
    expect(sceneAnchor(readScene({ marks: [box(300, 150)] }))).toEqual({ x: 375, y: 180 })
    expect(sceneAnchor(readScene({ marks: [{ kind: 'card', id: 'c', text: 'x' }] }))).toBeNull()
  })
})

describe('the overlay window', () => {
  it('is made see-through, without a frame, never focusable and out of the taskbar', () => {
    const options = overlayWindowOptions(
      { x: 0, y: 0, width: 1000, height: 600 },
      { sandbox: true, contextIsolation: true, spellcheck: true }
    )
    expect(options).toMatchObject({
      x: 0,
      y: 0,
      width: 1000,
      height: 600,
      show: false,
      frame: false,
      transparent: true,
      focusable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      resizable: false,
      movable: false,
      hasShadow: false
    })
    expect(options.webPreferences).toMatchObject({ sandbox: true, contextIsolation: true })
  })

  it('stands alone: the real-screen check opens it from this one file', () => {
    const source = readFileSync(
      join(__dirname, '..', 'src', 'main', 'lib', 'overlay-window.ts'),
      'utf8'
    )
    const imports = source.split('\n').filter((line) => /^import /.test(line))
    expect(imports.every((line) => line.startsWith('import type '))).toBe(true)
    // It has no way to show itself with the focus, or to take it.
    expect(source).not.toMatch(/\.show\(\)|\.focus\(\)|\.moveTop\(\)|setFocusable\(true\)/)
    expect(source).not.toMatch(/setIgnoreMouseEvents\(false|setContentProtection\(false/)
  })

  it('is not made until there is something to draw', () => {
    const { overlay, made } = desk()
    overlay.show({ companion: null, marks: [] })
    overlay.show(null)
    expect(made).toHaveLength(0)
    expect(overlay.window()).toBeNull()
  })

  it('is shown without focus, click-through and left out of pictures, before it is seen', () => {
    const { overlay, made, loaded } = desk()
    overlay.show({ marks: [box(300, 150)] })
    const [window] = made
    expect(window).toBeDefined()
    // Nothing is shown before the page can draw.
    expect(window!.state.visible).toBe(false)
    loaded(window!)
    expect(window!.state.visible).toBe(true)
    const calls = window!.calls
    const shown = calls.indexOf('showInactive()')
    expect(shown).toBeGreaterThan(-1)
    for (const guard of [
      'setIgnoreMouseEvents(true)',
      'setContentProtection(true)',
      'setFocusable(false)',
      'setAlwaysOnTop(true,"screen-saver")'
    ]) {
      const at = calls.indexOf(guard)
      expect(at, guard).toBeGreaterThan(-1)
      expect(at, guard).toBeLessThan(shown)
    }
    expect(calls).not.toContain('show()')
    expect(calls.some((c) => c.startsWith('focus('))).toBe(false)
    expect(calls.some((c) => /\((false|true,\{)/.test(c) && c.startsWith('setIgnoreMouse'))).toBe(
      false
    )
    expect(calls).not.toContain('setContentProtection(false)')
  })

  it('gives the focus straight back, should Windows hand it over', () => {
    const { overlay, made, loaded } = desk()
    overlay.show({ marks: [box(300, 150)] })
    loaded(made[0]!)
    made[0]!.handlers.get('focus')?.()
    expect(made[0]!.calls).toContain('blur()')
  })

  it("hands the page the scene in the page's own points", () => {
    const { overlay, made, loaded } = desk()
    // A box at pixel 300,150 on the left screen (1.5 times scaled): point 200,100.
    overlay.show({
      marks: [box(300, 150)],
      companion: { state: 'working', at: { x: 600, y: 300 } }
    })
    loaded(made[0]!)
    expect(made[0]!.state.bounds).toEqual({ x: 0, y: 0, width: 1000, height: 600 })
    expect(made[0]!.sent.at(-1)).toEqual({
      companion: { state: 'working', at: { x: 400, y: 200 } },
      marks: [
        { kind: 'box', id: 'a', rect: { x: 200, y: 100, width: 100, height: 40 }, text: 'Here' }
      ],
      pointer: { x: 300, y: 200 }
    })
  })

  it('moves to the screen the scene is about', () => {
    const { overlay, made, loaded, right } = desk()
    overlay.show({ marks: [box(300, 150)] })
    loaded(made[0]!)
    // Pixel 1700,100 is on the right screen, at point 1200,100: 200,100 on its page.
    overlay.show({ marks: [box(1700, 100)] })
    expect(made).toHaveLength(1)
    expect(made[0]!.state.bounds).toEqual(right.bounds)
    expect(made[0]!.sent.at(-1)?.marks[0]).toMatchObject({ rect: { x: 200, y: 100 } })
    expect(made[0]!.sent.at(-1)?.pointer).toEqual({ x: -700, y: 200 })
  })

  it('hides when there is nothing to draw, and the page forgets what it drew', () => {
    const { overlay, made, loaded } = desk()
    overlay.show({ marks: [box(300, 150)] })
    loaded(made[0]!)
    overlay.show({ marks: [] })
    expect(made[0]!.state.visible).toBe(false)
    expect(made[0]!.sent.at(-1)).toBeNull()
    // The same window is used again.
    overlay.show({ marks: [box(300, 150)] })
    expect(made).toHaveLength(1)
    expect(made[0]!.state.visible).toBe(true)
    expect(made[0]!.calls.filter((c) => c === 'show()')).toHaveLength(0)
  })

  it('shows only the latest scene when scenes arrive before the page has loaded', () => {
    const { overlay, made, loaded } = desk()
    overlay.show({ marks: [box(300, 150)] })
    overlay.show({ marks: [{ ...box(600, 300), id: 'later' }] })
    expect(made).toHaveLength(1)
    loaded(made[0]!)
    expect(made[0]!.sent).toHaveLength(1)
    expect(made[0]!.sent[0]?.marks[0]?.id).toBe('later')
    // Emptied before it loaded: never shown at all.
    const next = desk()
    next.overlay.show({ marks: [box(300, 150)] })
    next.overlay.show(null)
    next.loaded(next.made[0]!)
    expect(next.made[0]!.state.visible).toBe(false)
    expect(next.made[0]!.sent).toHaveLength(0)
  })

  it('keeps a companion with no spot of its own near the pointer, on whichever screen', () => {
    const made: Fake[] = []
    const ticks: (() => void)[] = []
    let stops = 0
    let pointer = { x: 300, y: 200 }
    const left = { id: 1, bounds: { x: 0, y: 0, width: 1000, height: 600 } }
    const right = { id: 2, bounds: { x: 1000, y: 0, width: 800, height: 600 } }
    const overlay = startComputerOverlay({
      webPreferences: {},
      url: 'titan117://app/screen-overlay.html',
      create: (options) => {
        const window = fakeWindow(options)
        made.push(window)
        return window as unknown as BrowserWindow
      },
      toPoints: (p) => p,
      displayAt: (p) => (p.x < 1000 ? left : right),
      pointer: () => pointer,
      every: (run) => {
        ticks.push(run)
        return () => void stops++
      }
    })
    const pointers: unknown[] = []
    overlay.show({ companion: { state: 'thinking' } })
    const window = made[0]!
    window.webContents.send = ((channel: string, value: unknown) => {
      if (channel === 'screenOverlay:pointer') pointers.push(value)
      else window.sent.push(value as PageScene | null)
    }) as typeof window.webContents.send
    window.handlers.get('page:did-finish-load')?.()
    expect(ticks).toHaveLength(1)
    // Not moved: nothing is said. Moved: the page is told where, in its own points.
    ticks[0]!()
    pointer = { x: 320, y: 210 }
    ticks[0]!()
    ticks[0]!()
    expect(pointers).toEqual([
      { x: 300, y: 200 },
      { x: 320, y: 210 }
    ])
    // Onto the other screen: the overlay goes there too.
    pointer = { x: 1200, y: 100 }
    ticks[0]!()
    expect(window.state.bounds).toEqual(right.bounds)
    expect(window.sent.at(-1)?.pointer).toEqual({ x: 200, y: 100 })
    // It has a spot now: the pointer is no longer followed.
    overlay.show({ companion: { state: 'working', at: { x: 50, y: 50 } } })
    expect(stops).toBe(1)
    // Idle sits out of the way, wherever the pointer is.
    overlay.show({ companion: { state: 'idle' } })
    expect(ticks).toHaveLength(1)
  })

  it('draws nothing more once stopped', () => {
    const { overlay, made, loaded } = desk()
    overlay.show({ marks: [box(300, 150)] })
    loaded(made[0]!)
    overlay.stop()
    expect(made[0]!.state.destroyed).toBe(true)
    overlay.show({ marks: [box(300, 150)] })
    expect(made).toHaveLength(1)
    expect(overlay.window()).toBeNull()
  })
})

describe('the overlay page', () => {
  it('can only be told what to draw: its bridge has one call and says nothing back', () => {
    const preload = readFileSync(
      join(__dirname, '..', 'src', 'preload', 'screen-overlay.ts'),
      'utf8'
    )
    // It only listens: the scene to draw, and where the pointer is.
    const calls = preload.match(/ipcRenderer\.\w+/g) ?? []
    expect(calls.length).toBeGreaterThan(0)
    expect(new Set(calls)).toEqual(new Set(['ipcRenderer.on']))
    expect(preload.match(/'screenOverlay:\w+'/g)).toEqual([
      "'screenOverlay:scene'",
      "'screenOverlay:pointer'"
    ])
    const page = readFileSync(
      join(__dirname, '..', 'src', 'renderer', 'screen-overlay.html'),
      'utf8'
    )
    expect(page).toContain("default-src 'none'")
    expect(page).not.toContain('connect-src')
    const draw = readFileSync(
      join(__dirname, '..', 'src', 'renderer', 'src', 'screen-overlay', 'draw.ts'),
      'utf8'
    )
    const companion = readFileSync(
      join(__dirname, '..', 'src', 'renderer', 'src', 'screen-overlay', 'companion.ts'),
      'utf8'
    )
    // A scene's words are text, never markup; and the page listens to nothing.
    for (const source of [draw, companion])
      expect(source).not.toMatch(
        /innerHTML|outerHTML|insertAdjacentHTML|addEventListener|onclick|onkey/
      )
  })

  it("is left alone by the code that minimizes, unprotects or picks the app's windows", () => {
    const main = readFileSync(join(__dirname, '..', 'src', 'main', 'index.ts'), 'utf8')
    const walks = main.split('\n').filter((line) => line.includes('BrowserWindow.getAllWindows()'))
    // Every remaining walk over all windows only sends a notice to their pages.
    for (const line of walks)
      expect(
        line.includes('return BrowserWindow.getAllWindows()') ||
          /^\s*for \(const window of/.test(line),
        line
      ).toBe(true)
    expect(main).toMatch(/for \(const window of appWindows\(\)\) window\.setContentProtection/)
    expect(main).toMatch(
      /for \(const window of appWindows\(\)\) \{\s+if \(window\.isDestroyed\(\) \|\| window\.isMinimized\(\)/
    )
  })
})
