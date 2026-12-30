/**
 * Twelve parts that say something in words that move (decisions §113). Each is
 * our own rebuild, on our own timeline, of a move described in a ShotCraft
 * recipe card (Apache 2.0, SOURCES.md); `from` names the card. None of
 * ShotCraft's code is used.
 *
 * Where one thing takes another's place, the changes are placed in shares of
 * the scene's length that keep clear of the moments the check looks at (30%,
 * 50% and 75%), so a scene made longer or shorter still passes.
 */
import { page, type VideoPart } from './video-part-kit'

/** A font size for one big word that fits the frame's width whatever its length. */
const wordSize = (text: string, most: number): string =>
  `min(${most}vmin,${(104 / Math.max(3, text.length)).toFixed(1)}vw)`

/** The first letter of a role, for its badge. */
const initial = (role: string): string =>
  /^&#\d+;/.exec(role)?.[0] ?? (Array.from(role)[0] ?? '').toUpperCase()

export const WORD_PARTS: VideoPart[] = [
  {
    id: 'blur-in',
    group: 'words',
    from: 'blur-slide',
    name: 'Words out of blur',
    about:
      'A headline whose words come into focus one by one, rising a little, and a smaller line follows the same way.',
    use: 'The quiet default for a headline and its second line, when another scene has the loud move.',
    tags: ['headline', 'title', 'subtitle', 'blur', 'focus', 'soft', 'calm', 'reveal', 'words'],
    seconds: 4,
    slots: [
      {
        name: 'title',
        about: 'The headline, three to seven words',
        example: 'A whole team that never leaves your laptop',
        max: 44
      },
      {
        name: 'text',
        about: 'A second, smaller line',
        example: 'Twelve agents share one memory, and nothing is sent away.',
        optional: true,
        max: 72
      }
    ],
    html: (f) =>
      page(
        `h1{font-size:11.5vmin}p{font-size:4.6vmin}`,
        `<main class="stage"><h1 id="t">${f.text('title')}</h1>${f.text('text') ? `<p id="s">${f.text('text')}</p>` : ''}</main>`,
        `const words = scene.split('#t');const sub = scene.split('#s');
        const gap = Math.min(.13, 1 / words.length);
        tl.from(words[0], { y: '3vmin', blur: 10, duration: .6 }, 0)
          .from(words.slice(1), { opacity: 0, y: '5vmin', blur: 16, duration: .6, stagger: gap }, gap)
          .from(sub, { opacity: 0, y: '2.2vmin', blur: 8, duration: .5, stagger: Math.min(.06, .6 / Math.max(1, sub.length)) }, .2 + gap * words.length * .5)`
      )
  },
  {
    id: 'word-swap',
    group: 'words',
    // Also `vertical-word-roll-blur-cycle`: the roll upwards and the blur between words.
    from: 'pill-slot-cycle',
    name: 'Word swaps in a pill',
    about:
      'A sentence stands still while its last word, in a pill, changes three or four times: the old one leaves upwards, the new one comes from below, and it ends on the last.',
    use: 'Several things the product does, said as one sentence. The last word is the conclusion.',
    tags: ['swap', 'cycle', 'pill', 'rotate', 'features', 'list', 'sentence', 'words', 'roll'],
    seconds: 4.5,
    slots: [
      { name: 'start', about: 'The start of the sentence', example: 'Your agents can', max: 24 },
      {
        name: 'words',
        about: 'Three or four endings of one or two words; the last one stays',
        example: ['research', 'write', 'design', 'do it all'],
        list: true,
        max: 10,
        count: [3, 4]
      }
    ],
    html: (f) =>
      page(
        `.slot{display:grid;justify-items:start}
        .pill{grid-area:1/1;padding:.04em .34em .14em;border-radius:calc(var(--radius) * 1.4);background:var(--primary);color:var(--on-primary);font-size:12vmin;line-height:1.16;font-weight:var(--heading-weight);letter-spacing:-.02em;white-space:nowrap}
        @media (min-aspect-ratio:4/3){h2{font-size:11vmin}.pill{font-size:14.5vmin}}`,
        `<main class="stage"><h2 id="a">${f.text('start')}</h2><div class="slot">${f
          .list('words')
          .map((word) => `<span class="pill">${word}</span>`)
          .join('')}</div></main>`,
        `const pills = Array.from(document.querySelectorAll('.pill'));const S = scene.seconds;
        const at = pills.length > 3 ? [.16, .36, .58] : [.34, .56];const d = Math.min(.45, S * .1);
        tl.from('#a', { x: '-3vmin' }, 0).from(pills[0], { scale: .8, ease: 'back.out' }, 0);
        pills.forEach((el, i) => {
          if (i) tl.fromTo(el, { opacity: 0, y: '70%', blur: 8 }, { opacity: 1, y: '0%', blur: 0, duration: d, ease: i === pills.length - 1 ? 'back.out' : m.ease }, at[i - 1] * S + d * .2);
          if (i < pills.length - 1) tl.to(el, { opacity: 0, y: '-70%', blur: 6, duration: d * .5, ease: 'power2.in' }, at[i] * S);
        })`
      )
  },
  {
    id: 'your-agent',
    group: 'words',
    from: 'avatar-bracket-carousel',
    name: 'Your … agent',
    about:
      'A line with a gap in it: in a frame of four corner brackets the role changes three or four times, a round badge with its initial and its name under it, and the frame pulses at each change.',
    use: 'One place, many roles: the team, the specialists, who can do the work.',
    tags: ['agent', 'roles', 'team', 'avatar', 'frame', 'brackets', 'carousel', 'cycle', 'who'],
    seconds: 5,
    slots: [
      { name: 'before', about: 'The word before the frame', example: 'Your', max: 6 },
      { name: 'after', about: 'The word after the frame', example: 'agent', max: 8 },
      {
        name: 'roles',
        about: 'Three or four roles, one word each; the last one stays',
        example: ['Researcher', 'Writer', 'Designer', 'Analyst'],
        list: true,
        max: 14,
        count: [3, 4]
      }
    ],
    html: (f) =>
      page(
        `.say{display:flex;align-items:center;justify-content:center;gap:3.4vmin;font-size:10vmin;font-weight:var(--heading-weight);letter-spacing:-.02em;color:#fff;white-space:nowrap;padding-bottom:7vmin}
        .cell{position:relative;flex:none;display:flex;flex-direction:column;align-items:center}
        .fr{position:relative;width:24vmin;height:24vmin;display:grid;place-items:center}
        .fr i{position:absolute;width:24%;height:24%;border:1vmin solid var(--accent)}
        .fr i:nth-of-type(1){left:0;top:0;border-right:0;border-bottom:0;border-top-left-radius:2vmin}
        .fr i:nth-of-type(2){right:0;top:0;border-left:0;border-bottom:0;border-top-right-radius:2vmin}
        .fr i:nth-of-type(3){left:0;bottom:0;border-right:0;border-top:0;border-bottom-left-radius:2vmin}
        .fr i:nth-of-type(4){right:0;bottom:0;border-left:0;border-top:0;border-bottom-right-radius:2vmin}
        .who{grid-area:1/1;width:15vmin;height:15vmin;border-radius:50%;background:var(--primary);color:var(--on-primary);display:grid;place-items:center;font-size:8vmin;font-weight:800;line-height:1;box-shadow:0 1.6vmin 4vmin rgba(0,0,0,.4)}
        .names{position:absolute;left:-40vmin;right:-40vmin;top:100%;margin-top:2.6vmin;display:grid;justify-items:center}
        .names b{grid-area:1/1;font-size:5.4vmin;line-height:1.1;font-weight:700;letter-spacing:0;color:#fff}
        @media (max-aspect-ratio:1/1){.say{flex-direction:column;gap:2.4vmin;font-size:12vmin;line-height:1.2;padding-bottom:0}.fr{width:28vmin;height:28vmin}.who{width:18vmin;height:18vmin;font-size:9.6vmin}.names{position:static;margin-top:2vmin}.names b{font-size:6.4vmin}}`,
        `<main class="stage"><div class="say"><span class="b4">${f.text('before')}</span><div class="cell"><div class="fr"><i></i><i></i><i></i><i></i>${f
          .list('roles')
          .map((role) => `<span class="who">${initial(role)}</span>`)
          .join('')}</div><div class="names">${f
          .list('roles')
          .map((role) => `<b>${role}</b>`)
          .join('')}</div></div><span class="aft">${f.text('after')}</span></div></main>`,
        `const who = Array.from(document.querySelectorAll('.who'));const names = Array.from(document.querySelectorAll('.names b'));const S = scene.seconds;
        const at = who.length > 3 ? [.16, .36, .58] : [.34, .56];const d = Math.min(.5, S * .1);
        tl.from('.b4', { x: '-3vmin' }, 0).from('.aft', { x: '3vmin' }, 0)
          .from('.fr', { scale: 1.3, duration: m.move * 1.2, ease: 'back.out' }, 0);
        who.forEach((el, i) => {
          const name = names[i];
          if (i) {
            const t = at[i - 1] * S;
            tl.fromTo(el, { y: '90%', scale: .5 }, { y: '0%', scale: 1, duration: d, ease: 'spring(0.45)' }, t + d * .15)
              .fromTo(el, { opacity: 0, blur: 6 }, { opacity: 1, blur: 0, duration: d * .5, ease: 'power2.out' }, t + d * .15)
              .fromTo(name, { opacity: 0, y: '60%' }, { opacity: 1, y: '0%', duration: d * .7 }, t + d * .3)
              .fromTo('.fr', { scale: 1 }, { scale: 1.07, duration: d * .4, ease: 'sine.inOut', repeat: 1, yoyo: true, immediateRender: false }, t);
          }
          if (i < who.length - 1) {
            const t = at[i] * S;
            tl.to(el, { opacity: 0, y: '-90%', scale: .5, blur: 6, duration: d * .45, ease: 'power2.in' }, t)
              .to(name, { opacity: 0, y: '-60%', duration: d * .35, ease: 'power2.in' }, t);
          }
        })`
      )
  },
  {
    id: 'marker-line',
    group: 'words',
    from: 'marker-underline-title',
    name: 'Marker under a word',
    about:
      'A headline lands, then a marker stroke is drawn fast under one of its words, a little rough and slanting up.',
    use: 'A headline with one word that matters most: new, free, yours.',
    tags: ['underline', 'marker', 'highlight', 'emphasis', 'headline', 'hand', 'stroke', 'draw'],
    seconds: 3.5,
    slots: [
      {
        name: 'title',
        about: 'The headline, three to six words',
        example: 'Your data stays on your laptop',
        max: 40
      },
      {
        name: 'mark',
        about: 'The one word of it to underline (the last one when left out)',
        example: 'stays',
        optional: true,
        max: 16
      }
    ],
    html: (f) =>
      page(
        `h1{line-height:1.2}.mk{position:absolute;left:-4%;bottom:-.04em;width:108%;height:.34em;overflow:visible;z-index:-1}
        .mk path{opacity:0;fill:none;stroke:var(--primary);stroke-linecap:round;stroke-linejoin:round}`,
        `<main class="stage"><h1 id="t">${f.text('title')}</h1></main>`,
        `const words = scene.split('#t');const S = scene.seconds;const plain = (s) => s.toLowerCase().replace(/[^\\p{L}\\p{N}]/gu, '');const want = plain(${f.js('mark')});
        const word = words.find((el) => want && plain(el.textContent) === want) || words[words.length - 1];
        word.style.position = 'relative';word.style.isolation = 'isolate';
        const W = Math.round(word.offsetWidth * 1.08);const H = Math.round(word.offsetHeight * .3);
        const P = (...n) => n.map((v, i) => Math.round((i % 2 ? H : W) * v * 10) / 10).join(' ');
        const line = (d, width) => '<path d="' + d + '" stroke-width="' + Math.round(H * width * 10) / 10 + '"/>';
        word.insertAdjacentHTML('beforeend', '<svg class="mk" viewBox="0 0 ' + W + ' ' + H + '">'
          + line('M ' + P(.03, .7) + ' C ' + P(.22, .5, .4, .76, .6, .5) + ' S ' + P(.88, .4, .97, .3), .36)
          + line('M ' + P(.1, .9) + ' C ' + P(.3, .74, .56, .84, .93, .56), .14) + '</svg>');
        const [a, b] = Array.from(word.querySelectorAll('path'));
        const gap = Math.min(.08, .5 / words.length);const landed = gap * words.length + .4;const go = Math.max(S * .32, landed + .1);
        tl.from(words[0], { y: '4vmin', ease: 'expo.out' }, 0)
          .from(words.slice(1), { opacity: 0, y: '4vmin', ease: 'expo.out', stagger: gap }, gap)
          .set(a, { opacity: 1 }, go).set(b, { opacity: 1 }, go + .26)
          .fromTo(a, { draw: 0 }, { draw: 1, duration: .32, ease: 'power2.out' }, go)
          .fromTo(b, { draw: 0 }, { draw: 1, duration: .24, ease: 'power2.out' }, go + .26)`
      )
  },
  {
    id: 'lead-word',
    group: 'words',
    from: 'lead-word-zoom-assemble',
    name: 'First word leads',
    about:
      'The first word stands alone, huge, in the middle; then it shrinks to its place while the rest of the line is pushed in from the right.',
    use: 'Introducing a name or a claim: the viewer reads the first word before anything else.',
    tags: ['intro', 'introducing', 'lead', 'zoom', 'assemble', 'title', 'opening', 'name', 'first'],
    seconds: 4,
    slots: [
      {
        name: 'title',
        about: 'The line, three to six words; the first word is short and leads',
        example: 'Meet the team inside your laptop',
        max: 36
      },
      {
        name: 'text',
        about: 'A smaller line under it',
        example: 'Titan117: AI agents that work where your files are.',
        optional: true,
        max: 60
      }
    ],
    html: (f) =>
      page(
        `h1{font-size:10.5vmin}`,
        `<main class="stage centre"><h1 id="t">${f.text('title')}</h1>${f.text('text') ? `<p id="s">${f.text('text')}</p>` : ''}</main>`,
        `const words = scene.split('#t');const lead = words[0];const S = scene.seconds;
        const r = lead.getBoundingClientRect();const W = document.documentElement.clientWidth;const H = document.documentElement.clientHeight;
        const k = Math.max(1.2, Math.min(2.3, (W * .8) / r.width));
        const dx = W / 2 - (r.left + r.width / 2);const dy = H / 2 - (r.top + r.height / 2);
        const hold = Math.min(.55, S * .13);const fly = Math.min(.65, S * .15);const ease = 'cubic-bezier(.5,0,.05,1)';
        tl.fromTo(lead, { scale: k }, { scale: k * 1.06, duration: hold, ease: 'power2.out' }, 0)
          .to(lead, { scale: 1, duration: fly, ease }, hold)
          .fromTo(lead, { x: dx, y: dy }, { x: 0, y: 0, duration: fly, ease }, hold)
          .from(words.slice(1), { opacity: 0, x: '6vmin', duration: .4, ease: 'power3.out', stagger: Math.min(.1, .5 / words.length) }, hold + fly * .45)
          .from('#s', { opacity: 0, y: '2.4vmin' }, hold + fly + .2)`
      )
  },
  {
    id: 'retype',
    group: 'words',
    from: 'typewriter-moves',
    name: 'Typed, deleted, typed better',
    about:
      'A line is typed with a dull word, stops, the word is deleted, and a better one is typed faster in its place.',
    use: 'A change of mind: not this, that. Once in a video at most.',
    tags: [
      'type',
      'typewriter',
      'typing',
      'delete',
      'correct',
      'caret',
      'not',
      'instead',
      'slogan'
    ],
    seconds: 5,
    slots: [
      { name: 'start', about: 'The start of the line', example: 'Titan117 is', max: 26 },
      { name: 'dull', about: 'The dull ending, typed first', example: 'a chatbot', max: 13 },
      { name: 'better', about: 'The ending that replaces it', example: 'your AI team', max: 13 }
    ],
    html: (f) =>
      page(
        `h1{font-size:10vmin}
        #b{display:flex;align-items:center;min-height:1.4em;font-size:10vmin;line-height:1.3;font-weight:var(--heading-weight);letter-spacing:-.02em;color:#fff;white-space:nowrap;transform-origin:left center}
        .caret{flex:none;width:.08em;height:1em;margin-left:.08em;border-radius:.04em;background:var(--accent)}
        @media (min-aspect-ratio:4/3){h1,#b{font-size:12vmin}}`,
        `<main class="stage"><h1 id="a">${f.text('start')}</h1><div id="b"><span id="w"></span><i class="caret"></i></div></main>`,
        `const dull = Array.from(${f.js('dull')});const good = Array.from(${f.js('better')});const S = scene.seconds;
        const w = document.getElementById('w');const caret = document.querySelector('.caret');
        const a0 = S * .06;const a1 = a0 + Math.min(S * .18, dull.length * .09);const b0 = a1 + S * .13;const b1 = b0 + Math.min(S * .09, dull.length * .05);
        const c0 = b1 + S * .03;const c1 = c0 + Math.min(S * .14, good.length * .055);
        const part = (list, p) => list.slice(0, Math.max(0, Math.min(list.length, Math.ceil(list.length * p)))).join('');
        const blink = (t, from) => Math.floor((t - from) / .16) % 2 === 0;
        scene.onFrame((t) => {
          const text = t < a1 ? part(dull, (t - a0) / (a1 - a0)) : t < b0 ? dull.join('') : t < b1 ? part(dull, 1 - (t - b0) / (b1 - b0)) : t < c0 ? '' : part(good, (t - c0) / (c1 - c0));
          w.textContent = text;w.className = t >= c0 && text ? 'hit' : '';
          caret.style.opacity = t >= a1 && t < b0 ? (blink(t, a1) ? 0 : 1) : t >= c1 ? (t < c1 + .64 && !blink(t, c1) ? 1 : 0) : 1;
        });
        tl.from('#a', { x: '-3vmin' }, 0)
          .fromTo('#b', { scale: 1 }, { scale: 1.05, duration: .12, ease: 'sine.inOut', repeat: 1, yoyo: true, immediateRender: false }, c1)`
      )
  },
  {
    id: 'title-to-label',
    group: 'words',
    from: 'title-demote-to-label',
    name: 'Title becomes a label',
    about:
      'A big title stands in the middle for a beat, then shrinks to a small label at the top left while two to four short points appear under it.',
    use: 'Opening a chapter: the title first, then what it holds, with the title still in sight.',
    tags: ['chapter', 'section', 'title', 'label', 'points', 'list', 'shrink', 'heading', 'topic'],
    seconds: 5,
    slots: [
      { name: 'title', about: 'The title, one to three words', example: 'Your AI team', max: 14 },
      {
        name: 'points',
        about: 'Two to four short points',
        example: [
          'Runs on your own laptop',
          'Asks before it acts',
          'Remembers how you work',
          'Hands work from one to the next'
        ],
        list: true,
        max: 32,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        `.lab{align-self:flex-start;font-size:5vmin;line-height:1.1;font-weight:var(--heading-weight);letter-spacing:-.01em;color:#fff;white-space:nowrap}
        .rule{height:.8vmin;width:16vmin;background:var(--primary);border-radius:1vmin;transform-origin:left}
        ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3vmin}
        li{display:flex;gap:2.4vmin;font-size:5.4vmin;font-weight:600;line-height:1.2;color:#fff}
        li i{flex:none;width:2vmin;height:2vmin;margin-top:.48em;border-radius:50%;background:var(--primary)}
        @media (min-aspect-ratio:4/3){.lab{font-size:5.6vmin}li{font-size:6vmin}}`,
        `<main class="stage"><div class="lab">${f.text('title')}</div><div class="rule"></div><ul>${f
          .list('points')
          .map((point) => `<li><i></i><span>${point}</span></li>`)
          .join('')}</ul></main>`,
        `const lab = document.querySelector('.lab');const S = scene.seconds;
        const r = lab.getBoundingClientRect();const W = document.documentElement.clientWidth;const H = document.documentElement.clientHeight;
        const k = Math.max(1.3, Math.min(3.2, (W * .8) / r.width));
        const dx = W / 2 - (r.left + r.width / 2);const dy = H / 2 - (r.top + r.height / 2);
        const stand = S * .15;const fly = Math.min(.75, S * .14);const ease = 'cubic-bezier(.6,0,.18,1)';
        tl.fromTo(lab, { scale: k * 1.12 }, { scale: k, duration: Math.min(.5, stand), ease: 'expo.out' }, 0)
          .to(lab, { scale: 1, duration: fly, ease }, stand)
          .fromTo(lab, { x: dx, y: dy }, { x: 0, y: 0, duration: fly, ease }, stand)
          .from('.rule', { scaleX: 0, duration: m.move, ease: 'expo.out' }, stand + fly * .7)
          .from('li', { opacity: 0, y: '3vmin', stagger: Math.min(.2, S * .04) }, stand + fly * .55)`
      )
  },
  {
    id: 'hollow-fill',
    group: 'words',
    from: 'outline-word-fill',
    name: 'Outline word fills',
    about:
      'One big word in outline settles fast from much larger, then fills solid all at once; a small line stands under it.',
    use: 'One word to hammer in: the benefit, the promise. A short word.',
    tags: ['word', 'outline', 'hollow', 'stroke', 'fill', 'impact', 'punch', 'big', 'single'],
    seconds: 3,
    slots: [
      { name: 'word', about: 'The one word, short', example: 'LOCAL', max: 9 },
      {
        name: 'text',
        about: 'A small line under it',
        example: 'Every agent runs on your own laptop.',
        optional: true,
        max: 48
      }
    ],
    html: (f) =>
      page(
        `.w{font-weight:800;line-height:1;letter-spacing:-.01em;color:transparent;-webkit-text-stroke:.45vmin #fff;white-space:nowrap}
        .rule{height:1.2vmin;width:22vmin;background:var(--primary);border-radius:1vmin}`,
        `<main class="stage centre"><div class="w" id="w" style="font-size:${wordSize(f.text('word'), 34)}">${f.text('word')}</div><div class="rule"></div>${f.text('text') ? `<p id="s">${f.text('text')}</p>` : ''}</main>`,
        `const pop = scene.seconds * .56;
        tl.from('#w', { scale: 3.2, duration: .37, ease: 'expo.out' }, 0)
          .from('#s', { opacity: 0, y: '2vmin' }, .45)
          .set('#w', { color: '#fff' }, pop)
          .fromTo('#w', { textShadow: '0 0 5vmin rgba(255,255,255,0.9)' }, { textShadow: '0 0 0vmin rgba(255,255,255,0)', duration: .35, ease: 'power2.out', immediateRender: false }, pop)
          .from('.rule', { scaleX: 0, duration: m.move, ease: 'expo.out' }, pop)`
      )
  },
  {
    id: 'two-close',
    group: 'words',
    from: 'text-column-converge',
    name: 'Two words close',
    about:
      'A word stands still on the left while three or four words change by hard cut on the right; then both slide together into one phrase in the middle.',
    use: 'A run of things that ends on the name or the claim: the last word is the reveal.',
    tags: ['converge', 'reveal', 'pair', 'cut', 'cycle', 'recap', 'phrase', 'together', 'new'],
    seconds: 4.5,
    slots: [
      { name: 'left', about: 'The word that stays on the left', example: 'YOUR', max: 6 },
      {
        name: 'words',
        about: 'Three or four words for the right; the last one joins the left word',
        example: ['writer', 'designer', 'analyst', 'AI team'],
        list: true,
        max: 10,
        count: [3, 4]
      },
      {
        name: 'text',
        about: 'A small line that appears once they have joined',
        example: 'Titan117 works on your laptop.',
        optional: true,
        max: 48
      }
    ],
    html: (f) =>
      page(
        `.row{display:flex;justify-content:space-between;align-items:center;width:100%;font-size:10vmin;font-weight:var(--heading-weight);letter-spacing:-.02em;line-height:1.2;color:#fff;white-space:nowrap}
        .l{color:rgba(255,255,255,.6)}.r{display:grid;justify-items:end}.r span{grid-area:1/1}.r span+span{opacity:0}
        .note{text-align:center}`,
        `<main class="stage"><div class="row"><span class="l">${f.text('left')}</span><span class="r">${f
          .list('words')
          .map(
            (word, i, all) => `<span${i === all.length - 1 ? ' class="hit"' : ''}>${word}</span>`
          )
          .join(
            ''
          )}</span></div>${f.text('text') ? `<p class="note" id="s">${f.text('text')}</p>` : ''}</main>`,
        `const row = document.querySelector('.row');const l = document.querySelector('.l');const r = document.querySelector('.r');const ws = Array.from(r.children);const S = scene.seconds;
        const last = ws[ws.length - 1];const size = parseFloat(getComputedStyle(row).fontSize);
        const fit = Math.min(1, (row.offsetWidth * .92) / (l.offsetWidth + size * .3 + r.offsetWidth));
        row.style.fontSize = Math.round(size * fit * 100) / 100 + 'px';
        const move = Math.round((row.offsetWidth - (l.offsetWidth + size * fit * .28 + last.offsetWidth)) / 2);
        const cuts = ws.length > 3 ? [.1, .19, .27] : [.12, .24];const go = S * .35;const d = Math.min(.9, S * .13);
        ws.forEach((el, i) => {
          if (i) tl.set(el, { opacity: 1 }, cuts[i - 1] * S);
          if (i < ws.length - 1) tl.set(el, { opacity: 0 }, cuts[i] * S);
        });
        tl.from(l, { x: '-3vmin' }, 0)
          .to(l, { x: move, color: '#fff', duration: d, ease: 'power3.inOut' }, go)
          .to(r, { x: -move, duration: d, ease: 'power3.inOut' }, go)
          .from('#s', { opacity: 0, duration: .15, ease: 'none' }, go + d + S * .08)`
      )
  },
  {
    id: 'voice-lit',
    group: 'words',
    from: 'type-rhythm-sync',
    name: 'Words light up as spoken',
    about:
      'A sentence stands in dim letters and its words light up one after another at an even pace, the one being said in a box of the brand colour, the ones already said staying white.',
    use: 'A line the voice says word for word: the eye follows the voice.',
    tags: ['karaoke', 'voice', 'spoken', 'highlight', 'read', 'follow', 'sentence', 'caption'],
    seconds: 4.5,
    slots: [
      {
        name: 'text',
        about: 'The sentence as it is said, up to nine words',
        example: 'Your agents work while you get on with your day',
        max: 56
      }
    ],
    html: (f) =>
      page(
        `.v{font-size:9.4vmin;line-height:1.36;font-weight:var(--heading-weight);letter-spacing:-.015em;color:rgba(255,255,255,.34);text-wrap:balance}
        .v span{padding:0 .12em;margin:0 -.12em;border-radius:calc(var(--radius) * .6)}`,
        `<main class="stage"><div class="v" id="t">${f.text('text')}</div></main>`,
        `const words = scene.split('#t');const S = scene.seconds;
        const probe = document.createElement('i');probe.style.color = 'var(--primary)';probe.style.backgroundColor = 'var(--on-primary)';document.body.appendChild(probe);
        const lit = getComputedStyle(probe).color;const on = getComputedStyle(probe).backgroundColor;probe.remove();
        const first = S * .06;const step = (S * .7) / words.length;
        words.forEach((el, i) => {
          tl.set(el, { backgroundColor: lit, color: on }, first + i * step);
          if (i < words.length - 1) tl.set(el, { backgroundColor: 'transparent', color: '#fff' }, first + (i + 1) * step);
        })`
      )
  },
  {
    id: 'letter-drop',
    group: 'words',
    from: 'type-entrance-moves',
    name: 'Letters drop in',
    about:
      'The letters of a short word drop in one after another, bounce and stand a little crooked, then all straighten together.',
    use: 'A light, playful opening on a name or one short word.',
    tags: ['letters', 'drop', 'fall', 'bounce', 'playful', 'fun', 'name', 'opening', 'physics'],
    seconds: 4,
    slots: [
      { name: 'word', about: 'The word, short', example: 'Titan117', max: 10 },
      {
        name: 'text',
        about: 'A small line that comes as the letters straighten',
        example: 'Your AI team, on your laptop.',
        optional: true,
        max: 48
      }
    ],
    html: (f) =>
      page(
        `.col{display:flex;flex-direction:column;gap:1.6vmin}
        .w{font-weight:800;line-height:1.05;color:#fff;white-space:nowrap}.w span{margin:0 .06em;transform-origin:50% 88%}
        .ground{height:1.2vmin;border-radius:1vmin;background:var(--primary)}`,
        `<main class="stage centre"><div class="col"><div class="w" id="w" style="font-size:${wordSize(f.text('word'), 28)}">${f.text('word')}</div><div class="ground"></div></div>${f.text('text') ? `<p id="s">${f.text('text')}</p>` : ''}</main>`,
        `const letters = scene.split('#w', 'letters');const S = scene.seconds;const n = letters.length;
        const H = document.documentElement.clientHeight;const fall = Math.min(.65, S * .16);const spread = S * .125;const tilt = [-5, 3, -3, 4, -2, 5, 2, -3, 4, -2, 3, -4];
        letters.forEach((el, i) => {
          const t = n > 1 ? spread * (1 - Math.pow(1 - i / (n - 1), 1.5)) : 0;
          tl.from(el, { y: i ? -H : -H * .3, duration: fall, ease: 'bounce.out' }, t)
            .to(el, { rotation: tilt[i % tilt.length], duration: .1, ease: 'power2.out' }, t + fall * .36);
        });
        const up = S * .55;
        tl.to(letters, { rotation: 0, duration: .3, ease: 'back.out' }, up)
          .fromTo('#w', { scale: 1.06 }, { scale: 1, duration: .3, ease: 'expo.out', immediateRender: false }, up)
          .from('#s', { opacity: 0, y: '2vmin' }, up + .05)`
      )
  },
  {
    id: 'page-writes',
    group: 'words',
    from: 'document-typewriter-reveal',
    name: 'A page writes itself',
    about:
      'A document page writes itself: its title is typed, then three or four lines of a list land one by one.',
    use: 'A report, a plan, a brief or notes the product writes. Fill it with what it would really say.',
    tags: ['document', 'page', 'report', 'notes', 'writing', 'typing', 'list', 'brief', 'plan'],
    seconds: 5,
    slots: [
      { name: 'title', about: 'The title of the page', example: 'Launch plan, week one', max: 22 },
      {
        name: 'lines',
        about: 'Three or four lines of the list',
        example: [
          'Research: five rival offers compared',
          'Three posts drafted for LinkedIn',
          'A cover picture in your colours',
          'Sent to you for approval'
        ],
        list: true,
        max: 38,
        count: [3, 4]
      }
    ],
    html: (f) =>
      page(
        `.stage{align-items:center}
        .doc{width:min(82vw,116vmin);padding:5.4vmin 5.6vmin 6vmin;border-radius:calc(var(--radius) * 1.6);background:var(--light);box-shadow:0 5vmin 12vmin rgba(0,0,0,.45);display:flex;flex-direction:column;gap:2.8vmin}
        .mark{width:9vmin;height:1.4vmin;border-radius:1vmin;background:var(--primary)}
        .doc h3{margin:0;font-size:7.2vmin;line-height:1.2;min-height:1.2em;font-weight:var(--heading-weight);letter-spacing:-.015em;color:#101828;white-space:nowrap}
        .caret{display:inline-block;width:.5vmin;height:.95em;margin-left:.5vmin;background:var(--primary);vertical-align:-.14em}
        .hr{height:.3vmin;background:rgba(16,24,40,.14);transform-origin:left}
        .doc ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2.4vmin}
        .doc li{display:flex;gap:2vmin;font-size:5vmin;line-height:1.25;font-weight:600;color:#101828}
        .doc li i{flex:none;width:1.6vmin;height:1.6vmin;margin-top:.5em;border-radius:50%;background:var(--primary)}
        @media (max-aspect-ratio:1/1){.doc{width:86vw;padding:5.4vmin 5vmin 6vmin}.doc h3{font-size:5.8vmin}.doc li{font-size:5vmin}}`,
        `<main class="stage"><div class="doc"><div class="mark"></div><h3><span id="ty"></span><i class="caret"></i></h3><div class="hr"></div><ul>${f
          .list('lines')
          .map((line) => `<li><i></i><span>${line}</span></li>`)
          .join('')}</ul></div></main>`,
        `const title = Array.from(${f.js('title')});const ty = document.getElementById('ty');const caret = document.querySelector('.caret');const S = scene.seconds;
        const typed = Math.min(1.2, S * .2);const d = Math.min(.45, S * .085);const at = [.22, .3, .38, .53];
        scene.onFrame((t) => {
          ty.textContent = title.slice(0, Math.max(1, Math.min(title.length, Math.ceil((title.length * t) / typed)))).join('');
          caret.style.opacity = t < typed + .1 ? 1 : 0;
        });
        tl.from('.doc', { y: '5vmin', scale: .95, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from('.hr', { scaleX: 0, duration: d, ease: 'expo.out' }, S * .2);
        document.querySelectorAll('.doc li').forEach((el, i) => tl.from(el, { opacity: 0, y: '2.4vmin', duration: d }, at[i] * S))`
      )
  }
]
