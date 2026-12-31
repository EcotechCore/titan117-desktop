/**
 * Ready parts for numbers (decisions §117.7): a ring that fills, a race of
 * bars, plans side by side, one figure, a line of steps reached, a table of
 * ticks, a pie and a countdown.
 *
 * All of it is our own code on our own timeline; the charts are plain SVG
 * and boxes, sized from what they are given.
 */
import { COLOURS, SUMS, page, type VideoPart } from './video-part-kit'

const TICK = `<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`
const CROSS = `<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>`

export const NUMBER_PARTS: VideoPart[] = [
  {
    id: 'ring-percent',
    group: 'numbers',
    name: 'Ring fills to a percent',
    about:
      'A thick ring draws itself round to a percent while the number in its middle climbs, with what it measures beside it.',
    use: 'A share of a whole that is true: how much is saved, done, covered, kept.',
    tags: ['percent', 'ring', 'donut', 'share', 'progress', 'circle', 'complete', 'rate'],
    seconds: 3.5,
    slots: [
      { name: 'value', about: 'The percent, 0 to 100, digits only', example: '92', max: 3 },
      {
        name: 'label',
        about: 'What the percent is',
        example: 'of the work stays on your laptop',
        max: 44
      },
      {
        name: 'title',
        about: 'A short heading',
        example: 'Private by design',
        optional: true,
        max: 28
      }
    ],
    html: (f) =>
      page(
        `.rp{flex-direction:column}
        .ring{position:relative;flex:none;width:50vmin;height:50vmin}
        .ring svg{width:100%;height:100%;transform:rotate(-90deg)}
        .ring circle{fill:none;stroke-width:11;stroke-linecap:round}.trk{stroke:rgba(255,255,255,.16)}.arc{stroke:var(--primary)}
        .mid{position:absolute;inset:0;display:grid;place-items:center}
        .mid b{font-size:14vmin;line-height:1;font-weight:var(--heading-weight);letter-spacing:-.03em;color:#fff;font-variant-numeric:tabular-nums}
        .mid b small{font-size:.5em;font-weight:inherit}
        .tx{display:flex;flex-direction:column;gap:2.4vmin;min-width:0}.tx h2{font-size:7vmin}.tx p{font-size:5vmin;color:#fff}
        @media (min-aspect-ratio:11/10){.rp{flex-direction:row;justify-content:center;gap:8vmin;text-align:left}.ring{width:46vmin;height:46vmin}.tx{max-width:52vmin}}`,
        `<main class="stage centre rp"><div class="ring"><svg viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="50"/><circle class="arc" id="arc" cx="60" cy="60" r="50"/></svg><div class="mid"><b><span id="n">0</span><small>%</small></b></div></div><div class="tx">${f.text('title') ? `<h2>${f.text('title')}</h2>` : ''}<p id="l">${f.text('label')}</p></div></main>`,
        `const end = Math.min(100, Math.max(0, Number(${f.js('value')}.replace(/[^\\d.]/g, '')) || 0));
        const n = document.getElementById('n'), run = Math.min(1.5, scene.seconds * .42);
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - .12) / run));n.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 4))))});
        tl.from('.ring', { scale: .8, duration: m.move, ease: 'expo.out' }, 0)
          .fromTo('#arc', { draw: 0 }, { draw: end / 100, duration: run, ease: 'power3.out' }, .12)
          .from('.tx h2', { opacity: 0, y: '3vmin' }, .2)
          .from('#l', { opacity: 0, y: '2vmin' }, .32)`
      )
  },
  {
    id: 'bar-race',
    group: 'numbers',
    name: 'Bars race',
    about:
      'Three to five bars set off together at the same speed, their numbers counting; the short ones stop early and the longest runs on alone and takes the brand colour.',
    use: 'A ranking in true numbers where one is far ahead: yours, or the one to beat.',
    tags: ['race', 'ranking', 'bars', 'leader', 'ahead', 'fastest', 'most', 'compare', 'chart'],
    seconds: 4.5,
    slots: [
      { name: 'title', about: 'What is measured', example: 'Posts made in an hour', max: 36 },
      {
        name: 'labels',
        about: 'The name of each bar',
        example: ['By hand', 'A freelancer', 'Titan117'],
        list: true,
        max: 13,
        count: [3, 5]
      },
      {
        name: 'values',
        about: 'Each bar’s number, digits only',
        example: ['2', '5', '30'],
        list: true,
        max: 6,
        count: [3, 5]
      }
    ],
    html: (f) =>
      page(
        `.sm{font-size:8vmin}.race{display:flex;flex-direction:column;gap:2.6vmin;width:100%}
        .rr{display:grid;grid-template-columns:28vmin 1fr 17vmin;align-items:center;gap:2vmin}
        .rr>span{font-size:4.4vmin;font-weight:600;color:#fff;text-align:right;line-height:1.1}
        .lane{height:8.4vmin;border-radius:var(--radius);background:rgba(255,255,255,.08);overflow:hidden}
        .run{height:100%;width:0;border-radius:var(--radius);background:rgba(255,255,255,.34)}
        .rr b{font-size:6vmin;font-weight:800;color:#fff;font-variant-numeric:tabular-nums}`,
        `<main class="stage"><h2 class="sm">${f.text('title')}</h2><div class="race">${f
          .list('labels')
          .map(
            (label, i) =>
              `<div class="rr"><span>${label}</span><div class="lane"><div class="run" data-v="${f.list('values')[i] ?? '0'}"></div></div><b>0</b></div>`
          )
          .join('')}</div></main>`,
        `${COLOURS}const S = scene.seconds;const runs = Array.from(document.querySelectorAll('.run'));const outs = Array.from(document.querySelectorAll('.rr b'));
        const nums = runs.map((el) => Number(el.dataset.v.replace(/[^\\d.]/g, '')) || 0);const top = Math.max(1, ...nums);const lead = nums.indexOf(Math.max(...nums));
        const from = .35, long = Math.min(2.2, S * .5);
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - from) / long));const front = top * (p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
          runs.forEach((el, i) => {const v = Math.min(nums[i], front);el.style.width = Math.round(Math.max(.02, v / top) * 10000) / 100 + '%';
            outs[i].textContent = Math.round(v).toLocaleString('en-US');
            el.style.background = i === lead && p >= 1 ? primary : ''})});
        tl.from('h2', { y: '3vmin' }, 0)
          .from('.rr>span', { opacity: 0, x: '-2vmin', stagger: .06 }, .1)
          .to(outs[lead], { scale: 1.25, duration: .16, ease: 'power2.out' }, from + long)
          .to(outs[lead], { scale: 1, duration: .3, ease: 'back.out' }, from + long + .16)`
      )
  },
  {
    id: 'plans-side',
    group: 'numbers',
    name: 'Plans side by side',
    about:
      'Two or three plans stand side by side, each with its name, its price and one line; then one of them lifts and takes the brand colour while the others step back.',
    use: 'Pricing: the plans as the site shows them, with the one to choose lifted. Real prices only.',
    tags: ['pricing', 'plans', 'price', 'tiers', 'cost', 'offer', 'subscription', 'choose'],
    seconds: 4.5,
    slots: [
      {
        name: 'names',
        about: 'The name of each plan',
        example: ['Free', 'Pro', 'Team'],
        list: true,
        max: 12,
        count: [2, 3]
      },
      {
        name: 'prices',
        about: 'Each plan’s price as shown',
        example: ['$0', '$19', '$49'],
        list: true,
        max: 7,
        count: [2, 3]
      },
      {
        name: 'notes',
        about: 'One short line under each',
        example: ['Local models', 'Every agent', 'Five seats'],
        list: true,
        max: 22,
        count: [2, 3]
      },
      {
        name: 'pick',
        about: 'Which plan lifts (1 for the first)',
        example: '2',
        optional: true,
        max: 1
      }
    ],
    html: (f) =>
      page(
        `.plans{display:flex;gap:3vmin;width:100%;align-items:stretch}
        .pn{flex:1;min-width:0;display:grid;grid-template-areas:"n" "p" "t";gap:2.2vmin;padding:6.4vmin 3.4vmin;border-radius:calc(var(--radius) * 1.4);background:rgba(255,255,255,.08);border:.35vmin solid rgba(255,255,255,.18);box-sizing:border-box;text-align:center}
        .pn b{grid-area:n;font-size:3.8vmin;letter-spacing:.12em;text-transform:uppercase;color:#fff}
        .pn strong{grid-area:p;font-size:13vmin;line-height:1;font-weight:var(--heading-weight);letter-spacing:-.03em;color:#fff;white-space:nowrap}
        .pn span{grid-area:t;font-size:4.6vmin;line-height:1.2;font-weight:600;color:#fff}
        @media (max-aspect-ratio:11/10){.plans{flex-direction:column;gap:2.4vmin}.pn{grid-template-areas:"n p" "t p";grid-template-columns:1fr auto;align-items:center;text-align:left;padding:3.4vmin 4vmin;column-gap:3vmin}.pn strong{font-size:10vmin}}`,
        `<main class="stage"><div class="plans">${f
          .list('names')
          .map(
            (name, i) =>
              `<div class="pn"><b>${name}</b><strong>${f.list('prices')[i] ?? ''}</strong><span>${f.list('notes')[i] ?? ''}</span></div>`
          )
          .join('')}</div></main>`,
        `${COLOURS}const S = scene.seconds;const cards = Array.from(document.querySelectorAll('.pn'));
        const at = Math.min(cards.length, Math.max(1, Number(${f.js('pick')}) || Math.min(2, cards.length))) - 1;const lift = S * .36;
        tl.from(cards[0], { y: '5vmin', scale: .95, ease: 'expo.out' }, 0)
          .from(cards.slice(1), { opacity: 0, y: '6vmin', scale: .92, ease: 'expo.out', stagger: Math.max(.1, m.stagger * 1.4) }, .12);
        cards.forEach((card, i) => {
          if (i === at) tl.to(card, { backgroundColor: primary, borderColor: primary, scale: 1.06, y: '-1.4vmin', duration: .36, ease: 'back.out' }, lift)
            .to(card.querySelectorAll('b,strong,span'), { color: onPrimary, duration: .2 }, lift);
          else tl.to(card, { opacity: .55, scale: .97, duration: .3 }, lift);
        })`
      )
  },
  {
    id: 'one-figure',
    group: 'numbers',
    name: 'One figure, huge',
    about:
      'One figure as it is written ("3×", "24/7", "$0") comes out of a blur and lands huge, a line draws under it and what it means follows.',
    use: 'A figure that is not a plain count: a ratio, a price, a time. For a number that should count up, use count-up.',
    tags: ['figure', 'stat', 'big', 'ratio', 'times', 'hero', 'headline', 'fact'],
    seconds: 3,
    slots: [
      {
        name: 'kicker',
        about: 'A small line above',
        example: 'Made in',
        optional: true,
        max: 28
      },
      { name: 'figure', about: 'The figure as written', example: '40', max: 6 },
      {
        name: 'unit',
        about: 'What stands after it, smaller',
        example: 'sec',
        optional: true,
        max: 8
      },
      {
        name: 'label',
        about: 'What it means',
        example: 'from a link to a finished video',
        max: 48
      }
    ],
    html: (f) =>
      page(
        `.fg{font-size:30vmin;line-height:.95;font-weight:var(--heading-weight);letter-spacing:-.04em;color:#fff;white-space:nowrap}
        .kicker{margin-bottom:3vmin}.fg small{font-size:.4em;font-weight:inherit;letter-spacing:0;margin-left:.12em}
        .rule{height:1.2vmin;width:24vmin;background:var(--primary);border-radius:1vmin}`,
        `<main class="stage centre">${f.text('kicker') ? `<div class="kicker">${f.text('kicker')}</div>` : ''}<div class="fg" id="fg">${f.text('figure')}${f.text('unit') ? `<small>${f.text('unit')}</small>` : ''}</div><div class="rule"></div><p id="l" style="font-size:5vmin;color:#fff">${f.text('label')}</p></main>`,
        `const fg = document.getElementById('fg');const n = ${f.js('figure')}.length + ${f.js('unit')}.length * .45;
        fg.style.fontSize = 'min(calc(30 * var(--u)), ' + Math.round(1180 / Math.max(2, n)) / 10 + 'vw)';
        tl.from('.kicker', { y: '-2vmin', duration: m.move * .7 }, 0)
          .fromTo('#fg', { scale: 1.5, blur: 14 }, { scale: 1, blur: 0, duration: m.move * 1.1, ease: 'expo.out' }, 0)
          .from('.rule', { scaleX: 0, duration: m.move, ease: 'expo.out' }, m.move * .7)
          .from('#l', { opacity: 0, y: '2vmin' }, m.move * .9)`
      )
  },
  {
    id: 'progress-steps',
    group: 'numbers',
    name: 'Line of steps reached',
    about:
      'Three to five named points on a line; the line fills from the first towards one of them, each point lighting as the line passes, and stops there.',
    use: 'How far along something is, or how few steps it takes: a setup, an order, a plan.',
    tags: ['progress', 'steps', 'stages', 'line', 'status', 'track', 'journey', 'setup'],
    seconds: 4.5,
    slots: [
      {
        name: 'title',
        about: 'A short heading',
        example: 'From idea to posted',
        optional: true,
        max: 32
      },
      {
        name: 'steps',
        about: 'The name of each point, one or two words',
        example: ['Idea', 'Script', 'Video', 'Posted'],
        list: true,
        max: 11,
        count: [3, 5]
      },
      {
        name: 'reach',
        about: 'Which point the line stops at (1 for the first); the last when left out',
        example: '4',
        optional: true,
        max: 1
      }
    ],
    html: (f) =>
      page(
        `.sm{font-size:7vmin}.ps{position:relative;display:flex;width:100%}
        .cell{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2.4vmin}
        .dot{position:relative;flex:none;width:5.6vmin;height:5.6vmin;border-radius:50%;background:#59616f;box-shadow:0 0 0 .9vmin var(--dark)}
        .cell span{font-size:4vmin;font-weight:700;color:#fff;text-align:center;line-height:1.15}
        .track{position:absolute;top:2.4vmin;left:calc(50% / var(--n));right:calc(50% / var(--n));height:.8vmin;border-radius:1vmin;background:rgba(255,255,255,.2)}
        .bar{width:100%;height:100%;border-radius:1vmin;background:var(--primary);transform-origin:0 0;transform:scale(0,1)}
        @media (max-aspect-ratio:11/10){.ps{flex-direction:column}.cell{flex-direction:row;gap:4vmin;min-height:14vmin}.cell span{font-size:5.4vmin;text-align:left}
          .track{left:2.4vmin;right:auto;width:.8vmin;height:auto;top:calc(50% / var(--n));bottom:calc(50% / var(--n))}}`,
        `<main class="stage">${f.text('title') ? `<h2 class="sm">${f.text('title')}</h2>` : ''}<div class="ps" style="--n:${f.list('steps').length}"><div class="track"><div class="bar" id="bar"></div></div>${f
          .list('steps')
          .map((s) => `<div class="cell"><i class="dot"></i><span>${s}</span></div>`)
          .join('')}</div></main>`,
        `${SUMS}${COLOURS}const dots = $$('.dot'), bar = $('#bar'), n = dots.length;
        const k = Math.min(n, Math.max(1, Number(${f.js('reach')}) || n)) - 1;const from = .4, long = Math.min(2, S * .5) * Math.max(.4, k / (n - 1));
        scene.onFrame((t) => {const p = (k / (n - 1)) * io((t - from) / long);
          bar.style.transform = narrow ? 'scale(1,' + r2(p) + ')' : 'scale(' + r2(p) + ',1)';
          dots.forEach((d, i) => {const lit = i === 0 || p >= i / (n - 1) - .001;d.style.background = lit ? primary : '';
            const since = i === 0 ? 1 : (p - i / (n - 1)) * (n - 1) * 4;d.style.transform = 'scale(' + r2(lit ? 1 + .3 * (1 - cl(since)) : 1) + ')'})});
        tl.from('h2', { y: '3vmin' }, 0)
          .from('.cell span', { opacity: 0, y: '1.6vmin', stagger: .07 }, .1)`
      )
  },
  {
    id: 'ticks-table',
    group: 'numbers',
    name: 'Table of ticks',
    about:
      'A small table: two to four rows, a column for the others with a cross in each row and a column for you with a tick, the marks arriving row by row.',
    use: 'What you have that the others lack, row by row. Only rows where that is true.',
    tags: ['table', 'compare', 'versus', 'features', 'ticks', 'crosses', 'others', 'competitors'],
    seconds: 5,
    slots: [
      { name: 'them', about: 'The heading of their column', example: 'Others', max: 10 },
      { name: 'us', about: 'The heading of your column', example: 'Titan117', max: 10 },
      {
        name: 'rows',
        about: 'What each row is, up to five words',
        example: ['Runs on your laptop', 'Asks before it acts', 'One price, no credits'],
        list: true,
        max: 26,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        `.ct{display:grid;grid-template-columns:1fr 23vmin 23vmin;column-gap:1.6vmin;row-gap:1.6vmin;width:100%;align-items:stretch}
        .hd{display:grid;place-items:center;font-size:3.6vmin;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#fff;padding:1.4vmin 0}
        .hd.me{background:var(--primary);color:var(--on-primary);border-radius:var(--radius)}
        .lb{display:flex;align-items:center;padding:2.2vmin 3vmin;border-radius:var(--radius);background:rgba(255,255,255,.08);font-size:4.4vmin;line-height:1.18;font-weight:600;color:#fff}
        .mk{display:grid;place-items:center;border-radius:var(--radius);background:rgba(255,255,255,.08);min-height:9vmin}
        .mk svg{width:5.4vmin;height:5.4vmin;fill:none;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}
        .mk.no svg{stroke:rgba(255,255,255,.6)}.mk.yes{background:var(--primary)}.mk.yes svg{stroke:var(--on-primary)}`,
        `<main class="stage"><div class="ct"><i></i><div class="hd">${f.text('them')}</div><div class="hd me">${f.text('us')}</div>${f
          .list('rows')
          .map(
            (row) =>
              `<div class="lb">${row}</div><div class="mk no">${CROSS}</div><div class="mk yes">${TICK}</div>`
          )
          .join('')}</div></main>`,
        `const S = scene.seconds;const rows = Array.from(document.querySelectorAll('.lb'));const no = Array.from(document.querySelectorAll('.no svg'));const yes = Array.from(document.querySelectorAll('.yes svg'));
        const gap = Math.min(.5, (S * .5) / rows.length);
        tl.from('.hd', { y: '-2vmin', duration: m.move * .8 }, 0)
          .from(rows[0], { x: '-3vmin' }, 0)
          .from(rows.slice(1), { opacity: 0, x: '-3vmin', stagger: gap }, gap)
          .from('.mk', { opacity: 0, duration: .2, stagger: gap / 2 }, .1);
        rows.forEach((row, i) => {
          tl.from(no[i], { scale: 0, rotation: -90, duration: .3, ease: 'back.out' }, .3 + i * gap)
            .from(yes[i], { scale: 0, duration: .34, ease: 'back.out' }, .42 + i * gap);
        })`
      )
  },
  {
    id: 'pie-slices',
    group: 'numbers',
    name: 'Pie in slices',
    about:
      'A pie is swept out slice by slice, two to four of them, each named beside it with its share; the first slice is the brand’s.',
    use: 'How a whole divides: where time goes, where money goes. The numbers may be any true amounts; the shares are worked out.',
    tags: ['pie', 'slices', 'share', 'split', 'breakdown', 'parts', 'whole', 'chart', 'divide'],
    seconds: 4.5,
    slots: [
      {
        name: 'title',
        about: 'What is divided',
        example: 'Where a week of marketing goes',
        optional: true,
        max: 36
      },
      {
        name: 'labels',
        about: 'The name of each slice; the one to remember first',
        example: ['Writing', 'Design', 'Posting'],
        list: true,
        max: 16,
        count: [2, 4]
      },
      {
        name: 'values',
        about: 'Each slice’s amount, digits only',
        example: ['50', '30', '20'],
        list: true,
        max: 6,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        `.sm{font-size:7vmin}.pw{display:flex;align-items:center;justify-content:center;gap:7vmin;width:100%}
        .pie{flex:none;width:44vmin;height:44vmin;border-radius:50%;transform:rotate(-90deg)}
        .pie circle{fill:none;stroke-width:50}
        .lg{display:flex;flex-direction:column;gap:2.6vmin;min-width:0}
        .li{display:flex;align-items:center;gap:2.4vmin;font-size:4.6vmin;font-weight:600;color:#fff}
        .li i{flex:none;width:4.4vmin;height:4.4vmin;border-radius:1vmin}.li b{font-variant-numeric:tabular-nums;min-width:3.2em;text-align:right;color:#fff}
        @media (max-aspect-ratio:3/4){.pw{flex-direction:column;gap:5vmin}.pie{width:56vmin;height:56vmin}}`,
        `<main class="stage">${f.text('title') ? `<h2 class="sm">${f.text('title')}</h2>` : ''}<div class="pw"><svg class="pie" viewBox="0 0 100 100">${f
          .list('values')
          .map((v) => `<circle cx="50" cy="50" r="25" data-v="${v}"/>`)
          .join('')}</svg><div class="lg">${f
          .list('labels')
          .map((label) => `<div class="li"><i></i><b>0%</b><span>${label}</span></div>`)
          .join('')}</div></div></main>`,
        `${COLOURS}const S = scene.seconds;const cs = Array.from(document.querySelectorAll('.pie circle'));const items = Array.from(document.querySelectorAll('.li'));
        const nums = cs.map((c) => Math.max(0, Number(c.dataset.v.replace(/[^\\d.]/g, '')) || 0));const sum = nums.reduce((a, b) => a + b, 0) || 1;
        const C = 2 * Math.PI * 25;const tones = [primary, 'rgba(255,255,255,.92)', 'rgba(255,255,255,.55)', 'rgba(255,255,255,.28)'];
        let start = 0;const starts = nums.map((v) => {const s = start;start += v / sum;return s});
        cs.forEach((c, i) => {c.style.stroke = tones[i];c.style.strokeDashoffset = String(-starts[i] * C);items[i].querySelector('i').style.background = tones[i]});
        const from = .3, long = Math.min(2, S * .45);
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - from) / long));const swept = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
          cs.forEach((c, i) => {const share = nums[i] / sum;const seen = Math.min(share, Math.max(0, swept - starts[i]));
            c.style.strokeDasharray = Math.round(seen * C * 1000) / 1000 + ' ' + C;
            items[i].querySelector('b').textContent = Math.round(seen * 100) + '%'})});
        tl.from('h2', { y: '3vmin' }, 0)
          .from('.pie', { scale: .8, duration: m.move, ease: 'expo.out' }, 0)
          .from(items, { opacity: 0, x: '3vmin', stagger: long / (items.length + 1) }, from)`
      )
  },
  {
    id: 'count-down',
    group: 'numbers',
    name: 'Countdown',
    about:
      'A ring empties as the numbers tick down, three, two, one, each popping in; then the ring bursts and the word it was counting to lands.',
    use: 'A launch, an offer that ends, a start. Once a video, near its end.',
    tags: ['countdown', 'timer', 'launch', 'soon', 'three two one', 'deadline', 'ticking'],
    seconds: 4.5,
    slots: [
      {
        name: 'from',
        about: 'The number it starts on, 2 to 5',
        example: '3',
        optional: true,
        max: 1
      },
      {
        name: 'title',
        about: 'What it is counting to',
        example: 'The new video studio',
        max: 32
      },
      { name: 'after', about: 'The word that lands at zero', example: 'Live now', max: 14 }
    ],
    html: (f) =>
      page(
        `.cd{position:relative;display:grid;place-items:center;width:46vmin;height:46vmin}.cd>*{grid-area:1/1}
        .cd svg{width:100%;height:100%;transform:rotate(-90deg)}.cd circle{fill:none;stroke-width:8;stroke-linecap:round}.trk{stroke:rgba(255,255,255,.16)}.arc{stroke:var(--primary)}
        #n{font-size:22vmin;line-height:1;font-weight:var(--heading-weight);color:#fff;font-variant-numeric:tabular-nums}
        #a{font-size:13vmin;line-height:1;font-weight:var(--heading-weight);letter-spacing:-.02em;white-space:nowrap;background:var(--primary);color:var(--on-primary);padding:.12em .3em;border-radius:calc(var(--radius) * .8);opacity:0}
        .burst{width:46vmin;height:46vmin;border-radius:50%;border:.9vmin solid #fff;opacity:0}`,
        `<main class="stage centre"><div class="cd"><svg id="r" viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="52"/><circle class="arc" id="arc" cx="60" cy="60" r="52"/></svg><i class="burst"></i><div id="n">3</div><div id="a">${f.text('after')}</div></div><p id="l" style="font-size:5.4vmin;font-weight:600;color:#fff">${f.text('title')}</p></main>`,
        `const S = scene.seconds;const top = Math.min(5, Math.max(2, Number(${f.js('from')}) || 3));const zero = S * .64, each = zero / top;
        const n = document.getElementById('n'), a = document.getElementById('a'), ring = document.getElementById('r'), arc = document.getElementById('arc');
        a.style.fontSize = 'min(calc(13 * var(--u)), ' + Math.round(1100 / Math.max(4, ${f.js('after')}.length)) / 10 + 'vw)';
        const C = 2 * Math.PI * 52;arc.style.strokeDasharray = C + ' ' + C;
        scene.onFrame((t) => {const done = t >= zero;const i = Math.min(top - 1, Math.floor(t / each));const local = (t - i * each) / each;
          n.textContent = String(top - i);const pop = Math.max(0, 1 - (t - i * each) / .22);
          n.style.transform = 'scale(' + Math.round((1 + .3 * pop * pop) * 1000) / 1000 + ')';
          arc.style.strokeDashoffset = String(Math.round(C * Math.min(1, Math.max(0, local)) * 100) / 100);
          n.style.opacity = done ? 0 : 1;ring.style.opacity = done ? 0 : 1});
        tl.fromTo('#a', { opacity: 0, scale: .5 }, { opacity: 1, scale: 1, duration: .4, ease: 'back.out' }, zero)
          .fromTo('.burst', { opacity: .9, scale: .9 }, { opacity: 0, scale: 1.5, duration: .6, ease: 'power2.out', immediateRender: false }, zero)`
      )
  }
]
