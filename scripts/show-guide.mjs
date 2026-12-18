// A picture of what Show me how draws (decisions §92.6), for the owner to look at: the
// overlay's real page with one of each drawing, on a light and a dark ground. (The overlay
// itself is left out of every picture of the screen, so it can't be photographed there.)
//
//   pnpm exec electron-vite build && pnpm exec electron scripts/show-guide.mjs <folder>
import { app, BrowserWindow } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(process.argv[2] ?? join(root, 'out', 'guide'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// A made-up window: a toolbar with three buttons and a text field. Not a real app.
const STAGE = `<div class="stage"><div class="bar">Notes</div><div class="tools"><span>File</span><span>Save</span><span>Share</span></div><div class="text">March totals…</div></div>`
// The page allows no inline styles, so the made-up window is styled like this.
const STAGE_CSS = `
.stage { position: absolute; left: 40px; top: 40px; width: 720px; height: 380px; border-radius: 10px; background: #fff; border: 1px solid #d9d9de; overflow: hidden; font: 13px 'Segoe UI', sans-serif; color: #1f1f1f; }
.stage .bar { height: 36px; background: #f1f1f4; border-bottom: 1px solid #e3e3e3; line-height: 36px; padding: 0 14px; }
.stage .tools { display: flex; gap: 8px; padding: 10px 14px; }
.stage .tools span { padding: 6px 16px; border: 1px solid #d9d9de; border-radius: 6px; }
.stage .text { margin: 6px 14px; height: 250px; border: 1px solid #e3e3e3; border-radius: 6px; padding: 10px; color: #6b6b73; }`

const MARKS = [
  { kind: 'step', id: 'a', at: { x: 54, y: 87 }, n: 1, text: 'Open File' },
  { kind: 'box', id: 'b', rect: { x: 181, y: 83, width: 74, height: 40 }, text: 'Then Share' },
  {
    kind: 'arrow',
    id: 'c',
    from: { x: 380, y: 250 },
    to: { x: 262, y: 162 },
    text: 'Check the total'
  },
  { kind: 'label', id: 'd', at: { x: 70, y: 200 }, text: 'Your text goes here' },
  {
    kind: 'card',
    id: 'e',
    text: 'To save the note:\n1. Open File.\n2. Press Share.\nI marked both on your screen.'
  }
]

async function main() {
  mkdirSync(out, { recursive: true })
  for (const [ground, colour] of [
    ['light', '#e9eaee'],
    ['dark', '#2b2d31']
  ]) {
    const window = new BrowserWindow({
      width: 1160,
      height: 470,
      show: false,
      frame: false,
      useContentSize: true,
      backgroundColor: colour,
      webPreferences: {
        offscreen: true,
        preload: join(root, 'out', 'preload', 'screen-overlay.js'),
        sandbox: true,
        contextIsolation: true
      }
    })
    await window.loadFile(join(root, 'out', 'renderer', 'screen-overlay.html'))
    await window.webContents.insertCSS(`html { background: ${colour} !important; } ${STAGE_CSS}`)
    await window.webContents.executeJavaScript(
      `document.body.insertAdjacentHTML('afterbegin', ${JSON.stringify(STAGE)}); 0`
    )
    window.webContents.send('screenOverlay:scene', {
      companion: null,
      marks: MARKS,
      pointer: { x: 0, y: 0 }
    })
    await sleep(900)
    const file = `guide-drawings-${ground}.png`
    writeFileSync(join(out, file), (await window.webContents.capturePage()).toPNG())
    console.log(file)
    window.destroy()
  }
}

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
