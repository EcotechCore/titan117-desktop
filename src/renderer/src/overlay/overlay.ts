/**
 * The overlay of "Ask about the screen" (decisions §80). It shows a still
 * picture of the display; the user drags over a part, may mark or black out
 * parts of it, and "Add to message" hands only that crop, marks drawn in, to
 * the main process. Esc closes it and nothing is kept.
 */
import './overlay.css'
import {
  clampRect,
  MIN_CROP,
  outputSize,
  rectBetween,
  toPicture,
  type Rect
} from '../../../shared/crop'

interface OverlayBridge {
  picture(): Promise<{ dataUrl: string; width: number; height: number }>
  ready(): Promise<boolean>
  done(crop: { dataUrl: string; width: number; height: number }): Promise<boolean>
  cancel(): Promise<boolean>
  mac: boolean
}

declare global {
  interface Window {
    overlay: OverlayBridge
  }
}

type Tool = 'select' | 'mark' | 'hide'
type Mark = { kind: 'line'; points: { x: number; y: number }[] } | { kind: 'box'; rect: Rect }

/** A mark's colour: red stays red (design.md), and reads on light and dark screens. */
const MARK = '#e24b4a'
const MARK_WIDTH = 4
/** The largest data URL the main process and the engine take (about 1.8 MB of picture). */
const MAX_DATA_URL = 2_400_000

const canvas = document.getElementById('screen') as HTMLCanvasElement
const hint = document.getElementById('hint') as HTMLDivElement
const tools = document.getElementById('tools') as HTMLDivElement
const sendButton = document.getElementById('send') as HTMLButtonElement
const undoButton = document.getElementById('undo') as HTMLButtonElement
const ctx = canvas.getContext('2d')!

const image = new Image()
let ready = false
let tool: Tool = 'select'
let selection: Rect | null = null
let marks: Mark[] = []
/** The drag in progress, in window points. */
let drag: { from: { x: number; y: number }; mark: Mark | null } | null = null
let sending = false

function size(): { width: number; height: number } {
  return { width: window.innerWidth, height: window.innerHeight }
}

function resize(): void {
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.round(window.innerWidth * ratio)
  canvas.height = Math.round(window.innerHeight * ratio)
  draw()
}

/** Draws marks in window points onto a context already scaled to those points. */
function drawMarks(target: CanvasRenderingContext2D, list: Mark[]): void {
  for (const mark of list) {
    if (mark.kind === 'box') {
      target.fillStyle = '#000'
      target.fillRect(mark.rect.x, mark.rect.y, mark.rect.width, mark.rect.height)
    } else if (mark.points.length) {
      target.strokeStyle = MARK
      target.lineWidth = MARK_WIDTH
      target.lineCap = 'round'
      target.lineJoin = 'round'
      target.beginPath()
      target.moveTo(mark.points[0].x, mark.points[0].y)
      for (const p of mark.points.slice(1)) target.lineTo(p.x, p.y)
      if (mark.points.length === 1) target.lineTo(mark.points[0].x + 0.1, mark.points[0].y)
      target.stroke()
    }
  }
}

function draw(): void {
  const ratio = window.devicePixelRatio || 1
  const { width, height } = size()
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)
  if (!ready) return
  ctx.drawImage(image, 0, 0, width, height)
  // Everything outside the chosen part is dimmed.
  ctx.fillStyle = 'rgb(0 0 0 / 45%)'
  ctx.fillRect(0, 0, width, height)
  if (!selection) return
  const sx = image.naturalWidth / width
  const sy = image.naturalHeight / height
  const s = selection
  ctx.drawImage(image, s.x * sx, s.y * sy, s.width * sx, s.height * sy, s.x, s.y, s.width, s.height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(s.x, s.y, s.width, s.height)
  ctx.clip()
  drawMarks(ctx, marks)
  if (drag?.mark) drawMarks(ctx, [drag.mark])
  ctx.restore()
  ctx.strokeStyle = '#2f7cf6'
  ctx.lineWidth = 2
  ctx.strokeRect(s.x - 1, s.y - 1, s.width + 2, s.height + 2)
}

function placeTools(): void {
  if (!selection) {
    tools.hidden = true
    hint.hidden = false
    return
  }
  hint.hidden = true
  tools.hidden = false
  const box = tools.getBoundingClientRect()
  const { width, height } = size()
  const below = selection.y + selection.height + 10
  const top = below + box.height < height - 8 ? below : Math.max(8, selection.y - box.height - 10)
  const left = Math.min(
    Math.max(8, selection.x + selection.width - box.width),
    width - box.width - 8
  )
  tools.style.top = `${top}px`
  tools.style.left = `${left}px`
}

function setTool(next: Tool): void {
  tool = next
  for (const button of tools.querySelectorAll<HTMLButtonElement>('[data-tool]'))
    button.setAttribute('aria-pressed', String(button.dataset.tool === tool))
  canvas.style.cursor = tool === 'mark' ? 'cell' : 'crosshair'
}

function refresh(): void {
  undoButton.disabled = marks.length === 0
  sendButton.disabled = !selection || sending
  draw()
  placeTools()
}

function point(e: PointerEvent): { x: number; y: number } {
  const { width, height } = size()
  return {
    x: Math.max(0, Math.min(width, e.clientX)),
    y: Math.max(0, Math.min(height, e.clientY))
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (!ready || e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  const at = point(e)
  // Marks are drawn on the chosen part; a drag outside it chooses again.
  const inside =
    selection &&
    at.x >= selection.x &&
    at.x <= selection.x + selection.width &&
    at.y >= selection.y &&
    at.y <= selection.y + selection.height
  if (tool === 'mark' && inside) drag = { from: at, mark: { kind: 'line', points: [at] } }
  else if (tool === 'hide' && inside)
    drag = { from: at, mark: { kind: 'box', rect: { ...at, width: 0, height: 0 } } }
  else drag = { from: at, mark: null }
})

canvas.addEventListener('pointermove', (e) => {
  if (!drag) return
  const at = point(e)
  if (drag.mark?.kind === 'line') drag.mark.points.push(at)
  else if (drag.mark?.kind === 'box') drag.mark.rect = rectBetween(drag.from, at)
  else {
    const { width, height } = size()
    selection = clampRect(rectBetween(drag.from, at), width, height)
    tools.hidden = true
  }
  draw()
})

canvas.addEventListener('pointerup', (e) => {
  if (!drag) return
  const at = point(e)
  if (drag.mark) {
    if (drag.mark.kind === 'line' || drag.mark.rect.width * drag.mark.rect.height > 4)
      marks.push(drag.mark)
  } else {
    const { width, height } = size()
    const chosen = clampRect(rectBetween(drag.from, at), width, height)
    selection = chosen.width >= MIN_CROP && chosen.height >= MIN_CROP ? chosen : null
    if (!selection) marks = []
  }
  drag = null
  refresh()
})

function encode(target: HTMLCanvasElement): string | null {
  let url = target.toDataURL('image/png')
  if (url.length <= MAX_DATA_URL) return url
  for (const quality of [0.88, 0.75, 0.6]) {
    url = target.toDataURL('image/jpeg', quality)
    if (url.length <= MAX_DATA_URL) return url
  }
  return null
}

/** The chosen part at the picture's own pixels (2000 at most), with the marks drawn in. */
function crop(): { dataUrl: string; width: number; height: number } | null {
  if (!selection) return null
  const { width, height } = size()
  const sx = image.naturalWidth / width
  const sy = image.naturalHeight / height
  const part = toPicture(selection, sx, sy)
  let out = outputSize(part.width, part.height)
  for (let tries = 0; tries < 4; tries++) {
    const target = document.createElement('canvas')
    target.width = out.width
    target.height = out.height
    const c = target.getContext('2d')!
    c.drawImage(image, part.x, part.y, part.width, part.height, 0, 0, out.width, out.height)
    // Marks are in window points: move them to the crop and scale them with it.
    const kx = out.width / selection.width
    const ky = out.height / selection.height
    c.setTransform(kx, 0, 0, ky, -selection.x * kx, -selection.y * ky)
    drawMarks(c, marks)
    const dataUrl = encode(target)
    if (dataUrl) return { dataUrl, ...out }
    out = { width: Math.round(out.width * 0.75), height: Math.round(out.height * 0.75) }
  }
  return null
}

async function send(): Promise<void> {
  if (!selection || sending) return
  sending = true
  refresh()
  const picture = crop()
  if (picture) await window.overlay.done(picture)
  else await window.overlay.cancel()
}

function cancel(): void {
  void window.overlay.cancel()
}

for (const button of tools.querySelectorAll<HTMLButtonElement>('[data-tool]'))
  button.addEventListener('click', () => setTool(button.dataset.tool as Tool))
undoButton.addEventListener('click', () => {
  marks.pop()
  refresh()
})
document.getElementById('cancel')!.addEventListener('click', cancel)
sendButton.addEventListener('click', () => void send())

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault()
    cancel()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    void send()
  } else if ((window.overlay.mac ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    marks.pop()
    refresh()
  } else if (!e.ctrlKey && !e.metaKey && !e.altKey && selection) {
    const key = e.key.toLowerCase()
    if (key === 's') setTool('select')
    else if (key === 'm') setTool('mark')
    else if (key === 'h') setTool('hide')
  }
})
window.addEventListener('resize', () => {
  resize()
  placeTools()
})

setTool('select')
void window.overlay
  .picture()
  .then((picture) => {
    image.onload = () => {
      ready = true
      resize()
      refresh()
      void window.overlay.ready()
    }
    image.src = picture.dataUrl
  })
  .catch(cancel)
