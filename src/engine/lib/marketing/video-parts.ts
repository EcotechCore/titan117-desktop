/**
 * Ready animated parts for designed scenes (decisions §112.4): a scene names a
 * part and fills its words, and the engine writes the page. The agent sends a
 * few words where it would write a page of HTML, so a video is quicker and
 * cheaper to make, and every part has already passed the scene check in all
 * three shapes (`test/live/video-scenes.live.ts`).
 *
 * All of it is our own code, drawn with our own timeline. The idea of a shelf
 * of named parts comes from HyperFrames' registry (Apache 2.0, SOURCES.md);
 * none of its blocks are copied.
 */
import { MarketingError } from './brand'
import {
  GROW,
  PART_GROUPS,
  entranceOf,
  escape,
  page,
  withEntrance,
  type PartGroup,
  type PartSlot,
  type VideoPart
} from './video-part-kit'
import { APP_PARTS } from './video-parts-app'
import { BEAT_PARTS } from './video-parts-beat'
import { BRAND_PARTS } from './video-parts-brand'
import { CODE_PARTS } from './video-parts-code'
import { DEVICE_PARTS } from './video-parts-devices'
import { NUMBER_PARTS } from './video-parts-numbers'
import { OVERLAY_PARTS } from './video-parts-overlay'
import { PRODUCT_PARTS } from './video-parts-product'
import { PROOF_PARTS } from './video-parts-proof'
import { STEP_PARTS } from './video-parts-steps'
import { WORD_PARTS } from './video-parts-words'

export { PART_GROUPS, type PartGroup, type PartSlot, type VideoPart } from './video-part-kit'
export { ENTRANCES, entranceOf, type Entrance } from './video-part-kit'

/** The thirteen parts of decisions §112.4. */
const FIRST_PARTS: VideoPart[] = [
  {
    id: 'headline-slam',
    group: 'words',
    name: 'Headline slam',
    about: 'A few big words land one by one, hard, and a bar draws under them.',
    use: 'The opening hook or the one claim of the video.',
    tags: ['title', 'hook', 'opening', 'claim', 'kinetic', 'words', 'big'],
    seconds: 3,
    slots: [
      { name: 'kicker', about: 'A small line above', example: 'Titan117', optional: true, max: 28 },
      {
        name: 'title',
        about: 'Three to six words',
        example: 'Your AI team, on your laptop',
        max: 44
      },
      {
        name: 'hit',
        about: 'One word of the title to mark',
        example: 'laptop',
        optional: true,
        max: 16
      }
    ],
    html: (f) =>
      page(
        `h1 span{will-change:transform}.bar{height:1.6vmin;width:34vmin;background:var(--primary);border-radius:1vmin;transform-origin:left}`,
        `<main class="stage">${f.text('kicker') ? `<div class="kicker">${f.text('kicker')}</div>` : ''}<h1 id="t">${f.text('title')}</h1><div class="bar"></div></main>`,
        `${GROW}grow(document.getElementById('t'), 1.7);const words = scene.split('#t');const hit = ${f.js('hit')}.toLowerCase();
        for (const w of words) if (hit && w.textContent.toLowerCase().replace(/[^\\p{L}\\p{N}]/gu, '') === hit) w.className = 'hit';
        tl.from('.kicker', { x: '-2vmin', duration: m.move * .7 }, 0)
          .from(words[0], { scale: 1.7, duration: m.move * .8, ease: 'expo.out' }, 0)
          .from(words.slice(1), { opacity: 0, scale: 1.5, y: '3vmin', duration: m.move * .8, ease: 'expo.out', stagger: Math.max(.09, m.stagger * 1.2) }, .12)
          .from('.bar', { scaleX: 0, duration: m.move * 1.2, ease: 'expo.out' }, '>-0.1')`
      )
  },
  {
    id: 'word-rise',
    group: 'words',
    name: 'Words rise',
    about: 'A sentence comes up word by word from under a line, with a second line after it.',
    use: 'A calmer statement, an explanation, the line after the hook.',
    tags: ['sentence', 'statement', 'text', 'reveal', 'words', 'calm'],
    seconds: 3.5,
    slots: [
      {
        name: 'title',
        about: 'The sentence, up to nine words',
        example: 'Nine specialists share one memory',
        max: 64
      },
      {
        name: 'text',
        about: 'A second, smaller line',
        example: 'What one learns, all of them know.',
        optional: true,
        max: 80
      }
    ],
    html: (f) =>
      page(
        ``,
        `<main class="stage"><h2 id="t">${f.text('title')}</h2>${f.text('text') ? `<p id="s">${f.text('text')}</p>` : ''}</main>`,
        `${GROW}grow(document.getElementById('t'), 1.6);const words = scene.split('#t');
        tl.from(words[0], { y: '70%', duration: m.move }, 0)
          .from(words.slice(1), { y: '70%', opacity: 0, duration: m.move, stagger: Math.max(.06, m.stagger) }, Math.max(.06, m.stagger))
          .from('#s', { opacity: 0, y: '2.4vmin' }, '>-0.15')`
      )
  },
  {
    id: 'count-up',
    group: 'numbers',
    name: 'Number counts up',
    about: 'One huge number counts up to its value, with what it measures under it.',
    use: 'A price, a saving, a count, a result. Only a number that is true.',
    tags: ['number', 'stat', 'metric', 'price', 'count', 'percent', 'result'],
    seconds: 3,
    slots: [
      {
        name: 'value',
        about: 'The number it ends on (digits, may have a decimal point)',
        example: '12',
        max: 9
      },
      { name: 'before', about: 'What stands before it', example: '$', optional: true, max: 3 },
      { name: 'after', about: 'What stands after it', example: '%', optional: true, max: 8 },
      {
        name: 'label',
        about: 'What the number is',
        example: 'agents working on your laptop',
        max: 48
      }
    ],
    html: (f) =>
      page(
        `.n{font-size:30vmin;line-height:.95;font-weight:var(--heading-weight);letter-spacing:-.04em;color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
        .n small{font-size:.45em;font-weight:inherit}.rule{height:1.2vmin;width:22vmin;background:var(--primary);border-radius:1vmin;transform-origin:center}`,
        `<main class="stage centre"><div class="n"><small>${f.text('before')}</small><span id="n">0</span><small>${f.text('after')}</small></div><div class="rule"></div><p id="l">${f.text('label')}</p></main>`,
        `const end = Number(${f.js('value')}.replace(/[^\\d.]/g, '')) || 0;const places = (${f.js('value')}.split('.')[1] || '').length;
        const n = document.getElementById('n');const run = Math.min(1.4, scene.seconds * .45);
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - .15) / run));const v = end * (1 - Math.pow(1 - p, 4));
          n.textContent = v.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })});
        tl.from('.n', { scale: .8, duration: m.move, ease: 'expo.out' }, 0)
          .from('.rule', { scaleX: 0, duration: m.move, ease: 'expo.out' }, .15 + run - .2)
          .from('#l', { opacity: 0, y: '2vmin' }, '<0.08')`
      )
  },
  {
    id: 'stat-trio',
    group: 'numbers',
    name: 'Three numbers',
    about: 'Two or three numbers side by side, each with its word, arriving one after another.',
    use: 'A short proof: three facts at a glance.',
    tags: ['numbers', 'stats', 'facts', 'proof', 'metrics', 'three'],
    seconds: 3.5,
    slots: [
      {
        name: 'title',
        about: 'A short line above',
        example: 'Built for small teams',
        optional: true,
        max: 40
      },
      {
        name: 'values',
        about: 'The numbers, as they are shown',
        example: ['9', '0', '24/7'],
        list: true,
        max: 6,
        count: [2, 3]
      },
      {
        name: 'labels',
        about: 'One word or two under each',
        example: ['specialists', 'data sent away', 'at work'],
        list: true,
        max: 22,
        count: [2, 3]
      }
    ],
    html: (f) =>
      page(
        `.row{display:flex;gap:4vmin;align-items:stretch;justify-content:center;width:100%}
        .cell{flex:1;min-width:0;padding:5.4vmin 2vmin;border-radius:var(--radius);background:rgba(255,255,255,.07);border:.3vmin solid rgba(255,255,255,.14);text-align:center}
        .cell b{display:block;font-size:min(16vmin,6.6vw);line-height:1;font-weight:var(--heading-weight);color:#fff;letter-spacing:-.03em;white-space:nowrap}
        .cell span{display:block;margin-top:1.8vmin;font-size:3.8vmin;color:rgba(255,255,255,.88)}
        @media (max-aspect-ratio:3/4){.row{flex-direction:column;gap:3vmin}.cell{padding:3vmin}.cell b{font-size:15vmin}}`,
        `<main class="stage centre">${f.text('title') ? `<h2>${f.text('title')}</h2>` : ''}<div class="row">${f
          .list('values')
          .map(
            (v, i) => `<div class="cell"><b>${v}</b><span>${f.list('labels')[i] ?? ''}</span></div>`
          )
          .join('')}</div></main>`,
        `tl.from('h2', { y: '3vmin' }, 0)
          .from('.cell', { opacity: 0, y: '5vmin', scale: .92, stagger: Math.max(.1, m.stagger * 1.4) }, .15)`
      )
  },
  {
    id: 'checklist',
    group: 'words',
    name: 'Checklist',
    about: 'A heading and up to four short lines, each ticked as it arrives.',
    use: 'What you get, what it does, the steps. Never more than four.',
    tags: ['list', 'features', 'benefits', 'points', 'ticks', 'steps'],
    seconds: 4,
    slots: [
      { name: 'title', about: 'The heading', example: 'One app, a whole team', max: 40 },
      {
        name: 'items',
        about: 'Two to four lines of two to five words',
        example: ['Runs on your laptop', 'Asks before it acts', 'Remembers your company'],
        list: true,
        max: 34,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        `ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2.6vmin}
        li{display:flex;align-items:center;gap:2.6vmin;font-size:5vmin;font-weight:600;color:#fff}
        .tick{flex:none;width:6.4vmin;height:6.4vmin;border-radius:50%;background:var(--primary);display:grid;place-items:center}
        .tick svg{width:56%;height:56%;stroke:var(--on-primary);stroke-width:3.4;fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:24;stroke-dashoffset:24}`,
        `<main class="stage"><h2>${f.text('title')}</h2><ul>${f
          .list('items')
          .map(
            (item) =>
              `<li><span class="tick"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span>${item}</span></li>`
          )
          .join('')}</ul></main>`,
        `const gap = Math.max(.22, m.stagger * 3);
        tl.from('h2', { y: '3vmin' }, 0)
          .from('li', { opacity: 0, x: '-4vmin', stagger: gap }, .25)
          .from('.tick', { scale: 0, ease: 'back.out', stagger: gap }, .3)
          .to('.tick svg', { strokeDashoffset: 0, duration: m.move * .8, ease: 'power2.out', stagger: gap }, .42)`
      )
  },
  {
    id: 'ui-window',
    group: 'product',
    name: 'Product window',
    about:
      'A piece of the product rebuilt large: a window with its real rows, and the camera pushes in on the one the line is about.',
    use: 'Showing what the product does. Fill it only with labels and values the capture really shows.',
    tags: ['product', 'app', 'screen', 'ui', 'window', 'feature', 'demo', 'zoom', 'focus'],
    seconds: 4,
    slots: [
      {
        name: 'title',
        about: 'The window’s own title, as the product shows it',
        example: 'Your team',
        max: 30
      },
      {
        name: 'rows',
        about: 'Three or four rows as the product shows them',
        example: [
          'Researcher · reading 12 sources',
          'Writer · drafting the post',
          'Designer · making the cover'
        ],
        list: true,
        max: 40,
        count: [3, 4]
      },
      {
        name: 'focus',
        about: 'Which row the line is about (1 for the first)',
        example: '2',
        max: 1
      },
      {
        name: 'note',
        about: 'A few words that point at that row',
        example: 'Works while you don’t',
        optional: true,
        max: 28
      }
    ],
    html: (f) =>
      page(
        `.stage{align-items:center}
        .cam{width:min(82vw,118vmin);transform-origin:50% 50%}
        .win{border-radius:calc(var(--radius) * 1.4);background:var(--light);color:#101828;box-shadow:0 5vmin 12vmin rgba(0,0,0,.45);overflow:hidden}
        .top{display:flex;align-items:center;gap:1.2vmin;padding:2.2vmin 3vmin;border-bottom:.3vmin solid rgba(16,24,40,.1)}
        .top i{width:1.6vmin;height:1.6vmin;border-radius:50%;background:rgba(16,24,40,.22)}
        .top b{margin-left:1.6vmin;font-size:3.2vmin;color:#101828}
        .rows{padding:2vmin;display:flex;flex-direction:column;gap:1.4vmin}
        .r{display:flex;align-items:center;gap:2vmin;padding:2.4vmin;border-radius:var(--radius);font-size:3.4vmin;font-weight:600;color:#101828;background:rgba(16,24,40,.05);border:.4vmin solid transparent}
        .r u{flex:none;width:4.4vmin;height:4.4vmin;border-radius:50%;background:rgba(16,24,40,.18)}
        .pin{position:absolute!important;left:0;right:0;bottom:7vmin;display:flex;justify-content:center}
        .note{padding:1.6vmin 3.4vmin;border-radius:10vmin;background:#fff;color:#101828;font-size:4vmin;font-weight:700;white-space:nowrap;box-shadow:0 2vmin 5vmin rgba(0,0,0,.35)}`,
        `<main class="stage"><div class="cam"><div class="win"><div class="top"><i></i><i></i><i></i><b>${f.text('title')}</b></div><div class="rows">${f
          .list('rows')
          .map((row) => `<div class="r"><u></u><span>${row}</span></div>`)
          .join(
            ''
          )}</div></div></div>${f.text('note') ? `<div class="pin"><div class="note">${f.text('note')}</div></div>` : ''}</main>`,
        `const rows = Array.from(document.querySelectorAll('.r'));const at = Math.min(rows.length, Math.max(1, Number(${f.js('focus')}) || 1)) - 1;
        const row = rows[at];const cam = document.querySelector('.cam');
        const zoom = Math.max(1.06, Math.min(1.35, (scene.width * .94) / cam.offsetWidth));
        const shift = -((row.offsetTop + row.offsetHeight / 2) - cam.offsetHeight / 2) * zoom;
        tl.from('.cam', { y: '6vmin', scale: .94, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from('.r', { opacity: 0, x: '-3vmin', stagger: Math.max(.07, m.stagger) }, .15)
          .to('.cam', { scale: zoom, y: shift, duration: Math.max(.9, m.move * 2.2), ease: 'power3.inOut' }, 1)
          .to(row, { backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(), color: getComputedStyle(document.documentElement).getPropertyValue('--on-primary').trim(), duration: m.move * .8 }, 1.25)
          .from('.note', { opacity: 0, y: '3vmin' }, 1.7)`
      )
  },
  {
    id: 'cursor-click',
    group: 'product',
    name: 'Cursor clicks',
    about: 'A big button, a large cursor comes in and presses it, and the button answers.',
    use: 'An action in the product, or the moment before the result. Name the button as the product does.',
    tags: ['click', 'cursor', 'button', 'action', 'press', 'demo', 'interaction'],
    seconds: 3.5,
    slots: [
      {
        name: 'title',
        about: 'A short line above the button',
        example: 'One click to start',
        optional: true,
        max: 36
      },
      { name: 'button', about: 'What the button says', example: 'Make the video', max: 18 },
      { name: 'after', about: 'What it says once pressed', example: 'Done in 40 seconds', max: 18 }
    ],
    html: (f) =>
      page(
        `.wrap{position:relative;display:grid;place-items:center}
        .btn{position:relative;display:grid;place-items:center;min-width:66vmin;padding:5.6vmin 8vmin;border-radius:calc(var(--radius) * 1.6);background:var(--primary);color:var(--on-primary);font-size:8vmin;font-weight:800;white-space:nowrap;box-shadow:0 3vmin 8vmin rgba(0,0,0,.4)}
        .btn span{grid-area:1/1}.ring{position:absolute;inset:0;border-radius:inherit;border:.8vmin solid #fff;opacity:0}
        .cur{position:absolute;left:58%;top:56%;width:16vmin;height:16vmin;filter:drop-shadow(0 1.2vmin 1.6vmin rgba(0,0,0,.5))}`,
        `<main class="stage centre">${f.text('title') ? `<h2>${f.text('title')}</h2>` : ''}<div class="wrap"><div class="btn"><span id="a">${f.text('button')}</span><span id="b">${f.text('after')}</span><i class="ring"></i></div>
        <svg class="cur" viewBox="0 0 24 24"><path d="M5 3l14 8.2-6.2 1.5L16.6 20l-2.9 1.4-3.7-7.2L5 18.6z" fill="#fff" stroke="#101828" stroke-width="1.3" stroke-linejoin="round"/></svg></div></main>`,
        `const press = Math.min(1.5, scene.seconds * .42);
        tl.from('h2', { y: '3vmin' }, 0)
          .from('.btn', { scale: .86, ease: 'expo.out' }, 0)
          .set('#b', { opacity: 0 }, 0)
          .from('.cur', { x: '46vmin', y: '34vmin', opacity: 0, duration: press - .35, ease: 'power3.out' }, .3)
          .to('.cur', { scale: .82, duration: .09, ease: 'power2.in' }, press)
          .to('.btn', { scale: .95, duration: .09, ease: 'power2.in' }, press)
          .to('.cur', { scale: 1, duration: .2, ease: 'back.out' }, press + .1)
          .to('.btn', { scale: 1, duration: .3, ease: 'back.out' }, press + .1)
          .fromTo('.ring', { opacity: .9, scale: 1 }, { opacity: 0, scale: 1.25, duration: .5, ease: 'power2.out', immediateRender: false }, press + .08)
          .to('#a', { opacity: 0, y: '-2vmin', duration: m.out }, press + .12)
          .fromTo('#b', { opacity: 0, y: '2vmin' }, { opacity: 1, y: 0, duration: m.move, immediateRender: false }, press + .22)
          .to('.cur', { x: '10vmin', y: '14vmin', opacity: 0, duration: .5, ease: 'power2.in' }, press + .5)`
      )
  },
  {
    id: 'chat-ask',
    group: 'product',
    name: 'Ask and answer',
    about: 'A request is typed into a chat box, sent, and the answer comes back.',
    use: 'An AI or chat product: what the user asks for and what they get back, in their real words.',
    tags: ['chat', 'prompt', 'ai', 'ask', 'answer', 'typing', 'message', 'agent'],
    seconds: 4.5,
    slots: [
      {
        name: 'ask',
        about: 'What the user types, up to eight words',
        example: 'Write this week’s LinkedIn post',
        max: 44
      },
      { name: 'who', about: 'Who answers', example: 'Writer', max: 18 },
      {
        name: 'answer',
        about: 'What comes back, in a few words',
        example: 'Done. Three versions are ready.',
        max: 48
      }
    ],
    html: (f) =>
      page(
        `.col{width:min(84vw,150vmin);display:flex;flex-direction:column;gap:4vmin;margin:0 auto}
        .ask{align-self:flex-end;max-width:92%;padding:4vmin 5vmin;border-radius:calc(var(--radius) * 2);border-bottom-right-radius:1vmin;background:var(--primary);color:var(--on-primary);font-size:6.6vmin;font-weight:600;min-height:1.3em}
        .caret{display:inline-block;width:.5vmin;height:1em;margin-left:.4vmin;background:var(--on-primary);vertical-align:-.12em}
        .ans{align-self:flex-start;max-width:92%;padding:4vmin 5vmin;border-radius:calc(var(--radius) * 2);border-bottom-left-radius:1vmin;background:var(--light);color:#101828;font-size:6.6vmin;font-weight:600}
        .ans b{display:block;margin-bottom:1vmin;font-size:3.6vmin;letter-spacing:.06em;text-transform:uppercase;color:#101828;opacity:.8}`,
        `<main class="stage"><div class="col"><div class="ask"><span id="q"></span><i class="caret"></i></div><div class="ans"><b>${f.text('who')}</b><span>${f.text('answer')}</span></div></div></main>`,
        `const text = ${f.js('ask')};const q = document.getElementById('q');const typed = Math.min(1.5, scene.seconds * .34);
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - .25) / typed));q.textContent = text.slice(0, Math.round(text.length * p))});
        tl.from('.ask', { y: '3vmin', scale: .96 }, 0)
          .to('.caret', { opacity: 0, duration: .01 }, .3 + typed)
          .to('.ask', { y: '-1vmin', duration: .12, ease: 'power2.out' }, .35 + typed)
          .from('.ans', { opacity: 0, y: '4vmin', scale: .94, ease: 'back.out' }, .6 + typed)`
      )
  },
  {
    id: 'before-after',
    uneven: true,
    group: 'numbers',
    name: 'Before and after',
    about: 'Two sides: the old way dims, the new way lights up.',
    use: 'A contrast the viewer already feels: the old way against yours.',
    tags: ['compare', 'contrast', 'versus', 'old', 'new', 'problem', 'solution', 'split'],
    seconds: 4,
    slots: [
      { name: 'before', about: 'The heading of the old way', example: 'Before', max: 18 },
      {
        name: 'beforeItems',
        about: 'Two or three short lines',
        example: ['Five tools', 'Copy and paste', 'Your data in the cloud'],
        list: true,
        max: 26,
        count: [2, 3]
      },
      { name: 'after', about: 'The heading of the new way', example: 'With Titan117', max: 18 },
      {
        name: 'afterItems',
        about: 'Two or three short lines',
        example: ['One app', 'A team that hands over', 'Your data stays home'],
        list: true,
        max: 26,
        count: [2, 3]
      }
    ],
    html: (f) =>
      page(
        `.two{display:flex;gap:3vmin;width:100%;align-items:stretch}
        .side{flex:1;min-width:0;padding:4vmin;border-radius:calc(var(--radius) * 1.4);display:flex;flex-direction:column;gap:2vmin}
        .side b{font-size:3.8vmin;letter-spacing:.12em;text-transform:uppercase}
        .side span{font-size:4.4vmin;font-weight:600;line-height:1.2}
        .old{background:rgba(255,255,255,.08);border:.3vmin solid rgba(255,255,255,.16)}.old b,.old span{color:#fff}
        .new{background:var(--primary)}.new b,.new span{color:var(--on-primary)}
        @media (max-aspect-ratio:3/4){.two{flex-direction:column}}`,
        `<main class="stage"><div class="two"><div class="side old"><b>${f.text('before')}</b>${f
          .list('beforeItems')
          .map((item) => `<span>${item}</span>`)
          .join('')}</div><div class="side new"><b>${f.text('after')}</b>${f
          .list('afterItems')
          .map((item) => `<span>${item}</span>`)
          .join('')}</div></div></main>`,
        `const turn = Math.min(1.7, scene.seconds * .42);
        tl.from('.old', { x: '-5vmin' }, 0)
          .from('.old span', { opacity: 0, y: '1.6vmin', stagger: m.stagger }, .15)
          .to('.old', { opacity: .6, scale: .96, duration: m.move }, turn)
          .from('.new', { opacity: 0, x: '6vmin', scale: .92, ease: 'expo.out', duration: m.move * 1.2 }, turn)
          .from('.new span', { opacity: 0, y: '1.6vmin', stagger: m.stagger }, turn + .15)`
      )
  },
  {
    id: 'bar-chart',
    group: 'numbers',
    name: 'Bars grow',
    about: 'Two to four bars grow to their values, the last one marked.',
    use: 'A comparison in numbers that are true. The bar to remember goes last.',
    tags: ['chart', 'bars', 'graph', 'compare', 'data', 'numbers', 'growth'],
    seconds: 4,
    slots: [
      { name: 'title', about: 'What is measured', example: 'Cost of a month of posts', max: 40 },
      {
        name: 'labels',
        about: 'The name of each bar',
        example: ['Agency', 'Freelancer', 'Titan117'],
        list: true,
        max: 14,
        count: [2, 4]
      },
      {
        name: 'values',
        about: 'Each bar’s number, digits only',
        example: ['2400', '900', '49'],
        list: true,
        max: 8,
        count: [2, 4]
      },
      {
        name: 'unit',
        about: 'What stands before each number',
        example: '$',
        optional: true,
        max: 3
      }
    ],
    html: (f) =>
      page(
        `.bars{display:flex;flex-direction:column;gap:3vmin;width:100%}
        .b{display:grid;grid-template-columns:34vmin 1fr;align-items:center;gap:2.4vmin}
        .b>span{font-size:4.6vmin;font-weight:600;color:#fff;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .track{position:relative;height:11vmin}
        .fill{position:absolute;left:0;top:0;bottom:0;min-width:1.2vmin;border-radius:var(--radius);background:rgba(255,255,255,.26);transform-origin:left}
        .b:last-child .fill{background:var(--primary)}
        .v{position:absolute;top:0;bottom:0;display:flex;align-items:center;padding-left:2vmin;font-size:5.4vmin;font-weight:800;color:#fff;white-space:nowrap}
        @media (max-aspect-ratio:3/4){.b{grid-template-columns:1fr;gap:.8vmin}.b>span{text-align:left}}`,
        `<main class="stage"><h2>${f.text('title')}</h2><div class="bars">${f
          .list('labels')
          .map(
            (label, i) =>
              `<div class="b"><span>${label}</span><div class="track"><div class="fill" data-v="${f.list('values')[i] ?? '0'}"></div><b class="v">${f.text('unit')}${f.list('values')[i] ?? ''}</b></div></div>`
          )
          .join('')}</div></main>`,
        `const fills = Array.from(document.querySelectorAll('.fill'));const nums = fills.map((el) => Number(el.dataset.v.replace(/[^\\d.]/g, '')) || 0);const top = Math.max(1, ...nums);
        fills.forEach((el, i) => {const share = Math.max(.04, nums[i] / top) * 70;el.style.width = share + '%';el.parentElement.querySelector('.v').style.left = share + '%'});
        tl.from('h2', { y: '3vmin' }, 0)
          .from('.b>span', { opacity: 0, x: '-2vmin', stagger: .12 }, .15)
          .from('.fill', { scaleX: 0, duration: Math.max(.7, m.move * 1.6), ease: 'expo.out', stagger: .12 }, .25)
          .from('.v', { opacity: 0, x: '-2vmin', stagger: .12 }, .6)`
      )
  },
  {
    id: 'quote-card',
    group: 'words',
    name: 'Quote',
    about: 'What someone said, large, with who said it.',
    use: 'A real customer’s words. Never invent one.',
    tags: ['quote', 'testimonial', 'customer', 'review', 'said', 'social proof'],
    seconds: 4,
    slots: [
      {
        name: 'text',
        about: 'The words, up to eighteen',
        example: 'It replaced four tools in a week.',
        max: 120
      },
      { name: 'by', about: 'Who said it', example: 'Maria, studio owner', max: 40 }
    ],
    html: (f) =>
      page(
        `.q{display:flex;gap:1.4vmin}.q i{width:3vmin;height:6.4vmin;border-radius:.8vmin;background:var(--primary);transform:skewX(-16deg)}
        blockquote{margin:0;font-size:7vmin;line-height:1.2;font-weight:700;color:#fff;text-wrap:balance}
        .by{display:flex;align-items:center;gap:2vmin;font-size:3.8vmin;color:#fff}.by i{width:8vmin;height:.6vmin;background:var(--primary)}`,
        `<main class="stage"><div class="q"><i></i><i></i></div><blockquote id="t">${f.text('text')}</blockquote><div class="by"><i></i><span>${f.text('by')}</span></div></main>`,
        `const words = scene.split('#t');
        tl.from('.q', { x: '-3vmin' }, 0)
          .from(words, { opacity: 0, y: '1.6vmin', duration: m.move * .8, stagger: Math.min(.07, 1.2 / words.length) }, .15)
          .from('.by', { opacity: 0, x: '-3vmin' }, '>-0.1')`
      )
  },
  {
    id: 'logo-sting',
    group: 'opening',
    name: 'Logo lands',
    about: 'The logo lands in a ring of light, with the name and one line under it.',
    use: 'The brand moment: the first second or the last scene before the call.',
    tags: ['logo', 'brand', 'intro', 'outro', 'sting', 'name', 'ending'],
    seconds: 2.5,
    slots: [
      { name: 'name', about: 'The brand’s name', example: 'Titan117', max: 24 },
      { name: 'text', about: 'One line under it', example: 'Your AI team', optional: true, max: 44 }
    ],
    html: (f) =>
      page(
        `.mark{position:relative;width:24vmin;height:24vmin;display:grid;place-items:center}
        .mark img{max-width:100%;max-height:100%;object-fit:contain;position:relative}
        .mark .dot{width:60%;height:60%;border-radius:28%;background:var(--primary)}
        .halo{position:absolute;inset:-6vmin;border-radius:50%;border:.8vmin solid var(--primary)}`,
        `<main class="stage centre"><div class="mark"><i class="halo"></i><img alt="" src="{{logo}}"><i class="dot"></i></div><h1 style="font-size:11vmin">${f.text('name')}</h1>${f.text('text') ? `<p>${f.text('text')}</p>` : ''}</main>`,
        `const img = document.querySelector('.mark img');const dot = document.querySelector('.dot');
        if (img.getAttribute('src')) dot.remove(); else img.remove();
        tl.from('.mark', { scale: .4, rotation: -24, duration: m.move * 1.3, ease: 'back.out' }, 0)
          .fromTo('.halo', { scale: .6, opacity: .9 }, { scale: 1.5, opacity: 0, duration: .8, ease: 'power2.out' }, .15)
          .from('h1', { opacity: 0, y: '3vmin', ease: 'expo.out' }, .3)
          .from('p', { opacity: 0, y: '2vmin' }, .45)`
      )
  },
  {
    id: 'cta-close',
    group: 'ending',
    name: 'Closing call',
    about: 'The last line, a button that pulses once, and where to go.',
    use: 'The last scene: one thing to do and where.',
    tags: ['cta', 'call to action', 'closing', 'end', 'outro', 'button', 'link', 'offer'],
    seconds: 3,
    slots: [
      {
        name: 'title',
        about: 'The last line, three to six words',
        example: 'Get your team today',
        max: 40
      },
      { name: 'button', about: 'What to do', example: 'Start free', max: 20 },
      {
        name: 'where',
        about: 'The address, short',
        example: 'titan117.com',
        optional: true,
        max: 32
      }
    ],
    html: (f) =>
      page(
        `.go{position:relative;padding:3.4vmin 8vmin;border-radius:20vmin;background:var(--primary);color:var(--on-primary);font-size:6vmin;font-weight:800;white-space:nowrap}
        .go i{position:absolute;inset:0;border-radius:inherit;border:.7vmin solid var(--primary)}
        .where{font-size:4.2vmin;font-weight:600;letter-spacing:.04em;color:#fff}`,
        `<main class="stage centre"><h1 id="t" style="font-size:11vmin">${f.text('title')}</h1><div class="go"><i></i><span>${f.text('button')}</span></div>${f.text('where') ? `<div class="where">${f.text('where')}</div>` : ''}</main>`,
        `const words = scene.split('#t');
        tl.from(words[0], { y: '4vmin', ease: 'expo.out' }, 0)
          .from(words.slice(1), { opacity: 0, y: '4vmin', ease: 'expo.out', stagger: Math.max(.07, m.stagger) }, Math.max(.07, m.stagger))
          .from('.go', { opacity: 0, scale: .7, ease: 'back.out' }, .45)
          .fromTo('.go i', { scale: 1, opacity: .9 }, { scale: 1.35, opacity: 0, duration: .7, ease: 'power2.out' }, .85)
          .from('.where', { opacity: 0, y: '2vmin' }, .75)`
      )
  }
]

export const VIDEO_PARTS: VideoPart[] = [
  ...FIRST_PARTS,
  ...APP_PARTS,
  ...WORD_PARTS,
  ...PRODUCT_PARTS,
  ...BRAND_PARTS,
  ...BEAT_PARTS,
  // Decisions §117.7: devices, proof, numbers, code and steps.
  ...DEVICE_PARTS,
  ...PROOF_PARTS,
  ...NUMBER_PARTS,
  ...CODE_PARTS,
  ...STEP_PARTS,
  // Decisions §117.4: made to lie over the user's own clip.
  ...OVERLAY_PARTS
]

const byId = new Map(VIDEO_PARTS.map((part) => [part.id, part]))
export const PART_IDS = VIDEO_PARTS.map((part) => part.id)

/** One line about a part and what it takes: what an agent reads to choose. */
export function describePart(part: VideoPart, full = false): string {
  const slots = part.slots
    .map((slot) => {
      const what = slot.picture
        ? 'the path of a picture in the allowed folders'
        : slot.area
          ? '"left top width height" in percent of the picture (look at the picture to find it)'
          : `up to ${slot.max} characters`
      const size = slot.list ? `${slot.count![0]} to ${slot.count![1]} lines, each ${what}` : what
      return full
        ? `  "${slot.name}"${slot.optional ? ' (may be left out)' : ''}: ${slot.about}; ${size}. Like ${JSON.stringify(slot.example)}`
        : // The limit is said wherever a field is named: a word too many was a call lost (§117.1).
          `"${slot.name}"${slot.list ? ' (list)' : ''}${slot.optional ? '?' : ''}${slot.picture || slot.area ? '' : ` ≤${slot.max}`}`
    })
    .join(full ? '\n' : ', ')
  return full
    ? `${part.id} · ${part.name} · about ${part.seconds} s\n${part.about}\nFor: ${part.use}\nFill:\n${slots}\nAs a scene: ${JSON.stringify({ part: part.id, fill: Object.fromEntries(part.slots.filter((s) => !s.optional).map((s) => [s.name, s.example])), seconds: part.seconds, say: '…' })}\nA part is a starting file: after filling it you may edit its HTML and send {"part","fill","html"}.`
    : `${part.id}: ${part.about} For: ${part.use} Fill (≤ is the most characters): ${slots}.`
}

/** Words that say nothing about what a scene is for. */
const EMPTY_WORDS = new Set(
  'the and for with that this from into over what when show shows showing scene video part parts something thing some about our your their its one are was has have how'.split(
    ' '
  )
)

/**
 * The parts that fit what a scene is for, best first; every part when nothing
 * is asked. "group" keeps to one group. With sixty parts an agent can't hold
 * the list in its head, so the tool hands it the few that fit (decisions §113.6).
 */
export function findParts(query: string, group?: PartGroup): VideoPart[] {
  // A part made to lie over a clip is found by its group or by asking for a clip, never by chance.
  const overClip = /\b(clips?|footage|recording|overlay|lower third)\b/i.test(query)
  const pool = group
    ? VIDEO_PARTS.filter((part) => part.group === group)
    : VIDEO_PARTS.filter((part) => part.group !== 'overlay' || overClip)
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !EMPTY_WORDS.has(w))
  if (!words.length) return pool
  const scored = pool
    .map((part, order) => {
      const hay = [part.name, part.about, part.use, PART_GROUPS[part.group]].join(' ').toLowerCase()
      let score = 0
      for (const word of words) {
        // "counts" finds "count", "screenshots" finds "screenshot".
        const stem = word.length > 4 ? word.replace(/(ing|es|s)$/, '') : word
        if (part.id.split('-').includes(word)) score += 4
        if (part.tags.some((tag) => tag === word || tag === stem)) score += 3
        else if (part.tags.some((tag) => tag.includes(stem) || stem.includes(tag))) score += 2
        else if (hay.includes(stem)) score += 1
      }
      // Asked for over a clip: the parts made for that come first.
      if (score > 0 && overClip && part.group === 'overlay') score += 4
      return { part, score, order }
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
  return scored.map((s) => s.part)
}

/**
 * The parts a line itself names: one of its words is a word the part is known by. A part
 * found only by a word somewhere in its description is a guess, and a guess handed to a
 * model as the fix is built as it stands (a calendar for "pick up from eight", a line struck
 * out for "fifteen hundred credits": the videos of 30 Dec 2026, decisions §117.1).
 */
export function partsNamedBy(text: string): VideoPart[] {
  const words = new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !EMPTY_WORDS.has(w))
      .flatMap((w) => [w, w.length > 4 ? w.replace(/(ing|es|s)$/, '') : w])
  )
  return findParts(text).filter(
    (part) =>
      part.tags.some((tag) => words.has(tag)) || part.id.split('-').some((bit) => words.has(bit))
  )
}

/** How many parts an agent is handed to choose from (decisions §113.6). */
export const PARTS_SHOWN = 6

/** The groups in a line each, with how many parts each has: all an agent is told up front. */
export function describeGroups(): string {
  return (Object.keys(PART_GROUPS) as PartGroup[])
    .map((group) => {
      const n = VIDEO_PARTS.filter((part) => part.group === group).length
      return `"${group}" (${PART_GROUPS[group].toLowerCase()}, ${n})`
    })
    .join(', ')
}

/** A part in a few words, for a list of a whole group. */
export function namePart(part: VideoPart): string {
  return `${part.id}: ${part.about}`
}

export function groupOf(value: unknown): PartGroup | null {
  const name = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return name in PART_GROUPS ? (name as PartGroup) : null
}

/**
 * When a part's cursor clicks, in seconds into its scene: the same sums the
 * part's own script does, so the sound falls on the picture.
 */
export function partClicks(id: string, n: number, seconds: number): number[] {
  const T = seconds
  const each = (lead: number, tail: number, after: (per: number) => number): number[] => {
    const per = (T - lead - tail) / n
    return Array.from({ length: n }, (_, i) => lead + i * per + after(per))
  }
  if (id === 'cursor-clicks')
    return each(
      Math.min(0.6, T * 0.1),
      Math.min(0.7, T * 0.12),
      (per) => Math.min(0.85, per * 0.5) + 0.1
    )
  if (id === 'click-through') {
    const lead = Math.min(0.5, T * 0.08)
    const per = (T - lead) / n
    return Array.from({ length: n }, (_, i) => lead + i * per + Math.min(0.8, per * 0.36) + 0.1)
  }
  if (id === 'screen-tour')
    return each(0.7, Math.min(1, T * 0.16), (per) => Math.min(0.7, per * 0.45) + 0.06)
  return []
}

export function partOf(id: unknown): VideoPart | null {
  return (typeof id === 'string' && byId.get(id.trim().toLowerCase())) || null
}

/** "left top width height" in percent of a picture, or what is wrong with it. */
function areaOf(text: string): number[] | string {
  const n = text
    .split(/[\s,;%]+/)
    .filter(Boolean)
    .map(Number)
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v)))
    return 'is four numbers in percent of the picture: left, top, width, height, like "10 20 40 25"'
  const [x, y, w, h] = n
  if (x < 0 || y < 0 || w < 4 || h < 4 || x + w > 100.5 || y + h > 100.5)
    return 'must lie inside the picture (0 to 100) and be at least 4 wide and 4 high'
  return n
}
const IMAGE_FILE = /\.(png|jpe?g|webp)$/i
/** No "</script>" and no line ends can get out of a string in the page's script. */
const scriptSafe = (value: unknown): string =>
  JSON.stringify(value ?? null).replace(
    /[<>\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
  )

/**
 * How long a line may be before it is refused: a fifth over what the design holds is made to
 * fit by drawing the part a little smaller (never a number of one or two characters).
 */
export const roomOf = (slot: PartSlot): number =>
  slot.area || slot.picture ? slot.max : Math.floor(slot.max * 1.2)

/** The part drawn `fit` times its size, so a line a little too long holds. */
const fitted = (html: string, fit: number): string =>
  html.replace('--fit:1;', `--fit:${Math.round(Math.max(0.8, fit) * 1000) / 1000};`)

/** The page for a part with its words filled in, and the pictures it shows; throws saying what to change. */
export function fillPartScene(
  id: unknown,
  fill: unknown,
  enter?: unknown
): { html: string; images: string[] } {
  const part = partOf(id)
  if (!part)
    throw new MarketingError(
      `There is no part "${String(id).slice(0, 40)}". Ask video_parts what there is (for example find: "show the app").`
    )
  const given = (fill && typeof fill === 'object' ? fill : {}) as Record<string, unknown>
  const texts: Record<string, string> = {}
  const lists: Record<string, string[]> = {}
  const images: string[] = []
  const clean = (value: unknown): string =>
    typeof value === 'string' || typeof value === 'number'
      ? String(value).replace(/\s+/g, ' ').trim()
      : ''
  // Everything wrong with a fill is said at once: a model that hears of one field a call
  // spends a build on each (the paid run of 30 Dec 2026, decisions §117.1).
  const wrong: string[] = []
  // A line a little over its length is made to fit: the whole part is drawn that much smaller.
  let fit = 1
  const over = (slot: PartSlot, length: number): boolean => {
    if (length <= slot.max) return false
    if (slot.area || slot.picture || length > roomOf(slot)) return true
    fit = Math.min(fit, slot.max / length)
    return false
  }
  for (const slot of part.slots) {
    const value = given[slot.name]
    const where = `Part "${part.id}": "${slot.name}"`
    const checkArea = (text: string): void => {
      const area = areaOf(text)
      if (typeof area === 'string') wrong.push(`${where} (“${text.slice(0, 30)}”) ${area}.`)
    }
    if (slot.list) {
      const lines = (Array.isArray(value) ? value : []).map(clean).filter(Boolean)
      const [least, most] = slot.count!
      lists[slot.name] = lines
      if (lines.length < least || lines.length > most) {
        wrong.push(
          `${where} is a list of ${least} to ${most} lines (${slot.about.toLowerCase()}); it has ${lines.length}.`
        )
        continue
      }
      for (const long of lines.filter((line) => over(slot, line.length)))
        wrong.push(
          `${where}: “${long.slice(0, 60)}” is ${long.length} characters; a line there is at most ${slot.max}, or it won’t fit. Say it shorter.`
        )
      if (slot.area) lines.forEach(checkArea)
      if (slot.picture) {
        const bad = lines.find((line) => !IMAGE_FILE.test(line))
        if (bad)
          wrong.push(
            `${where}: “${bad.slice(0, 60)}” is not a PNG, JPEG or WebP picture in the allowed folders.`
          )
      }
      continue
    }
    const text = clean(value)
    texts[slot.name] = text
    if (!text && !slot.optional) {
      wrong.push(`${where} is missing: ${slot.about.toLowerCase()}.`)
      continue
    }
    if (over(slot, text.length))
      wrong.push(
        `${where} is ${text.length} characters; it is at most ${slot.max}, or it won’t fit. Say it shorter.`
      )
    else if (text && slot.area) checkArea(text)
    else if (text && slot.picture && !IMAGE_FILE.test(text))
      wrong.push(
        `${where} is the path of a PNG, JPEG or WebP picture in the allowed folders, like "shots/home.png".`
      )
  }
  const unknown = Object.keys(given).filter((key) => !part.slots.some((s) => s.name === key))
  if (unknown.length)
    wrong.push(
      `Part "${part.id}" has no "${unknown[0]}". It takes: ${part.slots.map((s) => s.name).join(', ')}.`
    )
  const pairs = part.slots
    .filter((s) => s.list && !(s.optional && !(lists[s.name] ?? []).length))
    .map((s) => (lists[s.name] ?? []).length)
  if (!wrong.length && !part.uneven && new Set(pairs).size > 1)
    wrong.push(`Part "${part.id}": its lists must have the same number of lines.`)
  if (wrong.length) throw new MarketingError(wrong.join('\n'))
  /** A picture's place among the scene's pictures: the same path is one picture. */
  const src = (path: string): string => {
    if (!path) return ''
    let n = images.indexOf(path)
    if (n < 0) n = images.push(path) - 1
    return `{{image:${n}}}`
  }
  const slotOf = (name: string): PartSlot | undefined => part.slots.find((s) => s.name === name)
  const html = part.html({
    text: (name) => escape(texts[name] ?? ''),
    list: (name) =>
      slotOf(name)?.picture ? (lists[name] ?? []).map(src) : (lists[name] ?? []).map(escape),
    js: (name) => scriptSafe(texts[name] ?? ''),
    image: (name) => src(texts[name] ?? ''),
    areas: (name) =>
      (slotOf(name)?.list ? (lists[name] ?? []) : texts[name] ? [texts[name]] : []).map(
        (text) => areaOf(text) as number[]
      ),
    json: scriptSafe
  })
  // A part made to lie over a clip has no entrance of the whole: the footage is already there.
  const arrives = part.group === 'overlay' ? null : entranceOf(enter)
  return { html: withEntrance(fit < 1 ? fitted(html, fit) : html, arrives), images }
}

/** The page alone, for a part that shows no picture. */
export function fillPart(id: unknown, fill: unknown): string {
  return fillPartScene(id, fill).html
}
