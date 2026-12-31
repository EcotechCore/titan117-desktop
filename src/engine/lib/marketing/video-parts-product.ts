/**
 * Ready parts that show a piece of the product, rebuilt, and three for numbers
 * (decisions §113). Each is our own rebuild, drawn with our own timeline, of a
 * move described in a ShotCraft recipe card (Apache 2.0, SOURCES.md): the card
 * is named in `from`. None of ShotCraft's code is here.
 */
import { page, type VideoPart } from './video-part-kit'

/** The frame's unit in pixels (as `--u` in the page), the scene's length and whether the frame is not wide. */
const UNIT = `const vm = Math.min(scene.width, scene.height) / 100;const u = Math.min(Math.max(vm, scene.width * .0072), vm * 1.3);const S = scene.seconds;const narrow = scene.width < scene.height * 1.1;`
/** A start for a change that lasts d seconds, moved past the moments the check looks at. */
const CLEAR = `const clear = (c, d) => {for (const k of [.3, .5, .75]) {const h = k * scene.seconds;if (h > c - .04 && h < c + d + .04) c = h + .06}return c};`
const LOOK = `const look = getComputedStyle(document.documentElement);const primary = look.getPropertyValue('--primary').trim();const onPrimary = look.getPropertyValue('--on-primary').trim();`
const INK = '#101828'

export const PRODUCT_PARTS: VideoPart[] = [
  {
    id: 'card-deal',
    group: 'product',
    from: 'deck-deal-flyin',
    name: 'Cards dealt',
    about:
      'Four to six cards are dealt fast from a pile into a grid, each with a short label, under a heading.',
    use: 'There is a lot of it: the agents, the templates, the things it can make. One or two words a card.',
    tags: ['cards', 'deal', 'grid', 'many', 'list', 'wall', 'collection', 'features'],
    seconds: 4.5,
    slots: [
      { name: 'title', about: 'The heading above', example: 'A whole team, ready', max: 32 },
      {
        name: 'cards',
        about: 'Four to six labels of one or two words',
        example: ['Researcher', 'Writer', 'Designer', 'Code builder', 'Marketer', 'Assistant'],
        list: true,
        max: 16,
        count: [4, 6]
      }
    ],
    html: (f) =>
      page(
        `.sm{font-size:7vmin}
        .deal{display:grid;grid-template-columns:repeat(3,1fr);gap:2.4vmin;width:100%}
        .dc{position:relative;display:flex;align-items:center;gap:2.2vmin;min-height:20vmin;padding:2.6vmin 3vmin;border-radius:calc(var(--radius) * 1.2);background:var(--light);box-shadow:0 1.6vmin 4vmin rgba(0,0,0,.4);box-sizing:border-box}
        .dc u{flex:none;width:6vmin;height:6vmin;border-radius:1.6vmin;background:var(--primary)}
        .dc b{font-size:4.6vmin;line-height:1.15;color:${INK}}
        @media (max-aspect-ratio:11/10){.deal{grid-template-columns:repeat(2,1fr)}}
        @media (max-aspect-ratio:3/4){.dc{min-height:32vmin;flex-direction:column;align-items:flex-start;justify-content:space-between;padding:3.4vmin}.dc b{font-size:5.4vmin}.dc u{width:8vmin;height:8vmin}}`,
        `<main class="stage"><h2 class="sm">${f.text('title')}</h2><div class="deal">${f
          .list('cards')
          .map((card) => `<div class="dc"><u></u><b>${card}</b></div>`)
          .join('')}</div></main>`,
        `${UNIT}const cards = Array.from(document.querySelectorAll('.dc'));const grid = document.querySelector('.deal');
        const gx = grid.offsetWidth / 2;const gy = grid.offsetHeight / 2;const first = .45;
        const step = Math.max(.06, Math.min(.13, (S * .3 - first - .4) / (cards.length - 1)));
        tl.from('h2', { y: '3vmin' }, 0)
          .fromTo('.deal', { y: 0 }, { y: u * 1.2, duration: .16, ease: 'power2.in' }, first - .26)
          .to('.deal', { y: 0, duration: .2, ease: 'power2.out' }, first - .1);
        cards.forEach((card, i) => {
          const side = i % 2 ? 1 : -1;const at = first + i * step;card.style.zIndex = String(cards.length - i);
          tl.from(card, { x: gx - (card.offsetLeft + card.offsetWidth / 2) + side * u * .6, y: gy - (card.offsetTop + card.offsetHeight / 2) - i * u * .5, rotation: side * (2 + i * 1.5), scale: .78, duration: .42, ease: 'expo.out' }, at)
            .from(card.querySelector('b'), { opacity: 0, duration: .18 }, at + .14);
        });`
      )
  },
  {
    id: 'card-fan',
    group: 'product',
    from: 'card-stack',
    name: 'Cards fan out',
    about:
      'Cards spring up one by one into a pile, then the pile fans out and each card shows its label.',
    use: 'A set of things as one, then each of them: the templates, the plans, the kinds of work.',
    tags: ['cards', 'pile', 'stack', 'fan', 'set', 'templates', 'spread', 'collection'],
    seconds: 5,
    slots: [
      { name: 'title', about: 'The heading above', example: 'One brief, five drafts', max: 30 },
      {
        name: 'cards',
        about: 'Three to five labels, a word or two each',
        example: ['Blog post', 'Newsletter', 'Ad copy', 'Video', 'Landing'],
        list: true,
        max: 12,
        count: [3, 5]
      }
    ],
    html: (f) =>
      page(
        `.sm{font-size:7vmin}
        .table{position:relative;width:100%;height:46vmin}
        .fc{position:absolute;left:calc(50% - 17vmin);top:calc(50% - 21vmin);width:34vmin;height:42vmin;padding:2.6vmin;border-radius:calc(var(--radius) * 1.3);background:var(--light);border:.6vmin solid var(--light);box-shadow:0 1.6vmin 4vmin rgba(0,0,0,.45);display:flex;flex-direction:column;gap:1.6vmin;box-sizing:border-box}
        .fc b{font-size:3.4vmin;line-height:1.15;color:${INK};max-width:64%;min-height:2.3em}
        .fc i{display:block;height:1.6vmin;border-radius:1vmin;background:rgba(16,24,40,.12)}
        .fc i:last-child{width:60%}
        .fc .pic{flex:1;height:auto;border-radius:var(--radius);background:rgba(16,24,40,.07)}
        @media (max-aspect-ratio:11/10){.table{height:64vmin}.fc{left:calc(50% - 31vmin);top:calc(50% - 13vmin);width:62vmin;height:26vmin}.fc b{max-width:none;min-height:0;font-size:4vmin}}
        @media (max-aspect-ratio:3/4){.table{height:112vmin}.fc{left:calc(50% - 39vmin);top:calc(50% - 22vmin);width:78vmin;height:44vmin;padding:3.6vmin}.fc b{font-size:5.6vmin}}`,
        `<main class="stage"><h2 class="sm">${f.text('title')}</h2><div class="table">${f
          .list('cards')
          .map((card) => `<div class="fc"><b>${card}</b><i class="pic"></i><i></i><i></i></div>`)
          .join('')}</div></main>`,
        `${UNIT}${CLEAR}${LOOK}const cards = Array.from(document.querySelectorAll('.fc'));const n = cards.length;const mid = (n - 1) / 2;
        const fan = clear(Math.max(1.3, Math.min(1.7, S * .27)), .7);const down = scene.height > scene.width * 1.3 ? 15 : 9.5;
        tl.from('h2', { y: '3vmin' }, 0);
        cards.forEach((card, i) => {
          const k = i - mid;const side = i % 2 ? 1 : -1;
          const land = i ? .1 + .72 * (1 - Math.pow(1 - i / n, 2)) : 0;
          const to = narrow ? { x: side * u * 1.4, y: k * u * down, rotation: side * .8 } : { x: k * u * 23, y: k * k * u * 1.1, rotation: k * 3.5 };
          tl.fromTo(card, { y: i ? u * 90 : u * 8, rotation: side * 7 }, { y: -i * u * .7, rotation: side * 1.5, duration: .5, ease: 'spring(.5)' }, land)
            .to(card, { ...to, duration: .6, ease: 'spring(.6)' }, fan)
            .from(card.querySelector('b'), { opacity: 0, duration: .25 }, fan + .2);
        });
        tl.fromTo(cards[Math.round(mid)], { borderColor: 'rgba(255, 255, 255, 0)' }, { borderColor: primary, duration: .3, immediateRender: false }, fan + 1.1)`
      )
  },
  {
    id: 'list-pile',
    group: 'product',
    from: 'list-stack-press',
    name: 'Rows pile up',
    about:
      'Rows fly up one by one and land on a pile, which presses down a little each time, while a counter counts them.',
    use: 'Work that adds up: tasks done, leads found, posts written. The rows are real ones.',
    tags: ['list', 'rows', 'pile', 'stack', 'count', 'counter', 'tasks', 'feed', 'inbox'],
    seconds: 5,
    slots: [
      {
        name: 'rows',
        about: 'Three to five rows, a few words each',
        example: [
          'Blog post drafted',
          'Twelve leads found',
          'Invoices sorted',
          'Cover image made',
          'Inbox answered'
        ],
        list: true,
        max: 30,
        count: [3, 5]
      },
      { name: 'counted', about: 'What is counted', example: 'tasks done today', max: 24 }
    ],
    html: (f) =>
      page(
        `.lp{display:grid;grid-template-columns:30vmin 1fr;align-items:center;gap:5vmin;width:100%}
        .cnt{display:flex;flex-direction:column;gap:4vmin}
        .cnt b{font-size:28vmin;line-height:.95;font-weight:var(--heading-weight);letter-spacing:-.04em;color:#fff;font-variant-numeric:tabular-nums}
        .cnt span{font-size:4.4vmin;line-height:1.25;font-weight:600;color:#fff}
        .pile{display:flex;flex-direction:column-reverse;gap:1.4vmin}
        .pr{display:flex;align-items:center;gap:2.4vmin;padding:2.8vmin 3vmin;border-radius:var(--radius);background:var(--light);box-shadow:0 1vmin 3vmin rgba(0,0,0,.35)}
        .pr u{flex:none;width:4.4vmin;height:4.4vmin;border-radius:50%;background:var(--primary)}
        .pr span{font-size:4.2vmin;font-weight:600;line-height:1.2;color:${INK}}
        @media (max-aspect-ratio:11/10){.lp{grid-template-columns:1fr;gap:4vmin}.cnt{flex-direction:row;align-items:center;gap:3vmin}.cnt b{font-size:15vmin}.pr{padding:2.2vmin 3vmin}}
        @media (max-aspect-ratio:3/4){.lp{gap:6vmin}.cnt b{font-size:30vmin}.cnt span{font-size:5vmin}.pr{padding:4.4vmin 3.4vmin}.pr span{font-size:4.8vmin}}`,
        `<main class="stage"><div class="lp"><div class="cnt"><b id="n">0</b><span>${f.text('counted')}</span></div><div class="pile">${f
          .list('rows')
          .map((row) => `<div class="pr"><u></u><span>${row}</span></div>`)
          .join('')}</div></div></main>`,
        `${UNIT}${CLEAR}const rows = Array.from(document.querySelectorAll('.pr'));const n = document.getElementById('n');
        const step = Math.min(.62, (S - 1.7) / rows.length);const lands = [];let c = .3;
        tl.from('.cnt', { x: '-2vmin' }, 0);
        rows.forEach((row, i) => {
          c = clear(Math.max(.3 + i * step, c), .4);const land = c + .34;lands.push(land);
          tl.from(row, { y: scene.height * 1.2, rotation: i % 2 ? 4 : -4, duration: .36, ease: 'cubic-bezier(.3,.2,.3,1)' }, c)
            .fromTo(n, { y: 0 }, { y: -u * 1.4, duration: .08, ease: 'power2.out', immediateRender: false }, land)
            .to(n, { y: 0, duration: .25, ease: 'back.out' }, land + .08);
          if (i) tl.to(rows.slice(0, i), { y: u * .9, duration: .08, ease: 'power2.out' }, land - .02).to(rows.slice(0, i), { y: 0, duration: .3, ease: 'back.out' }, land + .06);
          c += .5;
        });
        scene.onFrame((t) => {n.textContent = String(lands.filter((land) => t >= land).length)});`
      )
  },
  {
    id: 'row-set-in',
    group: 'product',
    from: 'row-embed',
    name: 'Row sets in',
    about:
      'A list of three rows with a gap: a new row comes down tilted, flattens and sets into the gap, its edge lighting up.',
    use: 'Something new arriving in the product: a task added, a result filed, a new member of the list.',
    tags: ['row', 'list', 'new', 'added', 'insert', 'window', 'item', 'arrives', 'depth'],
    seconds: 4,
    slots: [
      { name: 'title', about: 'The list’s own title', example: 'Today', max: 30 },
      {
        name: 'rows',
        about: 'The three rows already there',
        example: ['Researcher · market scan', 'Writer · weekly post', 'Designer · cover image'],
        list: true,
        max: 34,
        count: [3, 3]
      },
      {
        name: 'added',
        about: 'The row that arrives',
        example: 'Code builder · pricing page',
        max: 34
      }
    ],
    html: (f) => {
      const [first, ...rest] = f.list('rows')
      const row = (text: string): string => `<div class="r old"><u></u><span>${text}</span></div>`
      return page(
        `.stage{align-items:center}
        .win{width:min(82vw,116vmin);border-radius:calc(var(--radius) * 1.4);background:var(--light);box-shadow:0 5vmin 12vmin rgba(0,0,0,.45)}
        .top{display:flex;align-items:center;gap:1.2vmin;padding:2.2vmin 3vmin;border-bottom:.3vmin solid rgba(16,24,40,.1)}
        .top i{width:1.6vmin;height:1.6vmin;border-radius:50%;background:rgba(16,24,40,.22)}
        .top b{margin-left:1.6vmin;font-size:3.4vmin;color:${INK}}
        .rows{padding:2vmin;display:flex;flex-direction:column;gap:1.4vmin}
        .r{position:relative;display:flex;align-items:center;gap:2vmin;padding:2.6vmin;border-radius:var(--radius);font-size:3.6vmin;font-weight:600;color:${INK};background:rgba(16,24,40,.06)}
        .r u{flex:none;width:4.4vmin;height:4.4vmin;border-radius:50%;background:rgba(16,24,40,.18)}
        .slot{position:relative}
        .dash{position:absolute;inset:0;border-radius:var(--radius);border:.4vmin dashed rgba(16,24,40,.3)}
        .r.new{background:#fff;box-shadow:0 1.2vmin 3vmin rgba(16,24,40,.25)}
        .new u{background:var(--primary)}
        .edge{position:absolute;left:0;right:0;bottom:0;height:.9vmin;border-radius:0 0 var(--radius) var(--radius);background:var(--primary)}
        .glow{position:absolute;inset:-.5vmin;border-radius:calc(var(--radius) * 1.2);border:.8vmin solid var(--primary);opacity:0}`,
        `<main class="stage"><div class="win"><div class="top"><i></i><i></i><i></i><b>${f.text('title')}</b></div><div class="rows">${row(first ?? '')}<div class="slot"><i class="dash"></i><div class="r new"><u></u><span>${f.text('added')}</span><i class="edge"></i><i class="glow"></i></div></div>${rest.map(row).join('')}</div></div></main>`,
        `${UNIT}${CLEAR}const fly = clear(S * .325, .62);const land = fly + .5;const row = document.querySelector('.new');
        const below = Array.from(document.querySelectorAll('.old')).slice(1);
        tl.from('.win', { y: '5vmin', duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .set(row, { perspective: 900 }, 0)
          .from(row, { y: -u * 26, rotationX: 58, scale: 1.08, duration: .5, ease: 'cubic-bezier(.5,0,.8,.75)' }, fly)
          .from(row, { opacity: 0, duration: .16 }, fly)
          .to(row, { y: u * .5, duration: .07, ease: 'power2.out' }, land)
          .to(row, { y: 0, duration: .25, ease: 'back.out' }, land + .07)
          .to(below, { y: u * .6, duration: .08, ease: 'power2.out' }, land)
          .to(below, { y: 0, duration: .3, ease: 'back.out' }, land + .08)
          .to('.dash', { opacity: 0, duration: .15 }, land - .05)
          .from('.edge', { scaleX: 0, duration: .4, ease: 'expo.out' }, land)
          .fromTo('.glow', { opacity: .9, scale: 1 }, { opacity: 0, scale: 1.04, duration: .55, ease: 'power2.out', immediateRender: false }, land)`
      )
    }
  },
  {
    id: 'card-fills',
    group: 'product',
    from: 'product-card-progressive-assemble',
    name: 'Card fills in',
    about:
      'A details card fills itself in field by field: a title, a tag, then two or three lines of label and value, a marker jumping ahead of each.',
    use: 'The product working something out and writing it down: a lead, an order, a brief, a result.',
    tags: ['card', 'details', 'fields', 'form', 'fill', 'extract', 'record', 'profile', 'data'],
    seconds: 4.5,
    slots: [
      { name: 'title', about: 'The card’s title', example: 'New lead: Northwind', max: 28 },
      { name: 'tag', about: 'A word or two in a pill', example: 'Qualified', max: 16 },
      {
        name: 'labels',
        about: 'Two or three field names',
        example: ['Contact', 'Budget', 'Next step'],
        list: true,
        max: 14,
        count: [2, 3]
      },
      {
        name: 'values',
        about: 'The value of each field',
        example: ['Maria Lopez', '$4,000 a month', 'Call on Tuesday'],
        list: true,
        max: 24,
        count: [2, 3]
      }
    ],
    html: (f) =>
      page(
        `.stage{align-items:center}
        .card{position:relative;width:min(82vw,108vmin);padding:5vmin 5.4vmin;border-radius:calc(var(--radius) * 1.6);background:var(--light);box-shadow:0 5vmin 12vmin rgba(0,0,0,.45);display:flex;flex-direction:column;align-items:flex-start;gap:3vmin;box-sizing:border-box}
        .f{position:relative}
        .ph{position:absolute;left:0;top:16%;bottom:16%;width:100%;border-radius:1.2vmin;background:rgba(16,24,40,.1)}
        .ttl{font-size:7.2vmin;line-height:1.1;font-weight:var(--heading-weight);letter-spacing:-.02em;color:${INK}}
        .tag{display:inline-block;padding:1.5vmin 3.2vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:3.6vmin;font-weight:700}
        .ln{display:flex;justify-content:space-between;align-items:baseline;gap:3vmin;width:100%;padding-top:2.8vmin;border-top:.3vmin solid rgba(16,24,40,.12)}
        .ln .ph{top:3.6vmin;bottom:.6vmin}
        .k{font-size:3.6vmin;font-weight:600;color:#475467}
        .v{font-size:4.4vmin;font-weight:700;color:${INK};text-align:right}
        .mark{position:absolute;left:0;top:0;width:1.1vmin;height:6vmin;border-radius:1vmin;background:var(--primary)}
        @media (max-aspect-ratio:11/10){.ln{flex-direction:column;gap:.6vmin}.v{text-align:left}}`,
        `<main class="stage"><div class="card"><div class="f ttl"><i class="ph"></i><span class="tx">${f.text('title')}</span></div><div class="f"><i class="ph"></i><span class="tag tx">${f.text('tag')}</span></div>${f
          .list('labels')
          .map(
            (label, i) =>
              `<div class="f ln"><i class="ph"></i><span class="k tx">${label}</span><span class="v tx">${f.list('values')[i] ?? ''}</span></div>`
          )
          .join('')}<i class="mark"></i></div></main>`,
        `${UNIT}${CLEAR}const fields = Array.from(document.querySelectorAll('.f'));const mark = document.querySelector('.mark');
        const spot = (el) => ({ x: el.offsetLeft - u * 2.6, y: el.offsetTop + el.offsetHeight - (el.querySelector('.tx').offsetHeight + mark.offsetHeight) / 2 });
        const step = Math.min(.6, (S - 1.7) / (fields.length - 1));let at = 0;
        tl.from('.card', { y: '5vmin', duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .set(mark, spot(fields[0]), 0)
          .set(fields[0].querySelector('.ph'), { opacity: 0 }, 0);
        fields.slice(1).forEach((field, i) => {
          at = clear(Math.max(.6 + i * step, at + .4), .32);
          tl.to(mark, { ...spot(field), duration: .18, ease: 'power3.out' }, at - .24)
            .to(field.querySelector('.ph'), { opacity: 0, duration: .15 }, at)
            .from(field.querySelectorAll('.tx'), { opacity: 0, x: -u * 1.6, duration: .3, ease: 'power3.out', stagger: .08 }, at);
        });
        tl.to(mark, { opacity: 0, scaleY: 0, duration: .25 }, at + .6)`
      )
  },
  {
    id: 'sources-join',
    group: 'product',
    from: 'bezier-source-converge-merge',
    name: 'Sources join',
    about:
      'Three or four named sources, with curved lines drawn from each to one named point, which lights up when they arrive.',
    use: 'Many things brought into one place: sources into a report, tools into one app, files into one memory.',
    tags: ['sources', 'merge', 'join', 'lines', 'flow', 'into one', 'combine', 'inputs', 'connect'],
    seconds: 4.5,
    slots: [
      {
        name: 'sources',
        about: 'Three or four names, a word or two each',
        example: ['Your website', 'Your inbox', 'Your files', 'Your notes'],
        list: true,
        max: 16,
        count: [3, 4]
      },
      { name: 'into', about: 'Where they all go', example: 'One memory', max: 14 }
    ],
    html: (f) =>
      page(
        `.map{position:relative;display:flex;align-items:center;justify-content:space-between;width:100%}
        .wires{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}
        .wires path{fill:none;stroke:rgba(255,255,255,.62);stroke-width:.5vmin;stroke-linecap:round}
        .wires circle{fill:#fff}
        .src{position:relative;display:flex;flex-direction:column;gap:3.4vmin;align-items:flex-start}
        .chip{display:flex;align-items:center;gap:1.8vmin;padding:2.4vmin 3.2vmin;border-radius:var(--radius);background:var(--light);font-size:4.6vmin;font-weight:700;color:${INK};white-space:nowrap;box-shadow:0 1vmin 3vmin rgba(0,0,0,.35)}
        .chip u{width:3.8vmin;height:3.8vmin;border-radius:50%;background:var(--primary)}
        .to{position:relative;display:grid;place-items:center;min-width:38vmin;padding:8vmin 5vmin;border-radius:calc(var(--radius) * 2);background:rgba(255,255,255,.08);border:.5vmin solid rgba(255,255,255,.5);font-size:6.2vmin;font-weight:800;color:#fff;white-space:nowrap;box-sizing:border-box}
        .ring{position:absolute;inset:-.5vmin;border-radius:inherit;border:.8vmin solid #fff;opacity:0}
        @media (max-aspect-ratio:11/10){.map{flex-direction:column;align-items:flex-start;gap:10vmin}.to{align-self:flex-end;padding:6vmin 5vmin}}
        @media (max-aspect-ratio:3/4){.map{gap:26vmin}.to{padding:9vmin 5vmin}.src{gap:4.4vmin}}`,
        `<main class="stage"><div class="map"><svg class="wires"></svg><div class="src">${f
          .list('sources')
          .map((source) => `<div class="chip"><u></u><span>${source}</span></div>`)
          .join(
            ''
          )}</div><div class="to"><span>${f.text('into')}</span><i class="ring"></i></div></div></main>`,
        `${UNIT}${CLEAR}${LOOK}const map = document.querySelector('.map');const box = map.getBoundingClientRect();const target = document.querySelector('.to');const tb = target.getBoundingClientRect();
        const svg = document.querySelector('.wires');const NS = svg.namespaceURI;const chips = Array.from(document.querySelectorAll('.chip'));
        const lit = clear(Math.min(1.9, S * .36), .5);
        const lane = Math.max(Math.max(...chips.map((chip) => chip.getBoundingClientRect().right)) - box.left + u * 3, tb.left - box.left + u * 4);
        const wires = chips.map((chip, i) => {
          const b = chip.getBoundingClientRect();const sx = b.right - box.left;const sy = b.top + b.height / 2 - box.top;const k = i - (chips.length - 1) / 2;let d;
          if (narrow) {const tx = Math.min(lane + (chips.length - 1 - i) * u * 3.5, tb.right - box.left - u * 3);const ty = tb.top - box.top;d = 'M' + sx + ',' + sy + ' C' + tx + ',' + sy + ' ' + tx + ',' + sy + ' ' + tx + ',' + ty}
          else {const tx = tb.left - box.left;const ty = tb.top + tb.height / 2 - box.top + k * u * 2.6;const mx = (sx + tx) / 2;d = 'M' + sx + ',' + sy + ' C' + mx + ',' + sy + ' ' + mx + ',' + ty + ' ' + tx + ',' + ty}
          const path = document.createElementNS(NS, 'path');path.setAttribute('d', d);svg.appendChild(path);
          const dot = document.createElementNS(NS, 'circle');dot.setAttribute('r', String(u * .9));svg.appendChild(dot);
          const start = .35 + i * .12;
          tl.fromTo(path, { draw: 0 }, { draw: 1, duration: lit - start, ease: 'none' }, start).from(path, { opacity: 0, duration: .01 }, start);
          return { path, dot, start, i, len: path.getTotalLength() };
        });
        scene.onFrame((t) => {for (const w of wires) {
          const q = t < lit ? Math.min(1, Math.max(0, (t - w.start) / (lit - w.start))) : ((t - lit) * .5 + w.i * .23) % 1;
          const pt = w.path.getPointAtLength(w.len * q);w.dot.setAttribute('cx', pt.x.toFixed(2));w.dot.setAttribute('cy', pt.y.toFixed(2));
          w.dot.style.opacity = t < w.start ? '0' : '1';
        }});
        tl.from('.chip', { x: -u * 3, stagger: .06 }, 0)
          .to(target, { backgroundColor: primary, color: onPrimary, borderColor: primary, duration: .25 }, lit)
          .to(target, { scale: 1.07, duration: .12, ease: 'power2.out' }, lit)
          .to(target, { scale: 1, duration: .3, ease: 'back.out' }, lit + .12)
          .fromTo('.ring', { opacity: .9, scale: 1 }, { opacity: 0, scale: 1.25, duration: .6, ease: 'power2.out', immediateRender: false }, lit)`
      )
  },
  {
    id: 'hub-links',
    group: 'product',
    from: 'integration-hub-map',
    name: 'Hub and its tools',
    about:
      'A hub in the middle with its name; four to six named tools pop in around it and lines join them all to the hub at once.',
    use: 'What the product works with: the tools it connects, the agents around one memory. Only ones it really has.',
    tags: [
      'hub',
      'integrations',
      'tools',
      'connect',
      'network',
      'lines',
      'works with',
      'ecosystem'
    ],
    seconds: 4,
    slots: [
      { name: 'hub', about: 'The name in the middle', example: 'Titan117', max: 14 },
      {
        name: 'tools',
        about: 'Four to six names around it',
        example: ['Your email', 'Calendar', 'Your files', 'Browser', 'Code editor'],
        list: true,
        max: 14,
        count: [4, 6]
      }
    ],
    html: (f) =>
      page(
        `.map{position:absolute!important;inset:0}
        .wires{position:absolute;left:0;top:0;width:100%;height:100%}
        .wires line{stroke:rgba(255,255,255,.62);stroke-width:.5vmin;stroke-linecap:round}
        .wires circle{fill:#fff}
        .node{position:absolute;display:grid;place-items:center;white-space:nowrap}
        .hub{padding:5.4vmin 6.4vmin;border-radius:calc(var(--radius) * 2.2);background:var(--primary);color:var(--on-primary);font-size:7vmin;font-weight:800;box-shadow:0 3vmin 8vmin rgba(0,0,0,.45)}
        .tool{padding:2.6vmin 3.4vmin;border-radius:var(--radius);background:var(--light);color:${INK};font-size:4.6vmin;font-weight:700;box-shadow:0 1vmin 3vmin rgba(0,0,0,.35)}
        .ring{position:absolute;inset:0;border-radius:inherit;border:.8vmin solid var(--primary);opacity:0}
        @media (max-aspect-ratio:11/10){.hub{font-size:6vmin;padding:4.6vmin 5.4vmin}}`,
        `<main class="stage"><div class="map"><svg class="wires"></svg>${f
          .list('tools')
          .map((tool) => `<div class="node tool"><span>${tool}</span></div>`)
          .join(
            ''
          )}<div class="node hub"><span>${f.text('hub')}</span><i class="ring"></i></div></div></main>`,
        `${UNIT}const W = scene.width;const H = scene.height;const cx = W / 2;const cy = H / 2;
        const hub = document.querySelector('.hub');const tools = Array.from(document.querySelectorAll('.tool'));const n = tools.length;
        const svg = document.querySelector('.wires');const NS = svg.namespaceURI;
        const put = (el, x, y) => {el.style.left = (x - el.offsetWidth / 2) + 'px';el.style.top = (y - el.offsetHeight / 2) + 'px'};
        put(hub, cx, cy);
        const widest = Math.max(...tools.map((el) => el.offsetWidth));
        const rx = Math.min(W / 2 - widest / 2 - u * 4, u * 52);const ry = Math.min(H / 2 - u * 11, u * 58);const first = n === 4 ? -45 : -90;
        const arc = (count) => count === 1 ? [90] : count === 2 ? [130, 50] : [150, 90, 30];const above = Math.ceil(n / 2);
        const angles = narrow ? arc(above).map((a) => -a).concat(arc(n - above)) : tools.map((_, i) => first + i * 360 / n);
        const hw = hub.offsetWidth / 2 + u * 2;const hh = hub.offsetHeight / 2 + u * 2;const within = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
        const links = tools.map((el, i) => {
          const a = angles[i] * Math.PI / 180;const w = el.offsetWidth / 2;const h = el.offsetHeight / 2;let x = cx;let y = cy;
          for (let far = 1; far < 2.4; far += .06) {x = within(cx + rx * Math.cos(a) * far, w + u * 3, W - w - u * 3);y = within(cy + ry * Math.sin(a) * far, h + u * 4, H - h - u * 4);if (Math.abs(x - cx) - w >= hw || Math.abs(y - cy) - h >= hh) break}
          put(el, x, y);
          const line = document.createElementNS(NS, 'line');line.setAttribute('x1', x);line.setAttribute('y1', y);line.setAttribute('x2', cx);line.setAttribute('y2', cy);svg.appendChild(line);
          const dot = document.createElementNS(NS, 'circle');dot.setAttribute('r', String(u * .9));svg.appendChild(dot);
          return { x, y, line, dot, i };
        });
        const join = Math.min(.95, S * .24);const flow = join + .45;
        scene.onFrame((t) => {for (const k of links) {
          const q = (((t - flow) * .55 + k.i * .37) % 1 + 1) % 1;
          k.dot.setAttribute('cx', (k.x + (cx - k.x) * q).toFixed(2));k.dot.setAttribute('cy', (k.y + (cy - k.y) * q).toFixed(2));
          k.dot.style.opacity = t < flow ? '0' : '1';
        }});
        tl.from(hub, { scale: .7, duration: m.move * 1.2, ease: 'back.out' }, 0)
          .from(tools, { scale: .3, opacity: 0, duration: .4, ease: 'back.out', stagger: .03 }, join - .45)
          .fromTo(links.map((k) => k.line), { draw: 0 }, { draw: 1, duration: .45, ease: 'power3.out' }, join)
          .from(links.map((k) => k.line), { opacity: 0, duration: .01 }, join)
          .fromTo('.ring', { opacity: .9, scale: 1 }, { opacity: 0, scale: 1.3, duration: .6, ease: 'power2.out', immediateRender: false }, flow)`
      )
  },
  {
    id: 'grid-lights',
    group: 'product',
    from: 'wall-reveal-moves',
    name: 'Grid lights up',
    about:
      'A grid of six tiles, one larger, lights up tile by tile in place, each with a short label, under a heading.',
    use: 'A calm overview of what is in the product: six features, six kinds of work. The first tile is the main one.',
    tags: ['grid', 'bento', 'tiles', 'features', 'overview', 'wall', 'light up', 'six'],
    seconds: 4.5,
    slots: [
      { name: 'title', about: 'The heading above', example: 'Everything in one app', max: 32 },
      {
        name: 'tiles',
        about: 'Six labels; the first is the large tile',
        example: [
          'A team of agents',
          'Shared memory',
          'Asks first',
          'Works offline',
          'Your files',
          'Remote control'
        ],
        list: true,
        max: 18,
        count: [6, 6]
      }
    ],
    html: (f) =>
      page(
        `.sm{font-size:7vmin}
        .bento{display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:14vmin;gap:2vmin;width:100%}
        .tile{position:relative;display:flex;flex-direction:column;justify-content:space-between;padding:2.2vmin 2.4vmin;border-radius:calc(var(--radius) * 1.2);background:rgba(255,255,255,.06);border:.3vmin solid rgba(255,255,255,.16);box-sizing:border-box}
        .tile:first-child{grid-column:span 2;grid-row:span 2}
        .tile b{font-size:3.6vmin;line-height:1.12;color:#fff;opacity:.4}
        .tile:first-child b{font-size:6.6vmin}
        .tile u{width:3.6vmin;height:3.6vmin;border-radius:1.1vmin;background:rgba(255,255,255,.22)}
        .tile:first-child u{width:7vmin;height:7vmin;border-radius:2vmin}
        .tile.on{background:var(--light);border-color:var(--light)}
        .tile.on b{color:${INK};opacity:1}
        .tile.on u{background:var(--primary)}
        .glow{position:absolute;inset:-.3vmin;border-radius:inherit;border:.8vmin solid var(--primary);opacity:0}
        @media (max-aspect-ratio:11/10){.bento{grid-auto-rows:19vmin}}
        @media (max-aspect-ratio:3/4){.bento{grid-template-columns:repeat(2,1fr);grid-auto-rows:24vmin}.tile:first-child{grid-row:span 1}.tile:last-child{grid-column:span 2}.tile b{font-size:4.4vmin}}`,
        `<main class="stage"><h2 class="sm">${f.text('title')}</h2><div class="bento">${f
          .list('tiles')
          .map((tile) => `<div class="tile"><u></u><b>${tile}</b><i class="glow"></i></div>`)
          .join('')}</div></main>`,
        `${UNIT}const tiles = Array.from(document.querySelectorAll('.tile'));
        const step = Math.max(.16, Math.min(.3, (S * .5 - .4) / tiles.length));const cues = tiles.map((_, i) => i ? .15 + i * step : 0);
        tl.from('h2', { y: '3vmin' }, 0);
        tiles.forEach((tile, i) => {
          tl.fromTo(tile.querySelector('.glow'), { opacity: 1, scale: 1 }, { opacity: 0, scale: 1.05, duration: .5, ease: 'power2.out', immediateRender: false }, cues[i]);
          if (i) tl.fromTo(tile.querySelector('b'), { y: u * 1.2 }, { y: 0, duration: .35, ease: 'power3.out', immediateRender: false }, cues[i]);
        });
        scene.onFrame((t) => {tiles.forEach((tile, i) => tile.classList.toggle('on', t >= cues[i]))});`
      )
  },
  {
    id: 'switch-over',
    group: 'product',
    from: 'segmented-thumb-hero',
    name: 'Switch flips',
    about:
      'A very large two-option switch: a cursor comes in and presses, the thumb slides to the other option, and the line under it changes to match.',
    use: 'A mode or a choice in the product, in its own words: from one way of working to the other.',
    tags: ['switch', 'toggle', 'mode', 'option', 'choose', 'cursor', 'press', 'segmented'],
    seconds: 4,
    slots: [
      { name: 'left', about: 'The option it starts on', example: 'Ask first', max: 10 },
      { name: 'right', about: 'The option it moves to', example: 'Autopilot', max: 10 },
      {
        name: 'before',
        about: 'A line for the first option',
        example: 'Agents check with you before they act',
        max: 40
      },
      {
        name: 'after',
        about: 'A line for the second option',
        example: 'Agents finish the job on their own',
        max: 40
      }
    ],
    html: (f) =>
      page(
        `.sw{position:relative;display:grid;place-items:center}
        .track{position:relative;display:grid;grid-template-columns:1fr 1fr;width:min(82vw,108vmin);padding:1.6vmin;border-radius:20vmin;background:rgba(255,255,255,.1);border:.4vmin solid rgba(255,255,255,.24);box-sizing:border-box}
        .thumb{position:absolute;left:1.6vmin;top:1.6vmin;bottom:1.6vmin;width:calc(50% - 1.6vmin);border-radius:20vmin;background:var(--light);box-shadow:0 1.4vmin 4vmin rgba(0,0,0,.4)}
        .opt{position:relative;display:grid;place-items:center;padding:5.8vmin 2vmin;font-size:7vmin;font-weight:800;color:#fff;white-space:nowrap}
        .opt.in{color:${INK}}
        .tap{position:absolute;left:calc(76% - 2.5vmin);top:calc(70% - 3.6vmin);width:10vmin;height:10vmin;border-radius:50%;border:.7vmin solid #fff;opacity:0;box-sizing:border-box}
        .cur{position:absolute;left:76%;top:70%;width:15vmin;height:15vmin;filter:drop-shadow(0 1.2vmin 1.6vmin rgba(0,0,0,.5))}
        .say{display:grid;place-items:center;width:100%}
        .say p{grid-area:1/1;font-size:5vmin;font-weight:600;color:#fff;text-align:center;text-wrap:balance}
        @media (max-aspect-ratio:11/10){.opt{font-size:5.4vmin}}`,
        `<main class="stage centre"><div class="sw"><div class="track"><i class="thumb"></i><div class="opt in" id="a"><span>${f.text('left')}</span></div><div class="opt" id="b"><span>${f.text('right')}</span></div></div><i class="tap"></i>
        <svg class="cur" viewBox="0 0 24 24"><path d="M5 3l14 8.2-6.2 1.5L16.6 20l-2.9 1.4-3.7-7.2L5 18.6z" fill="#fff" stroke="#101828" stroke-width="1.3" stroke-linejoin="round"/></svg></div><div class="say"><p id="p">${f.text('before')}</p><p id="q">${f.text('after')}</p></div></main>`,
        `${UNIT}${CLEAR}const press = clear(Math.min(1.5, S * .35), .5);const flip = press + .2;
        const thumb = document.querySelector('.thumb');const a = document.getElementById('a');const b = document.getElementById('b');
        scene.onFrame((t) => {a.classList.toggle('in', t < flip);b.classList.toggle('in', t >= flip)});
        tl.from('.track', { y: '6vmin', scale: .9, duration: m.move * 1.2, ease: 'spring(.6)' }, 0)
          .set('#q', { opacity: 0 }, 0)
          .from('.cur', { x: u * 46, y: u * 34, opacity: 0, duration: press - .4, ease: 'power3.out' }, .3)
          .to('.cur', { scale: .84, duration: .09, ease: 'power2.in' }, press)
          .to('.track', { scale: .97, duration: .09, ease: 'power2.in' }, press)
          .to('.cur', { scale: 1, duration: .2, ease: 'back.out' }, press + .1)
          .to('.track', { scale: 1, duration: .25, ease: 'back.out' }, press + .1)
          .to(thumb, { x: thumb.offsetWidth, duration: .28, ease: 'power3.out' }, press + .1)
          .fromTo('.tap', { opacity: .9, scale: .4 }, { opacity: 0, scale: 1.7, duration: .5, ease: 'power2.out', immediateRender: false }, press + .05)
          .to('#p', { opacity: 0, y: '-2vmin', duration: .18 }, press + .12)
          .fromTo('#q', { opacity: 0, y: '2vmin' }, { opacity: 1, y: 0, duration: m.move, immediateRender: false }, press + .32)
          .to('.cur', { x: u * 12, y: u * 16, opacity: 0, duration: .5, ease: 'power2.in' }, press + .75)`
      )
  },
  {
    id: 'theme-sweep',
    group: 'product',
    from: 'theme-switch-moves',
    name: 'Theme sweeps over',
    about:
      'A small rebuilt panel with a title and three rows in a light theme; a slanted edge sweeps across it and behind the edge everything is in the dark theme.',
    use: 'Dark mode, or any change of look that happens in place. The rows are the product’s own.',
    tags: ['theme', 'dark mode', 'light', 'dark', 'sweep', 'switch', 'look', 'appearance'],
    seconds: 4.5,
    slots: [
      { name: 'title', about: 'The panel’s own title', example: 'Your team', max: 26 },
      {
        name: 'rows',
        about: 'Three rows as the product shows them',
        example: [
          'Researcher · reading sources',
          'Writer · drafting the post',
          'Designer · on the cover'
        ],
        list: true,
        max: 34,
        count: [3, 3]
      }
    ],
    html: (f) => {
      const panel = (kind: string): string =>
        `<div class="pan ${kind}"><div class="top"><b>${f.text('title')}</b><span class="tg"><i class="knob"></i></span></div><div class="rows">${f
          .list('rows')
          .map((row) => `<div class="r"><u></u><span>${row}</span></div>`)
          .join('')}</div></div>`
      return page(
        `.stage{align-items:center}
        .tw{position:relative;width:min(82vw,112vmin)}
        .pan{border-radius:calc(var(--radius) * 1.4);box-sizing:border-box;border:.3vmin solid transparent}
        .lite{background:var(--light);color:${INK};box-shadow:0 5vmin 12vmin rgba(0,0,0,.45)}
        .dark{position:absolute;inset:0;background:#0b1020;color:#fff;border-color:rgba(255,255,255,.22);opacity:0}
        .top{display:flex;align-items:center;justify-content:space-between;gap:2vmin;padding:2.8vmin 3.4vmin}
        .top b{font-size:4.6vmin}
        .tg{flex:none;display:flex;width:10.4vmin;height:5.4vmin;padding:.7vmin;border-radius:5vmin;background:rgba(16,24,40,.22);box-sizing:border-box}
        .dark .tg{background:var(--primary);justify-content:flex-end}
        .knob{width:4vmin;height:4vmin;border-radius:50%;background:#fff}
        .rows{padding:0 2.4vmin 2.4vmin;display:flex;flex-direction:column;gap:1.4vmin}
        .r{display:flex;align-items:center;gap:2vmin;padding:2.8vmin 2.6vmin;border-radius:var(--radius);font-size:3.6vmin;font-weight:600;background:rgba(16,24,40,.06)}
        .dark .r{background:rgba(255,255,255,.09)}
        .r u{flex:none;width:4.4vmin;height:4.4vmin;border-radius:50%;background:var(--primary)}
        .clip{position:absolute;inset:0;border-radius:calc(var(--radius) * 1.4);overflow:hidden;opacity:0}
        .edge{position:absolute;top:-10%;left:-.4vmin;width:.8vmin;height:120%;background:#fff;box-shadow:0 0 3vmin 1vmin rgba(255,255,255,.7)}`,
        `<main class="stage"><div class="tw">${panel('lite')}${panel('dark')}<div class="clip" data-decor><i class="edge"></i></div></div></main>`,
        `${UNIT}${CLEAR}const dur = .7;const t0 = clear(S * .32, dur);
        const lite = document.querySelector('.lite');const dark = document.querySelector('.dark');const clip = document.querySelector('.clip');const edge = document.querySelector('.edge');
        const W = dark.offsetWidth;const H = dark.offsetHeight;const k = Math.tan(15 * Math.PI / 180) * H / 2;
        scene.onFrame((t) => {
          let p = Math.min(1, Math.max(0, (t - t0) / dur));p = p < .5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2;
          const e = W + k - p * (W + 2 * k);const done = t >= t0 + dur;
          dark.style.opacity = t >= t0 ? '1' : '0';lite.style.opacity = done ? '0' : '1';
          dark.style.clipPath = done ? 'none' : 'polygon(' + (e + k).toFixed(2) + 'px -40px, ' + (W + 40) + 'px -40px, ' + (W + 40) + 'px ' + (H + 40) + 'px, ' + (e - k).toFixed(2) + 'px ' + (H + 40) + 'px, ' + (e - k).toFixed(2) + 'px ' + H + 'px, ' + (e + k).toFixed(2) + 'px 0px)';
          clip.style.opacity = t > t0 && !done ? '1' : '0';
          edge.style.transform = 'translateX(' + e.toFixed(2) + 'px) rotate(15deg)';
        });
        tl.from('.tw', { y: '5vmin', duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .to('.lite .knob', { x: u * 5, duration: .2, ease: 'power3.out' }, t0 - .3)`
      )
    }
  },
  {
    id: 'search-narrows',
    group: 'product',
    from: 'type-and-filter',
    name: 'Search narrows',
    about:
      'A word is typed into a search box, and a grid of six labelled cards narrows to the one that matches, which grows.',
    use: 'Finding one thing among many in the product: a template, a file, an agent. The word and the cards are real.',
    tags: ['search', 'filter', 'type', 'find', 'narrow', 'grid', 'cards', 'query', 'pick'],
    seconds: 4.5,
    slots: [
      { name: 'word', about: 'What is typed', example: 'invoice', max: 14 },
      {
        name: 'cards',
        about: 'Six labels of one or two words',
        example: ['Blog post', 'Invoice', 'Pitch deck', 'Newsletter', 'Contract', 'Ad copy'],
        list: true,
        max: 16,
        count: [6, 6]
      },
      { name: 'match', about: 'Which card matches (1 for the first)', example: '2', max: 1 }
    ],
    html: (f) =>
      page(
        `.find{display:flex;align-items:center;gap:2.4vmin;width:100%;padding:3vmin 4vmin;border-radius:10vmin;background:var(--light);box-sizing:border-box;box-shadow:0 2vmin 6vmin rgba(0,0,0,.4)}
        .find svg{flex:none;width:6vmin;height:6vmin;stroke:${INK};stroke-width:2.6;fill:none;stroke-linecap:round}
        .find span{display:block;min-height:1.2em;font-size:5.4vmin;font-weight:600;line-height:1.2;color:${INK}}
        .caret{width:.6vmin;height:6vmin;margin-left:-1.6vmin;background:var(--primary)}
        .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:2.2vmin;width:100%}
        .gc{position:relative;display:flex;align-items:center;gap:2vmin;min-height:14vmin;padding:2.4vmin 2.8vmin;border-radius:calc(var(--radius) * 1.2);background:var(--light);border:.6vmin solid var(--light);box-sizing:border-box;box-shadow:0 1vmin 3vmin rgba(0,0,0,.35)}
        .gc u{flex:none;width:4.6vmin;height:4.6vmin;border-radius:1.2vmin;background:rgba(16,24,40,.18)}
        .gc b{font-size:3.8vmin;line-height:1.15;color:${INK}}
        @media (max-aspect-ratio:11/10){.grid{grid-template-columns:repeat(2,1fr)}}
        @media (max-aspect-ratio:3/4){.gc{min-height:20vmin}}`,
        `<main class="stage"><div class="find"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg><span id="q"></span><i class="caret"></i></div><div class="grid">${f
          .list('cards')
          .map((card) => `<div class="gc"><u></u><b>${card}</b></div>`)
          .join('')}</div></main>`,
        `${UNIT}${CLEAR}${LOOK}const word = ${f.js('word')};const q = document.getElementById('q');const cards = Array.from(document.querySelectorAll('.gc'));
        const hit = cards[Math.min(cards.length, Math.max(1, Number(${f.js('match')}) || 1)) - 1];const grid = document.querySelector('.grid');
        const typed = Math.min(.9, S * .18);const out = clear(.3 + typed + .25, .5);const grow = clear(out + .35, .6);
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - .3) / typed));q.textContent = word.slice(0, Math.round(word.length * p))});
        const dx = grid.offsetWidth / 2 - (hit.offsetLeft + hit.offsetWidth / 2);const dy = grid.offsetHeight / 2 - (hit.offsetTop + hit.offsetHeight / 2);
        const zoom = Math.min(1.7, grid.offsetWidth * .8 / hit.offsetWidth, grid.offsetHeight * .8 / hit.offsetHeight);hit.style.zIndex = '2';
        tl.from('.find', { y: '-3vmin' }, 0)
          .to('.caret', { opacity: 0, duration: .01 }, .3 + typed + .15)
          .to(cards.filter((card) => card !== hit), { opacity: 0, y: u * 2, scale: .94, duration: .25, ease: 'power2.in', stagger: .04 }, out)
          .to(hit, { x: dx, y: dy, scale: zoom, duration: .55, ease: 'power3.inOut' }, grow)
          .to(hit, { borderColor: primary, duration: .3 }, grow + .25)
          .to(hit.querySelector('u'), { backgroundColor: primary, duration: .3 }, grow + .25)`
      )
  },
  {
    id: 'voice-bar',
    group: 'product',
    from: 'voice-waveform-live',
    name: 'Voice bar',
    about:
      'A pill with a live wave of thin bars that rise and fall as someone speaks, while their sentence is typed out under it as if dictated.',
    use: 'Talking to the product: a spoken request, a voice note, a call being heard.',
    tags: ['voice', 'speak', 'dictate', 'wave', 'audio', 'microphone', 'listening', 'talk'],
    seconds: 5,
    slots: [
      {
        name: 'label',
        about: 'A small line above',
        example: 'Listening',
        optional: true,
        max: 18
      },
      {
        name: 'text',
        about: 'What is said, up to ten words',
        example: 'Find three suppliers and draft an email to each',
        max: 60
      }
    ],
    html: (f) =>
      page(
        `.voice{display:flex;align-items:center;gap:3vmin;width:min(82vw,104vmin);height:20vmin;padding:0 4.5vmin;border-radius:20vmin;background:var(--light);box-sizing:border-box;box-shadow:0 3vmin 8vmin rgba(0,0,0,.4)}
        .mic{position:relative;flex:none;width:11vmin;height:11vmin;border-radius:50%;background:var(--primary);display:grid;place-items:center}
        .mic b{width:3vmin;height:5.4vmin;border-radius:2vmin;background:var(--on-primary)}
        .pulse{position:absolute;inset:0;border-radius:50%;border:.6vmin solid var(--primary);opacity:0}
        .wave{flex:1;height:100%;display:flex;align-items:center;justify-content:space-between}
        .wave i{width:.9vmin;height:1vmin;border-radius:1vmin;background:${INK}}
        .said{width:min(82vw,104vmin);min-height:2.5em;font-size:5.6vmin;line-height:1.25;font-weight:600;color:#fff;text-align:center}`,
        `<main class="stage centre">${f.text('label') ? `<div class="kicker">${f.text('label')}</div>` : ''}<div class="voice"><div class="mic"><b></b><i class="pulse"></i></div><div class="wave">${'<i></i>'.repeat(36)}</div></div><p class="said"><span id="a"></span><span id="b" style="opacity:0"></span></p></main>`,
        `${UNIT}const text = ${f.js('text')};const a = document.getElementById('a');const b = document.getElementById('b');
        const bars = Array.from(document.querySelectorAll('.wave i'));const top = document.querySelector('.wave').offsetHeight * .72;const low = u;
        const end = Math.max(1.6, S * .62);const head = (text.split(' ')[0] || '').length;const step = (x) => Math.min(1, Math.max(0, x));
        scene.onFrame((t) => {
          const shown = Math.round(head + (text.length - head) * step((t - .2) / (end - .2)));
          a.textContent = text.slice(0, shown);b.textContent = text.slice(shown);
          bars.forEach((bar, j) => {
            const at = t - (bars.length - 1 - j) * .035;const speak = step((at + .1) / .25) * step((end - at) / .3);
            const beat = Math.abs(.6 * Math.sin(at * 11.3 + j * .9) + .4 * Math.sin(at * 17.9 + 1.3)) * (.62 + .38 * Math.sin(at * 3.1 + .5));
            bar.style.height = (low + (top - low) * speak * beat).toFixed(2) + 'px';
          });
        });
        tl.from('.voice', { y: '4vmin', scale: .94, duration: m.move * 1.2, ease: 'spring(.6)' }, 0)
          .fromTo('.pulse', { scale: 1, opacity: .8 }, { scale: 1.5, opacity: 0, duration: .9, ease: 'power2.out', repeat: Math.max(0, Math.floor(end / .9) - 1) }, .1)`
      )
  },
  {
    id: 'line-chart',
    group: 'numbers',
    from: 'chart-live-moves',
    name: 'Line draws',
    about:
      'A line chart draws itself from left to right through four to six labelled values, a dot riding its end, and ends on the last value, marked.',
    use: 'A trend over time in numbers that are true: growth, hours saved, cost going down. The value to remember is last.',
    tags: ['chart', 'line', 'graph', 'trend', 'growth', 'over time', 'data', 'numbers'],
    seconds: 4.5,
    slots: [
      { name: 'title', about: 'What is measured', example: 'Saved each month', max: 40 },
      {
        name: 'labels',
        about: 'The name under each point',
        example: ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
        list: true,
        max: 6,
        count: [4, 6]
      },
      {
        name: 'values',
        about: 'Each point’s number, digits only',
        example: ['120', '340', '520', '900', '1400'],
        list: true,
        max: 5,
        count: [4, 6]
      },
      {
        name: 'unit',
        about: 'What stands before each number',
        example: '$',
        optional: true,
        max: 2
      }
    ],
    html: (f) =>
      page(
        `.sm{font-size:7vmin}
        .plot{position:relative;width:100%;height:44vmin}
        .plot svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}
        .gl{stroke:rgba(255,255,255,.16);stroke-width:.25vmin}
        .ln{fill:none;stroke:#fff;stroke-width:1.1vmin;stroke-linecap:round;stroke-linejoin:round}
        .vx{fill:#fff}
        .head{fill:var(--primary);stroke:#fff;stroke-width:.6vmin}
        .pt{position:absolute;width:0;height:0;display:flex;justify-content:center;align-items:flex-end}
        .pt b{flex:none;margin-bottom:2.6vmin;font-size:3.4vmin;font-weight:700;color:#fff;white-space:nowrap}
        .pt.last b{margin-bottom:3.2vmin;padding:.9vmin 2vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:4.4vmin;font-weight:800}
        .pt.x,.pt.lo{align-items:flex-start}
        .pt.lo b{margin:2.4vmin 0 0}
        .pt.x span{flex:none;margin-top:1.8vmin;font-size:3.2vmin;font-weight:600;color:#fff;white-space:nowrap}
        .halo{position:absolute;left:-3vmin;top:-3vmin;width:6vmin;height:6vmin;border-radius:50%;border:.7vmin solid var(--primary);box-sizing:border-box;opacity:0}
        @media (max-aspect-ratio:11/10){.plot{height:56vmin}}
        @media (max-aspect-ratio:3/4){.plot{height:84vmin}}`,
        `<main class="stage"><h2 class="sm">${f.text('title')}</h2><div class="plot"><svg></svg>${f
          .list('labels')
          .map(
            (label, i, all) =>
              `<div class="pt x"><span>${label}</span></div><div class="pt v${i === all.length - 1 ? ' last' : ''}">${i === all.length - 1 ? '<i class="halo"></i>' : ''}<b>${f.text('unit')}${f.list('values')[i] ?? ''}</b></div>`
          )
          .join('')}</div></main>`,
        `${UNIT}const plot = document.querySelector('.plot');const svg = plot.querySelector('svg');const NS = svg.namespaceURI;
        const W = plot.offsetWidth;const H = plot.offsetHeight;const nums = ${f.json(f.list('values'))}.map((v) => Number(String(v).replace(/[^\\d.-]/g, '')) || 0);
        const n = nums.length;const lo = Math.min(...nums);const span = (Math.max(...nums) - lo) || 1;
        const padX = u * 8;const top = u * 12;const bottom = H - u * 8;
        const xs = nums.map((_, i) => padX + (W - 2 * padX) * i / Math.max(1, n - 1));const ys = nums.map((v) => bottom - (bottom - top) * (.22 + .78 * (v - lo) / span));
        const make = (tag, cls, attrs) => {const el = document.createElementNS(NS, tag);el.setAttribute('class', cls);for (const key in attrs) el.setAttribute(key, attrs[key]);svg.appendChild(el);return el};
        for (const y of [top, (top + bottom) / 2, bottom]) make('line', 'gl', { x1: 0, x2: W, y1: y, y2: y });
        const line = make('path', 'ln', { d: xs.map((x, i) => (i ? 'L' : 'M') + x.toFixed(2) + ',' + ys[i].toFixed(2)).join(' ') });
        const marks = xs.map((x, i) => make('circle', 'vx', { cx: x, cy: ys[i], r: u * 1.1 }));const head = make('circle', 'head', { r: u * 1.8 });
        const far = [0];for (let i = 1; i < n; i++) far.push(far[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
        const total = far[n - 1] || 1;const run = Math.min(2.2, S * .45);const start = .35;const reach = far.map((d) => start + run * d / total);
        const vals = Array.from(document.querySelectorAll('.pt.v'));const names = Array.from(document.querySelectorAll('.pt.x'));
        xs.forEach((x, i) => {vals[i].style.left = names[i].style.left = x + 'px';vals[i].style.top = ys[i] + 'px';names[i].style.top = bottom + 'px';
          if (i < n - 1 && (!i || nums[i - 1] > nums[i]) && nums[i + 1] > nums[i]) vals[i].classList.add('lo')});
        scene.onFrame((t) => {
          const p = Math.min(1, Math.max(0, (t - start) / run));const pt = line.getPointAtLength(total * p);
          head.setAttribute('cx', pt.x.toFixed(2));head.setAttribute('cy', pt.y.toFixed(2));
          marks.forEach((mark, i) => {mark.style.opacity = t >= reach[i] ? '1' : '0'});
        });
        tl.from('h2', { y: '3vmin' }, 0).fromTo(line, { draw: 0 }, { draw: 1, duration: run, ease: 'none' }, start).from(line, { opacity: 0, duration: .01 }, start);
        vals.forEach((val, i) => {
          tl.from(val.querySelector('b'), { opacity: 0, y: u * 1.4, duration: .3, ease: 'power3.out' }, i ? reach[i] : .1);
          if (i) tl.from(names[i].firstElementChild, { opacity: 0, duration: .25 }, Math.max(0, reach[i] - .15));
        });
        tl.fromTo('.halo', { opacity: .9, scale: 1 }, { opacity: 0, scale: 2.6, duration: .7, ease: 'power2.out', immediateRender: false }, start + run)`
      )
  },
  {
    id: 'gauge',
    group: 'numbers',
    from: 'gauge-readout-moves',
    name: 'Gauge',
    about:
      'A half-circle gauge whose needle sweeps to full, falls back and settles on the true value, with the number counting inside it.',
    use: 'One score or share out of a hundred that is true: accuracy, done so far, time saved.',
    tags: [
      'gauge',
      'meter',
      'dial',
      'needle',
      'score',
      'percent',
      'number',
      'readout',
      'dashboard'
    ],
    seconds: 4,
    slots: [
      { name: 'value', about: 'The number it settles on, 0 to 100', example: '82', max: 3 },
      { name: 'after', about: 'What stands after it', example: '%', optional: true, max: 4 },
      {
        name: 'label',
        about: 'What the number is',
        example: 'of the busywork done for you',
        max: 40
      }
    ],
    html: (f) =>
      page(
        `.g{position:relative;width:min(80vw,84vmin)}
        .g svg{display:block;width:100%;overflow:visible}
        .trk{fill:none;stroke:rgba(255,255,255,.16);stroke-width:14;stroke-linecap:round}
        .val{fill:none;stroke:var(--primary);stroke-width:14;stroke-linecap:round}
        .ndl{stroke:#fff;stroke-width:6;stroke-linecap:round}
        .read{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;align-items:baseline;font-size:14vmin;line-height:.9;font-weight:var(--heading-weight);letter-spacing:-.04em;color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
        .read small{margin-left:.12em;font-size:.45em;font-weight:inherit;letter-spacing:0}`,
        `<main class="stage centre"><div class="g"><svg viewBox="0 0 200 108"><path class="trk" d="M14,100 A86,86 0 0 1 186,100"/><path class="val" pathLength="100" d="M14,100 A86,86 0 0 1 186,100"/><line class="ndl" x1="10" y1="100" x2="40" y2="100"/></svg><div class="read"><span id="n">0</span><small>${f.text('after')}</small></div></div><p id="l">${f.text('label')}</p></main>`,
        `${UNIT}const v = Math.min(100, Math.max(0, Number(${f.js('value')}.replace(/[^\\d.]/g, '')) || 0));
        const needle = document.querySelector('.ndl');const val = document.querySelector('.val');const n = document.getElementById('n');
        const a0 = .35;const a1 = a0 + .45;const b0 = a1 + .12;const b1 = b0 + Math.min(1.1, S * .28);
        const settle = (p) => p >= 1 ? 1 : 1 - Math.exp(-7 * p) * Math.cos(p * Math.PI * 2.5);
        scene.onFrame((t) => {
          let r = 0;
          if (t > a0 && t < b0) r = 100 * (1 - Math.pow(1 - Math.min(1, (t - a0) / (a1 - a0)), 3));
          else if (t >= b0) r = 100 + (v - 100) * settle((t - b0) / (b1 - b0));
          r = Math.min(100, Math.max(0, r));
          needle.setAttribute('transform', 'rotate(' + (r * 1.8).toFixed(2) + ' 100 100)');
          val.style.strokeDasharray = r.toFixed(2) + ' 200';val.style.opacity = r > .5 ? '1' : '0';
          const c = Math.min(1, Math.max(0, (t - b0) / ((b1 - b0) * .7)));n.textContent = String(Math.round(v * (1 - Math.pow(1 - c, 3))));
        });
        tl.from('.g', { scale: .9, y: '3vmin', duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from('#l', { y: '2vmin' }, 0)`
      )
  },
  {
    id: 'timeline-stops',
    group: 'numbers',
    from: 'timeline-travel',
    name: 'Timeline',
    about:
      'A line with three to five named stops, each a version or a date and a few words; the view travels along it, each stop’s card standing up as it passes, and ends on the last.',
    use: 'A history or a plan in steps: versions shipped, the stages of a job, a week of work. The last stop is the one that matters.',
    tags: [
      'timeline',
      'history',
      'versions',
      'steps',
      'roadmap',
      'dates',
      'milestones',
      'changelog'
    ],
    seconds: 5.5,
    slots: [
      {
        name: 'stops',
        about: 'Three to five versions, dates or step names',
        example: ['Monday', 'Tuesday', 'Thursday', 'Friday'],
        list: true,
        max: 10,
        count: [3, 5]
      },
      {
        name: 'notes',
        about: 'A few words for each stop',
        example: [
          'You write one brief',
          'Research is done',
          'Drafts are ready',
          'Everything is sent'
        ],
        list: true,
        max: 30,
        count: [3, 5]
      }
    ],
    html: (f) =>
      page(
        `.road{position:absolute!important;inset:0;--cw:44vw;--gp:60vw}
        .strip{position:absolute;left:0;top:0;width:100%;height:100%}
        .line{position:absolute;left:calc(50vw - var(--gp) / 2);top:64%;width:calc(var(--n) * var(--gp));height:.6vmin;margin-top:-.3vmin;border-radius:1vmin;background:rgba(255,255,255,.34)}
        .stop{position:absolute;top:0;left:calc(50vw - var(--cw) / 2 + var(--k) * var(--gp));width:var(--cw);height:64%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}
        .card{width:100%;padding:4.4vmin;border-radius:calc(var(--radius) * 1.4);background:var(--light);box-sizing:border-box;box-shadow:0 3vmin 8vmin rgba(0,0,0,.45);display:flex;flex-direction:column;gap:1.4vmin;transform-origin:50% 100%}
        .card b{font-size:8.4vmin;line-height:1.05;font-weight:var(--heading-weight);letter-spacing:-.02em;color:${INK}}
        .card span{font-size:5vmin;line-height:1.25;font-weight:600;color:${INK}}
        .stem{flex:none;width:.6vmin;height:5vmin;background:rgba(255,255,255,.5)}
        .dot{flex:none;width:3.6vmin;height:3.6vmin;margin-bottom:-1.8vmin;border-radius:50%;border:.7vmin solid #fff;background:var(--dark);box-sizing:border-box}
        .now .dot{background:var(--primary)}
        @media (max-aspect-ratio:11/10){.road{--cw:66vw;--gp:82vw}}`,
        `<main class="stage"><div class="road"><div class="strip" style="--n:${f.list('stops').length}"><i class="line"></i>${f
          .list('stops')
          .map(
            (stop, i) =>
              `<div class="stop" style="--k:${i}"><div class="card"><b>${stop}</b><span>${f.list('notes')[i] ?? ''}</span></div><i class="stem"></i><i class="dot"></i></div>`
          )
          .join('')}</div></div></main>`,
        `const S = scene.seconds;const stops = Array.from(document.querySelectorAll('.stop'));const n = stops.length;const strip = document.querySelector('.strip');
        const gap = n > 1 ? stops[1].offsetLeft - stops[0].offsetLeft : 0;const safe = scene.width / 2 - stops[0].offsetWidth / 2;
        const go = .5;const wait = Math.max(.3, (S - 1.6 - (n - 1) * go) / Math.max(1, n - 1));const half = S / 2;const leave = [];let at = .55;
        for (let k = 1; k < n; k++) {if (half > at - .06 && half < at + go + .36) at = half + .08;leave.push(at);at += go + wait}
        const ease = (p) => p < .5 ? 8 * p * p * p * p : 1 - Math.pow(2 - 2 * p, 4) / 2;
        const back = (p) => 1 + 2.70158 * Math.pow(p - 1, 3) + 1.70158 * Math.pow(p - 1, 2);
        scene.onFrame((t) => {
          let c = 0;leave.forEach((d, k) => {if (t >= d) c = k + ease(Math.min(1, (t - d) / go))});
          strip.style.transform = 'translateX(' + (-c * gap).toFixed(2) + 'px)';
          stops.forEach((stop, k) => {
            const card = stop.firstElementChild;const d = Math.abs(k - c) * gap;
            const up = k ? Math.min(1, Math.max(0, (t - leave[k - 1] - go * .7) / .4)) : 1;
            const near = d <= safe * .6 ? 1 : d >= safe * .94 ? .2 : 1 - .8 * (d - safe * .6) / (safe * .34);
            card.style.opacity = up > 0 ? near.toFixed(3) : '0';
            card.style.transform = 'scaleY(' + (up >= 1 ? 1 : Math.max(.02, back(up))).toFixed(4) + ')';
            stop.classList.toggle('now', Math.abs(k - c) < .5);
          });
        });`
      )
  },
  {
    id: 'ui-piece',
    group: 'product',
    name: 'Product piece',
    about:
      'One rebuilt piece of the product, large: a card, a name, a line of detail and a button that presses.',
    use: 'The hero beat: the thing the product does, shown as one piece at about twice its size, with its real labels.',
    tags: ['hero', 'card', 'button', 'piece', 'product', 'ui', 'rebuild', 'action', 'price', 'row'],
    seconds: 4.5,
    slots: [
      { name: 'title', about: 'The piece’s name', example: 'Approve this post', max: 28 },
      { name: 'detail', about: 'One line under the name', example: 'Ready for LinkedIn', max: 36 },
      { name: 'action', about: 'The button’s words', example: 'Approve', max: 16 }
    ],
    html: (f) =>
      page(
        `.piece{width:min(78vw,96vmin);padding:6vmin 6.4vmin;border-radius:calc(var(--radius) * 1.8);background:var(--light);box-shadow:0 5vmin 12vmin rgba(0,0,0,.45);display:flex;flex-direction:column;align-items:flex-start;gap:2.4vmin;box-sizing:border-box}
        .piece b{font-size:8.4vmin;line-height:1.08;font-weight:var(--heading-weight);letter-spacing:-.02em;color:${INK}}
        .piece span{font-size:4.6vmin;font-weight:600;color:#475467}
        .go{margin-top:1.2vmin;padding:2.2vmin 4.4vmin;border:0;border-radius:12vmin;background:var(--primary);color:var(--on-primary);font:inherit;font-size:4.4vmin;font-weight:800}
        .tap{position:absolute;width:8vmin;height:8vmin;border-radius:50%;border:.6vmin solid #fff;opacity:0;box-sizing:border-box}`,
        `<main class="stage centre"><div class="piece"><b>${f.text('title')}</b><span>${f.text('detail')}</span><button class="go" type="button">${f.text('action')}</button></div><i class="tap"></i></main>`,
        `${UNIT}${CLEAR}const press = clear(Math.min(1.6, S * .38), .45);const go = document.querySelector('.go');const tap = document.querySelector('.tap');
        const box = go.getBoundingClientRect();tap.style.left = (box.left + box.width / 2 - tap.offsetWidth / 2) + 'px';tap.style.top = (box.top + box.height / 2 - tap.offsetHeight / 2) + 'px';
        tl.from('.piece', { y: '5vmin', scale: .92, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .to(go, { scale: .92, duration: .1, ease: 'power2.in' }, press)
          .to(go, { scale: 1, duration: .22, ease: 'back.out' }, press + .1)
          .fromTo(tap, { opacity: .9, scale: .4 }, { opacity: 0, scale: 1.7, duration: .5, ease: 'power2.out', immediateRender: false }, press)`
      )
  }
]
