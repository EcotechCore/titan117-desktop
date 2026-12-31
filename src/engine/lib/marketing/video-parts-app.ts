/**
 * Parts that show the real product from a screenshot (decisions §113, batch 2).
 * The picture is laid out at its own size and a camera moves over it
 * (`scene.camera`), so what is written in it stays sharp and large enough to
 * read: the fault of the first video a model made with real screenshots.
 *
 * Each move is our own code on our own timeline. The moves are rebuilt from
 * ShotCraft's recipe cards (Apache 2.0, SOURCES.md), named in `from`.
 */
import { page, type Filled, type PartSlot, type VideoPart } from './video-part-kit'

const PICTURE: PartSlot = {
  name: 'picture',
  about: 'A screenshot of the product, in the allowed folders',
  example: 'app/video-editor.png',
  picture: true,
  max: 300
}
const area = (about: string, example: string): PartSlot => ({
  name: 'area',
  about,
  example,
  area: true,
  max: 30
})

/** The ground, the picture's stage, and what is drawn over it: a label, a ring, a cursor. */
const CSS = `
  .view{position:absolute;inset:0;overflow:hidden;background:var(--dark)}
  .shot{position:absolute;left:0;top:0}
  .shot img{display:block;max-width:none}
  .tags{position:absolute;left:0;right:0;top:5.5vmin;display:grid;justify-items:center;padding:0 5vw}
  .tag{grid-area:1/1;padding:1.5vmin 3.8vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:4.8vmin;font-weight:800;line-height:1.25;text-align:center;box-shadow:0 1.2vmin 4vmin rgba(0,0,0,.45)}
  .tag.at{position:absolute;left:0;top:0;font-size:4.2vmin;white-space:nowrap;max-width:92vw}
  .wire{position:absolute;left:0;top:0;width:0;height:.6vmin;border-radius:1vmin;background:var(--primary);box-shadow:0 0 0 .25vmin rgba(255,255,255,.85);transform-origin:0 50%;opacity:0}
  .ring{position:absolute;border:.7vmin solid var(--primary);border-radius:1.6vmin;box-shadow:0 0 0 .3vmin rgba(255,255,255,.85),0 0 5vmin var(--primary);opacity:0}
  .cur{position:absolute;left:0;top:0;width:5.4vmin;height:5.4vmin;opacity:0;filter:drop-shadow(0 .5vmin 1vmin rgba(0,0,0,.5))}
  .rip{position:absolute;left:-4vmin;top:-4vmin;width:8vmin;height:8vmin;border-radius:50%;border:.8vmin solid var(--primary);opacity:0}
`
const CURSOR = `<svg class="cur" viewBox="0 0 24 24"><path d="M4 2l15 9-6.6 1.6L9 19z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg><div class="rip"></div>`

/**
 * A capture that doesn't fill the frame (a phone's in a wide frame) stands on the page's own
 * colour, read from its left edge, in place of the dark ground.
 */
export const GROUND = `(() => {const im = document.querySelector('#shot img'), v = document.querySelector('.view');if (!im || !v) return;
    const paint = () => {try {const c = document.createElement('canvas');c.width = c.height = 1;const g = c.getContext('2d');g.drawImage(im, 0, 0, Math.max(1, Math.round(im.naturalWidth * .01)), im.naturalHeight, 0, 0, 1, 1);const d = g.getImageData(0, 0, 1, 1).data;v.style.background = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')'} catch (e) {}};
    if (im.complete && im.naturalWidth) paint(); else im.addEventListener('load', paint, { once: true })})();`

/**
 * Where a label goes (decisions §117.1, the videos of 31 Dec 2026: a label stood on the page's
 * own headline, and another at the top of the frame far from the card it named). A label is
 * tied to its area: on the first side of it (above, below, right, left) that is inside the
 * frame, clear of the captions and has nothing of the picture written under it. What is
 * written is read from the picture's own pixels, as edges, so any ground will do. With no
 * such side it stands on the least written place near the area, a line leading to it. The
 * side is chosen once, for the moment the camera rests, so the same frame is always the same.
 */
export const LABELS = `
  const inkOf = (() => { let map;
    return (l, t, r, b) => {
      if (!map) { const im = document.querySelector('#shot img'); if (!im || !im.complete || !im.naturalWidth) return -1;
        try { const w = 320, h = Math.max(2, Math.min(1600, Math.round(im.naturalHeight / im.naturalWidth * w)));
          const c = document.createElement('canvas'); c.width = w; c.height = h;
          const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h);
          const d = g.getImageData(0, 0, w, h).data, on = new Uint8Array(w * h);
          for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
            const i = (y * w + x) * 4, j = i + 4, k = i + w * 4;
            if (Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]) > 40 ||
                Math.abs(d[i] - d[k]) + Math.abs(d[i + 1] - d[k + 1]) + Math.abs(d[i + 2] - d[k + 2]) > 40) on[y * w + x] = 1;
          }
          map = { w, h, on };
        } catch (e) { map = { w: 1, h: 1, on: new Uint8Array(1) }; } }
      const x0 = Math.max(0, Math.floor(l / 100 * map.w)), x1 = Math.min(map.w, Math.ceil(r / 100 * map.w));
      const y0 = Math.max(0, Math.floor(t / 100 * map.h)), y1 = Math.min(map.h, Math.ceil(b / 100 * map.h));
      if (x1 <= x0 || y1 <= y0) return 0;
      let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) n += map.on[y * map.w + x];
      return n / Math.max(1, (r - l) / 100 * map.w * ((b - t) / 100 * map.h));
    }; })();
  const SIDES = ['above', 'below', 'right', 'left'], picked = new Map();
  const frameOf = (a, t) => { const p = cam.point(a[0], a[1], t), q = cam.point(a[0] + a[2], a[1] + a[3], t); return [p.x, p.y, q.x, q.y]; };
  const besideOf = (side, r, w, h) => { const gap = 2.4 * unit(), cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
    return side === 'above' ? [cx - w / 2, r[1] - h - gap] : side === 'below' ? [cx - w / 2, r[3] + gap] : side === 'right' ? [r[2] + gap, cy - h / 2] : [r[0] - w - gap, cy - h / 2]; };
  const written = (x, y, w, h, t) => { const o = cam.point(0, 0, t), e = cam.point(100, 100, t), sx = 100 / ((e.x - o.x) || 1), sy = 100 / ((e.y - o.y) || 1);
    return inkOf((x - o.x) * sx, (y - o.y) * sy, (x + w - o.x) * sx, (y + h - o.y) * sy); };
  const hits = (x, y, w, h, q) => x < q[2] && x + w > q[0] && y < q[3] && y + h > q[1];
  const choose = (key, el, a, at, taken) => {
    if (picked.has(key)) return picked.get(key);
    const u = unit(), m = 3 * u, w = el.offsetWidth, h = el.offsetHeight, r = frameOf(a, at), low = innerHeight * .8;
    if (written(0, 0, 1, 1, at) < 0) return { side: 'above' };
    const free = (x, y) => x >= m - 1 && x + w <= innerWidth - m + 1 && y >= m - 1 && y + h <= low + 1 && !(taken || []).some((q) => hits(x, y, w, h, q));
    let pick = null;
    for (const side of SIDES) { const p = besideOf(side, r, w, h);
      const x = side === 'above' || side === 'below' ? Math.max(m, Math.min(innerWidth - w - m, p[0])) : p[0];
      if (!free(x, p[1]) || written(x, p[1], w, h, at) > .02) continue;
      pick = { side, x, y: p[1] }; break; }
    if (!pick) { const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2; let best = Infinity;
      for (let y = m; y + h <= low; y += Math.max(4, h / 2)) for (let x = m; x + w <= innerWidth - m; x += Math.max(4, w / 4)) {
        if (!free(x, y) || hits(x, y, w, h, [r[0] - u, r[1] - u, r[2] + u, r[3] + u])) continue;
        const score = written(x, y, w, h, at) * 10 + Math.hypot(x + w / 2 - cx, y + h / 2 - cy) / Math.hypot(innerWidth, innerHeight);
        if (score < best) { best = score; pick = { side: 'far', x, y }; } }
      if (!pick) pick = { side: 'above' }; }
    picked.set(key, pick); if (taken && pick.x !== undefined) taken.push([pick.x, pick.y, pick.x + w, pick.y + h]);
    return pick; };
  /** Where a label stands at a moment: beside its area on the chosen side, kept inside the frame. */
  const spot = (key, el, a, t, at, taken) => { const pick = choose(key, el, a, at, taken), u = unit(), w = el.offsetWidth, h = el.offsetHeight;
    el.setAttribute('data-placed', '');
    if (pick.side === 'far') return { x: pick.x, y: pick.y, far: true };
    const p = besideOf(pick.side, frameOf(a, t), w, h);
    return { x: Math.max(3 * u, Math.min(innerWidth - w - 3 * u, p[0])), y: Math.max(3 * u, Math.min(innerHeight * .8 - h, p[1])), far: false }; };
  /** The line from a label that stands away from its area, edge to edge. */
  const wire = (el, s, w, h, a, t, on) => { if (!el) return; if (!s.far || on <= 0) { el.style.opacity = 0; return; }
    const r = frameOf(a, t), x0 = s.x + w / 2, y0 = s.y + h / 2, dx = (r[0] + r[2]) / 2 - x0, dy = (r[1] + r[3]) / 2 - y0, len = Math.hypot(dx, dy) || 1;
    const out = (bw, bh) => Math.min(Math.abs(dx) > .01 ? bw / 2 / Math.abs(dx) : 9, Math.abs(dy) > .01 ? bh / 2 / Math.abs(dy) : 9);
    const k0 = Math.min(1, out(w, h)), k1 = Math.max(k0, 1 - Math.min(1, out(r[2] - r[0], r[3] - r[1])));
    el.style.width = round(len * (k1 - k0)) + 'px';
    el.style.transform = 'translate(' + round(x0 + dx * k0) + 'px,' + round(y0 + dy * k0) + 'px) rotate(' + round(Math.atan2(dy, dx) * 180 / Math.PI) + 'deg)';
    el.style.opacity = round(on); };
  /** Put a label beside its area for this moment; \`on\` is how far it has arrived, 0 to 1. */
  const pinTo = (key, el, line, a, t, at, on, taken) => { if (!el) return;
    const s = spot(key, el, a, t, at, taken); el.style.left = round(s.x) + 'px'; el.style.top = round(s.y) + 'px';
    wire(line, s, el.offsetWidth, el.offsetHeight, a, t, on); };`

/** What every script here starts from: the camera, the areas and a few small sums. */
const kit = (f: Filled, areas: string): string => `
  const A = ${f.json(f.areas(areas))};
  const T = scene.seconds;
  const cam = scene.camera('#shot', { inside: true, max: 3, sharp: true });
  ${GROUND}
  const mid = (a) => [a[0] + a[2] / 2, a[1] + a[3] / 2];
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const out3 = (p) => 1 - Math.pow(1 - clamp(p), 3);
  const unit = () => Math.min(innerWidth, innerHeight) / 100;
  const round = (v) => Math.round(v * 100) / 100;
  /** Put an overlay exactly on an area of the picture, wherever the camera is. */
  const box = (el, a, t, pad) => {
    const p = cam.point(a[0], a[1], t), q = cam.point(a[0] + a[2], a[1] + a[3], t), d = pad || 0;
    el.style.left = round(p.x - d) + 'px'; el.style.top = round(p.y - d) + 'px';
    el.style.width = round(q.x - p.x + 2 * d) + 'px'; el.style.height = round(q.y - p.y + 2 * d) + 'px';
  };
  ${LABELS}`

const view = (f: Filled, over: string): string =>
  `<main class="view"><div class="shot" id="shot"><img alt="${f.text('alt') || 'The product'}" src="${f.image('picture')}"></div>${over}</main>`
const tag = (text: string, id = ''): string =>
  text ? `<div class="tag"${id ? ` id="${id}"` : ''}>${text}</div>` : ''
/** A label tied to an area by the script (pinTo), with the line that leads to it from afar. */
const pinned = (text: string): string =>
  text ? `<div class="tag at">${text}</div><div class="wire"></div>` : ''

export const APP_PARTS: VideoPart[] = [
  {
    id: 'screen-tour',
    group: 'app',
    from: 'cursor-flyover',
    name: 'Screen tour',
    about:
      'The whole screen, then the camera flies to two to four areas of it in turn, a cursor arriving first and clicking, each with a short label; it ends back on the whole screen.',
    use: 'Walking through what a screen of the product does, from a real screenshot. The best way to show an app.',
    tags: [
      'app',
      'screenshot',
      'tour',
      'walkthrough',
      'cursor',
      'click',
      'features',
      'screen',
      'product',
      'demo'
    ],
    seconds: 7,
    slots: [
      PICTURE,
      {
        name: 'areas',
        about: 'The areas to visit, in order',
        example: ['81 26 17 11', '81 44 17 10', '81 54 17 19'],
        list: true,
        area: true,
        max: 30,
        count: [2, 4]
      },
      {
        name: 'labels',
        about: 'A few words for each area',
        example: ['Pick a look', 'Choose the cut', 'Style the captions'],
        list: true,
        max: 26,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        CSS,
        view(
          f,
          `<div class="ring"></div>${f
            .list('labels')
            .map((l) => pinned(l))
            .join('')}${CURSOR}`
        ),
        `${kit(f, 'areas')}
        const n = A.length, lead = .7, tail = Math.min(1, T * .16), per = (T - lead - tail) / n, fly = Math.min(.7, per * .45);
        cam.to('cover', 0);
        A.forEach((a, i) => cam.to(a, lead + i * per, { duration: fly, ease: 'power3.inOut', fill: .8 }));
        cam.to('cover', T - tail, { duration: tail * .8, ease: 'power3.inOut' });
        document.querySelectorAll('.tag').forEach((el, i) => {
          const s = lead + i * per;
          tl.fromTo(el, { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .25 }, s + fly * .75)
            .to(el, { opacity: 0, duration: .14, ease: 'power2.in' }, s + per - .16);
        });
        const cur = document.querySelector('.cur'), rip = document.querySelector('.rip'), ring = document.querySelector('.ring');
        const tags = [...document.querySelectorAll('.tag')], wires = [...document.querySelectorAll('.wire')];
        scene.onFrame((t) => {
          // Each label stands beside the area it names, where nothing of the screen is written.
          tags.forEach((el, q) => { const from = lead + q * per;
            pinTo(q, el, wires[q], A[q], t, from + per * .9, Math.min(clamp((t - from - fly * .75) / .25), clamp((from + per - .02 - t) / .14))); });
          const i = t < lead ? -1 : Math.min(n - 1, Math.floor((t - lead) / per));
          const s = lead + Math.max(0, i) * per;
          const here = mid(A[Math.max(0, i)]), prev = i <= 0 ? [50, 58] : mid(A[i - 1]);
          const k = i < 0 ? 0 : out3((t - s) / (fly * .8));
          const a = cam.point(prev[0], prev[1], t), b = cam.point(here[0], here[1], t);
          cur.style.transform = 'translate(' + round(a.x + (b.x - a.x) * k) + 'px,' + round(a.y + (b.y - a.y) * k) + 'px)';
          cur.style.opacity = round(Math.min(clamp((t - .25) / .2), clamp((T - tail - t) / .2 + 1)));
          const c = (t - (s + fly + .06)) / .45;
          rip.style.opacity = i < 0 || c < 0 || c > 1 ? 0 : round((1 - c) * .9);
          rip.style.transform = 'translate(' + round(b.x) + 'px,' + round(b.y) + 'px) scale(' + round(.4 + clamp(c) * 1.5) + ')';
          box(ring, A[Math.max(0, i)], t, unit());
          ring.style.opacity = i < 0 ? 0 : round(Math.min(clamp((t - s - fly) / .15), clamp((s + per - .1 - t) / .12)));
        });`
      )
  },
  {
    id: 'cursor-clicks',
    group: 'app',
    name: 'Cursor clicks through',
    about:
      'A cursor moves over the real screen the way a hand moves a mouse, from one thing to the next: it slows, the thing lights up, it clicks (the cursor dips, a ripple opens), and a numbered step is named beside it. The camera follows, close enough to read and wide enough to see where on the screen it is.',
    use: 'Showing how to do something in the app, step by step: click here, then here, then here. The clearest way to show a product being used.',
    tags: [
      'app',
      'screenshot',
      'cursor',
      'mouse',
      'pointer',
      'click',
      'clicks',
      'steps',
      'how',
      'howto',
      'tutorial',
      'demo',
      'walkthrough',
      'use',
      'using',
      'guide'
    ],
    seconds: 7,
    slots: [
      PICTURE,
      {
        name: 'areas',
        about: 'What the cursor clicks, in order',
        example: ['6.3 0 16 12', '78.1 13 16 12', '33.1 87.5 16 12'],
        list: true,
        area: true,
        max: 30,
        count: [2, 5]
      },
      {
        name: 'labels',
        about: 'The step each click is, in two or three words',
        example: ['Open Marketing', 'Pick the shape', 'Edit a scene'],
        list: true,
        max: 24,
        count: [2, 5]
      }
    ],
    html: (f) =>
      page(
        `${CSS}
        .glow{position:absolute;border-radius:1.6vmin;background:rgba(255,255,255,.16);box-shadow:0 0 0 .5vmin var(--primary),0 0 6vmin var(--primary);opacity:0}
        .tip{position:absolute;left:0;top:0;display:flex;align-items:center;gap:1.6vmin;padding:1.3vmin 3vmin 1.3vmin 1.3vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:4.6vmin;font-weight:800;line-height:1.2;white-space:nowrap;box-shadow:0 1.2vmin 4vmin rgba(0,0,0,.5);opacity:0}
        .tip b{display:grid;place-items:center;width:6.4vmin;height:6.4vmin;border-radius:50%;background:var(--on-primary);color:var(--primary);font-size:4vmin;font-weight:900}
        .cur{transform-origin:18% 8%}`,
        view(
          f,
          `<div class="glow"></div>${f
            .list('labels')
            .map(
              (l, i) =>
                `<div class="tip"><b>${i + 1}</b><span>${l}</span></div><div class="wire"></div>`
            )
            .join('')}${CURSOR}`
        ),
        `${kit(f, 'areas')}
        const n = A.length, lead = Math.min(.6, T * .1), tail = Math.min(.7, T * .12), per = (T - lead - tail) / n;
        const move = Math.min(.85, per * .5), press = move + .1;
        const io3 = (p) => { p = clamp(p); return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };
        // The camera follows the hand: near enough to read, wide enough to see where on the screen it is.
        cam.to('cover', 0);
        A.forEach((a, i) => cam.to(a, lead + i * per, { duration: Math.min(1, per * .7), ease: 'power2.inOut', fill: .36 }));
        cam.to('cover', T - tail, { duration: tail * .9, ease: 'power3.inOut' });
        const cur = document.querySelector('.cur'), rip = document.querySelector('.rip'), glow = document.querySelector('.glow');
        const tips = [...document.querySelectorAll('.tip')], wires = [...document.querySelectorAll('.wire')];
        scene.onFrame((t) => {
          const i = t < lead ? -1 : Math.min(n - 1, Math.floor((t - lead) / per));
          const j = Math.max(0, i), s = lead + j * per, a = A[j];
          const here = mid(a), prev = j === 0 ? [here[0] > 50 ? 22 : 78, here[1] > 50 ? 24 : 76] : mid(A[j - 1]);
          // A hand's path: it speeds up, slows down as it arrives, and bows a little on the way.
          const k = i < 0 ? 0 : io3((t - s) / move);
          const from = cam.point(prev[0], prev[1], t), to = cam.point(here[0], here[1], t);
          const dx = to.x - from.x, dy = to.y - from.y, bow = Math.sin(Math.PI * k) * .09;
          const x = from.x + dx * k - dy * bow, y = from.y + dy * k + dx * bow;
          // The click: the cursor dips and comes back.
          const c = (t - (s + press)) / .3;
          const dip = i < 0 || c < 0 || c > 1 ? 1 : 1 - .22 * Math.sin(Math.PI * c);
          cur.style.transform = 'translate(' + round(x) + 'px,' + round(y) + 'px) scale(' + round(dip) + ')';
          cur.style.opacity = round(Math.min(clamp((t - .1) / .2), clamp((T - tail * .6 - t) / .2 + 1)));
          rip.style.opacity = i < 0 || c < 0 || c > 1.6 ? 0 : round((1 - c / 1.6) * .9);
          rip.style.transform = 'translate(' + round(to.x) + 'px,' + round(to.y) + 'px) scale(' + round(.3 + clamp(c / 1.6) * 1.8) + ')';
          // What it is over lights up as it arrives, and stays lit until it leaves.
          box(glow, a, t, unit() * .8);
          glow.style.opacity = i < 0 ? 0 : round(Math.min(clamp((t - s - move * .7) / .18), clamp((s + per - .06 - t) / .14)));
          tips.forEach((tip, q) => {
            // A step is named as the cursor arrives and stays until the next one is clicked, so it can be read.
            const from = lead + q * per + move * .8, until = q === n - 1 ? T - .05 : lead + (q + 1) * per + press;
            const on = Math.min(clamp((t - from) / .18), clamp((until - t) / .12));
            tip.style.opacity = round(on);
            if (!on) { wires[q].style.opacity = 0; return; }
            // Beside what was clicked, on a side where nothing of the screen is written, inside the frame.
            const at = spot(q, tip, A[q], t, lead + q * per + per * .9);
            tip.style.transform = 'translate(' + round(at.x) + 'px,' + round(at.y + (1 - on) * unit()) + 'px)';
            wire(wires[q], at, tip.offsetWidth, tip.offsetHeight, A[q], t, on);
          });
        });`
      )
  },
  {
    id: 'click-through',
    group: 'app',
    name: 'Click through',
    about:
      'The real product being used: a cursor moves to something on the screen and clicks it, and the screen changes to what that click really opens; then the next click, on the new screen. Each step is numbered and named. The camera goes in for the click and comes back out to show what it did.',
    use: 'Showing the app in motion from real screens: what happens when you click. Takes the pictures page_walk or app_show saves (one of each state, in order) and where each click was. The strongest way to show a product working.',
    tags: [
      'app',
      'screenshot',
      'cursor',
      'mouse',
      'click',
      'clicks',
      'flow',
      'journey',
      'walk',
      'walkthrough',
      'motion',
      'moving',
      'live',
      'real',
      'using',
      'demo',
      'steps',
      'opens',
      'navigate'
    ],
    seconds: 7,
    uneven: true,
    slots: [
      {
        name: 'pictures',
        about:
          'The screen before each click and after the last, in order: one more than there are clicks, all the same size',
        example: ['app/walk-1.png', 'app/walk-2.png', 'app/walk-3.png'],
        list: true,
        picture: true,
        max: 300,
        count: [2, 6]
      },
      {
        name: 'areas',
        about: 'What is clicked on each screen but the last, in order',
        example: ['6.3 0 16 12', '61.6 15.7 16 12'],
        list: true,
        area: true,
        max: 30,
        count: [1, 5]
      },
      {
        name: 'labels',
        about: 'The step each click is, in two or three words',
        example: ['Open Marketing', 'Ask the agent'],
        list: true,
        max: 24,
        count: [1, 5]
      }
    ],
    html: (f) =>
      page(
        `${CSS}
        .shot img+img{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0}
        .glow{position:absolute;border-radius:1.6vmin;background:rgba(255,255,255,.16);box-shadow:0 0 0 .5vmin var(--primary),0 0 6vmin var(--primary);opacity:0}
        .tip{position:absolute;left:0;top:0;display:flex;align-items:center;gap:1.6vmin;padding:1.3vmin 3vmin 1.3vmin 1.3vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:4.6vmin;font-weight:800;line-height:1.2;white-space:nowrap;box-shadow:0 1.2vmin 4vmin rgba(0,0,0,.5);opacity:0}
        .tip b{display:grid;place-items:center;width:6.4vmin;height:6.4vmin;border-radius:50%;background:var(--on-primary);color:var(--primary);font-size:4vmin;font-weight:900}
        .cur{transform-origin:18% 8%}`,
        `<main class="view"><div class="shot" id="shot">${f
          .list('pictures')
          .map((src) => `<img alt="The product" src="${src}">`)
          .join('')}</div><div class="glow"></div>${f
          .list('labels')
          .map((l, i) => `<div class="tip"><b>${i + 1}</b><span>${l}</span></div>`)
          .join('')}${CURSOR}</main>`,
        `${kit(f, 'areas')}
        const shots = [...document.querySelectorAll('#shot img')];
        // A click for every screen but the last; more areas than that are left out.
        const n = Math.max(1, Math.min(A.length, shots.length - 1)), lead = Math.min(.5, T * .08), per = (T - lead) / n;
        const move = Math.min(.8, per * .36), press = move + .1, swap = press + .16;
        const io3 = (p) => { p = clamp(p); return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };
        cam.to('cover', 0);
        for (let i = 0; i < n; i++) {
          // In for the click, back out to see what it opened.
          cam.to(A[i], lead + i * per, { duration: Math.min(.9, per * .4), ease: 'power2.inOut', fill: .36 });
          cam.to('cover', lead + i * per + swap + .1, { duration: Math.min(.8, per * .3), ease: 'power3.inOut' });
        }
        const cur = document.querySelector('.cur'), rip = document.querySelector('.rip'), glow = document.querySelector('.glow');
        const tips = [...document.querySelectorAll('.tip')];
        scene.onFrame((t) => {
          const i = t < lead ? -1 : Math.min(n - 1, Math.floor((t - lead) / per));
          const j = Math.max(0, i), s = lead + j * per, a = A[j];
          // Each screen comes in over the one before it, a moment after its click.
          shots.forEach((img, k) => { if (k) img.style.opacity = k > n ? 0 : round(clamp((t - (lead + (k - 1) * per + swap)) / .14)); });
          const here = mid(a), prev = j === 0 ? [here[0] > 50 ? 22 : 78, here[1] > 50 ? 24 : 76] : mid(A[j - 1]);
          const k = i < 0 ? 0 : io3((t - s) / move);
          const from = cam.point(prev[0], prev[1], t), to = cam.point(here[0], here[1], t);
          const dx = to.x - from.x, dy = to.y - from.y, bow = Math.sin(Math.PI * k) * .09;
          const c = (t - (s + press)) / .3;
          const dip = i < 0 || c < 0 || c > 1 ? 1 : 1 - .22 * Math.sin(Math.PI * c);
          cur.style.transform = 'translate(' + round(from.x + dx * k - dy * bow) + 'px,' + round(from.y + dy * k + dx * bow) + 'px) scale(' + round(dip) + ')';
          cur.style.opacity = round(Math.min(clamp((t - .1) / .2), clamp((T - .25 - t) / .2 + 1)));
          rip.style.opacity = i < 0 || c < 0 || c > 1.6 ? 0 : round((1 - c / 1.6) * .9);
          rip.style.transform = 'translate(' + round(to.x) + 'px,' + round(to.y) + 'px) scale(' + round(.3 + clamp(c / 1.6) * 1.8) + ')';
          // What it is over lights up until the click has landed; the new screen has no such thing.
          box(glow, a, t, unit() * .8);
          glow.style.opacity = i < 0 ? 0 : round(Math.min(clamp((t - s - move * .7) / .18), clamp((s + swap - t) / .1)));
          tips.forEach((tip, q) => {
            if (q >= n) { tip.style.opacity = 0; return; }
            // A step is named as the cursor arrives and stays while the new screen is looked at.
            const begin = lead + q * per + move * .8, until = q === n - 1 ? T - .05 : lead + (q + 1) * per + move * .5;
            const on = Math.min(clamp((t - begin) / .18), clamp((until - t) / .12));
            tip.style.opacity = round(on);
            if (!on) return;
            const p = cam.point(A[q][0], A[q][1], t), r = cam.point(A[q][0] + A[q][2], A[q][1] + A[q][3], t);
            const w = tip.offsetWidth, h = tip.offsetHeight, u = unit();
            // Over the thing where there is room: what a click opens is most often under it.
            const over = p.y - h - 2.4 * u > 3 * u;
            const left = Math.max(3 * u, Math.min(innerWidth - w - 3 * u, (p.x + r.x) / 2 - w / 2));
            const top = Math.max(3 * u, Math.min(innerHeight * .8 - h, over ? p.y - h - 2.4 * u : r.y + 2.4 * u));
            tip.style.transform = 'translate(' + round(left) + 'px,' + round(top + (1 - on) * u) + 'px)';
          });
        });`
      )
  },
  {
    id: 'punch-in',
    group: 'app',
    from: 'crash-zoom-punch',
    name: 'Punch in',
    about:
      'The whole screen holds a beat, then the camera punches in to one area in a few frames, overshoots and lands, a ring and a label on it.',
    use: 'One thing on a screen that matters: a button, a number, a setting. Short and hard.',
    tags: ['app', 'screenshot', 'zoom', 'punch', 'detail', 'focus', 'button', 'close', 'fast'],
    seconds: 3.5,
    slots: [
      PICTURE,
      area('The one area to land on', '90 4.5 9.5 5'),
      {
        name: 'label',
        about: 'A few words about it',
        example: 'One click makes the video',
        max: 30
      }
    ],
    html: (f) =>
      page(
        CSS,
        // The label stands beside the ring, on a side where nothing of the screen is written.
        view(f, `<div class="ring"></div>${pinned(f.text('label'))}`),
        `${kit(f, 'area')}
        const hit = Math.min(1.3, T * .38);
        const pin = document.querySelector('.tag'), line = document.querySelector('.wire');
        cam.to('cover', 0).to(A[0], hit, { duration: .24, ease: 'back.out', fill: .55 });
        cam.to(A[0], hit + .3, { duration: Math.max(.1, T - hit - .3), ease: 'none', fill: .62 });
        tl.fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .25 }, hit + .2);
        const ring = document.querySelector('.ring');
        scene.onFrame((t) => {
          box(ring, A[0], t, unit()); ring.style.opacity = round(clamp((t - hit - .16) / .12));
          pinTo(0, pin, line, A[0], t, T, clamp((t - hit - .2) / .25));
        });`
      )
  },
  {
    id: 'pull-back',
    group: 'app',
    from: 'crane-rise-reveal',
    name: 'Pull back',
    about:
      'It opens close on one area of the screen, holds, then the camera rises back slowly until the whole screen fills the frame; the area stays ringed, its label beside it.',
    use: 'From one detail to the whole product: "all of this, from one line". A calm, impressive reveal.',
    tags: ['app', 'screenshot', 'reveal', 'pull', 'whole', 'overview', 'crane', 'wide', 'calm'],
    seconds: 5,
    slots: [
      PICTURE,
      area('The area it starts close on', '3 88 60 10'),
      {
        name: 'label',
        about: 'A few words about that area, as it sits in the whole screen',
        example: 'The whole video, from this line',
        max: 34
      }
    ],
    html: (f) =>
      page(
        CSS,
        view(f, `<div class="ring"></div>${pinned(f.text('label'))}`),
        `${kit(f, 'area')}
        cam.to(A[0], 0, { fill: .7 }).to(A[0], .01, { duration: T * .34, ease: 'none', fill: .64 });
        cam.to('cover', T * .34, { duration: T * .42, ease: 'power2.inOut' });
        tl.fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .3 }, T * .66);
        // Once the whole screen is in view, the area it came from stays ringed and the label stands by it.
        const ring = document.querySelector('.ring'), pin = document.querySelector('.tag'), line = document.querySelector('.wire');
        scene.onFrame((t) => {
          box(ring, A[0], t, unit()); ring.style.opacity = round(clamp((t - T * .6) / .2));
          pinTo(0, pin, line, A[0], t, T, clamp((t - T * .66) / .3));
        });`
      )
  },
  {
    id: 'one-lit',
    group: 'app',
    from: 'spotlight-hero-card',
    name: 'One thing lit',
    about:
      'The room goes dark around one area of the screen, which stays lit with a glowing edge while the camera moves in on it, and a label names it.',
    use: 'The hero of the video: the one piece of the product everything else is about.',
    tags: [
      'app',
      'screenshot',
      'spotlight',
      'hero',
      'focus',
      'dark',
      'light',
      'highlight',
      'feature'
    ],
    seconds: 4.5,
    slots: [
      PICTURE,
      area('The area that stays lit', '81 54 17 19'),
      {
        name: 'label',
        about: 'A few words about it',
        example: 'Captions that follow the voice',
        max: 32
      }
    ],
    html: (f) =>
      page(
        `${CSS}.hole{position:absolute;border-radius:1.8vmin;border:.5vmin solid var(--primary)}`,
        view(f, `<div class="hole"></div>${pinned(f.text('label'))}`),
        `${kit(f, 'area')}
        cam.to('cover', 0).to(A[0], T * .14, { duration: T * .5, ease: 'power2.inOut', fill: .5 });
        cam.to(A[0], T * .64, { duration: T * .36, ease: 'none', fill: .56 });
        tl.fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .3 }, T * .5);
        const hole = document.querySelector('.hole'), pin = document.querySelector('.tag'), line = document.querySelector('.wire');
        scene.onFrame((t) => {
          pinTo(0, pin, line, A[0], t, T, clamp((t - T * .5) / .3));
          const dim = round(.8 * clamp((t - T * .1) / .5)), glow = round(clamp((t - T * .3) / .4));
          box(hole, A[0], t, unit() * 1.2);
          hole.style.boxShadow = '0 0 0 300vmax rgba(6,8,16,' + dim + '),0 0 ' + round(6 * unit() * glow) + 'px var(--primary)';
          hole.style.opacity = dim > 0 ? 1 : 0;
        });`
      )
  },
  {
    id: 'areas-marked',
    group: 'app',
    from: 'scanline-annotate-focus',
    name: 'Areas marked',
    about:
      'A line of light passes down the screen; as it crosses each of two to four areas, corner brackets spring shut on it and a short label appears.',
    use: 'Several things on one screen at once: "it does this, this and this". The areas should be near each other.',
    tags: [
      'app',
      'screenshot',
      'annotate',
      'mark',
      'scan',
      'brackets',
      'several',
      'features',
      'callouts'
    ],
    seconds: 5,
    slots: [
      PICTURE,
      {
        name: 'areas',
        about: 'The areas to mark, top to bottom',
        example: ['81 26 17 11', '81 44 17 10', '81 54 17 19'],
        list: true,
        area: true,
        max: 30,
        count: [2, 4]
      },
      {
        name: 'labels',
        about: 'Two or three words for each',
        example: ['Look', 'Cuts', 'Captions'],
        list: true,
        max: 16,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        `${CSS}.scan{position:absolute;left:0;right:0;top:0;height:.8vmin;background:var(--primary);box-shadow:0 0 6vmin 1.6vmin var(--primary);opacity:0}
        .mark{position:absolute;opacity:0}
        .mark i{position:absolute;width:3.4vmin;height:3.4vmin;border:.8vmin solid var(--primary)}
        .mark i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}.mark i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
        .mark i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}.mark i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}
        .name{position:absolute;left:0;top:0;padding:.9vmin 2.4vmin;border-radius:8vmin;background:var(--primary);color:var(--on-primary);font-size:3.8vmin;font-weight:800;white-space:nowrap;box-shadow:0 1vmin 3vmin rgba(0,0,0,.45);opacity:0}`,
        view(
          f,
          `<div class="scan"></div>${f
            .list('labels')
            .map(
              (l) =>
                `<div class="mark"><i></i><i></i><i></i><i></i></div><div class="name">${l}</div><div class="wire"></div>`
            )
            .join('')}`
        ),
        `${kit(f, 'areas')}
        const x0 = Math.min(...A.map((a) => a[0])), y0 = Math.min(...A.map((a) => a[1]));
        const all = [x0, y0, Math.max(...A.map((a) => a[0] + a[2])) - x0, Math.max(...A.map((a) => a[1] + a[3])) - y0];
        cam.to(all, 0, { fill: .8 }).to(all, .01, { duration: T, ease: 'none', fill: .9 });
        const from = T * .08, to = T * .62, scanAt = (t) => innerHeight * clamp((t - from) / (to - from));
        const scan = document.querySelector('.scan'), marks = [...document.querySelectorAll('.mark')];
        const names = [...document.querySelectorAll('.name')], wires = [...document.querySelectorAll('.wire')];
        // No label on another area, nor on another label.
        const taken = A.map((a) => frameOf(a, T));
        const spring = (p) => p >= 1 ? 1 : 1 - Math.exp(-p * 6) * Math.cos(p * 7);
        scene.onFrame((t) => {
          scan.style.transform = 'translateY(' + round(scanAt(t)) + 'px)';
          scan.style.opacity = round(Math.min(clamp((t - from) / .15), clamp((to - t) / .2 + .2)) * (t > to + .2 ? 0 : 1));
          marks.forEach((el, i) => {
            const c = mid(A[i]);
            // When the line reached this area's middle: found by halving, from the moment alone.
            let lo = from, hi = to;
            for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (scanAt(m) < cam.point(c[0], c[1], m).y) lo = m; else hi = m; }
            const p = (t - hi) / .4;
            box(el, A[i], t, unit() * (1 + 5 * (1 - spring(clamp(p)))));
            el.style.opacity = p <= 0 ? 0 : round(clamp(p * 4));
            // Its label beside it, outside the brackets, where nothing of the screen is written.
            const on = p <= 0 ? 0 : clamp(p * 4 - .6);
            names[i].style.opacity = round(on);
            pinTo(i, names[i], wires[i], A[i], t, T, on, taken);
          });
        });`
      )
  },
  {
    id: 'freeze-mark',
    group: 'app',
    from: 'speed-ramp-freeze',
    name: 'Freeze and circle',
    about:
      'The camera drifts in on part of the screen, stops dead, and a hand-drawn loop is drawn round one thing with a label beside the moment.',
    use: 'Pointing at one detail the way a person would with a pen: "this, here".',
    tags: [
      'app',
      'screenshot',
      'circle',
      'mark',
      'pen',
      'freeze',
      'point',
      'detail',
      'annotate',
      'draw'
    ],
    seconds: 4,
    slots: [
      PICTURE,
      area('The thing to circle', '81 44 17 10'),
      { name: 'label', about: 'A few words about it', example: 'Ten ways to change scene', max: 30 }
    ],
    html: (f) =>
      page(
        `${CSS}.loop{position:absolute;overflow:visible}.loop ellipse{fill:none;stroke:var(--primary);stroke-linecap:round;filter:drop-shadow(0 0 .6vmin rgba(255,255,255,.9))}`,
        view(f, `<svg class="loop"><ellipse pathLength="100"/></svg>${pinned(f.text('label'))}`),
        `${kit(f, 'area')}
        const stop = T * .42;
        cam.to(A[0], 0, { fill: .36 }).to(A[0], .01, { duration: stop, ease: 'none', fill: .5 });
        tl.fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .25 }, stop + .5);
        const loop = document.querySelector('.loop'), line = loop.querySelector('ellipse');
        line.style.strokeDasharray = '104 104';
        const pin = document.querySelector('.tag'), lead = document.querySelector('.wire');
        scene.onFrame((t) => {
          pinTo(0, pin, lead, A[0], t, T, clamp((t - stop - .5) / .25));
          box(loop, A[0], t, unit() * 2.2);
          const w = parseFloat(loop.style.width), h = parseFloat(loop.style.height);
          line.setAttribute('cx', round(w / 2)); line.setAttribute('cy', round(h / 2));
          line.setAttribute('rx', round(w / 2)); line.setAttribute('ry', round(h / 2));
          line.setAttribute('transform', 'rotate(-3 ' + round(w / 2) + ' ' + round(h / 2) + ')');
          line.style.strokeWidth = round(unit()) + 'px';
          line.style.strokeDashoffset = round(104 * (1 - out3((t - stop - .1) / .5)));
          loop.style.opacity = t < stop + .1 ? 0 : 1;
        });`
      )
  },
  {
    id: 'before-after-wipe',
    group: 'app',
    from: 'before-after-slider-scrub',
    name: 'Before and after, wiped',
    about:
      'Two screenshots of the same view, one over the other; a bar is flung across and drawn back slowly, the "after" showing wherever it has passed.',
    use: 'A change you can see: the same screen before and after the product did its work.',
    tags: ['app', 'screenshot', 'before', 'after', 'compare', 'slider', 'wipe', 'change', 'result'],
    seconds: 5,
    slots: [
      { ...PICTURE, name: 'before', about: 'The screenshot before', example: 'app/before.png' },
      {
        ...PICTURE,
        name: 'after',
        about: 'The screenshot after, the same view',
        example: 'app/after.png'
      },
      {
        name: 'first',
        about: 'What to call the first',
        example: 'Before',
        optional: true,
        max: 14
      },
      {
        name: 'second',
        about: 'What to call the second',
        example: 'After',
        optional: true,
        max: 14
      }
    ],
    html: (f) =>
      page(
        `${CSS}.full{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 30%}
        .bar{position:absolute;top:0;bottom:0;left:0;width:.9vmin;margin-left:-.45vmin;background:#fff;box-shadow:0 0 3vmin rgba(0,0,0,.6)}
        .bar::after{content:"";position:absolute;left:50%;top:50%;width:7vmin;height:7vmin;margin:-3.5vmin;border-radius:50%;background:var(--primary);border:.7vmin solid #fff}
        .side{position:absolute;top:5.5vmin;padding:1.3vmin 3.4vmin;border-radius:10vmin;font-size:4.4vmin;font-weight:800;box-shadow:0 1vmin 3vmin rgba(0,0,0,.4)}
        .side.a{left:5vw;background:#fff;color:#111}.side.b{right:5vw;background:var(--primary);color:var(--on-primary)}`,
        `<main class="view"><img class="full" alt="${f.text('first') || 'Before'}" src="${f.image('before')}"><img class="full" id="after" alt="${f.text('second') || 'After'}" src="${f.image('after')}"><div class="bar"></div><div class="side a">${f.text('first') || 'Before'}</div><div class="side b">${f.text('second') || 'After'}</div></main>`,
        `const T = scene.seconds, clamp = (v) => Math.max(0, Math.min(1, v));
        const out = (p) => 1 - Math.pow(1 - clamp(p), 4), io = (p) => { p = clamp(p); return p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2 };
        const after = document.getElementById('after'), bar = document.querySelector('.bar');
        tl.from('.side.b', { opacity: 0, x: '3vmin', duration: .3 }, T * .16);
        scene.onFrame((t) => {
          // Mostly "before"; flung across; drawn back to rest two thirds over.
          const p = 92 - 72 * out((t - T * .14) / .5) + 42 * io((t - T * .34) / (T * .36));
          const at = Math.round(p * 100) / 100;
          after.style.clipPath = 'inset(0 0 0 ' + at + '%)';
          bar.style.left = at + '%';
        });`
      )
  },
  {
    id: 'screens-wall',
    group: 'app',
    from: 'page-waterfall-wall',
    name: 'Wall of screens',
    about:
      'Three to five screenshots fill a wall leaning back in depth, its columns sliding past each other: first the wall alone, bright, then a title lands on a panel in the middle of it.',
    use: 'How much there is: many screens, many pages, many things made. The screens are a backdrop, not for reading.',
    tags: [
      'app',
      'screenshot',
      'wall',
      'many',
      'pages',
      'gallery',
      'backdrop',
      'overview',
      'everything'
    ],
    seconds: 4.5,
    slots: [
      {
        name: 'pictures',
        about: 'Screenshots of the product',
        example: ['app/chat.png', 'app/marketing.png', 'app/video-editor.png'],
        list: true,
        picture: true,
        max: 300,
        count: [3, 5]
      },
      {
        name: 'title',
        about: 'A short title over the wall',
        example: 'One app. Every job.',
        max: 30
      },
      {
        name: 'text',
        about: 'A smaller line under it',
        example: 'Chat, marketing, video and more',
        optional: true,
        max: 44
      }
    ],
    html: (f) => {
      const shots = f.list('pictures')
      const column = (k: number): string =>
        `<div class="col c${k}">${[0, 1, 2, 3, 4, 5]
          .map((i) => `<img alt="" src="${shots[(i + k) % shots.length]}">`)
          .join('')}</div>`
      return page(
        `.view{position:absolute;inset:0;overflow:hidden;background:var(--dark);display:flex;align-items:center;justify-content:center}
        .lean{position:absolute;inset:-30%;display:flex;gap:2.4vmin;justify-content:center;transform:perspective(160vmin) rotateX(24deg) rotateZ(-9deg)}
        .col{flex:0 0 46vmin;display:flex;flex-direction:column;gap:2.4vmin}
        .col img{display:block;width:100%;border-radius:1.2vmin;box-shadow:0 1vmin 3vmin rgba(0,0,0,.5)}
        .shade{position:absolute;inset:0;background:radial-gradient(closest-side,rgba(6,8,16,.34),rgba(6,8,16,.08) 70%,rgba(6,8,16,.3))}
        .plate{position:relative;max-width:84vw;padding:5vmin 7vmin;border-radius:calc(var(--radius) * 1.4);background:var(--dark);border:.4vmin solid rgba(255,255,255,.18);text-align:center;box-shadow:0 3vmin 9vmin rgba(0,0,0,.6)}
        .plate h2{font-size:8.4vmin}.plate p{margin-top:1.6vmin}`,
        `<main class="view"><div class="lean" data-decor>${[0, 1, 2, 3, 4].map(column).join('')}</div><div class="shade"></div><div class="plate"><div class="in"><h2>${f.text('title')}</h2>${f.text('text') ? `<p>${f.text('text')}</p>` : ''}</div></div></main>`,
        `const T = scene.seconds;
        [0, 1, 2, 3, 4].forEach((k) => tl.fromTo('.c' + k, { y: k % 2 ? '-34vmin' : '-6vmin' }, { y: k % 2 ? '-10vmin' : '-30vmin', duration: T, ease: 'none' }, 0));
        // The wall alone and bright for the first third, so the screens are seen; then the title.
        const at = Math.min(1.2, T * .3);
        tl.from('.shade', { opacity: 0, duration: m.move }, at)
          .from('.plate', { opacity: 0, scale: 1.12, duration: m.move, ease: 'expo.out' }, at)
          .from('.plate p', { opacity: 0, y: '1.5vmin' }, at + .35);`
      )
    }
  },
  {
    id: 'tilt-glide',
    group: 'app',
    from: 'steep-tilt-glide',
    name: 'Tilted glide',
    about:
      'The screen stands turned steeply away and glides past the camera, then swings round to face it and fills the frame, with a label.',
    use: 'A stylish first look at a screen before the details. Good straight after the opening.',
    tags: [
      'app',
      'screenshot',
      'tilt',
      'perspective',
      'glide',
      'depth',
      'turn',
      'intro',
      'stylish'
    ],
    seconds: 4.5,
    slots: [
      PICTURE,
      { name: 'label', about: 'A few words for the screen', example: 'The video editor', max: 30 }
    ],
    html: (f) =>
      page(
        `${CSS}.room{position:absolute;inset:0;perspective:150vmin}.plane{position:absolute;inset:0;box-shadow:0 4vmin 12vmin rgba(0,0,0,.6)}
        .plane img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 20%}`,
        `<main class="view"><div class="room"><div class="plane"><img alt="${f.text('label')}" src="${f.image('picture')}"></div></div><div class="tags">${tag(f.text('label'))}</div></main>`,
        `const T = scene.seconds;
        tl.fromTo('.plane', { rotationY: -46, x: '34vw', scale: 1.3 }, { rotationY: -46, x: '-18vw', scale: 1.3, duration: T * .42, ease: 'none' }, 0)
          .to('.plane', { rotationY: 0, x: 0, scale: 1, duration: T * .2, ease: 'power3.inOut' }, T * .42)
          .fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .3 }, T * .62);`
      )
  },
  {
    id: 'through-title',
    group: 'app',
    from: 'text-as-mask',
    name: 'Through the title',
    about:
      'One huge word on a light ground, the product showing through its letters and moving; then the camera rushes into the word and the product takes over the whole frame.',
    use: 'An opening that goes from the name or a single word straight into the product.',
    tags: ['app', 'screenshot', 'opening', 'title', 'mask', 'letters', 'word', 'reveal', 'into'],
    seconds: 4.5,
    slots: [
      PICTURE,
      {
        name: 'word',
        about:
          'One short word, in capitals it is strongest. Three to five letters show the product in them; a longer word has thin letters and reads as a plain title',
        example: 'VIDEO',
        max: 8
      },
      {
        name: 'label',
        about: 'A few words once the product fills the frame',
        example: 'Made on your laptop',
        optional: true,
        max: 30
      }
    ],
    html: (f) =>
      page(
        `${CSS}.paper{position:absolute;inset:0;background:var(--light);display:flex;align-items:center;justify-content:center}
        .paper.night{background:var(--dark)}.paper.night .word{-webkit-text-stroke-color:rgba(255,255,255,.9)}
        .word{font-weight:900;letter-spacing:-.02em;line-height:1;white-space:nowrap;color:transparent;-webkit-background-clip:text;background-clip:text;background-size:cover;-webkit-text-stroke:.5vmin var(--primary);paint-order:stroke fill}
        .full{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 20%;opacity:0}`,
        `<main class="view"><div class="paper"><div class="grow" data-decor><div class="word" style="font-size:min(34vmin, ${Math.round(150 / Math.max(3, f.text('word').length))}vw);background-image:url('${f.image('picture')}')">${f.text('word')}</div></div></div><img class="full" alt="${f.text('word')}" src="${f.image('picture')}"><div class="tags">${tag(f.text('label'))}</div></main>`,
        `const T = scene.seconds, go = T * .52;
        // A light screenshot can't be seen through letters on a light ground: the ground goes dark for it.
        try {
          const pic = document.querySelector('.full'), can = document.createElement('canvas');
          can.width = 32; can.height = 18;
          const g = can.getContext('2d'); g.drawImage(pic, 0, 0, 32, 18);
          const d = g.getImageData(0, 0, 32, 18).data; let sum = 0;
          for (let i = 0; i < d.length; i += 4) sum += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
          if (sum / (d.length / 4) > 150) document.querySelector('.paper').classList.add('night');
        } catch (e) {}
        tl.fromTo('.word', { backgroundPosition: '20% 30%' }, { backgroundPosition: '70% 45%', duration: go + .6, ease: 'none' }, 0)
          .from('.grow', { scale: 1.12, duration: m.move, ease: 'expo.out' }, 0)
          .to('.grow', { scale: .94, duration: .22, ease: 'power2.out' }, go - .22)
          .to('.grow', { scale: 46, duration: .6, ease: 'power3.in' }, go)
          .to('.full', { opacity: 1, duration: .22, ease: 'none' }, go + .36)
          .to('.grow', { opacity: 0, duration: .05 }, go + .58)
          .fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .3 }, go + .75);`
      )
  },
  {
    id: 'scroll-stop',
    group: 'app',
    from: 'scroll-brake-moves',
    name: 'Scroll and stop',
    about:
      'A long page rushes past from the top, slows hard and stops exactly on one entry, which is ringed and named.',
    use: 'Finding one thing in a lot: one row of a list, one entry of a log, one result on a long page.',
    tags: ['app', 'screenshot', 'scroll', 'list', 'long', 'page', 'stop', 'find', 'entry', 'row'],
    seconds: 4,
    slots: [
      PICTURE,
      area('The entry it stops on', '81 54 17 19'),
      { name: 'label', about: 'A few words about it', example: 'Found: the caption style', max: 30 }
    ],
    html: (f) =>
      page(
        CSS,
        view(f, `<div class="ring"></div>${pinned(f.text('label'))}`),
        `${kit(f, 'area')}
        const a = A[0], top = [a[0], Math.max(0, a[1] - 70), a[2], a[3]], land = T * .5;
        cam.to(top, 0, { fill: .62 }).to(a, T * .06, { duration: land, ease: 'expo.out', fill: .62 });
        tl.fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .25 }, T * .06 + land * .8);
        const ring = document.querySelector('.ring'), img = document.querySelector('#shot img');
        const pin = document.querySelector('.tag'), line = document.querySelector('.wire');
        scene.onFrame((t) => {
          pinTo(0, pin, line, a, t, T, clamp((t - T * .06 - land * .8) / .25));
          const p = clamp((t - T * .06) / land), speed = p >= 1 ? 0 : Math.pow(2, -10 * p);
          img.style.filter = speed > .02 ? 'blur(' + round(speed * unit() * 1.6) + 'px)' : 'none';
          box(ring, a, t, unit());
          ring.style.opacity = round(clamp((t - T * .06 - land * .78) / .15));
        });`
      )
  },
  {
    id: 'three-crops',
    group: 'app',
    from: 'beat-cut-moves',
    name: 'Three flashes, three crops',
    about:
      'The whole screen, then hard cuts with a flash to two or three closer crops of it, like a camera shooting it, stopping on the last.',
    use: 'A fast, punchy look at one screen. Good on a strong beat or for an intense video.',
    tags: [
      'app',
      'screenshot',
      'cut',
      'flash',
      'fast',
      'beat',
      'crops',
      'punchy',
      'intense',
      'rhythm'
    ],
    seconds: 3.5,
    slots: [
      PICTURE,
      {
        name: 'areas',
        about: 'The crops, each closer or elsewhere',
        example: ['62 10 37 74', '81 26 17 30', '90 4.5 9.5 5'],
        list: true,
        area: true,
        max: 30,
        count: [2, 3]
      },
      {
        name: 'label',
        about: 'A few words on the last crop',
        example: 'Make the video',
        optional: true,
        max: 28
      }
    ],
    html: (f) =>
      page(
        `${CSS}.white{position:absolute;inset:0;background:#fff;opacity:0}`,
        view(f, `<div class="white"></div>${pinned(f.text('label'))}`),
        `${kit(f, 'areas')}
        const first = Math.min(.8, T * .24), gap = Math.min(.55, (T * .7 - first) / A.length), cuts = A.map((a, i) => first + i * gap);
        cam.to('cover', 0);
        A.forEach((a, i) => cam.to(a, cuts[i], { fill: i === A.length - 1 ? .6 : .9 }));
        const last = cuts[cuts.length - 1];
        cam.to(A[A.length - 1], last + .01, { duration: Math.max(.2, T - last), ease: 'none', fill: .66 });
        tl.fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .22 }, last + .2);
        const white = document.querySelector('.white'), pin = document.querySelector('.tag'), line = document.querySelector('.wire');
        scene.onFrame((t) => {
          // The label names the last crop, and stands beside it.
          pinTo(0, pin, line, A[A.length - 1], t, T, clamp((t - last - .2) / .22));
          let v = 0;
          for (const c of cuts) if (t >= c - .03) v = Math.max(v, 1 - (t - c + .03) / .16);
          white.style.opacity = round(clamp(v) * .9);
        });`
      )
  },
  {
    id: 'step-closer',
    group: 'app',
    from: 'rhythm-interrupt-moves',
    name: 'Three steps closer',
    about:
      'Three jumps toward one thing on the screen with no move between them, each closer, the last one ringed and named.',
    use: 'Insisting on one detail: "look. Closer. This."',
    tags: ['app', 'screenshot', 'jump', 'closer', 'steps', 'zoom', 'detail', 'insist', 'cut'],
    seconds: 3.5,
    slots: [
      PICTURE,
      area('The thing to close in on', '81 26 17 11'),
      { name: 'label', about: 'A few words about it', example: 'Four looks, one click', max: 28 }
    ],
    html: (f) =>
      page(
        CSS,
        view(f, `<div class="ring"></div>${pinned(f.text('label'))}`),
        `${kit(f, 'area')}
        const a = A[0], s1 = T * .26, s2 = T * .46;
        cam.to(a, 0, { fill: .2 }).to(a, s1, { fill: .38 }).to(a, s2, { fill: .62 });
        // Each landing settles by a hair, so a jump reads as a hit and not a slide.
        cam.to(a, s2 + .01, { duration: .18, ease: 'power2.out', fill: .66 });
        tl.fromTo('.tag', { opacity: 0, y: '-2vmin' }, { opacity: 1, y: 0, duration: .22 }, s2 + .22);
        const ring = document.querySelector('.ring'), pin = document.querySelector('.tag'), line = document.querySelector('.wire');
        scene.onFrame((t) => {
          box(ring, a, t, unit()); ring.style.opacity = round(clamp((t - s2 - .1) / .12));
          pinTo(0, pin, line, a, t, T, clamp((t - s2 - .22) / .22));
        });`
      )
  }
]
