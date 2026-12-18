/**
 * Draws a scene on the overlay's page (decisions §92.3). Only elements and text: a
 * scene's words are set as text, never as markup, and nothing here listens to anything.
 */
import type { OverlayMark, OverlayScene, ScreenPoint } from '../../../shared/screen-overlay'

export interface PageScene extends OverlayScene {
  pointer: ScreenPoint
}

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

function drawMark(document: Document, mark: OverlayMark): HTMLElement | null {
  if (mark.kind !== 'box') return null
  const box = element(document, 'mark mark-box')
  box.dataset['mark'] = mark.id
  place(box, mark.rect.x, mark.rect.y, mark.rect.width, mark.rect.height)
  if (mark.text) {
    const words = element(document, 'mark-text')
    words.textContent = mark.text
    box.append(words)
  }
  return box
}

/** Replaces everything drawn with this scene; null clears the page. */
export function drawScene(document: Document, scene: PageScene | null): void {
  const marks = document.getElementById('marks')
  if (!marks) return
  const drawn: HTMLElement[] = []
  for (const mark of scene?.marks ?? []) {
    const made = drawMark(document, mark)
    if (made) drawn.push(made)
  }
  marks.replaceChildren(...drawn)
}
