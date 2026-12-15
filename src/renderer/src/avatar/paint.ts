// Draws one frame of the bloub engine. The eyes are holes in the body, as in
// the reference: the page shows through. A finish (shade, depth, shadow, glow)
// varies the body. Titan stays a flat colour.
import type { BotFrame } from './bloub/engine'
import { mixHex } from './bloub/skins'
import type { Finish } from './look'

const NS = 'http://www.w3.org/2000/svg'
const NOTIFY = '#ff6347'

let nextFace = 0

function el<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K] {
  return document.createElementNS(NS, name)
}

function stop(offset: string): SVGStopElement {
  const node = el('stop')
  node.setAttribute('offset', offset)
  return node
}

export function mountFrame(svg: SVGSVGElement): {
  paint(frame: BotFrame, color: string, finish: Finish): void
} {
  svg.setAttribute('viewBox', '-158 -158 316 316')
  const uid = `bloub${nextFace++}`
  const defs = el('defs')
  const arcsBack = el('g')
  const dotsBehind = el('g')
  const body = el('path')
  const dotsFront = el('g')
  const eyes = el('g')
  const badge = el('circle')
  const arcsFront = el('g')
  arcsBack.setAttribute('fill', 'none')
  arcsBack.setAttribute('stroke-linecap', 'round')
  arcsFront.setAttribute('fill', 'none')
  arcsFront.setAttribute('stroke-linecap', 'round')
  badge.setAttribute('fill', NOTIFY)

  const mask = el('mask')
  mask.setAttribute('id', `${uid}-cut`)
  mask.setAttribute('maskUnits', 'userSpaceOnUse')
  mask.setAttribute('x', '-220')
  mask.setAttribute('y', '-220')
  mask.setAttribute('width', '440')
  mask.setAttribute('height', '440')
  const plate = el('rect')
  plate.setAttribute('x', '-220')
  plate.setAttribute('y', '-220')
  plate.setAttribute('width', '440')
  plate.setAttribute('height', '440')
  plate.setAttribute('fill', '#fff')
  mask.append(plate, eyes)

  const shade = el('linearGradient')
  shade.setAttribute('id', `${uid}-shade`)
  shade.setAttribute('gradientUnits', 'userSpaceOnUse')
  shade.setAttribute('x1', '0')
  shade.setAttribute('y1', '-130')
  shade.setAttribute('x2', '0')
  shade.setAttribute('y2', '130')
  const shadeHi = stop('0')
  const shadeLo = stop('1')
  shade.append(shadeHi, shadeLo)

  const depth = el('radialGradient')
  depth.setAttribute('id', `${uid}-depth`)
  depth.setAttribute('gradientUnits', 'userSpaceOnUse')
  depth.setAttribute('cx', '-36')
  depth.setAttribute('cy', '-48')
  depth.setAttribute('r', '210')
  const depthHi = stop('0')
  const depthMid = stop('0.55')
  const depthLo = stop('1')
  depth.append(depthHi, depthMid, depthLo)

  const shadow = el('filter')
  shadow.setAttribute('id', `${uid}-shadow`)
  shadow.setAttribute('x', '-50%')
  shadow.setAttribute('y', '-50%')
  shadow.setAttribute('width', '200%')
  shadow.setAttribute('height', '200%')
  const shadowDrop = el('feDropShadow')
  shadowDrop.setAttribute('dx', '0')
  shadowDrop.setAttribute('dy', '16')
  shadowDrop.setAttribute('stdDeviation', '10')
  shadowDrop.setAttribute('flood-color', '#1f1f1f')
  shadowDrop.setAttribute('flood-opacity', '0.32')
  shadow.append(shadowDrop)

  const glow = el('filter')
  glow.setAttribute('id', `${uid}-glow`)
  glow.setAttribute('x', '-70%')
  glow.setAttribute('y', '-70%')
  glow.setAttribute('width', '240%')
  glow.setAttribute('height', '240%')
  const glowDrop = el('feDropShadow')
  glowDrop.setAttribute('dx', '0')
  glowDrop.setAttribute('dy', '0')
  glowDrop.setAttribute('stdDeviation', '18')
  glowDrop.setAttribute('flood-opacity', '0.72')
  glow.append(glowDrop)

  defs.append(mask, shade, depth, shadow, glow)
  body.setAttribute('mask', `url(#${uid}-cut)`)
  svg.replaceChildren(defs, arcsBack, dotsBehind, body, dotsFront, badge, arcsFront)

  const gradients = new Map<string, SVGLinearGradientElement>()

  function dots(group: SVGGElement, frame: BotFrame, color: string, behind: boolean): void {
    const list = behind === frame.dotsBehind ? frame.dots : []
    while (group.childNodes.length > list.length) group.lastChild?.remove()
    list.forEach((dot, i) => {
      const fill =
        dot.color ?? (dot.depth === undefined ? color : mixHex('#f7f6f3', color, dot.depth))
      let node = group.childNodes[i] as SVGPathElement | SVGCircleElement | undefined
      const want = dot.d ? 'path' : 'circle'
      if (!node || node.tagName !== want) {
        node = el(want)
        group.appendChild(node)
      }
      node.setAttribute('fill', fill)
      node.setAttribute('opacity', String(dot.opacity))
      if (dot.d && node.tagName === 'path') {
        node.setAttribute('d', dot.d)
        node.setAttribute(
          'transform',
          `translate(${dot.x} ${dot.y}) rotate(${dot.rot ?? 0}) scale(100)`
        )
      } else {
        node.setAttribute('cx', String(dot.x))
        node.setAttribute('cy', String(dot.y))
        node.setAttribute('r', String(dot.r))
      }
    })
  }

  function arcs(group: SVGGElement, frame: BotFrame, which: 'front' | 'back'): void {
    while (group.childNodes.length > frame.arcs.length) group.lastChild?.remove()
    frame.arcs.forEach((arc, i) => {
      let grad = gradients.get(arc.id)
      if (!grad) {
        grad = el('linearGradient')
        grad.setAttribute('id', `${uid}-${arc.id}`)
        grad.setAttribute('gradientUnits', 'userSpaceOnUse')
        defs.appendChild(grad)
        gradients.set(arc.id, grad)
      }
      grad.setAttribute('x1', String(arc.grad.x1))
      grad.setAttribute('y1', String(arc.grad.y1))
      grad.setAttribute('x2', String(arc.grad.x2))
      grad.setAttribute('y2', String(arc.grad.y2))
      grad.replaceChildren()
      arc.grad.stops.forEach((stop, s) => {
        const node = el('stop')
        node.setAttribute(
          'offset',
          String(arc.grad.stops.length === 1 ? 0 : s / (arc.grad.stops.length - 1))
        )
        node.setAttribute('stop-color', stop)
        grad!.appendChild(node)
      })
      let path = group.childNodes[i] as SVGPathElement | undefined
      if (!path) {
        path = el('path')
        group.appendChild(path)
      }
      path.setAttribute('d', which === 'front' ? arc.front : arc.back)
      path.setAttribute('stroke', `url(#${uid}-${arc.id})`)
      path.setAttribute('stroke-width', String(arc.width))
      path.setAttribute('opacity', String(arc.opacity))
    })
  }

  return {
    paint(frame, color, finish) {
      arcs(arcsBack, frame, 'back')
      dots(dotsBehind, frame, color, true)
      shadeHi.setAttribute('stop-color', mixHex(color, '#ffffff', 0.46))
      shadeLo.setAttribute('stop-color', mixHex(color, '#000000', 0.16))
      depthHi.setAttribute('stop-color', mixHex(color, '#ffffff', 0.55))
      depthMid.setAttribute('stop-color', color)
      depthLo.setAttribute('stop-color', mixHex(color, '#000000', 0.22))
      glowDrop.setAttribute('flood-color', color)
      const fill =
        finish === 'shade'
          ? `url(#${uid}-shade)`
          : finish === 'depth'
            ? `url(#${uid}-depth)`
            : color
      body.setAttribute('d', frame.bodyPath)
      body.setAttribute('fill', fill)
      body.setAttribute('opacity', String(frame.bodyAlpha))
      if (finish === 'shadow') body.setAttribute('filter', `url(#${uid}-shadow)`)
      else if (finish === 'glow') body.setAttribute('filter', `url(#${uid}-glow)`)
      else body.removeAttribute('filter')
      dots(dotsFront, frame, color, false)
      while (eyes.childNodes.length > frame.eyes.length) eyes.lastChild?.remove()
      frame.eyes.forEach((eye, i) => {
        let path = eyes.childNodes[i] as SVGPathElement | undefined
        if (!path) {
          path = el('path')
          path.setAttribute('fill', '#000')
          eyes.appendChild(path)
        }
        path.setAttribute('d', eye.d)
        path.setAttribute('transform', eye.matrix)
        path.setAttribute('opacity', String(eye.alpha))
      })
      if (frame.notif) {
        badge.setAttribute('cx', String(frame.notif.x))
        badge.setAttribute('cy', String(frame.notif.y))
        badge.setAttribute('r', String(frame.notif.r))
        badge.setAttribute('opacity', '1')
      } else {
        badge.setAttribute('opacity', '0')
      }
      arcs(arcsFront, frame, 'front')
    }
  }
}
