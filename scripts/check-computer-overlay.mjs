// Proves, on a real screen, what decisions §92.3 asks of the overlay Titan draws on:
// it lets every click through, never takes the keyboard, never becomes the window in
// front, and is left out of pictures of the screen, the helper's included. It also
// proves that the helper never counts it as a window at all.
//
// Run with `pnpm check:overlay` (after `pnpm build:helper`): Electron runs this file. It
// opens two windows of its own and nothing else: a plain one that counts the clicks and
// keys it gets, and the overlay over the whole screen, made with the app's own settings
// (src/main/lib/overlay-window.ts). The helper clicks and types into the plain window.
// Windows only, and it needs a signed-in desktop, so it is not part of CI.
import { app, BrowserWindow, nativeImage, screen } from 'electron'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const exe = join(root, 'build', 'helper', 'titan-computer.exe')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const failures = []
const lines = []
const check = (what, ok, detail = '') => {
  const line = `${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `: ${detail}` : ''}`
  lines.push(line)
  console.log(line)
  if (!ok) failures.push(what)
}

/** The app's own window settings, straight from its source. */
function overlayModule(dir) {
  const ts = require('typescript')
  const source = readFileSync(join(root, 'src', 'main', 'lib', 'overlay-window.ts'), 'utf8')
  const out = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const file = join(dir, 'overlay-window.cjs')
  writeFileSync(file, out.outputText)
  return require(file)
}

/** What Windows itself says about a window and a point: asked outside Electron and the helper. */
function probe(dir, hwnd, x, y, takeFront) {
  const file = join(dir, 'probe.ps1')
  writeFileSync(
    file,
    `param([long]$Hwnd, [int]$X, [int]$Y, [int]$TakeFront)
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class P {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern bool GetWindowDisplayAffinity(IntPtr h, out uint a);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
[void][P]::SetProcessDPIAware()
$h = [IntPtr]$Hwnd
$took = $false
if ($TakeFront -eq 1) { $took = [P]::SetForegroundWindow($h); Start-Sleep -Milliseconds 300 }
$p = New-Object P+POINT; $p.X = $X; $p.Y = $Y
$hit = [P]::GetAncestor([P]::WindowFromPoint($p), 2)
$a = 0
[void][P]::GetWindowDisplayAffinity($h, [ref]$a)
@{ front = [P]::GetForegroundWindow().ToInt64(); hit = $hit.ToInt64(); ex = [P]::GetWindowLongPtr($h, -20).ToInt64(); affinity = $a; took = $took } | ConvertTo-Json -Compress
`
  )
  const run = spawnSync(
    'powershell',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      file,
      '-Hwnd',
      String(hwnd),
      '-X',
      String(x),
      '-Y',
      String(y),
      '-TakeFront',
      takeFront ? '1' : '0'
    ],
    { encoding: 'utf8' }
  )
  return JSON.parse(run.stdout.trim().split(/\r?\n/).pop())
}

const hwndOf = (window) => Number(window.getNativeWindowHandle().readBigUInt64LE(0))

/** How much of a picture's area is the overlay's test colour (a pure green nothing else on a desktop has). */
function marked(jpegBase64, area) {
  const image = nativeImage.createFromBuffer(Buffer.from(jpegBase64, 'base64'))
  const { width, height } = image.getSize()
  const pixels = image.toBitmap()
  let hits = 0
  let all = 0
  for (let y = Math.floor(area.y0 * height); y < Math.floor(area.y1 * height); y += 2) {
    for (let x = Math.floor(area.x0 * width); x < Math.floor(area.x1 * width); x += 2) {
      const i = (y * width + x) * 4
      // BGRA
      if (pixels[i + 1] > 215 && pixels[i] < 70 && pixels[i + 2] < 70) hits++
      all++
    }
  }
  return all ? hits / all : 0
}

async function main() {
  if (process.platform !== 'win32') {
    console.log('The overlay check is Windows only; skipped.')
    return
  }
  if (!existsSync(exe))
    throw new Error('build/helper/titan-computer.exe is missing: run pnpm build:helper first.')
  const dir = mkdtempSync(join(tmpdir(), 'titan-overlay-check-'))
  const { overlayWindowOptions, prepareOverlayWindow, showOverlayWindow } = overlayModule(dir)
  const display = screen.getPrimaryDisplay()
  const scale = display.scaleFactor

  // The plain window: it counts what reaches it.
  const target = new BrowserWindow({
    x: display.workArea.x + 60,
    y: display.workArea.y + 60,
    width: 520,
    height: 320,
    title: 'Overlay check: the window under it',
    webPreferences: { sandbox: true, contextIsolation: true }
  })
  await target.loadURL(
    'data:text/html,' +
      encodeURIComponent(
        `<body style="margin:0;font:16px sans-serif;background:#fff"><input id="f" style="position:absolute;left:40px;top:120px;width:400px;height:40px;font-size:18px">
<script>window.clicks=0;window.keys=0;addEventListener('mousedown',(e)=>{window.clicks++;window.at=[e.clientX,e.clientY]});addEventListener('keydown',()=>window.keys++)</script></body>`
      )
  )
  target.show()

  // The overlay: the app's own settings, with a page that would count anything it got.
  const overlay = new BrowserWindow(
    overlayWindowOptions(display.bounds, { sandbox: true, contextIsolation: true })
  )
  prepareOverlayWindow(overlay)
  await overlay.loadURL(
    'data:text/html,' +
      encodeURIComponent(
        `<body style="margin:0;background:transparent"><div id="b" style="position:absolute;background:#00ff00"></div>
<script>window.clicks=0;window.keys=0;window.focused=0;addEventListener('mousedown',()=>window.clicks++);addEventListener('keydown',()=>window.keys++);addEventListener('focus',()=>window.focused++)</script></body>`
      )
  )
  // The helper's pictures show the task's windows only, so the drawing lies over the plain
  // window: its lower part is covered in green, its upper part is left see-through.
  const tb = target.getBounds()
  const part = (x0, y0, x1, y1) => ({
    x0: (x0 - display.bounds.x) / display.bounds.width,
    x1: (x1 - display.bounds.x) / display.bounds.width,
    y0: (y0 - display.bounds.y) / display.bounds.height,
    y1: (y1 - display.bounds.y) / display.bounds.height
  })
  await overlay.webContents.executeJavaScript(
    `Object.assign(document.getElementById('b').style,{left:'${tb.x + 20 - display.bounds.x}px',top:'${tb.y + 200 - display.bounds.y}px',width:'${tb.width - 40}px',height:'${tb.height - 220}px'})`
  )
  /** Inside the green block, and inside the plain window's page above it, as parts of the screen. */
  const block = part(tb.x + 40, tb.y + 215, tb.x + tb.width - 40, tb.y + tb.height - 35)
  const clear = part(tb.x + 40, tb.y + 60, tb.x + tb.width - 40, tb.y + 110)

  const helper = spawn(exe, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
  const waiting = new Map()
  let next = 0
  createInterface({ input: helper.stdout }).on('line', (line) => {
    const message = JSON.parse(line)
    if (message.event) return
    waiting.get(message.id)?.(message)
    waiting.delete(message.id)
  })
  const call = (cmd, more = {}) =>
    new Promise((resolve, reject) => {
      const id = ++next
      const timer = setTimeout(() => reject(new Error(`${cmd}: no answer in 20 seconds`)), 20_000)
      waiting.set(id, (message) => {
        clearTimeout(timer)
        resolve(message)
      })
      helper.stdin.write(`${JSON.stringify({ id, cmd, ...more })}\n`)
    })

  try {
    const targetHwnd = hwndOf(target)
    const overlayHwnd = hwndOf(overlay)
    // This check's own program is the "task's app" here, so the helper will click in the plain window.
    const policy = await call('policy', {
      apps: [{ path: process.execPath, level: 'full' }],
      own: []
    })
    check(
      "the helper takes the check's own window as the app to use",
      policy.ok === true,
      policy.error
    )
    await call('watch', { on: true })
    const before = await call('screenshot', { maxSide: 1000 })

    // 1. Seen by a person, with the pictures still allowed: the control for everything after.
    showOverlayWindow(overlay, display.bounds)
    overlay.setContentProtection(false)
    await sleep(900)
    const open = await call('screenshot', { maxSide: 1000 })
    const openBlock = marked(open.jpeg, block)
    check(
      'control: with the protection taken off, a picture of the screen shows the drawing',
      openBlock > 0.9,
      `${Math.round(openBlock * 100)}% of the block`
    )
    const through = marked(open.jpeg, clear)
    check(
      'the overlay is see-through where nothing is drawn',
      through < 0.01,
      `${Math.round(through * 100)}% drawn over`
    )

    // 2. As the app shows it.
    showOverlayWindow(overlay, display.bounds)
    await sleep(900)
    const bounds = overlay.getBounds()
    check(
      'it covers the whole screen',
      Math.abs(bounds.width - display.bounds.width) <= 1 &&
        Math.abs(bounds.height - display.bounds.height) <= 1,
      `${bounds.width}×${bounds.height} of ${display.bounds.width}×${display.bounds.height}`
    )
    const shut = await call('screenshot', { maxSide: 1000 })
    const shutBlock = marked(shut.jpeg, block)
    check(
      "left out of the helper's picture of the screen",
      shut.ok === true && shutBlock < 0.005,
      `${(shutBlock * 100).toFixed(2)}% of the block`
    )
    const own = await overlay.webContents.capturePage()
    check(
      "(the drawing is there: the overlay's own page still shows it)",
      marked(own.toJPEG(90).toString('base64'), block) > 0.9
    )

    // 3. What Windows says about it.
    const cx = Math.round((display.bounds.x + display.bounds.width * 0.8) * scale)
    const cy = Math.round((display.bounds.y + display.bounds.height * 0.65) * scale)
    const seen = probe(dir, overlayHwnd, cx, cy, false)
    const style = (bit) => (BigInt(seen.ex) & BigInt(bit)) !== 0n
    check(
      'Windows keeps it out of pictures (WDA_EXCLUDEFROMCAPTURE)',
      seen.affinity === 0x11,
      `display affinity 0x${seen.affinity.toString(16)}`
    )
    check(
      'it lets the mouse through (WS_EX_LAYERED and WS_EX_TRANSPARENT)',
      style(0x80000) && style(0x20)
    )
    check('a click never makes it the window in front (WS_EX_NOACTIVATE)', style(0x08000000))
    check(
      "it is not in the taskbar or among Alt+Tab's windows (WS_EX_TOOLWINDOW, no WS_EX_APPWINDOW)",
      style(0x80) && !style(0x40000)
    )
    check('it stays over other windows (WS_EX_TOPMOST)', style(0x8))
    check(
      'the window under a point on its drawing is not the overlay',
      seen.hit !== overlayHwnd && seen.hit !== 0,
      `hit ${seen.hit}, overlay ${overlayHwnd}`
    )
    check('it is not the window in front', seen.front !== overlayHwnd)

    // 4. The helper never counts it as a window.
    const listed = await call('windows')
    check(
      'the helper lists the plain window',
      listed.windows.some((w) => w.hwnd === targetHwnd)
    )
    check(
      'the helper does not list the overlay',
      !listed.windows.some((w) => w.hwnd === overlayHwnd)
    )
    const page = target.getContentBounds()
    const fx = Math.round((page.x + 240) * scale)
    const fy = Math.round((page.y + 140) * scale)
    const at = await call('window-at', { x: fx, y: fy })
    check(
      'for the helper, the window under the overlay is the one at that point',
      at.window?.hwnd === targetHwnd,
      `hwnd ${at.window?.hwnd}`
    )

    // 5. A real click and real keys, through the overlay, into the window under it.
    const activated = await call('activate', { hwnd: targetHwnd })
    check(
      'the helper brings the plain window to the front under the overlay',
      activated.ok === true,
      activated.error
    )
    await sleep(400)
    const clicked = await call('click', { x: fx, y: fy, button: 'left', count: 1 })
    check('the helper clicks through the overlay', clicked.ok === true, clicked.error)
    await sleep(300)
    const typed = await call('type', { text: 'through the overlay' })
    check('the helper types with the overlay on screen', typed.ok === true, typed.error)
    await sleep(500)
    const got = await target.webContents.executeJavaScript(
      '({clicks:window.clicks,keys:window.keys,text:document.getElementById("f").value,active:document.activeElement.tagName,at:window.at})'
    )
    const lost = await overlay.webContents.executeJavaScript(
      '({clicks:window.clicks,keys:window.keys,focused:window.focused})'
    )
    check('the click reached the window under the overlay', got.clicks >= 1, JSON.stringify(got))
    check(
      'the typing reached the window under the overlay',
      got.text === 'through the overlay',
      JSON.stringify(got.text)
    )
    check(
      'the overlay got no click, no key and no focus',
      lost.clicks === 0 && lost.keys === 0 && lost.focused === 0,
      JSON.stringify(lost)
    )
    const front = await call('foreground')
    check(
      'for the helper, the window in front is the plain one',
      front.window?.hwnd === targetHwnd,
      `hwnd ${front.window?.hwnd}`
    )

    // 6. Asked outright to come to the front, it still isn't in front.
    const pushed = probe(dir, overlayHwnd, cx, cy, true)
    check(
      'asked to take the front, it is still not the window in front',
      pushed.front !== overlayHwnd,
      `SetForegroundWindow said ${pushed.took}; in front: ${pushed.front}`
    )
    check(
      'and Electron does not count it as focused',
      !overlay.isFocused() && overlay.isFocusable() === false
    )
    const after = await call('foreground')
    check(
      'for the helper too, the overlay is never the window in front',
      after.window?.hwnd !== overlayHwnd,
      `hwnd ${after.window?.hwnd}`
    )

    // 7. Hidden again, nothing of it is left.
    overlay.hide()
    await sleep(400)
    check('hidden, it is gone from the screen', overlay.isVisible() === false)
    void before
  } finally {
    await call('policy', { apps: [], own: [] }).catch(() => undefined)
    helper.stdin.end()
    overlay.destroy()
    target.destroy()
    rmSync(dir, { recursive: true, force: true })
  }
  if (process.env.TITAN117_CHECK_LOG)
    writeFileSync(process.env.TITAN117_CHECK_LOG, `${lines.join('\n')}\n`)
  console.log(
    failures.length
      ? `\n${failures.length} of the overlay's checks failed.`
      : '\nThe overlay passed its checks.'
  )
}

app.whenReady().then(() =>
  main().then(
    () => app.exit(failures.length ? 1 : 0),
    (error) => {
      console.error(error)
      app.exit(1)
    }
  )
)
