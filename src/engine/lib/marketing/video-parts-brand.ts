/**
 * Ready parts that open and close a video (decisions §113): the brand's name
 * arriving, a fast cut of words, the frame in four, and the last picture.
 *
 * Each is our own rebuild, on our own timeline, of a move described in a
 * ShotCraft recipe card (Apache 2.0, SOURCES.md); `from` names the card. None
 * of ShotCraft's code or marks are used: the name always comes from a slot.
 */
import { page, type VideoPart } from './video-part-kit'

/**
 * The page's own unit in pixels (what `vmin` in a part's CSS becomes), for moves worked out in
 * the script: sizes in a script are not converted.
 */
const UNIT = `const U = (() => {const vm = Math.min(scene.width, scene.height) / 100;return Math.min(Math.max(vm, scene.width * .0072), vm * 1.3)})();`

/** Draws a line of text smaller until it is no wider than the room it has, in pixels. */
const FIT = `const fit = (el, room) => {const size = parseFloat(getComputedStyle(el).fontSize);for (let s = 96; s >= 24 && el.offsetWidth > room; s -= 4) el.style.fontSize = (size * s) / 100 + 'px'};`

/** The brand's mark: its logo where there is one, else a panel with the name's first letter. */
const MARK = `<img alt="" data-decor src="{{logo}}"><b id="ml"></b>`
const mark = (js: string): string =>
  `const logo = document.querySelector('.mark img');const ml = document.getElementById('ml');const hasLogo = !!logo.getAttribute('src');
  if (hasLogo) {ml.remove();document.querySelector('.mark').classList.add('logo')} else {logo.remove();ml.textContent = (Array.from(${js}.trim())[0] || '').toUpperCase()}`

/** Where an element is from the middle of the frame: what to move it by to start there. */
const FROM_MIDDLE = `const fromMiddle = (el) => {const r = el.getBoundingClientRect();return { x: scene.width / 2 - (r.left + r.width / 2), y: scene.height / 2 - (r.top + r.height / 2) }};`

export const BRAND_PARTS: VideoPart[] = [
  {
    id: 'name-pressed',
    group: 'opening',
    from: 'brand-ink-open',
    name: 'Name pressed in',
    about:
      'A thin cross-hair is drawn, the name is pressed in letter by letter, and a small line types under it.',
    use: 'A quiet first scene: the name before anything of the product is shown.',
    tags: ['name', 'brand', 'opening', 'intro', 'letters', 'typed', 'quiet', 'wordmark'],
    seconds: 4,
    slots: [
      { name: 'name', about: 'The brand’s name', example: 'Titan117', max: 16 },
      {
        name: 'text',
        about: 'A small line typed under it',
        example: 'An AI team on your laptop',
        optional: true,
        max: 40
      }
    ],
    html: (f) =>
      page(
        `.x{position:absolute!important;inset:0;margin:auto;width:70vmin;height:70vmin;opacity:.75}
        .x line,.x circle{stroke:#fff;stroke-width:.3;fill:none;stroke-linecap:round}
        .nm{font-size:15vmin;white-space:nowrap}
        .nm span{transform-origin:50% 100%}
        .rule{height:1vmin;width:16vmin;border-radius:1vmin;background:var(--primary)}
        .k{font-size:4vmin;letter-spacing:.06em;color:#fff;min-height:1.3em}
        .k i{display:inline-block;width:.5em;height:1em;margin-left:.12em;background:var(--primary);vertical-align:-.14em}`,
        `<main class="stage centre"><svg class="x" viewBox="0 0 100 100" data-decor><circle cx="50" cy="50" r="7"/><line id="xv" x1="50" y1="3" x2="50" y2="97"/><line id="xh" x1="3" y1="50" x2="97" y2="50"/></svg>
        <h1 class="nm" id="n">${f.text('name')}</h1><div class="rule"></div>${f.text('text') ? `<p class="k"><span id="ka"></span><i></i><span id="kb" style="opacity:0"></span></p>` : ''}</main>`,
        `${FIT}
        const letters = scene.split('#n', 'letters');const gap = Math.min(.08, .56 / letters.length);fit(document.getElementById('n'), scene.width * .84);
        const line = ${f.js('text')};const ka = document.getElementById('ka');const kb = document.getElementById('kb');const typed = Math.min(.7, line.length * .03);
        if (ka) scene.onFrame((t) => {const k = Math.round(line.length * Math.min(1, Math.max(0, (t - 1.25) / typed)));ka.textContent = line.slice(0, k);kb.textContent = line.slice(k)});
        tl.fromTo('#xv', { draw: 0 }, { draw: 1, duration: .3, ease: 'power2.inOut' }, 0)
          .fromTo('#xh', { draw: 0 }, { draw: 1, duration: .33, ease: 'power2.inOut' }, .25)
          .to('.x', { opacity: 0, duration: .35, ease: 'power2.in' }, .8)
          .from(letters, { opacity: 0, scale: 1.6, blur: 6, duration: .4, stagger: gap }, .3)
          .from('.rule', { scaleX: 0, duration: .5, ease: 'expo.out' }, .4 + gap * letters.length)
          .from('.k', { opacity: 0, duration: .01 }, 1.2)
          .to('.k i', { opacity: 0, duration: .01 }, 1.75 + typed)`
      )
  },
  {
    id: 'icons-take-colour',
    group: 'opening',
    from: 'icon-field-colorize',
    name: 'Icons take the colour',
    about:
      'A field of small grey tiles fills the frame, the brand colour sweeps down over all of them, and a title lands on a panel in the middle.',
    use: 'Opening on how much there is, then the one line that names it.',
    tags: ['icons', 'grid', 'field', 'colour', 'color', 'sweep', 'opening', 'many', 'features'],
    seconds: 4.2,
    slots: [
      { name: 'name', about: 'A small line above', example: 'Titan117', optional: true, max: 20 },
      { name: 'title', about: 'Two to five words', example: 'Every job, one team', max: 30 }
    ],
    html: (f) =>
      page(
        `.stage{padding:0;align-items:center}
        .field{position:absolute!important;inset:0}
        .t{position:absolute;border-radius:24%;display:grid;place-items:center}
        .t b{position:absolute;inset:0;border-radius:inherit;transform-origin:50% 0}
        .t i{position:relative;display:block}
        .g0{width:28%;height:28%;border-radius:50%;background:rgba(255,255,255,.6)}
        .g1{width:52%;height:15%;border-radius:9vmin;background:rgba(255,255,255,.6)}
        .g2{width:42%;height:42%;border-radius:50%;border:.55vmin solid rgba(255,255,255,.6)}
        .g3{width:15%;height:48%;border-radius:9vmin;background:rgba(255,255,255,.6)}
        .pan{display:flex;flex-direction:column;align-items:center;gap:1.8vmin;max-width:86vw;padding:5vmin 7vmin;border-radius:calc(var(--radius) * 1.8);background:var(--dark);box-shadow:0 3vmin 10vmin rgba(0,0,0,.6);text-align:center}`,
        `<main class="stage"><div class="field" data-decor></div><div class="pan">${f.text('name') ? `<div class="kicker">${f.text('name')}</div>` : ''}<h2 id="t">${f.text('title')}</h2></div></main>`,
        `${UNIT}
        const W = scene.width;const H = scene.height;const cols = Math.max(7, Math.round(W / (10.5 * U)));const cell = W / cols;const rows = Math.ceil(H / cell);const top = (H - rows * cell) / 2;
        const field = document.querySelector('.field');const far = Math.hypot((cols - 1) / 2, (rows - 1) / 2);
        const greys = ['rgba(255,255,255,.09)', 'rgba(255,255,255,.13)', 'rgba(255,255,255,.17)'];
        const bands = ['var(--primary)', 'color-mix(in srgb, var(--primary) 55%, var(--accent))', 'var(--accent)'];
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const i = r * cols + c;const el = document.createElement('div');el.className = 't';
          el.style.cssText = 'left:' + (c * cell + cell * .17) + 'px;top:' + (top + r * cell + cell * .17) + 'px;width:' + (cell * .66) + 'px;height:' + (cell * .66) + 'px;background:' + greys[(r * 5 + c * 3) % 3];
          const fill = document.createElement('b');fill.style.background = bands[Math.min(2, Math.floor((r * 3) / rows))];
          const glyph = document.createElement('i');glyph.className = 'g' + ((r * 3 + c * 7 + ((r * c) % 5)) % 4);
          el.append(fill, glyph);field.appendChild(el);
          const near = Math.hypot(c - (cols - 1) / 2, r - (rows - 1) / 2) / far;const turn = 1.2 + r * (.5 / rows) + c * .006 + ((i * 3) % 4) * .008;
          tl.from(el, { opacity: 0, scale: .6, y: U, duration: .3, ease: 'back.out' }, Math.max(0, near * .7 - .06) + ((i * 7) % 5) * .015)
            .fromTo(fill, { scaleY: 0 }, { scaleY: 1, duration: .14, ease: 'power2.out' }, turn)
            .to(el, { scale: 1.2, duration: .07, ease: 'sine.out' }, turn)
            .to(el, { scale: 1, duration: .14, ease: 'sine.inOut' }, turn + .07);
        }
        const words = scene.split('#t');
        tl.to('.field', { opacity: .45, duration: .4, ease: 'power2.out' }, 2.15)
          .from('.pan', { opacity: 0, scale: .9, duration: .4, ease: 'expo.out' }, 2.2)
          .from(words, { opacity: 0, y: '2vmin', duration: .35, stagger: .06 }, 2.3)`
      )
  },
  {
    id: 'tiles-gather',
    group: 'opening',
    from: 'fracture',
    name: 'Tiles gather',
    about:
      'Twenty-five tiles, scattered and turned in depth, gather ring by ring from the middle into one panel, and the title shows on it.',
    use: 'A strong first scene: something taking shape out of pieces.',
    tags: ['tiles', 'pieces', 'gather', 'assemble', 'depth', 'opening', 'reveal', 'poster'],
    seconds: 4.5,
    slots: [
      { name: 'name', about: 'A small line above', example: 'Titan117', optional: true, max: 20 },
      { name: 'title', about: 'Two to five words', example: 'Your AI team is here', max: 30 }
    ],
    html: (f) =>
      page(
        `.stage{align-items:center;padding:0}
        .wrap{position:relative}
        .board{position:relative}
        .tile{position:absolute;background-color:var(--primary);background-image:radial-gradient(circle at 10% 6%,rgba(255,255,255,.34),transparent 40%),radial-gradient(circle at 94% 100%,rgba(0,0,0,.36),transparent 46%);background-repeat:no-repeat;will-change:transform}
        .over{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.4vmin;padding:7vmin;text-align:center}
        .over h2,.over .kicker{color:var(--on-primary)}.over .kicker{font-size:4vmin}`,
        `<main class="stage"><div class="wrap"><div class="board" data-decor></div><div class="over">${f.text('name') ? `<div class="kicker">${f.text('name')}</div>` : ''}<h2 id="t">${f.text('title')}</h2></div></div></main>`,
        `${UNIT}
        const W = scene.width;const H = scene.height;const tw = Math.floor(Math.min(W * .82, 124 * U) / 5);const th = Math.floor(tw * Math.min(1.15, Math.max(.56, (.8 * H) / W)));
        const board = document.querySelector('.board');board.style.width = tw * 5 + 'px';board.style.height = th * 5 + 'px';
        const tiles = [];
        for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
          const i = r * 5 + c;const el = document.createElement('div');el.className = 'tile';
          el.style.cssText = 'left:' + c * tw + 'px;top:' + r * th + 'px;width:' + tw + 'px;height:' + th + 'px;background-size:' + tw * 5 + 'px ' + th * 5 + 'px;background-position:' + -c * tw + 'px ' + -r * th + 'px';
          board.appendChild(el);tiles.push(el);
          tl.from(el, { x: Math.sin(i * 7.13 + 1) * 44 * U, y: Math.cos(i * 4.71 + 2) * 30 * U, z: (Math.sin(i * 2.37) * 26 + 6) * U, rotationX: Math.sin(i * 3.3) * 150, rotationY: Math.cos(i * 5.9) * 160, rotation: Math.sin(i * 9.1) * 70, duration: .8, ease: 'cubic-bezier(.42,0,.3,1)' }, .06 + (Math.abs(r - 2) + Math.abs(c - 2)) * .11);
        }
        const words = scene.split('#t');
        tl.set(tiles, { perspective: 900 }, 0)
          .from(tiles, { opacity: 0, duration: .2, ease: 'none' }, 0)
          .from('.over .kicker', { opacity: 0, y: '1.5vmin', duration: .35 }, 1.4)
          .from(words, { opacity: 0, y: '2.5vmin', duration: .45, stagger: .06 }, 1.42)`
      )
  },
  {
    id: 'letters-drawn',
    group: 'opening',
    from: 'letterspace-materialize',
    name: 'Letters drawn',
    about:
      'The name, widely spaced: every letter is drawn as an outline at the same time, then fills, with a small line under.',
    use: 'A calm, careful first or last scene that is only the name.',
    tags: ['name', 'outline', 'drawn', 'letters', 'wordmark', 'calm', 'opening', 'spaced'],
    seconds: 4,
    slots: [
      { name: 'name', about: 'The brand’s name', example: 'Titan117', max: 14 },
      {
        name: 'text',
        about: 'A small line under it',
        example: 'AI agents that work on your laptop',
        optional: true,
        max: 44
      }
    ],
    html: (f) =>
      page(
        `#w{display:block;overflow:visible}
        #w text{font-family:var(--font);font-size:100px;font-weight:var(--heading-weight);letter-spacing:26px;fill:#fff;stroke:#fff;stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round}
        .rule{height:.8vmin;width:26vmin;border-radius:1vmin;background:var(--primary)}`,
        `<main class="stage centre"><svg id="w"><text x="0" y="100">${f.text('name')}</text></svg><div class="rule"></div>${f.text('text') ? `<p id="l">${f.text('text')}</p>` : ''}</main>`,
        `${UNIT}
        const svg = document.getElementById('w');const text = svg.querySelector('text');const b = text.getBBox();
        const vw = b.width - 26 + 12;const vh = b.height + 12;svg.setAttribute('viewBox', (b.x - 6) + ' ' + (b.y - 6) + ' ' + vw + ' ' + vh);
        const w = Math.min(scene.width * .84, 150 * U, (26 * U * vw) / vh);svg.style.width = w + 'px';svg.style.height = (w * vh) / vw + 'px';
        const long = 560;
        scene.onFrame((t) => {const q = Math.min(1, Math.max(0, (t - .05) / 1.7));const p = q < .5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
          text.style.strokeDasharray = p >= 1 ? 'none' : long + ' ' + long;text.style.strokeDashoffset = String(Math.round(long * (1 - p) * 100) / 100)});
        tl.fromTo(text, { fillOpacity: 0 }, { fillOpacity: 1, duration: .5, ease: 'power2.inOut' }, 1.65)
          .from('.rule', { scaleX: .1, duration: 1.7, ease: 'power2.inOut' }, .05)
          .from('#l', { opacity: 0, y: '2vmin' }, 2.3)`
      )
  },
  {
    id: 'fast-three',
    group: 'opening',
    from: 'trailer-grammar-moves',
    name: 'Three fast cards',
    about:
      'Three full-frame word cards cut hard one after another, a beat of the bare ground, then the title lands.',
    use: 'A hook like a film trailer: three words that grab, a breath, then what it is.',
    tags: ['trailer', 'fast', 'cut', 'hook', 'cards', 'rhythm', 'opening', 'three', 'words'],
    seconds: 4,
    slots: [
      {
        name: 'words',
        about: 'Three single words, one a card',
        example: ['Research', 'Write', 'Publish'],
        list: true,
        max: 10,
        count: [3, 3]
      },
      { name: 'title', about: 'What lands after them', example: 'One team does it all', max: 32 },
      { name: 'text', about: 'A line under it', example: 'Titan117', optional: true, max: 40 }
    ],
    html: (f) =>
      page(
        `.card{position:absolute!important;inset:0;display:flex;padding:10vmin 8vw;opacity:0}
        .card b{display:block;font-size:min(32vmin,calc(80vw / (var(--n,6) * .64)));line-height:1;font-weight:var(--heading-weight);letter-spacing:-.03em;white-space:nowrap}
        .c0{opacity:1;background:var(--primary);align-items:flex-end;justify-content:flex-start}.c0 b{color:var(--on-primary)}.c0 .in{transform-origin:0 100%}
        .c1{background:var(--light);align-items:center;justify-content:center}.c1 b{color:#101828}
        .c2{background:#000;align-items:flex-start;justify-content:flex-end}.c2 b{color:#fff}.c2 .in{transform-origin:100% 0}
        .c2 .in::after{content:"";display:block;height:1.6vmin;margin-top:2.4vmin;border-radius:1vmin;background:var(--primary)}`,
        `<main class="stage centre"><h1 id="t" style="font-size:11vmin">${f.text('title')}</h1>${f.text('text') ? `<p id="l">${f.text('text')}</p>` : ''}${f
          .list('words')
          .map((word, i) => `<div class="card c${i}"><div class="in"><b>${word}</b></div></div>`)
          .join('')}</main>`,
        `for (const b of document.querySelectorAll('.card b')) b.style.setProperty('--n', String(Math.max(4, Array.from(b.textContent).length)));
        const cut = .3;
        tl.set('.c0', { opacity: 0 }, cut).set('.c1', { opacity: 1 }, cut).set('.c1', { opacity: 0 }, cut * 2).set('.c2', { opacity: 1 }, cut * 2).set('.c2', { opacity: 0 }, cut * 3)
          .fromTo('.c0 .in', { scale: 1 }, { scale: 1.06, duration: cut, ease: 'none' }, 0)
          .fromTo('.c1 .in', { scale: 1 }, { scale: 1.06, duration: cut, ease: 'none' }, cut)
          .fromTo('.c2 .in', { scale: 1 }, { scale: 1.06, duration: cut, ease: 'none' }, cut * 2)
          .from('#t', { opacity: 0, y: '4vmin', duration: .55, ease: 'power3.out' }, cut * 3 + .2)
          .from('#l', { opacity: 0, y: '2vmin' }, cut * 3 + .6)`
      )
  },
  {
    id: 'four-at-once',
    group: 'opening',
    from: 'quad-split-parallel-scenes',
    name: 'Four at once',
    about:
      'The frame in four, each quarter with its own tiny scene: a line typed, a figure running up, words dropping in, a bar filling, a few frames apart.',
    use: 'Many things happening at the same time: the busy middle, or a hook that says “all of this”.',
    tags: ['four', 'split', 'grid', 'parallel', 'quarters', 'rhythm', 'busy', 'montage', 'many'],
    seconds: 4,
    slots: [
      {
        name: 'lines',
        about:
          'Four short lines: one is typed, one starts with a figure, one arrives word by word, one names a bar that fills',
        example: [
          'Write this week’s post',
          '9 specialists',
          'Plan. Write. Publish.',
          'Ready to publish'
        ],
        list: true,
        max: 22,
        count: [4, 4]
      }
    ],
    html: (f) => {
      const lines = f.list('lines')
      return page(
        `.stage{padding:3vmin;gap:0}
        .quad{flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:1.8vmin}
        .q{min-width:0;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:2vmin;padding:4vmin 5vmin;border-radius:calc(var(--radius) * 1.8)}
        .qa,.qd{background:var(--light)}.qb{gap:3.6vmin;background:rgba(255,255,255,.08);border:.3vmin solid rgba(255,255,255,.16)}.qc{background:var(--primary)}
        .ty{font-size:6.8vmin;font-weight:700;line-height:1.2;color:#101828}
        .ty i{display:inline-block;width:.12em;height:1em;margin-left:.08em;background:var(--primary);vertical-align:-.14em}
        #num{font-size:16vmin;line-height:.95;font-weight:var(--heading-weight);letter-spacing:-.03em;color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
        #lab{font-size:5.8vmin;font-weight:600;line-height:1.2;color:#fff}
        .qc h3{margin:0;font-size:9.2vmin;line-height:1.1;font-weight:var(--heading-weight);letter-spacing:-.015em;color:var(--on-primary)}
        .dl{font-size:6.2vmin;font-weight:700;line-height:1.2;color:#101828}
        .track{height:4.4vmin;border-radius:4vmin;background:rgba(16,24,40,.16);overflow:hidden}
        .fill{height:100%;border-radius:inherit;background:var(--primary);transform-origin:0 50%}
        @media (max-aspect-ratio:3/4){.quad{grid-template-columns:1fr;grid-template-rows:repeat(4,1fr)}}`,
        `<main class="stage"><div class="quad"><div class="q qa"><div class="ty"><span id="ka"></span><i></i><span id="kb" style="opacity:0"></span></div></div>
        <div class="q qb"><b id="num"></b><span id="lab"></span></div>
        <div class="q qc"><h3 id="w">${lines[2] ?? ''}</h3></div>
        <div class="q qd"><span class="dl">${lines[3] ?? ''}</span><div class="track"><div class="fill"></div></div></div></div></main>`,
        `const lines = ${f.json(lines)};const plain = (text) => {const d = document.createElement('i');d.innerHTML = text;return d.textContent};
        const typedLine = plain(lines[0] || '');const ka = document.getElementById('ka');const kb = document.getElementById('kb');
        const parts = /^(\\D*?)(\\d[\\d.,]*)(\\S*)\\s*(.*)$/.exec(plain(lines[1] || ''));const num = document.getElementById('num');const lab = document.getElementById('lab');
        const end = parts ? Number(parts[2].replace(/,/g, '')) || 0 : 0;const places = parts ? (parts[2].split('.')[1] || '').length : 0;
        if (parts) lab.textContent = parts[4]; else {num.remove();lab.textContent = plain(lines[1] || '');lab.style.fontSize = '160%'}
        /* A word too long for its quarter is drawn smaller until it fits. */
        for (const el of document.querySelectorAll('#w, .dl, .ty')) {kb.textContent = typedLine;const size = parseFloat(getComputedStyle(el).fontSize);for (let s = 95; s >= 55 && el.scrollWidth > el.clientWidth + 1; s -= 5) el.style.fontSize = (size * s) / 100 + 'px'}
        scene.onFrame((t) => {const k = Math.round(typedLine.length * Math.min(1, Math.max(0, (t - .15) / 1.1)));ka.textContent = typedLine.slice(0, k);kb.textContent = typedLine.slice(k);
          if (parts) {const p = Math.min(1, Math.max(0, (t - .3) / 1.2));num.textContent = parts[1] + (end * (1 - Math.pow(1 - p, 3))).toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places }) + parts[3]}});
        const words = scene.split('#w');
        tl.from(words, { opacity: 0, y: '-3vmin', duration: .3, ease: 'back.out', stagger: Math.min(.4, 1 / Math.max(1, words.length - 1)) }, .45)
          .from('.fill', { scaleX: 0, duration: 1.4, ease: 'power2.inOut' }, .36)
          .from('#lab', { opacity: 0, x: '-2vmin', duration: .3 }, .5)
          .to('.ty i', { opacity: 0, duration: .01 }, 1.7)`
      )
    }
  },
  {
    id: 'all-around',
    group: 'ending',
    from: 'outro-group-photo-launch',
    name: 'All around the name',
    about:
      'The name stands in the middle; small labelled cards fly in from every side and settle around it like a group photo, and a soft light sweeps once.',
    use: 'The last scene of a video that showed many things: all of them, together, under one name.',
    tags: [
      'ending',
      'outro',
      'together',
      'gather',
      'cards',
      'features',
      'name',
      'finale',
      'launch'
    ],
    seconds: 4.5,
    slots: [
      { name: 'name', about: 'The brand’s name', example: 'Titan117', max: 16 },
      {
        name: 'labels',
        about: 'Six to eight things the video showed, a word or two each',
        example: [
          'Research',
          'Writing',
          'Design',
          'Video',
          'Email',
          'Planning',
          'Memory',
          'Approvals'
        ],
        list: true,
        max: 14,
        count: [6, 8]
      },
      {
        name: 'text',
        about: 'A line under the name',
        example: 'One team, on your laptop',
        optional: true,
        max: 40
      }
    ],
    html: (f) => {
      const labels = f.list('labels')
      // Around the name: a row above, one or two at each side, a row below.
      const side = labels.length >= 8 ? 2 : 1
      const above = Math.ceil((labels.length - side * 2) / 2)
      const cards = (from: number, to: number): string =>
        labels
          .slice(from, to)
          .map((label) => `<div class="c"><i></i><span>${label}</span></div>`)
          .join('')
      return page(
        `.stage{padding:6vmin 4vw;gap:4.4vmin}
        .row{display:flex;flex-wrap:wrap;justify-content:center;gap:2.4vmin 2.6vmin;max-width:100%}
        .col{display:flex;flex-direction:column;align-items:center;gap:2.4vmin}
        .mid{display:flex;align-items:center;justify-content:center;gap:4vmin;width:100%}
        .who{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2vmin}
        .c{display:flex;align-items:center;gap:.37em;padding:.58em .8em;border-radius:var(--radius);background:var(--light);box-shadow:0 1.6vmin 4vmin rgba(0,0,0,.4);font-size:calc(3.8vmin * var(--cs,1));font-weight:700;color:#101828;white-space:nowrap}
        .c i{width:.47em;height:.47em;border-radius:50%;background:var(--primary)}
        .nm{font-size:14vmin;white-space:nowrap}
        .sweep{position:absolute!important;top:-20%;left:0;width:46vmin;height:140%;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.18),rgba(255,255,255,0))}`,
        `<main class="stage centre"><div class="row" id="ra">${cards(0, above)}</div>
        <div class="mid"><div class="col" id="cl">${cards(above, above + side)}</div><div class="who"><h1 class="nm">${f.text('name')}</h1>${f.text('text') ? `<p id="l">${f.text('text')}</p>` : ''}</div><div class="col" id="cr">${cards(above + side, above + side * 2)}</div></div>
        <div class="row" id="rb">${cards(above + side * 2, labels.length)}</div><i class="sweep" data-decor></i></main>`,
        `${UNIT}${FIT}
        /* Beside the name only where the frame is wide and the name stays large; else those cards join the rows. */
        const nm = document.querySelector('.nm');const full = parseFloat(getComputedStyle(nm).fontSize);const stage = document.querySelector('.stage');
        const rows = () => {document.getElementById('ra').append(...document.getElementById('cl').children);document.getElementById('rb').prepend(...document.getElementById('cr').children)};
        if (scene.width / scene.height < 1.3) rows();
        fit(nm, nm.parentElement.clientWidth);
        if (document.getElementById('cl').children.length && parseFloat(nm.style.fontSize || full) < full * .7) {rows();nm.style.fontSize = '';fit(nm, nm.parentElement.clientWidth)}
        /* Cards too many or too long for the frame's height are drawn smaller. */
        const tall = () => document.getElementById('ra').getBoundingClientRect().top < scene.height * .04 || document.getElementById('rb').getBoundingClientRect().bottom > scene.height * .96;
        for (let s = 95; s >= 55 && tall(); s -= 5) stage.style.setProperty('--cs', String(s / 100));
        const cards = Array.from(document.querySelectorAll('.c'));const far = Math.max(scene.width, scene.height) * .8;
        cards.forEach((el, i) => {const r = el.getBoundingClientRect();const dx = r.left + r.width / 2 - scene.width / 2;const dy = r.top + r.height / 2 - scene.height / 2;const d = Math.hypot(dx, dy) || 1;
          const turn = (((i * 37) % 7) - 3) * .7;const order = (i * 5) % cards.length;
          tl.fromTo(el, { x: (dx / d) * far, y: (dy / d) * far, rotation: turn * 3 + (i % 2 ? 16 : -16), scale: 1.14, opacity: 0 }, { x: 0, y: 0, rotation: turn, scale: 1, opacity: 1, duration: .45, ease: 'cubic-bezier(.34,1.4,.44,1)' }, .15 + order * .08)});
        tl.from('.nm', { scale: 1.08, duration: 1.2, ease: 'power2.out' }, 0)
          .from('#l', { opacity: 0, y: '1.5vmin', duration: .35 }, .95)
          .fromTo('.sweep', { x: -60 * U, skewX: -18 }, { x: scene.width + 20 * U, skewX: -18, duration: .9, ease: 'power1.inOut' }, 1.45)`
      )
    }
  },
  {
    id: 'strip-to-button',
    group: 'ending',
    from: 'ui-strip-away-outro',
    name: 'Everything but the button',
    about:
      'A rebuilt editor falls away piece by piece from the outside in until only its button is left, which slides to the middle and grows, with the address under it.',
    use: 'The last scene when the message is “one press and the work is done”.',
    tags: ['ending', 'outro', 'button', 'strip', 'editor', 'address', 'link', 'simple', 'finish'],
    seconds: 4.2,
    slots: [
      { name: 'button', about: 'What the button says', example: 'Publish', max: 14 },
      { name: 'where', about: 'The address, short', example: 'titan117.com', max: 28 }
    ],
    html: (f) =>
      page(
        `.stage{align-items:center}
        .ed{position:relative;width:min(84vw,132vmin);aspect-ratio:16/9;display:grid;grid-template-columns:27% 1fr;grid-template-rows:10vmin 1fr 1fr;gap:1.6vmin;padding:1.6vmin}
        .ed>div{position:relative;border-radius:var(--radius);background:rgba(16,24,40,.07)}
        .ed>.bg{position:absolute;inset:0;border-radius:calc(var(--radius) * 1.5);background:var(--light);box-shadow:0 5vmin 12vmin rgba(0,0,0,.45)}
        .ed u{display:block;border-radius:2vmin;background:rgba(16,24,40,.16)}
        .top{grid-column:1/3;display:flex;align-items:center;gap:1.2vmin;padding:0 2.4vmin}
        .top i{width:1.8vmin;height:1.8vmin;border-radius:50%;background:rgba(16,24,40,.24)}.top u{width:22vmin;height:3vmin;margin-left:2vmin}
        .side{grid-row:2/4;display:flex;flex-direction:column;gap:1.8vmin;padding:2.4vmin}
        .side u{height:3.2vmin}.side u:first-child{background:var(--primary)}.side u:nth-child(3){width:70%}.side u:nth-child(5){width:55%}
        .ba{display:flex;flex-direction:column;justify-content:center;gap:1.8vmin;padding:3vmin}
        .ba u{height:3.2vmin}.ba u:first-child{height:4.6vmin;width:58%;background:rgba(16,24,40,.34)}.ba u:last-child{width:76%}
        .bb{display:flex;align-items:flex-end;gap:2vmin;padding:3vmin}
        .bb u{flex:1;border-radius:1.2vmin;background:var(--primary)}.bb u:nth-child(1){height:42%;opacity:.45}.bb u:nth-child(2){height:66%;opacity:.65}.bb u:nth-child(3){height:54%;opacity:.55}.bb u:nth-child(4){height:92%}
        .ed>.bw{position:absolute;right:3.4vmin;top:2.6vmin;background:none;border-radius:0}
        .btn{position:relative;padding:1.5vmin 3.6vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:3.9vmin;font-weight:800;line-height:1.25;white-space:nowrap;box-shadow:0 1.2vmin 3.4vmin rgba(0,0,0,.3)}
        .halo{position:absolute;inset:0;border-radius:inherit;border:.5vmin solid var(--primary);opacity:0}
        .addr{position:absolute!important;left:0;right:0;top:50%;margin-top:9vmin;text-align:center;font-size:6vmin;font-weight:700;letter-spacing:.03em;color:#fff}
        @media (max-aspect-ratio:3/4){.ed{aspect-ratio:4/5}}`,
        `<main class="stage"><div class="ed"><div class="bg"></div><div class="top"><i></i><i></i><i></i><u></u></div><div class="side"><u></u><u></u><u></u><u></u><u></u></div>
        <div class="ba"><u></u><u></u><u></u></div><div class="bb"><u></u><u></u><u></u><u></u></div>
        <div class="bw"><div class="btn"><i class="halo"></i><span>${f.text('button')}</span></div></div></div><div class="addr">${f.text('where')}</div></main>`,
        `${UNIT}${FROM_MIDDLE}
        const to = fromMiddle(document.querySelector('.bw'));const out = { opacity: 0, blur: 6, duration: .38, ease: 'power2.in' };
        tl.to('.btn', { scale: .9, duration: .1, ease: 'power2.in' }, .28)
          .to('.btn', { scale: 1, duration: .25, ease: 'back.out' }, .38)
          .to('.side', { x: -14 * U, ...out }, .5)
          .to('.bb', { x: 6 * U, y: 8 * U, ...out }, .62)
          .to('.ba', { x: 9 * U, y: -3 * U, ...out }, .74)
          .to('.top', { y: -7 * U, ...out }, .86)
          .to('.bg', { opacity: 0, duration: .7, ease: 'power1.in' }, .5)
          .to('.bw', { x: to.x, y: to.y - 4 * U, scale: 2.1, duration: .55, ease: 'power3.inOut' }, 1)
          .fromTo('.halo', { opacity: .9, scale: 1 }, { opacity: 0, scale: 1.3, duration: .6, ease: 'power2.out', immediateRender: false }, 1.5)
          .from('.addr', { opacity: 0, y: '2vmin', duration: .4 }, 1.62)`
      )
  },
  {
    id: 'icon-to-name',
    group: 'ending',
    from: 'ui-to-brand-morph',
    name: 'Icon becomes the name',
    about:
      'A small app tile turns flat into a thin line, the line opens into the brand’s mark, and the letters of the name land beside it one by one.',
    use: 'Closing on the brand: the thing you used turns out to be this name.',
    tags: ['ending', 'outro', 'icon', 'flip', 'mark', 'logo', 'name', 'brand', 'letters', 'morph'],
    seconds: 4.4,
    slots: [{ name: 'name', about: 'The brand’s name', example: 'Titan117', max: 14 }],
    html: (f) =>
      page(
        `.stage{align-items:center}
        .lock{display:flex;align-items:center;gap:4vmin}
        .mark{width:22vmin;height:22vmin;border-radius:26%;background:var(--primary);display:grid;place-items:center;box-shadow:0 2vmin 6vmin rgba(0,0,0,.4)}
        .mark.logo{background:none;box-shadow:none}.mark img{max-width:100%;max-height:100%;object-fit:contain}
        .mark b{font-size:13vmin;line-height:1;font-weight:var(--heading-weight);color:var(--on-primary)}
        .nm{font-size:13vmin;white-space:nowrap}
        .nm span{transform-origin:50% 100%}
        .app{position:absolute!important;inset:0;display:grid;place-items:center}
        .tile{width:24vmin;height:24vmin;border-radius:24%;background:var(--light);display:flex;flex-direction:column;justify-content:center;gap:2.4vmin;padding:5.6vmin;box-shadow:0 2vmin 6vmin rgba(0,0,0,.4)}
        .tile i{display:block;height:2.6vmin;border-radius:2vmin;background:rgba(16,24,40,.7)}.tile i:first-child{background:var(--primary)}.tile i:nth-child(2){width:64%}.tile i:nth-child(3){width:84%}`,
        `<main class="stage"><div class="lock"><div class="mw"><div class="mark">${MARK}</div></div><h1 class="nm" id="n">${f.text('name')}</h1></div>
        <div class="app" data-decor><div class="tile"><i></i><i></i><i></i></div></div></main>`,
        `${mark(f.js('name'))}${FIT}${FROM_MIDDLE}
        const letters = scene.split('#n', 'letters');const gap = Math.min(.06, .5 / letters.length);const nm = document.getElementById('n');
        fit(nm, scene.width * .84 - (document.querySelector('.lock').offsetWidth - nm.offsetWidth));const at = fromMiddle(document.querySelector('.mw'));
        tl.set('.tile', { perspective: 900 }, 0).set('.mark', { perspective: 900 }, 0)
          .to('.tile', { rotation: -7, duration: .14, ease: 'sine.inOut' }, .05)
          .to('.tile', { rotation: 9, duration: .16, ease: 'sine.inOut' }, .19)
          .to('.tile', { rotation: 0, duration: .1, ease: 'sine.inOut' }, .35)
          .to('.tile', { rotationY: 87, duration: .22, ease: 'power3.in' }, .45)
          .set('.tile', { opacity: 0 }, .67)
          .from('.mark', { opacity: 0, duration: .01 }, .67)
          .from('.mark', { rotationY: -87, duration: .5, ease: 'spring(0.3)' }, .67)
          .fromTo('.mw', { x: at.x, y: at.y }, { x: 0, y: 0, duration: .45, ease: 'power3.inOut' }, 1)
          .from(letters, { opacity: 0, scale: 1.9, blur: 14, duration: .32, stagger: gap }, 1.3)`
      )
  },
  {
    id: 'ring-to-name',
    group: 'ending',
    from: 'logo-shrink-wordmark-lockup',
    name: 'Ring closes to the name',
    about:
      'A large ring closes fast into a small dot, the dot becomes the brand’s mark and steps left, and the letters of the name slide in beside it, with a line under.',
    use: 'The very last picture: the brand standing still after the motion.',
    tags: [
      'ending',
      'outro',
      'ring',
      'mark',
      'logo',
      'name',
      'brand',
      'lockup',
      'letters',
      'final'
    ],
    seconds: 4.4,
    slots: [
      { name: 'name', about: 'The brand’s name', example: 'Titan117', max: 14 },
      {
        name: 'text',
        about: 'A line under it',
        example: 'Your AI team, on your laptop',
        optional: true,
        max: 40
      }
    ],
    html: (f) =>
      page(
        `.lock{display:flex;align-items:center;gap:3.6vmin}
        .mk{position:relative;width:17vmin;height:17vmin}
        .ring{position:absolute;inset:0;border-radius:50%;border:1vmin solid #fff;box-shadow:0 0 3vmin var(--primary),inset 0 0 3vmin var(--primary)}
        .mark{position:absolute;inset:0;border-radius:50%;background:#fff;display:grid;place-items:center}
        .mark img{max-width:100%;max-height:100%;object-fit:contain}
        .mark b{font-size:10vmin;line-height:1;font-weight:var(--heading-weight);color:var(--on-primary)}
        .nm{font-size:13vmin;white-space:nowrap}`,
        `<main class="stage centre"><div class="lock"><div class="mw"><div class="mk"><i class="ring" data-decor></i><div class="mark">${MARK}</div></div></div><h1 class="nm" id="n">${f.text('name')}</h1></div>${f.text('text') ? `<p id="l">${f.text('text')}</p>` : ''}</main>`,
        `${mark(f.js('name'))}${FIT}${FROM_MIDDLE}
        const letters = scene.split('#n', 'letters');const gap = Math.min(.06, .5 / letters.length);const nm = document.getElementById('n');
        fit(nm, scene.width * .84 - (document.querySelector('.lock').offsetWidth - nm.offsetWidth));const at = fromMiddle(document.querySelector('.mw'));
        const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
        tl.fromTo('.ring', { scale: 4.6 }, { scale: 1, duration: .55, ease: 'power3.inOut' }, .05)
          .from('.mark', { opacity: 0, scale: .3, duration: .26, ease: 'power2.out' }, .36)
          .to('.ring', { opacity: 0, duration: .12 }, .6)
          .to('.mk', { scale: 1.12, duration: .1, ease: 'sine.out' }, .6)
          .to('.mk', { scale: 1, duration: .24, ease: 'sine.inOut' }, .7)
          .to('.mark', { borderRadius: '26%', backgroundColor: hasLogo ? 'rgba(255, 255, 255, 0)' : primary, duration: .3, ease: 'power2.inOut' }, .68)
          .from('.mark > *', { opacity: 0, duration: .25 }, .74)
          .fromTo('.mw', { x: at.x, y: at.y }, { x: 0, y: 0, duration: .42, ease: 'power3.inOut' }, 1)
          .from(letters, { opacity: 0, x: '2.4vmin', duration: .3, ease: 'power3.out', stagger: gap }, 1.28)
          .from('#l', { opacity: 0, duration: .3, ease: 'none' }, 1.85)`
      )
  }
]
