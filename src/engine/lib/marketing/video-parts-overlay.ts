/**
 * Ready parts made to lie over the user's own clip (decisions §117.4): a name
 * at the bottom, a note that points at something, a badge in a corner and a
 * box around a part of the picture. Each is a scene with "under": the clip,
 * so it is drawn with no ground and the footage shows through.
 *
 * None draws a ground of its own; each thing sits on a dark plate of its own,
 * so its words can be read over any picture. All of it is our own code.
 */
import { page, type VideoPart } from './video-part-kit'

/** A dark plate that keeps white words readable over any footage. */
const PLATE = 'rgba(10,12,16,.84)'

export const OVERLAY_PARTS: VideoPart[] = [
  {
    id: 'lower-third',
    group: 'overlay',
    name: 'Name at the bottom',
    about:
      'A bar in the brand’s colour slides in at the lower left, and a name and a line under it open beside it. It stays clear of the captions.',
    use: 'Over a clip of a person talking: who they are. Use it with "under": the clip.',
    tags: ['name', 'lower third', 'person', 'speaker', 'title', 'who', 'interview', 'role'],
    seconds: 4,
    slots: [
      { name: 'name', about: 'The name', example: 'Ana Popescu', max: 28 },
      {
        name: 'role',
        about: 'What they do, or where',
        example: 'Owner, Sunrise Bakery',
        optional: true,
        max: 40
      }
    ],
    html: (f) =>
      page(
        `.stage{padding:0}
        .lt{position:absolute;left:6vw;bottom:30vh;display:flex;align-items:stretch;max-width:80vw}
        .lt u{flex:none;width:1.6vmin;border-radius:.8vmin;background:var(--primary)}
        .lt div{margin-left:2vmin;padding:2.4vmin 4vmin 2.6vmin 3.2vmin;border-radius:calc(var(--radius) * .8);background:${PLATE};text-align:left}
        .lt b{display:block;font-size:6.4vmin;line-height:1.1;font-weight:var(--heading-weight);color:#fff;white-space:nowrap}
        .lt span{display:block;margin-top:.8vmin;font-size:3.6vmin;font-weight:600;color:#fff;white-space:nowrap}`,
        `<main class="stage"><div class="lt"><u></u><div><b>${f.text('name')}</b>${f.text('role') ? `<span>${f.text('role')}</span>` : ''}</div></div></main>`,
        `tl.from('.lt u', { scaleY: 0, duration: .3, ease: 'power2.out' }, 0)
          .from('.lt div', { opacity: 0, x: '-5vmin', duration: .45, ease: 'expo.out' }, .15)
          .from('.lt b', { opacity: 0, y: '1.6vmin', duration: .35 }, .3)
          .from('.lt span', { opacity: 0, y: '1.2vmin', duration: .35 }, .42)`
      )
  },
  {
    id: 'callout-note',
    group: 'overlay',
    name: 'Note that points',
    about:
      'A ring pulses on one spot of the picture, a line grows out of it and a short note opens at its end.',
    use: 'Over a screen recording or a clip: point at the one thing to look at and name it. Use it with "under": the clip.',
    tags: ['callout', 'note', 'point', 'arrow', 'label', 'annotate', 'pointer', 'explain'],
    seconds: 4,
    slots: [
      {
        name: 'text',
        about: 'The note, up to five words',
        example: 'One click to publish',
        max: 32
      },
      {
        name: 'area',
        about: 'What it points at, in percent of the frame',
        example: '58 34 16 12',
        max: 40,
        area: true
      }
    ],
    html: (f) =>
      page(
        `.stage{padding:0}
        .ln{position:absolute;height:0;transform-origin:0 0}
        .ln i{display:block;height:.6vmin;margin-top:-.3vmin;border-radius:.3vmin;background:#fff;box-shadow:0 0 .8vmin rgba(0,0,0,.7);transform-origin:0 50%}
        .ring{position:absolute;width:7vmin;height:7vmin;margin:-3.5vmin;border-radius:50%;border:.9vmin solid var(--primary);box-shadow:0 0 0 .5vmin rgba(10,12,16,.6),0 0 3vmin rgba(0,0,0,.5)}
        .note{position:absolute;padding:2.2vmin 3.4vmin;border-radius:calc(var(--radius) * .8);background:${PLATE};border-left:1.2vmin solid var(--primary);font-size:4.8vmin;font-weight:700;color:#fff;white-space:nowrap}`,
        `<main class="stage"><div class="ln"><i></i></div><i class="ring"></i><div class="note">${f.text('text')}</div></main>`,
        `const A = ${f.json(f.areas('area'))}[0];const W = innerWidth, H = innerHeight;
        const cx = (A[0] + A[2] / 2) / 100 * W, cy = (A[1] + A[3] / 2) / 100 * H;
        const ring = document.querySelector('.ring'), note = document.querySelector('.note'), ln = document.querySelector('.ln');
        ring.style.left = cx + 'px';ring.style.top = cy + 'px';
        // The note goes to the side with more room, and up unless the spot is near the top.
        const nw = note.offsetWidth, nh = note.offsetHeight, right = cx < W / 2, up = cy > H * .3;
        const nx = Math.max(W * .04, Math.min(W * .96 - nw, right ? cx + W * .09 : cx - W * .09 - nw));
        const ny = Math.max(H * .06, Math.min(H * .66 - nh, up ? cy - H * .2 : cy + H * .14));
        note.style.left = nx + 'px';note.style.top = ny + 'px';
        const ex = right ? nx : nx + nw, ey = ny + nh / 2;
        ln.style.left = cx + 'px';ln.style.top = cy + 'px';ln.style.width = Math.hypot(ex - cx, ey - cy) + 'px';
        ln.style.transform = 'rotate(' + Math.atan2(ey - cy, ex - cx) + 'rad)';
        tl.from('.ring', { scale: 0, duration: .35, ease: 'back.out' }, 0)
          .fromTo('.ring', { scale: 1 }, { scale: 1.25, duration: .3, repeat: 3, yoyo: true, immediateRender: false }, .5)
          .from('.ln i', { scaleX: 0, duration: .35, ease: 'power2.out' }, .3)
          .from('.note', { opacity: 0, scale: .8, duration: .35, ease: 'back.out' }, .6)`
      )
  },
  {
    id: 'corner-badge',
    group: 'overlay',
    name: 'Badge in a corner',
    about:
      'A small badge in the brand’s colour pops into the top right corner and stays there, with a line under it if you give one.',
    use: 'Over a clip: mark what it is, like "New", "Live demo" or "Before". Use it with "under": the clip.',
    tags: ['badge', 'corner', 'tag', 'label', 'new', 'sticker', 'mark', 'bug'],
    seconds: 4,
    slots: [
      { name: 'text', about: 'One or two words', example: 'Live demo', max: 16 },
      {
        name: 'line',
        about: 'A small line under it',
        example: 'Recorded in the app',
        optional: true,
        max: 30
      }
    ],
    html: (f) =>
      page(
        `.stage{padding:0}
        .cb{position:absolute;right:5vw;top:7vh;display:flex;flex-direction:column;align-items:flex-end;gap:1.4vmin}
        .cb b{padding:1.6vmin 3.6vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:5vmin;font-weight:800;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;box-shadow:0 1vmin 4vmin rgba(0,0,0,.45)}
        .cb span{padding:1vmin 2.4vmin;border-radius:calc(var(--radius) * .6);background:${PLATE};font-size:3.4vmin;font-weight:600;color:#fff;white-space:nowrap}`,
        `<main class="stage"><div class="cb"><b>${f.text('text')}</b>${f.text('line') ? `<span>${f.text('line')}</span>` : ''}</div></main>`,
        `tl.from('.cb b', { scale: 0, rotation: -8, duration: .45, ease: 'back.out' }, .1)
          .from('.cb span', { opacity: 0, y: '-1.4vmin', duration: .3 }, .4)`
      )
  },
  {
    id: 'highlight-box',
    group: 'overlay',
    name: 'Box around a part',
    about:
      'A box in the brand’s colour closes around one part of the picture, everything outside it dims a little, and a label sits on its edge.',
    use: 'Over a screen recording or a clip: frame the part being talked about. Use it with "under": the clip.',
    tags: ['highlight', 'box', 'frame', 'outline', 'focus', 'spotlight', 'area', 'mark'],
    seconds: 4,
    slots: [
      {
        name: 'area',
        about: 'The part to frame, in percent of the frame',
        example: '30 22 40 36',
        max: 40,
        area: true
      },
      { name: 'label', about: 'What it is, one to three words', example: 'Your new inbox', max: 26 }
    ],
    html: (f) =>
      page(
        `.stage{padding:0}
        .hb{position:absolute;border:.9vmin solid var(--primary);border-radius:calc(var(--radius) * .9);box-shadow:0 0 0 200vmax rgba(10,12,16,.45)}
        .hb b{position:absolute;left:-.9vmin;padding:1.4vmin 3vmin;border-radius:calc(var(--radius) * .7);background:var(--primary);color:var(--on-primary);font-size:4.4vmin;font-weight:800;white-space:nowrap}`,
        `<main class="stage"><div class="hb"><b>${f.text('label')}</b></div></main>`,
        `const A = ${f.json(f.areas('area'))}[0];const box = document.querySelector('.hb'), tag = box.querySelector('b');
        box.style.left = A[0] + '%';box.style.top = A[1] + '%';box.style.width = A[2] + '%';box.style.height = A[3] + '%';
        // The label sits above the box, or below it when the box is at the top of the frame.
        if (A[1] > 14) tag.style.bottom = 'calc(100% + 1.6 * var(--u))';else tag.style.top = 'calc(100% + 1.6 * var(--u))';
        tl.from('.hb', { opacity: 0, scale: 1.12, duration: .45, ease: 'power3.out' }, .1)
          .from('.hb b', { opacity: 0, y: A[1] > 14 ? '1.6vmin' : '-1.6vmin', duration: .3 }, .45)`
      )
  }
]
