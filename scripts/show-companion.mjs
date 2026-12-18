// Pictures of Titan on the screen (decisions §92.4), one per state, for the owner to look
// at: the overlay's real page, drawn in an ordinary window on a light and a dark ground.
// (The overlay itself is left out of every picture of the screen, so it can't be
// photographed where it lives.)
//
//   pnpm exec electron-vite build && pnpm exec electron scripts/show-companion.mjs <folder>
import { app, BrowserWindow } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(process.argv[2] ?? join(root, 'out', 'companion'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const STATES = [
  ['listening', { state: 'listening' }],
  ['thinking', { state: 'thinking' }],
  ['working', { state: 'working', at: { x: 70, y: 52 } }],
  ['paused', { state: 'paused', text: 'Waiting for your answer in Titan117' }],
  [
    'error',
    { state: 'error', text: 'Something went wrong, so Titan stopped. The task says what.' }
  ],
  ['done', { state: 'done', at: { x: 70, y: 52 } }],
  ['idle', { state: 'idle' }]
]

async function main() {
  mkdirSync(out, { recursive: true })
  const shots = []
  for (const [ground, colour] of [
    ['light', '#f3f4f6'],
    ['dark', '#2b2d31']
  ]) {
    const window = new BrowserWindow({
      width: 460,
      height: 150,
      show: false,
      frame: false,
      useContentSize: true,
      backgroundColor: colour,
      webPreferences: {
        // Drawn off screen, so every picture is of the frame just painted.
        offscreen: true,
        preload: join(root, 'out', 'preload', 'screen-overlay.js'),
        sandbox: true,
        contextIsolation: true
      }
    })
    await window.loadFile(join(root, 'out', 'renderer', 'screen-overlay.html'))
    await window.webContents.insertCSS(`html { background: ${colour} !important; }`)
    for (const [name, companion] of STATES) {
      window.webContents.send('screenOverlay:scene', null)
      await sleep(120)
      window.webContents.send('screenOverlay:scene', {
        companion,
        marks: [],
        pointer: { x: 70, y: 52 }
      })
      await sleep(name === 'thinking' ? 1500 : 1100)
      const picture = await window.webContents.capturePage()
      const file = `companion-${name}-${ground}.png`
      writeFileSync(join(out, file), picture.toPNG())
      shots.push({ name, ground, data: picture.toDataURL() })
      console.log(file)
    }
    window.destroy()
  }
  // One sheet with all of them: two states to a row, each on a light and a dark ground.
  const sheet = new BrowserWindow({
    width: 1270,
    height: 4 * 130 + 56,
    show: false,
    frame: false,
    useContentSize: true,
    backgroundColor: '#ffffff',
    webPreferences: { offscreen: true }
  })
  const cells = STATES.map(([name]) => {
    const cell = (ground) =>
      `<img src="${shots.find((s) => s.name === name && s.ground === ground).data}" width="300" height="98">`
    return `<div class="cell"><div class="name">${name}</div><div class="pair">${cell('light')}${cell('dark')}</div></div>`
  }).join('')
  await sheet.loadURL(
    'data:text/html;charset=utf-8,' +
      encodeURIComponent(
        `<body style="margin:0;padding:14px 12px;overflow:hidden;font:600 13px 'Segoe UI',sans-serif;color:#1f1f1f;background:#fff">
<div style="margin:0 0 10px">Titan on the screen: the companion's states (decisions §92.4)</div>
<style>.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px}.name{margin:0 0 3px}.pair{display:flex;gap:6px}img{border-radius:8px;border:1px solid #e3e3e3}</style><div class="grid">${cells}</div></body>`
      )
  )
  await sleep(500)
  writeFileSync(
    join(out, 'companion-all-states.png'),
    (await sheet.webContents.capturePage()).toPNG()
  )
  console.log('companion-all-states.png')
  sheet.destroy()
}

// Each ground has its own window: closing one must not end the run.
app.on('window-all-closed', () => undefined)
app.whenReady().then(() =>
  main().then(
    () => app.exit(0),
    (error) => {
      console.error(error)
      app.exit(1)
    }
  )
)
