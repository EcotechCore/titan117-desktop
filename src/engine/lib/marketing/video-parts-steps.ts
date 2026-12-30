/**
 * Ready parts for steps, plans, dates and choices (decisions §117.7): steps
 * one at a time, a roadmap, a day picked in a calendar, reasons counted, a
 * question and its answer, a list crossed out, and them against us.
 *
 * All of it is our own code on our own timeline. Where one thing gives way to
 * the next, the change falls clear of the moments the scene check looks at.
 */
import { COLOURS, INK, SUMS, TURNS, page, type VideoPart } from './video-part-kit'

export const STEP_PARTS: VideoPart[] = [
  {
    id: 'steps-in-turn',
    group: 'steps',
    name: 'Steps, one at a time',
    about:
      'Two to four steps, one at a time: a large number in a disc and the step beside it, each giving way to the next, with a row of dots that shows how far along it is.',
    use: 'How it works in a few steps, when each step deserves the whole frame for a moment.',
    tags: ['steps', 'how', 'works', 'process', 'numbered', 'sequence', 'first', 'then', 'guide'],
    seconds: 6,
    slots: [
      {
        name: 'steps',
        about: 'Two to four steps of up to seven words',
        example: ['Paste your site’s address', 'Approve the script', 'Post the finished video'],
        list: true,
        max: 40,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        `.sw{display:grid;width:100%}.sp{grid-area:1/1;display:flex;align-items:center;gap:6vmin}
        .no{flex:none;width:30vmin;height:30vmin;border-radius:50%;background:var(--primary);display:grid;place-items:center}
        .no b{font-size:18vmin;line-height:1;font-weight:var(--heading-weight);color:var(--on-primary)}
        .sp h2{min-width:0;font-size:calc(8vmin * var(--heading-scale,1))}
        .dots{display:flex;gap:1.6vmin}.dots i{width:7vmin;height:1.2vmin;border-radius:1vmin;background:rgba(255,255,255,.24)}
        @media (max-aspect-ratio:3/4){.sp{flex-direction:column;align-items:flex-start;gap:6vmin}.no{width:40vmin;height:40vmin}.no b{font-size:24vmin}.sp h2{font-size:calc(10vmin * var(--heading-scale,1))}.dots i{width:10vmin;height:1.6vmin}}`,
        `<main class="stage" style="gap:5vmin"><div class="sw">${f
          .list('steps')
          .map(
            (step, i) =>
              `<div class="sp"><div class="no"><b data-decor>${i + 1}</b></div><h2>${step}</h2></div>`
          )
          .join('')}</div><div class="dots">${f
          .list('steps')
          .map(() => '<i></i>')
          .join('')}</div></main>`,
        `${SUMS}${COLOURS}${TURNS}const all = $$('.sp'), dots = $$('.dots i'), n = all.length, dur = Math.min(.36, S * .055);
        scene.onFrame((t) => {const i = turnOf(n, t), q = i === 0 ? 1 : cl((t - startOf(n, i)) / dur);
          all.forEach((el, k) => {const on = k === i ? (i === 0 ? 1 : cl((q - .45) / .55)) : k === i - 1 ? cl(1 - q / .45) : 0;
            el.style.opacity = r2(on);const side = k === i ? 1 : -1;
            el.style.transform = 'translateX(' + r2((1 - o3(on)) * side * 6 * u) + 'px)';
            el.querySelector('.no').style.transform = 'scale(' + r2(k === i ? .8 + .2 * o3(on * 1.2) : 1) + ')'});
          dots.forEach((d, k) => {d.style.background = k <= i ? primary : ''})});
        tl.from(all[0].querySelector('h2'), { x: '4vmin', duration: m.move, ease: 'expo.out' }, 0)`
      )
  },
  {
    id: 'roadmap-line',
    group: 'steps',
    name: 'Roadmap',
    about:
      'Three or four dated points along a line, each with when and what; the line fills up to where things stand now and that point is marked.',
    use: 'A plan over time: what is out, what is next. Dates and names the company has really given.',
    tags: [
      'roadmap',
      'plan',
      'dates',
      'milestones',
      'schedule',
      'coming',
      'next',
      'now',
      'quarters'
    ],
    seconds: 5,
    slots: [
      {
        name: 'when',
        about: 'When each point is, short',
        example: ['March', 'June', 'September'],
        list: true,
        max: 10,
        count: [3, 4]
      },
      {
        name: 'what',
        about: 'What each point is, two or three words',
        example: ['Desktop app', 'Video studio', 'Team plans'],
        list: true,
        max: 16,
        count: [3, 4]
      },
      {
        name: 'now',
        about: 'Which point is where things stand now (1 for the first)',
        example: '2',
        optional: true,
        max: 1
      }
    ],
    html: (f) =>
      page(
        `.rm{position:relative;display:flex;width:100%}
        .ms{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3.6vmin}
        .wh{padding:1vmin 2.8vmin;border-radius:10vmin;background:rgba(255,255,255,.12);font-size:3.9vmin;font-weight:700;color:#fff;white-space:nowrap}
        .dt{position:relative;z-index:1;flex:none;width:6.2vmin;height:6.2vmin;border-radius:50%;background:#59616f;box-shadow:0 0 0 .9vmin var(--dark)}
        .wt{font-size:5.4vmin;line-height:1.15;font-weight:700;color:#fff;text-align:center}
        .trk{position:absolute;border-radius:1vmin;background:rgba(255,255,255,.2)}.fil{width:100%;height:100%;border-radius:1vmin;background:var(--primary);transform-origin:0 0;transform:scale(0,1)}
        @media (max-aspect-ratio:11/10){.rm{flex-direction:column;gap:5vmin}.ms{flex-direction:row;gap:4vmin}.wh{min-width:22vmin;text-align:center;box-sizing:border-box}.wt{font-size:5.2vmin;text-align:left}}`,
        `<main class="stage"><div class="rm"><div class="trk" id="trk"><div class="fil" id="fil"></div></div>${f
          .list('when')
          .map(
            (when, i) =>
              `<div class="ms"><div class="wh">${when}</div><i class="dt"></i><div class="wt">${f.list('what')[i] ?? ''}</div></div>`
          )
          .join('')}</div></main>`,
        `${SUMS}${COLOURS}const dots = $$('.dt'), trk = $('#trk'), fil = $('#fil'), pills = $$('.wh'), n = dots.length;
        const k = Math.min(n, Math.max(1, Number(${f.js('now')}) || n)) - 1;const from = .45, long = Math.min(1.6, S * .36) * Math.max(.4, k / (n - 1));
        const mid = (el) => {let x = el.offsetWidth / 2, y = el.offsetHeight / 2;for (let a = el; a && !a.classList.contains('rm'); a = a.offsetParent) {x += a.offsetLeft;y += a.offsetTop}return [x, y]};
        const lay = () => {const a = mid(dots[0]), b = mid(dots[n - 1]), w = .8 * u;
          if (narrow) {trk.style.left = r2(a[0] - w / 2) + 'px';trk.style.top = r2(a[1]) + 'px';trk.style.width = r2(w) + 'px';trk.style.height = r2(b[1] - a[1]) + 'px'}
          else {trk.style.left = r2(a[0]) + 'px';trk.style.top = r2(a[1] - w / 2) + 'px';trk.style.width = r2(b[0] - a[0]) + 'px';trk.style.height = r2(w) + 'px'}};
        scene.onFrame((t) => {lay();const p = (k / (n - 1)) * io((t - from) / long);
          fil.style.transform = narrow ? 'scale(1,' + r2(p) + ')' : 'scale(' + r2(p) + ',1)';
          dots.forEach((d, i) => {const lit = i === 0 || p >= i / (n - 1) - .001;d.style.background = lit ? primary : '';
            const here = i === k && t >= from + long;d.style.transform = 'scale(' + r2(here ? 1.35 : 1) + ')';
            pills[i].style.background = here ? primary : '';pills[i].style.color = here ? onPrimary : ''})});
        tl.from(pills, { opacity: 0, y: '-2vmin', stagger: .08 }, .1)
          .from('.wt', { opacity: 0, y: '2vmin', stagger: .08 }, .2)`
      )
  },
  {
    // Its heading comes with the card, not after the day is picked: until then half of a
    // wide frame stood empty (the bakery's video of 30 Dec 2026, decisions §117.1).
    id: 'calendar-pick',
    group: 'steps',
    name: 'A day picked',
    about:
      'A month’s calendar fills in row by row, then one day is picked: it takes the brand colour, a ring opens around it, and a heading says what that day is.',
    use: 'A date to remember: a launch, a deadline, an event, the day an offer ends.',
    tags: ['calendar', 'date', 'day', 'month', 'deadline', 'event', 'booking', 'schedule', 'when'],
    seconds: 4.5,
    slots: [
      { name: 'month', about: 'The month’s name', example: 'March', max: 14 },
      { name: 'day', about: 'The day picked, 1 to 31', example: '14', max: 2 },
      { name: 'title', about: 'What that day is', example: 'Launch day', max: 28 },
      {
        name: 'text',
        about: 'A smaller line under it',
        example: 'Free for the first hundred.',
        optional: true,
        max: 48
      },
      {
        name: 'days',
        about: 'How many days the month has; 30 when left out',
        example: '31',
        optional: true,
        max: 2
      },
      {
        name: 'first',
        about: 'How many empty places stand before the 1st (0 to 6); 0 when left out',
        example: '5',
        optional: true,
        max: 1
      }
    ],
    html: (f) =>
      page(
        `.cw{flex-direction:row;align-items:center;justify-content:center;gap:7vmin}
        .cal{flex:none;width:58vmin;padding:3vmin 3.4vmin 3.4vmin;border-radius:calc(var(--radius) + 1.4vmin);background:var(--light);box-shadow:0 4vmin 10vmin rgba(0,0,0,.45);box-sizing:border-box}
        .cal>b{display:block;margin-bottom:1.6vmin;font-size:4.4vmin;color:${INK}}
        .grid{display:grid;grid-template-columns:repeat(7,1fr);gap:.5vmin}
        .dy{position:relative;display:grid;place-items:center;height:6.2vmin;border-radius:50%;font-size:3.4vmin;font-weight:600;color:${INK};font-variant-numeric:tabular-nums}
        .dy span{position:relative}.halo{position:absolute;inset:0;border-radius:50%;border:.5vmin solid var(--primary);opacity:0}
        .tx{display:flex;flex-direction:column;gap:2.4vmin;min-width:0;max-width:56vmin}.tx h2{font-size:8vmin}
        @media (max-aspect-ratio:11/10){.cw{flex-direction:column;gap:5vmin}.tx{text-align:center;max-width:none}.cal{width:70vmin}.dy{height:7.6vmin;font-size:4vmin}}`,
        `<main class="stage cw"><div class="cal"><b>${f.text('month')}</b><div class="grid" id="g"></div></div><div class="tx"><h2 id="t">${f.text('title')}</h2>${f.text('text') ? `<p id="s">${f.text('text')}</p>` : ''}</div></main>`,
        `${SUMS}${COLOURS}const g = $('#g');const days = Math.min(31, Math.max(28, Number(${f.js('days')}) || 30));const lead = Math.min(6, Math.max(0, Number(${f.js('first')}) || 0));
        const pick = Math.min(days, Math.max(1, Number(${f.js('day')}) || 1));
        for (let i = 0; i < lead; i++) g.appendChild(document.createElement('i'));
        const cells = [];for (let d = 1; d <= days; d++) {const c = document.createElement('div');c.className = 'dy';c.innerHTML = '<i class="halo"></i><span>' + d + '</span>';g.appendChild(c);cells.push(c)}
        const cell = cells[pick - 1], at = S * .36;
        scene.onFrame((t) => {cells.forEach((c, i) => {const row = Math.floor((i + lead) / 7);c.style.opacity = r2(cl((t - .12 - row * .07) / .18))});
          const on = t >= at;cell.style.background = on ? primary : '';cell.style.color = on ? onPrimary : '';
          const c = (t - at) / .5;cell.style.transform = 'scale(' + r2(on ? 1.18 + .25 * Math.max(0, 1 - c * 2.4) : 1) + ')';cell.style.zIndex = on ? '1' : '';
          const h = cell.querySelector('.halo');h.style.opacity = c > 0 && c < 1 ? r2((1 - c) * .9) : 0;h.style.transform = 'scale(' + r2(1 + cl(c) * 1.3) + ')'});
        const words = scene.split('#t');
        tl.from('.cal', { y: '6vmin', scale: .94, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from(words, { opacity: 0, y: '2.4vmin', stagger: Math.max(.06, m.stagger) }, .3)
          .from('#s', { opacity: 0, y: '2vmin' }, '>-0.1')`
      )
  },
  {
    id: 'reasons-count',
    group: 'steps',
    name: 'Reasons, counted',
    about:
      'A big number in a block counts one, two, three, and with each count a reason is added to the list beside it.',
    use: 'Two to four reasons, benefits or rules, when counting them is the point: "three reasons to switch".',
    tags: ['reasons', 'three', 'count', 'why', 'benefits', 'list', 'numbered', 'points'],
    seconds: 6,
    slots: [
      { name: 'title', about: 'The heading', example: 'Three reasons to switch', max: 30 },
      {
        name: 'reasons',
        about: 'Two to four reasons of up to six words',
        example: ['It runs on your laptop', 'It asks before it acts', 'It costs less than lunch'],
        list: true,
        max: 34,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        `.rc{flex-direction:row;align-items:center;gap:6vmin}
        .big{flex:none;width:34vmin;height:34vmin;border-radius:calc(var(--radius) * 2 + 1vmin);background:var(--primary);display:grid;place-items:center}
        .big b{font-size:24vmin;line-height:1;font-weight:var(--heading-weight);color:var(--on-primary);font-variant-numeric:tabular-nums}
        .ls{display:flex;flex-direction:column;gap:2.4vmin;min-width:0}.ls h2{font-size:6.4vmin;margin-bottom:.8vmin}
        .rs{display:flex;align-items:center;gap:2.2vmin;font-size:4.8vmin;line-height:1.2;font-weight:600;color:#fff}
        .rs i{flex:none;width:1.4vmin;height:1.4vmin;border-radius:50%;background:var(--primary)}
        @media (max-aspect-ratio:3/4){.rc{flex-direction:column;align-items:flex-start;gap:5vmin}.big{width:30vmin;height:30vmin}.big b{font-size:21vmin}}`,
        `<main class="stage rc"><div class="big"><b id="n" data-decor>1</b></div><div class="ls"><h2>${f.text('title')}</h2>${f
          .list('reasons')
          .map((r) => `<div class="rs"><i></i><span>${r}</span></div>`)
          .join('')}</div></main>`,
        `${SUMS}${TURNS}const rows = $$('.rs'), n = rows.length, num = $('#n'), big = $('.big'), dur = Math.min(.3, S * .05);
        scene.onFrame((t) => {const i = turnOf(n, t);num.textContent = String(i + 1);
          const since = i === 0 ? t : t - startOf(n, i);big.style.transform = 'scale(' + r2(1 + .12 * Math.max(0, 1 - since / .25)) + ')';
          rows.forEach((row, k) => {const on = k === 0 ? 1 : k > i ? 0 : k < i ? 1 : cl(since / dur);
            row.style.opacity = r2(on);row.style.transform = 'translateX(' + r2((1 - o3(on)) * 4 * u) + 'px)'})});
        tl.from('.ls h2', { y: '3vmin' }, 0)`
      )
  },
  {
    id: 'ask-answer',
    group: 'steps',
    name: 'Question, then answer',
    about:
      'A question stands alone in the middle of the frame with a large question mark behind it; then it lifts and shrinks to a small line and the answer lands large under it, one word marked.',
    use: 'A question the viewer is already asking, and your answer in a few words.',
    tags: ['question', 'answer', 'faq', 'ask', 'why', 'objection', 'doubt', 'reply'],
    seconds: 5,
    slots: [
      {
        name: 'question',
        about: 'The question, up to eight words',
        example: 'Is my data safe?',
        max: 44
      },
      {
        name: 'answer',
        about: 'The answer, three to six words',
        example: 'It never leaves your laptop',
        max: 40
      },
      {
        name: 'hit',
        about: 'One word of the answer to mark',
        example: 'never',
        optional: true,
        max: 14
      }
    ],
    html: (f) =>
      page(
        `.qm{position:absolute!important;right:4vw;top:50%;margin-top:-34vmin;font-size:68vmin;line-height:1;font-weight:900;color:rgba(255,255,255,.07)}
        #q{transform-origin:0 0}#a{font-size:calc(11vmin * var(--heading-scale,1))}`,
        `<main class="stage"><div class="qm" data-decor>?</div><h2 id="q">${f.text('question')}</h2><h1 id="a">${f.text('answer')}</h1></main>`,
        `${SUMS}const q = $('#q'), a = $('#a');const words = scene.split('#a');const hit = ${f.js('hit')}.toLowerCase();
        for (const w of words) if (hit && w.textContent.toLowerCase().replace(/[^\\p{L}\\p{N}]/gu, '') === hit) w.className = 'hit';
        const turn = S * .34, dur = Math.min(.5, S * .09);
        scene.onFrame((t) => {const p = io((t - turn) / dur);const down = (a.offsetHeight + 3.2 * u) / 2, small = .58;
          const s = 1 + (small - 1) * p;
          q.style.transform = 'translateY(' + r2(down * (1 - p) + q.offsetHeight * (1 - small) * .5 * p) + 'px) scale(' + r2(s) + ')';
          a.style.transform = 'translateY(' + r2(-q.offsetHeight * (1 - small) * .5 * p) + 'px)'});
        tl.from('.qm', { scale: .6, rotation: -14, duration: m.move * 1.3, ease: 'back.out' }, 0)
          .from(words, { opacity: 0, y: '4vmin', duration: m.move, ease: 'expo.out', stagger: Math.max(.07, m.stagger) }, turn + dur * .6)`
      )
  },
  {
    id: 'cross-out-list',
    group: 'steps',
    name: 'List crossed out',
    about:
      'A short list of things the viewer is tired of; a stroke runs through each in turn and it fades back, and then the one thing that replaces them all lands, marked.',
    use: 'What the product makes unnecessary: the tools, the chores, the costs. Then what there is instead.',
    tags: [
      'cross',
      'strike',
      'remove',
      'no more',
      'replace',
      'instead',
      'tired',
      'without',
      'gone'
    ],
    seconds: 5,
    slots: [
      { name: 'title', about: 'The heading', example: 'No more', max: 28 },
      {
        name: 'items',
        about: 'Two or three things that go',
        example: ['Five separate tools', 'Copying and pasting', 'Monthly agency fees'],
        list: true,
        max: 30,
        count: [2, 3]
      },
      { name: 'instead', about: 'What there is instead', example: 'Just Titan117', max: 26 }
    ],
    html: (f) =>
      page(
        `.stage{gap:2.4vmin}.kicker{margin-bottom:.6vmin}
        .it{position:relative;align-self:flex-start;font-size:6vmin;line-height:1.2;font-weight:700;color:#fff}
        .it i{position:absolute;left:-1.5%;right:-1.5%;top:54%;height:.8vmin;border-radius:1vmin;background:var(--primary);transform-origin:left}
        .ins{align-self:flex-start;margin-top:1.6vmin;font-size:calc(9vmin * var(--heading-scale,1));line-height:1.16;font-weight:var(--heading-weight);letter-spacing:-.015em}
        @media (max-aspect-ratio:11/10){.it{font-size:5.6vmin}}`,
        `<main class="stage"><div class="kicker">${f.text('title')}</div>${f
          .list('items')
          .map((item) => `<div class="it"><span>${item}</span><i></i></div>`)
          .join('')}<div class="ins hit" id="ins">${f.text('instead')}</div></main>`,
        `const S = scene.seconds;const items = Array.from(document.querySelectorAll('.it'));const first = S * .12, gap = Math.min(.5, (S * .16 - .1) / Math.max(1, items.length - 1) + .1), land = S * .58;
        tl.from('.kicker', { x: '-2vmin', duration: m.move * .7 }, 0)
          .from(items.slice(1), { opacity: 0, x: '-3vmin', duration: .25, stagger: .08 }, .08);
        items.forEach((item, i) => {
          tl.from(item.querySelector('i'), { scaleX: 0, duration: .26, ease: 'power3.out' }, first + i * gap)
            .to(item, { opacity: .45, duration: .2 }, first + i * gap + .22);
        });
        tl.fromTo('#ins', { opacity: 0, scale: .7, y: '3vmin' }, { opacity: 1, scale: 1, y: 0, duration: .4, ease: 'back.out' }, land)`
      )
  },
  {
    id: 'them-us',
    group: 'steps',
    uneven: true,
    name: 'Them and us, split',
    about:
      'The frame is split in two: their side dark with its few lines, your side in the brand colour with yours; then the line between them moves and your side takes more of the frame.',
    use: 'A choice between two ways, when yours should visibly win. Fair lines about them, true lines about you.',
    tags: ['versus', 'split', 'them', 'us', 'choice', 'compare', 'sides', 'against', 'other'],
    seconds: 5,
    slots: [
      { name: 'them', about: 'The heading of their side', example: 'An agency', max: 14 },
      {
        name: 'themItems',
        about: 'Two or three short lines about them',
        example: ['Weeks to start', 'A monthly retainer'],
        list: true,
        max: 24,
        count: [2, 3]
      },
      { name: 'us', about: 'The heading of your side', example: 'Titan117', max: 14 },
      {
        name: 'usItems',
        about: 'Two or three short lines about you',
        example: ['Starts today', 'One small price', 'Stays on your laptop'],
        list: true,
        max: 24,
        count: [2, 3]
      }
    ],
    html: (f) =>
      page(
        `.sp{padding:0;flex-direction:row;gap:0;--cut:50}
        .hf{display:flex;flex-direction:column;justify-content:center;gap:2.4vmin;padding:7vmin 5vw;box-sizing:border-box;min-width:0}
        .th{flex:none;width:calc(var(--cut) * 1%);background:rgba(0,0,0,.4)}.me{flex:1;background:var(--primary)}
        .hf b{font-size:4.2vmin;letter-spacing:.12em;text-transform:uppercase;transform-origin:0 50%}.hf span{font-size:6vmin;line-height:1.2;font-weight:700}
        .th b,.th span{color:#fff}.me b,.me span{color:var(--on-primary)}
        @media (max-aspect-ratio:11/10){.sp{flex-direction:column}.th{width:auto;height:calc(var(--cut) * 1%)}.hf{padding:4vmin 9vw}.hf span{font-size:5.4vmin}}`,
        `<main class="stage sp" id="sp"><div class="hf th"><b>${f.text('them')}</b>${f
          .list('themItems')
          .map((item) => `<span>${item}</span>`)
          .join('')}</div><div class="hf me"><b>${f.text('us')}</b>${f
          .list('usItems')
          .map((item) => `<span>${item}</span>`)
          .join('')}</div></main>`,
        `const S = scene.seconds;const turn = S * .36;
        tl.from('.th span', { opacity: 0, x: '-3vmin', stagger: m.stagger }, .12)
          .from('.me span', { opacity: 0, x: '3vmin', stagger: m.stagger }, .3)
          .fromTo('#sp', { '--cut': 50 }, { '--cut': 38, duration: Math.min(.6, S * .1), ease: 'power3.inOut' }, turn)
          .to('.th b, .th span', { opacity: .55, duration: .3 }, turn)
          .fromTo('.me b', { scale: 1 }, { scale: 1.12, duration: .3, ease: 'back.out', immediateRender: false }, turn + .1)`
      )
  }
]
