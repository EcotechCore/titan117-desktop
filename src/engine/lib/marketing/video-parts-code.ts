/**
 * Ready parts for products that are used by typing (decisions §117.7): a
 * terminal, a block of code with one line lit, a change of one line, a request
 * and its answer, and a command palette.
 *
 * All of it is our own code on our own timeline, in the laptop's own
 * fixed-width font. The words are the user's: real commands, real lines.
 */
import { COLOURS, INK, SUMS, page, type VideoPart } from './video-part-kit'

const MONO = 'Cascadia Code, Cascadia Mono, Consolas, Menlo, Monaco, monospace'
/** A dark window of fixed-width type, with three dots and a name on its bar. */
const PANEL = `
  .term{width:min(100%,118vmin);margin:0 auto;border-radius:calc(var(--radius) + 1.2vmin);background:#0b1020;border:.3vmin solid rgba(255,255,255,.18);box-shadow:0 4vmin 11vmin rgba(0,0,0,.5);overflow:hidden;text-align:left;box-sizing:border-box}
  .bar{display:flex;align-items:center;gap:1.1vmin;padding:1.8vmin 2.6vmin;background:rgba(255,255,255,.08)}
  .bar i{width:1.7vmin;height:1.7vmin;border-radius:50%;background:rgba(255,255,255,.3)}
  .bar b{margin-left:1.4vmin;font-size:3.6vmin;font-weight:600;color:#fff}
  .body{padding:3vmin 3.4vmin;display:flex;flex-direction:column;gap:1.3vmin;font-family:${MONO};font-size:4.3vmin;line-height:1.3;color:#f2f5f9}
  @media (max-aspect-ratio:11/10){.body{font-size:3.8vmin;padding:3vmin}}
  .body div{overflow-wrap:anywhere}
  .tag{align-self:center;padding:1.5vmin 3.8vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:4.6vmin;font-weight:800;line-height:1.25;text-align:center;box-shadow:0 1.2vmin 4vmin rgba(0,0,0,.45)}
`
const bar = (title: string): string =>
  `<div class="bar"><i></i><i></i><i></i>${title ? `<b>${title}</b>` : ''}</div>`

export const CODE_PARTS: VideoPart[] = [
  {
    id: 'terminal-run',
    group: 'product',
    name: 'Terminal runs a command',
    about:
      'A terminal window: a command is typed at the prompt, then its lines of output print one by one and the last is ticked.',
    use: 'A tool used from the command line: the real command and what it really prints.',
    tags: [
      'terminal',
      'command',
      'cli',
      'shell',
      'console',
      'install',
      'run',
      'developer',
      'typing'
    ],
    seconds: 5,
    slots: [
      { name: 'title', about: 'The window’s name', example: 'Terminal', optional: true, max: 22 },
      { name: 'command', about: 'The command typed', example: 'npx titan117 start', max: 30 },
      {
        name: 'lines',
        about: 'One to four lines it prints; the last is the result',
        example: ['Reading your site…', 'Nine agents ready', 'Done in 4 s'],
        list: true,
        max: 32,
        count: [1, 4]
      }
    ],
    html: (f) =>
      page(
        `${PANEL}.cmd{display:flex;align-items:baseline;gap:1.6vmin}.cmd u{flex:none;width:1.6vmin;height:1.6vmin;border-radius:.3vmin;background:var(--primary);transform:translateY(-.2vmin) rotate(45deg)}
        .caret{display:inline-block;width:1.7vmin;height:1em;margin-left:.3vmin;background:#f2f5f9;vertical-align:-.14em}
        .ln{display:flex;align-items:center;gap:1.6vmin}.ok{flex:none;width:3.6vmin;height:3.6vmin;border-radius:50%;background:var(--primary);display:none;place-items:center}
        .ln:last-child .ok{display:grid}.ok svg{width:60%;height:60%;fill:none;stroke:var(--on-primary);stroke-width:3.6;stroke-linecap:round;stroke-linejoin:round}`,
        `<main class="stage"><div class="term">${bar(f.text('title'))}<div class="body"><div class="cmd"><u></u><div><span id="q"></span><i class="caret"></i></div></div>${f
          .list('lines')
          .map(
            (line) =>
              `<div class="ln"><i class="ok"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i><span>${line}</span></div>`
          )
          .join('')}</div></div></main>`,
        `const text = ${f.js('command')};const q = document.getElementById('q');const S = scene.seconds;const typed = Math.min(1.3, S * .24);
        const lines = Array.from(document.querySelectorAll('.ln'));const gap = Math.min(.45, (S * .3) / lines.length);
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - .3) / typed));q.textContent = text.slice(0, Math.round(text.length * p))});
        tl.from('.term', { y: '6vmin', scale: .95, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .to('.caret', { opacity: 0, duration: .01 }, .4 + typed)
          .from(lines, { opacity: 0, duration: .08, stagger: gap }, .55 + typed)
          .from('.ok', { scale: 0, duration: .3, ease: 'back.out' }, .6 + typed + (lines.length - 1) * gap)`
      )
  },
  {
    id: 'code-lit',
    group: 'product',
    name: 'Code with one line lit',
    about:
      'Three to six lines of code print into a dark window, numbered; then one line lights up, the rest step back and a label names it.',
    use: 'The one line that matters in a config, a query or an example. Real code, short lines.',
    tags: ['code', 'snippet', 'editor', 'line', 'highlight', 'config', 'developer', 'example'],
    seconds: 5,
    slots: [
      {
        name: 'lines',
        about: 'Three to six lines of code',
        example: ['agents:', 'researcher: on', 'writer: on', 'ask_first: true', 'cloud: off'],
        list: true,
        max: 32,
        count: [3, 6]
      },
      { name: 'lit', about: 'Which line lights up (1 for the first)', example: '4', max: 1 },
      {
        name: 'note',
        about: 'A few words about that line',
        example: 'It asks before it acts',
        optional: true,
        max: 28
      }
    ],
    html: (f) =>
      page(
        `${PANEL}.body{gap:.5vmin}.cl{display:flex;gap:2.4vmin;padding:.7vmin 1.6vmin;border-radius:.8vmin;margin:0 -1.6vmin}
        .cl u{flex:none;width:1.6em;text-align:right;text-decoration:none;color:#a7b0c0}`,
        `<main class="stage" style="gap:3.2vmin"><div class="term"><div class="body">${f
          .list('lines')
          .map((line, i) => `<div class="cl"><u>${i + 1}</u><span>${line}</span></div>`)
          .join(
            ''
          )}</div></div>${f.text('note') ? `<div class="tag">${f.text('note')}</div>` : ''}</main>`,
        `${COLOURS}const S = scene.seconds;const rows = Array.from(document.querySelectorAll('.cl'));
        const at = Math.min(rows.length, Math.max(1, Number(${f.js('lit')}) || 1)) - 1;const lit = S * .36;
        tl.from('.term', { y: '6vmin', scale: .95, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from(rows.slice(1), { opacity: 0, x: '-2vmin', duration: .18, stagger: Math.min(.14, (S * .2) / rows.length) }, .2);
        rows.forEach((row, i) => {
          if (i === at) tl.to(row, { backgroundColor: 'rgba(255,255,255,.16)', boxShadow: 'inset .8vmin 0 0 0 ' + primary, scale: 1.03, duration: .3, ease: 'back.out' }, lit);
          else tl.to(row, { opacity: .45, duration: .3 }, lit);
        });
        tl.from('.tag', { opacity: 0, y: '2vmin', scale: .9, duration: .35, ease: 'back.out' }, lit + .2)`
      )
  },
  {
    id: 'diff-lines',
    group: 'product',
    name: 'One line changed',
    about:
      'A line is marked as taken out, a stroke runs through it and it dims; the line that replaces it slides in under it, marked as added.',
    use: 'A fix or a change shown as the two lines themselves: what it was, what it is now.',
    tags: ['diff', 'change', 'fix', 'edit', 'removed', 'added', 'patch', 'commit', 'developer'],
    seconds: 4.5,
    slots: [
      { name: 'file', about: 'The file’s name', example: 'settings.yml', optional: true, max: 24 },
      { name: 'old', about: 'The line as it was', example: 'cloud: on', max: 30 },
      { name: 'new', about: 'The line as it is now', example: 'cloud: off', max: 30 },
      {
        name: 'note',
        about: 'A few words about the change',
        example: 'Nothing leaves the laptop',
        optional: true,
        max: 28
      }
    ],
    html: (f) =>
      page(
        `${PANEL}.body{font-size:4vmin;gap:1.4vmin}.dl{position:relative;display:flex;gap:2.4vmin;padding:1.6vmin 2vmin;border-radius:1vmin}
        .dl b{flex:none;width:1em;text-align:center;font-weight:700;color:#fff}.dl span{color:#fff}
        .del{background:rgba(235,80,80,.26)}.add{background:rgba(40,190,120,.26)}
        .del i{position:absolute;left:5.4vmin;right:2vmin;top:50%;height:.5vmin;background:#fff;transform-origin:left}`,
        `<main class="stage" style="gap:3.2vmin"><div class="term">${bar(f.text('file'))}<div class="body"><div class="dl del"><b>&#8722;</b><span>${f.text('old')}</span><i></i></div><div class="dl add"><b>+</b><span>${f.text('new')}</span></div></div></div>${f.text('note') ? `<div class="tag">${f.text('note')}</div>` : ''}</main>`,
        `const S = scene.seconds;const cut = S * .16, turn = S * .34;
        tl.from('.term', { y: '6vmin', scale: .95, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from('.del i', { scaleX: 0, duration: .3, ease: 'power3.out' }, cut)
          .to('.del', { opacity: .5, duration: .25 }, cut + .3)
          .from('.add', { opacity: 0, x: '-4vmin', duration: .35, ease: 'expo.out' }, turn)
          .fromTo('.add', { scale: 1.04 }, { scale: 1, duration: .3, ease: 'back.out', immediateRender: false }, turn)
          .from('.tag', { opacity: 0, y: '2vmin', scale: .9, duration: .35, ease: 'back.out' }, turn + .3)`
      )
  },
  {
    id: 'api-call',
    group: 'product',
    uneven: true,
    name: 'Request and answer',
    about:
      'A request on one side with its few lines; a dot runs along the wire to the other side, and the answer arrives there with its status lit.',
    use: 'An API, an integration or a webhook: what is sent and what comes back, in the real words.',
    tags: ['api', 'request', 'response', 'integration', 'webhook', 'endpoint', 'json', 'developer'],
    seconds: 5,
    slots: [
      { name: 'request', about: 'The request’s first line', example: 'POST /v1/videos', max: 22 },
      {
        name: 'body',
        about: 'One to three lines sent with it',
        example: ['site: titan117.com', 'length: 15'],
        list: true,
        max: 22,
        count: [1, 3]
      },
      { name: 'status', about: 'The answer’s status', example: '200 OK', max: 12 },
      {
        name: 'answer',
        about: 'One to three lines that come back',
        example: ['video: ready', 'cost: $0.04'],
        list: true,
        max: 22,
        count: [1, 3]
      }
    ],
    html: (f) =>
      page(
        `${PANEL}.stage{padding:6vmin 5vw}.call{display:flex;align-items:center;gap:0;width:100%}.term{flex:1;min-width:0;width:auto;margin:0}
        .body{font-size:3.7vmin;padding:2.8vmin 3vmin}.body strong{font-weight:700;color:#fff}
        .wire{position:relative;flex:none;width:13vmin;height:.6vmin;background:rgba(255,255,255,.28)}
        .dot{position:absolute;left:0;top:50%;width:2.6vmin;height:2.6vmin;margin:-1.3vmin;border-radius:50%;background:var(--primary);box-shadow:0 0 3vmin var(--primary)}
        .st{align-self:flex-start;font-size:3.9vmin;padding:.6vmin 2.2vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-family:inherit;font-weight:700}
        @media (max-aspect-ratio:11/10){.call{flex-direction:column}.term{width:100%;flex:none}.wire{width:.6vmin;height:9vmin}.dot{left:50%;top:0}.body{font-size:4.8vmin;padding:4vmin}.st{font-size:4.8vmin}}`,
        `<main class="stage"><div class="call"><div class="term rq"><div class="body"><strong>${f.text('request')}</strong>${f
          .list('body')
          .map((line) => `<div>${line}</div>`)
          .join(
            ''
          )}</div></div><div class="wire"><i class="dot" id="dot"></i></div><div class="term rs"><div class="body"><div class="st">${f.text('status')}</div>${f
          .list('answer')
          .map((line) => `<div class="an">${line}</div>`)
          .join('')}</div></div></div></main>`,
        `${SUMS}const dot = $('#dot'), wire = dot.parentElement;const go = S * .2, long = Math.min(.7, S * .13), back = go + long + .1;
        scene.onFrame((t) => {const p = io((t - go) / long);const len = narrow ? wire.offsetHeight : wire.offsetWidth;
          dot.style.transform = narrow ? 'translateY(' + r2(p * len) + 'px)' : 'translateX(' + r2(p * len) + 'px)';
          dot.style.opacity = r2(Math.min(cl((t - go) / .1), cl((go + long + .25 - t) / .2)))});
        tl.from('.rq', { x: narrow ? 0 : '-5vmin', y: narrow ? '-4vmin' : 0, duration: m.move * 1.1, ease: 'expo.out' }, 0)
          .from('.rq .body div', { opacity: 0, duration: .15, stagger: .1 }, .25)
          .from('.rs', { opacity: 0, scale: .92, duration: .22, ease: 'power3.out' }, back)
          .from('.st', { scale: 0, duration: .3, ease: 'back.out' }, back + .12)
          .from('.an', { opacity: 0, x: '-2vmin', duration: .2, stagger: .12 }, back + .3)`
      )
  },
  {
    id: 'command-palette',
    group: 'product',
    name: 'Command palette',
    about:
      'A command palette opens over the frame, a few letters are typed into it, the selection steps down its list to one command and that command is pressed.',
    use: 'A product driven from the keyboard: what you type and what you pick. The commands as the product names them.',
    tags: [
      'palette',
      'command',
      'keyboard',
      'shortcut',
      'search',
      'launcher',
      'pick',
      'menu',
      'quick'
    ],
    seconds: 5,
    slots: [
      { name: 'query', about: 'What is typed', example: 'make', max: 18 },
      {
        name: 'results',
        about: 'Three or four commands in its list',
        example: ['Make a promo video', 'Make a landing page', 'Make this week’s posts'],
        list: true,
        max: 28,
        count: [3, 4]
      },
      {
        name: 'pick',
        about: 'Which one is pressed (1 for the first)',
        example: '1',
        optional: true,
        max: 1
      }
    ],
    html: (f) =>
      page(
        `.pal{width:min(100%,104vmin);margin:0 auto;border-radius:calc(var(--radius) + 1.6vmin);background:var(--light);box-shadow:0 5vmin 14vmin rgba(0,0,0,.55);overflow:hidden;text-align:left}
        .in{display:flex;align-items:center;gap:2.4vmin;padding:3vmin 3.6vmin;border-bottom:.3vmin solid rgba(16,24,40,.12);font-size:5vmin;font-weight:600;color:${INK};min-height:1.3em}
        .in u{flex:none;width:3.4vmin;height:3.4vmin;border-radius:50%;border:.7vmin solid #667085;box-sizing:border-box}
        .caret{display:inline-block;width:.5vmin;height:1em;margin-left:.3vmin;background:${INK};vertical-align:-.14em}
        .rs{padding:1.6vmin;display:flex;flex-direction:column;gap:.8vmin}
        .rw{display:flex;align-items:center;justify-content:space-between;gap:2vmin;padding:2.2vmin 2.6vmin;border-radius:var(--radius);font-size:4.4vmin;font-weight:600;color:${INK}}
        .rw i{flex:none;width:5.4vmin;height:4.4vmin;border-radius:1vmin;border:.4vmin solid currentColor;opacity:0;box-sizing:border-box}`,
        `<main class="stage"><div class="pal"><div class="in"><u></u><div><span id="q"></span><i class="caret"></i></div></div><div class="rs">${f
          .list('results')
          .map((r) => `<div class="rw"><span>${r}</span><i></i></div>`)
          .join('')}</div></div></main>`,
        `${COLOURS}const S = scene.seconds;const text = ${f.js('query')};const q = document.getElementById('q');const rows = Array.from(document.querySelectorAll('.rw'));
        const pick = Math.min(rows.length, Math.max(1, Number(${f.js('pick')}) || 1)) - 1;
        const typed = Math.min(1, S * .2), first = .3 + typed + .15, step = .26, press = first + pick * step + .4;
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - .3) / typed));q.textContent = text.slice(0, Math.round(text.length * p));
          const cur = t < first ? -1 : Math.min(pick, Math.floor((t - first) / step));
          rows.forEach((row, i) => {const on = i === cur;row.style.background = on ? primary : '';row.style.color = on ? onPrimary : '';
            row.querySelector('i').style.opacity = on ? 1 : 0;
            const c = (t - press) / .3;row.style.transform = on && c > 0 && c < 1 ? 'scale(' + Math.round((1 - .04 * Math.sin(Math.PI * c)) * 1000) / 1000 + ')' : ''})});
        tl.from('.pal', { y: '-5vmin', scale: .92, duration: m.move, ease: 'back.out' }, 0)
          .from(rows, { opacity: 0, y: '1.6vmin', duration: .2, stagger: .07 }, .3 + typed * .4)`
      )
  }
]
