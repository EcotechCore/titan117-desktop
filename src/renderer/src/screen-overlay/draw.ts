/**
 * Draws a scene on the overlay's page (decisions §92.3, §92.6). Only elements and text: a
 * scene's words are set as text, never as markup, and nothing here listens to anything.
 *
 * Titan's drawings have one look (docs/notes/design.md §2.2): the Azure accent's solid for
 * lines, with a white edge so they read on any screen behind them, the gradient on the
 * card's top strip, white numbers on the deep blue, and ink text on white. Nothing is black.
 */
import type { OverlayMark, OverlayScene, ScreenPoint } from '../../../shared/screen-overlay'

export interface PageScene extends OverlayScene {
  pointer: ScreenPoint
}

const SVG = 'http://www.w3.org/2000/svg'
/** How far a card or a label stays from the screen's edge. */
const EDGE = 12
const CARD_WIDTH = 320

function element(document: Document, className: string): HTMLDivElement {
  const made = document.createElement('div')
  made.className = className
  return made
}

function place(made: HTMLElement, x: number, y: number, width?: number, height?: number): void {
  made.style.left = `${Math.round(x)}px`
  made.style.top = `${Math.round(y)}px`
  if (width !== undefined) made.style.width = `${Math.round(width)}px`
  if (height !== undefined) made.style.height = `${Math.round(height)}px`
}

function words(document: Document, className: string, text: string): HTMLDivElement {
  const made = element(document, className)
  made.textContent = text
  return made
}

/** Kept on the page: a drawing near the edge still shows its words. */
function within(value: number, size: number, room: number): number {
  return Math.max(EDGE, Math.min(value, room - size - EDGE))
}

function arrow(document: Document, mark: Extract<OverlayMark, { kind: 'arrow' }>): HTMLElement {
  const pad = 16
  const left = Math.min(mark.from.x, mark.to.x) - pad
  const top = Math.min(mark.from.y, mark.to.y) - pad
  const width = Math.abs(mark.to.x - mark.from.x) + pad * 2
  const height = Math.abs(mark.to.y - mark.from.y) + pad * 2
  const made = element(document, 'mark mark-arrow')
  place(made, left, top, width, height)
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  const x1 = mark.from.x - left
  const y1 = mark.from.y - top
  const x2 = mark.to.x - left
  const y2 = mark.to.y - top
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const head = 12
  const wing = (turn: number): string =>
    `${x2 - head * Math.cos(angle + turn)},${y2 - head * Math.sin(angle + turn)}`
  // The white one underneath is the edge; the azure one on top is the arrow.
  for (const layer of ['mark-arrow-edge', 'mark-arrow-line']) {
    const line = document.createElementNS(SVG, 'path')
    line.setAttribute('class', layer)
    line.setAttribute('d', `M${x1},${y1} L${x2},${y2} M${wing(0.45)} L${x2},${y2} L${wing(-0.45)}`)
    svg.append(line)
  }
  made.append(svg)
  if (mark.text) {
    // At the arrow's tail, where it starts.
    const said = words(document, 'mark-text mark-text-free', mark.text)
    place(said, x1 + 8, y1 + 8)
    made.append(said)
  }
  return made
}

function drawMark(document: Document, mark: OverlayMark, room: ScreenPoint): HTMLElement {
  switch (mark.kind) {
    case 'box': {
      const box = element(document, 'mark mark-box')
      place(box, mark.rect.x, mark.rect.y, mark.rect.width, mark.rect.height)
      if (mark.text) box.append(words(document, 'mark-text', mark.text))
      return box
    }
    case 'arrow':
      return arrow(document, mark)
    case 'step': {
      const step = element(document, 'mark mark-step')
      // The badge sits on the point: half of it over the corner it marks.
      place(step, within(mark.at.x - 14, 28, room.x), within(mark.at.y - 14, 28, room.y))
      step.append(words(document, 'mark-step-n', String(mark.n)))
      if (mark.text) step.append(words(document, 'mark-step-text', mark.text))
      return step
    }
    case 'label': {
      const label = words(document, 'mark mark-label', mark.text)
      place(label, within(mark.at.x, 160, room.x), within(mark.at.y, 28, room.y))
      return label
    }
    case 'card': {
      const card = element(document, 'mark mark-card')
      if (mark.at)
        place(card, within(mark.at.x, CARD_WIDTH, room.x), within(mark.at.y, 120, room.y))
      else card.classList.add('mark-card-corner')
      if (mark.title) card.append(words(document, 'mark-card-title', mark.title))
      card.append(words(document, 'mark-card-text', mark.text))
      return card
    }
  }
}

/** Replaces everything drawn with this scene; null clears the page. */
export function drawScene(document: Document, scene: PageScene | null): void {
  const marks = document.getElementById('marks')
  if (!marks) return
  const view = document.defaultView
  const room = { x: view?.innerWidth ?? 1920, y: view?.innerHeight ?? 1080 }
  const drawn: HTMLElement[] = []
  for (const mark of scene?.marks ?? []) {
    const made = drawMark(document, mark, room)
    made.dataset['mark'] = mark.id
    made.dataset['kind'] = mark.kind
    drawn.push(made)
  }
  marks.replaceChildren(...drawn)
}
