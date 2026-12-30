/**
 * Ready parts for what customers say and for messages (decisions §117.7): a
 * review, a notification, a chat, a rating, a wall of quotes, a swap of one
 * phrase for another, names of customers, a post and an award.
 *
 * All of it is our own code on our own timeline. No platform's look, logo or
 * name is drawn: a post is a plain card, a rating is five plain stars.
 */
import { COLOURS, INK, page, type VideoPart } from './video-part-kit'

const STAR = 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z'
const stars = (cls: string): string =>
  Array.from(
    { length: 5 },
    () => `<svg class="${cls}" viewBox="0 0 24 24"><path d="${STAR}"/></svg>`
  ).join('')

export const PROOF_PARTS: VideoPart[] = [
  {
    id: 'review-card',
    group: 'proof',
    name: 'Review with stars',
    about:
      'A light card lands, its five stars fill one after another, then the customer’s words arrive and who wrote them.',
    use: 'One real review with its real number of stars. Never invent one.',
    tags: ['review', 'stars', 'rating', 'feedback', 'card', 'social proof', 'said'],
    seconds: 4.5,
    slots: [
      {
        name: 'text',
        about: 'The review, up to eighteen words',
        example: 'We stopped paying for four tools the first week.',
        max: 110
      },
      { name: 'by', about: 'Who wrote it', example: 'Ana, bakery owner', max: 36 },
      {
        name: 'stars',
        about: 'How many stars it gave, 1 to 5',
        example: '5',
        optional: true,
        max: 1
      }
    ],
    html: (f) =>
      page(
        `.rc{width:min(100%,104vmin);padding:5vmin 5.4vmin;border-radius:calc(var(--radius) * 1.6);background:var(--light);box-shadow:0 4vmin 10vmin rgba(0,0,0,.45);display:flex;flex-direction:column;gap:3vmin;box-sizing:border-box;text-align:left}
        .row{display:flex;gap:1.2vmin}.st{width:8vmin;height:8vmin;fill:rgba(16,24,40,.16)}
        .rc blockquote{margin:0;font-size:6.6vmin;line-height:1.22;font-weight:700;color:${INK};text-wrap:balance}
        .who{font-size:4.2vmin;font-weight:600;color:${INK}}`,
        `<main class="stage centre"><div class="rc"><div class="row">${stars('st')}</div><blockquote id="t">${f.text('text')}</blockquote><div class="who">${f.text('by')}</div></div></main>`,
        `const n = Math.min(5, Math.max(1, Number(${f.js('stars')}) || 5));
        ${COLOURS}const all = Array.from(document.querySelectorAll('.st'));
        const words = scene.split('#t');
        tl.from('.rc', { y: '6vmin', scale: .92, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .to(all.slice(0, n), { fill: primary, duration: .12, stagger: .1 }, .25)
          .fromTo(all.slice(0, n), { scale: 1 }, { scale: 1.35, duration: .12, ease: 'power2.out', stagger: .1, immediateRender: false }, .25)
          .to(all.slice(0, n), { scale: 1, duration: .25, ease: 'back.out', stagger: .1 }, .37)
          .from(words, { opacity: 0, y: '1.4vmin', duration: m.move * .8, stagger: Math.min(.06, .9 / words.length) }, .5)
          .from('.who', { opacity: 0, x: '-2vmin' }, '>-0.1')`
      )
  },
  {
    id: 'toast-drop',
    group: 'proof',
    name: 'Notification drops in',
    about:
      'A notification drops in from the top of the frame, settles with a small bounce and a ring of light, and a line lands under it.',
    use: 'Good news arriving: a sale, a booking, a message, a task done. The words the product really shows.',
    tags: ['notification', 'toast', 'alert', 'message', 'arrives', 'ping', 'news', 'sale'],
    seconds: 3.5,
    slots: [
      { name: 'from', about: 'Who it is from', example: 'Titan117', max: 20 },
      {
        name: 'message',
        about: 'What it says, up to nine words',
        example: 'Your promo video is ready to post',
        max: 52
      },
      {
        name: 'title',
        about: 'A line under it',
        example: 'While you were in a meeting',
        optional: true,
        max: 36
      }
    ],
    html: (f) =>
      page(
        `.toast{position:relative;width:min(100%,112vmin);display:flex;align-items:center;gap:3.4vmin;padding:3.6vmin 4.4vmin;border-radius:calc(var(--radius) * 1.8);background:var(--light);box-shadow:0 4vmin 10vmin rgba(0,0,0,.5);box-sizing:border-box;text-align:left}
        .toast u{flex:none;width:11vmin;height:11vmin;border-radius:28%;background:var(--primary);display:grid;place-items:center}
        .toast u i{width:42%;height:42%;border-radius:50%;background:var(--on-primary)}
        .toast b{display:block;font-size:3.6vmin;letter-spacing:.06em;text-transform:uppercase;color:${INK}}
        .toast span{display:block;margin-top:.6vmin;font-size:5.2vmin;line-height:1.2;font-weight:700;color:${INK}}
        .halo{position:absolute;inset:0;border-radius:inherit;border:.7vmin solid #fff;opacity:0}`,
        `<main class="stage centre"><div class="toast"><u><i></i></u><div><b>${f.text('from')}</b><span>${f.text('message')}</span></div><i class="halo"></i></div>${f.text('title') ? `<h2 style="font-size:7vmin">${f.text('title')}</h2>` : ''}</main>`,
        `tl.from('.toast', { y: '-34vmin', rotation: -3, duration: .55, ease: 'back.out' }, 0)
          .from('.toast u', { scale: .5, duration: .4, ease: 'back.out' }, .2)
          .fromTo('.halo', { opacity: .9, scale: 1 }, { opacity: 0, scale: 1.12, duration: .6, ease: 'power2.out', immediateRender: false }, .42)
          .from('h2', { opacity: 0, y: '3vmin' }, .6)`
      )
  },
  {
    id: 'chat-thread',
    group: 'proof',
    name: 'Chat thread',
    about:
      'Two to four short messages arrive one after another, theirs on the left and yours on the right, each popping up from its corner.',
    use: 'A short exchange that tells the story: a customer asks, you answer, they are happy. Real words only.',
    tags: ['chat', 'messages', 'thread', 'conversation', 'bubbles', 'text', 'dm', 'support'],
    seconds: 5,
    slots: [
      {
        name: 'messages',
        about: 'The messages in order; the first is theirs, the next yours, and so on',
        example: ['Can you do Friday?', 'Booked. See you at ten.', 'That was quick!'],
        list: true,
        max: 40,
        count: [2, 4]
      }
    ],
    html: (f) =>
      page(
        `.th{width:min(100%,128vmin);margin:0 auto;display:flex;flex-direction:column;gap:2.4vmin}
        .bb{max-width:86%;padding:2.8vmin 4vmin;border-radius:calc(var(--radius) * 1.8 + 1vmin);font-size:5vmin;line-height:1.22;font-weight:600;box-sizing:border-box}
        .bb.a{align-self:flex-start;background:var(--light);color:${INK};border-bottom-left-radius:.8vmin;transform-origin:0 100%}
        .bb.b{align-self:flex-end;background:var(--primary);color:var(--on-primary);border-bottom-right-radius:.8vmin;transform-origin:100% 100%}
        @media (max-aspect-ratio:3/4){.th{gap:3.4vmin}.bb{max-width:94%;font-size:7vmin;padding:3.6vmin 5vmin}}`,
        `<main class="stage"><div class="th">${f
          .list('messages')
          .map((text, i) => `<div class="bb ${i % 2 ? 'b' : 'a'}">${text}</div>`)
          .join('')}</div></main>`,
        `const all = Array.from(document.querySelectorAll('.bb'));const S = scene.seconds;
        const gap = Math.min(.9, (S * .62) / all.length);
        all.forEach((el, i) => {
          if (i === 0) tl.from(el, { scale: .8, y: '3vmin', duration: .4, ease: 'back.out' }, 0);
          else tl.from(el, { opacity: 0, scale: .5, y: '4vmin', duration: .4, ease: 'back.out' }, .15 + i * gap);
        })`
      )
  },
  {
    id: 'stars-score',
    group: 'proof',
    name: 'Rating fills',
    about:
      'A big score climbs to its value while five stars fill from the left to exactly that much, with where the score comes from under it.',
    use: 'A real average rating and how many gave it.',
    tags: ['rating', 'stars', 'score', 'average', 'reviews', 'out of five', 'trust'],
    seconds: 3.5,
    slots: [
      { name: 'value', about: 'The score out of five', example: '4.8', max: 3 },
      {
        name: 'label',
        about: 'Where it comes from',
        example: 'from 1,200 reviews',
        max: 40
      }
    ],
    html: (f) =>
      page(
        `.sc{font-size:26vmin;line-height:.95;font-weight:var(--heading-weight);letter-spacing:-.04em;color:#fff;font-variant-numeric:tabular-nums}
        .line{position:relative;display:inline-flex}.rw{display:flex;gap:1.4vmin}
        .rw svg{flex:none;width:11vmin;height:11vmin}.g svg{fill:rgba(255,255,255,.2)}
        .f{position:absolute;left:0;top:0;overflow:hidden;width:0}.f svg{fill:var(--primary)}`,
        `<main class="stage centre"><div class="sc" id="n">0.0</div><div class="line"><div class="rw g">${stars('')}</div><div class="rw f" id="f">${stars('')}</div></div><p id="l">${f.text('label')}</p></main>`,
        `const end = Math.min(5, Math.max(0, Number(${f.js('value')}.replace(',', '.')) || 0));
        const n = document.getElementById('n'), fill = document.getElementById('f'), run = Math.min(1.3, scene.seconds * .4);
        scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - .1) / run));const v = end * (1 - Math.pow(1 - p, 3));
          n.textContent = v.toFixed(1);fill.style.width = Math.round((v / 5) * 10000) / 100 + '%'});
        tl.from('.sc', { scale: .8, duration: m.move, ease: 'expo.out' }, 0)
          .from('.g svg', { scale: .4, duration: .3, ease: 'back.out', stagger: .05 }, 0)
          .from('#l', { opacity: 0, y: '2vmin' }, .1 + run * .8)`
      )
  },
  {
    id: 'quote-wall',
    group: 'proof',
    name: 'Wall of quotes',
    about:
      'Three to six short quotes rise into a wall of cards, one after another, under a heading.',
    use: 'Many customers saying the same good thing in a few words each. Real quotes only.',
    tags: ['quotes', 'wall', 'many', 'customers', 'voices', 'love', 'feedback', 'grid'],
    seconds: 5,
    slots: [
      {
        name: 'title',
        about: 'The heading above',
        example: 'What owners tell us',
        optional: true,
        max: 32
      },
      {
        name: 'quotes',
        about: 'Three to six quotes of up to seven words',
        example: [
          'Saved me a day a week',
          'Like hiring a small team',
          'My posts finally go out',
          'Nothing leaves my laptop'
        ],
        list: true,
        max: 40,
        count: [3, 6]
      }
    ],
    html: (f) =>
      page(
        `.sm{font-size:7vmin}
        .wall{display:grid;grid-template-columns:repeat(3,1fr);gap:2.2vmin;width:100%}
        .wall:has(.qc:nth-child(4):last-child){grid-template-columns:repeat(2,1fr)}
        .qc{padding:3vmin 3.2vmin;border-radius:calc(var(--radius) * 1.2);background:rgba(255,255,255,.08);border:.3vmin solid rgba(255,255,255,.16);box-sizing:border-box}
        .qc i{display:block;width:5vmin;height:.8vmin;border-radius:1vmin;background:var(--primary);margin-bottom:1.8vmin}
        .qc span{font-size:4.8vmin;line-height:1.2;font-weight:600;color:#fff}
        @media (max-aspect-ratio:11/10){.wall{grid-template-columns:repeat(2,1fr)}}`,
        `<main class="stage">${f.text('title') ? `<h2 class="sm">${f.text('title')}</h2>` : ''}<div class="wall">${f
          .list('quotes')
          .map((q) => `<div class="qc"><i></i><span>${q}</span></div>`)
          .join('')}</div></main>`,
        `const cards = Array.from(document.querySelectorAll('.qc'));
        tl.from('h2', { y: '3vmin' }, 0)
          .from(cards[0], { y: '4vmin', scale: .94, ease: 'expo.out' }, 0);
        cards.slice(1).forEach((card, i) => tl.from(card, { opacity: 0, y: '5vmin', rotation: i % 2 ? 2 : -2, scale: .92, ease: 'expo.out' }, .12 + (i + 1) * Math.max(.1, m.stagger * 1.3)))`
      )
  },
  {
    id: 'phrase-swap',
    group: 'proof',
    name: 'One phrase for another',
    about:
      'A line with a phrase in it: a stroke runs through the phrase, it drops away, and the new phrase rises in its place, marked.',
    use: 'A before and after in one sentence: "three hours" becomes "three minutes". Only when both are true.',
    tags: ['swap', 'replace', 'strike', 'instead', 'change', 'correction', 'better', 'cut'],
    seconds: 4,
    slots: [
      {
        name: 'lead',
        about: 'The words before the phrase',
        example: 'A week of posts takes',
        max: 30
      },
      { name: 'old', about: 'The phrase that goes', example: 'three hours', max: 18 },
      { name: 'new', about: 'The phrase that comes', example: 'ten minutes', max: 18 }
    ],
    html: (f) =>
      page(
        `.pair{display:grid;justify-items:start}.pair>*{grid-area:1/1}
        .big{font-size:calc(13vmin * var(--heading-scale,1));line-height:1.12;font-weight:var(--heading-weight);letter-spacing:-.02em;white-space:nowrap}
        .o{position:relative;color:#fff}.o i{position:absolute;left:-2%;right:-2%;top:52%;height:1.4vmin;border-radius:1vmin;background:var(--primary);transform-origin:left}
        .n{background:var(--primary);color:var(--on-primary);padding:0 .22em;border-radius:calc(var(--radius) * .6)}
        @media (max-aspect-ratio:11/10){.big{font-size:calc(11vmin * var(--heading-scale,1))}}`,
        `<main class="stage"><h2 style="font-size:7vmin">${f.text('lead')}</h2><div class="pair"><div class="big o" id="o"><span>${f.text('old')}</span><i></i></div><div class="big n" id="n">${f.text('new')}</div></div></main>`,
        `const S = scene.seconds, strike = S * .14, turn = S * .36;
        for (const el of document.querySelectorAll('.big')) {const room = el.parentElement.parentElement.clientWidth - parseFloat(getComputedStyle(el.parentElement.parentElement).paddingLeft) * 2;
          if (el.scrollWidth > room) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * room / el.scrollWidth * .96) + 'px'}
        tl.from('h2', { y: '3vmin' }, 0)
          .from('#o', { y: '3vmin', duration: m.move, ease: 'expo.out' }, 0)
          .from('#o i', { scaleX: 0, duration: .3, ease: 'power3.out' }, strike)
          .to('#o', { opacity: 0, y: '5vmin', duration: .2, ease: 'power2.in' }, turn)
          .fromTo('#n', { opacity: 0, y: '-5vmin', scale: .9 }, { opacity: 1, y: 0, scale: 1, duration: .4, ease: 'back.out' }, turn + .16)`
      )
  },
  {
    id: 'name-pills',
    group: 'proof',
    name: 'Names of customers',
    about:
      'A heading, then three to six names arrive as pills in a wave, one of them taking the brand colour at the end.',
    use: 'Who already uses it: kinds of business or customers who agreed to be named. Names as words, never their logos.',
    tags: ['customers', 'names', 'trusted', 'used by', 'pills', 'companies', 'clients', 'who'],
    seconds: 4,
    slots: [
      { name: 'title', about: 'The heading above', example: 'Used every day by', max: 32 },
      {
        name: 'names',
        about: 'Three to six names of one or two words',
        example: ['Bakeries', 'Dental clinics', 'Law firms', 'Design studios', 'Repair shops'],
        list: true,
        max: 16,
        count: [3, 6]
      }
    ],
    html: (f) =>
      page(
        `.pills{display:flex;flex-wrap:wrap;gap:2.4vmin;justify-content:center;width:100%}
        .pl{padding:2.4vmin 4.6vmin;border-radius:20vmin;background:rgba(255,255,255,.1);border:.35vmin solid rgba(255,255,255,.22);font-size:5vmin;font-weight:700;color:#fff;white-space:nowrap}`,
        `<main class="stage centre"><h2 style="font-size:7vmin">${f.text('title')}</h2><div class="pills">${f
          .list('names')
          .map((n) => `<div class="pl">${n}</div>`)
          .join('')}</div></main>`,
        `${COLOURS}const pills = Array.from(document.querySelectorAll('.pl'));const S = scene.seconds;
        tl.from('h2', { y: '3vmin' }, 0)
          .from(pills, { opacity: 0, y: '5vmin', scale: .8, duration: .4, ease: 'back.out', stagger: Math.min(.12, (S * .24) / pills.length) }, .12)
          .to(pills[pills.length - 1], { backgroundColor: primary, borderColor: primary, color: onPrimary, scale: 1.08, duration: .3, ease: 'back.out' }, S * .58)`
      )
  },
  {
    id: 'post-card',
    group: 'proof',
    name: 'A post and its likes',
    about:
      'A plain post card: a round initial, a name, the words of the post, and a heart that fills as its count climbs.',
    use: 'Something a real person posted about the product, or a post the product wrote. No platform’s look is drawn.',
    tags: ['post', 'social', 'likes', 'heart', 'share', 'feed', 'mention', 'buzz'],
    seconds: 4.5,
    slots: [
      { name: 'name', about: 'Who posted', example: 'Maria Ionescu', max: 24 },
      {
        name: 'role',
        about: 'A few words about them',
        example: 'Studio owner',
        optional: true,
        max: 30
      },
      {
        name: 'text',
        about: 'The post, up to twenty words',
        example: 'A month of posts planned in one morning. I am not going back.',
        max: 120
      },
      {
        name: 'likes',
        about: 'How many likes it got, digits only',
        example: '248',
        optional: true,
        max: 6
      }
    ],
    html: (f) =>
      page(
        `.pc{width:min(100%,108vmin);padding:4.6vmin 5vmin;border-radius:calc(var(--radius) * 1.6);background:var(--light);box-shadow:0 4vmin 10vmin rgba(0,0,0,.45);display:flex;flex-direction:column;gap:3vmin;box-sizing:border-box;text-align:left}
        .hd{display:flex;align-items:center;gap:2.6vmin}.av{flex:none;width:10vmin;height:10vmin;border-radius:50%;background:var(--primary);display:grid;place-items:center}
        .av b{font-size:5vmin;line-height:1;color:var(--on-primary)}
        .hd strong{display:block;font-size:4.4vmin;line-height:1.15;color:${INK}}.hd span{display:block;font-size:3.4vmin;color:${INK}}
        .tx{font-size:5vmin;line-height:1.24;font-weight:600;color:${INK};text-wrap:pretty}
        .lk{display:flex;align-items:center;gap:1.6vmin;font-size:4.2vmin;font-weight:700;color:${INK};font-variant-numeric:tabular-nums}
        .lk svg{width:6vmin;height:6vmin;fill:rgba(16,24,40,.2)}`,
        `<main class="stage centre"><div class="pc"><div class="hd"><div class="av"><b data-decor>${/^[^&\s]/.exec(f.text('name'))?.[0] ?? ''}</b></div><div><strong>${f.text('name')}</strong>${f.text('role') ? `<span>${f.text('role')}</span>` : ''}</div></div><div class="tx" id="t">${f.text('text')}</div>${
          f.text('likes')
            ? `<div class="lk"><svg id="h" viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.9c0 5.4-7.5 10-7.5 10z"/></svg><span id="n">0</span></div>`
            : ''
        }</div></main>`,
        `${COLOURS}const words = scene.split('#t');const S = scene.seconds;const n = document.getElementById('n');
        const end = Number(${f.js('likes')}.replace(/[^\\d]/g, '')) || 0;const at = Math.min(1.5, S * .34), run = Math.min(1.2, S * .3);
        if (n) scene.onFrame((t) => {const p = Math.min(1, Math.max(0, (t - at) / run));n.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))).toLocaleString('en-US')});
        tl.from('.pc', { y: '6vmin', scale: .93, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from('.av', { scale: .4, duration: .4, ease: 'back.out' }, .12)
          .from(words, { opacity: 0, y: '1.2vmin', duration: m.move * .7, stagger: Math.min(.05, .8 / words.length) }, .3)
          .to('#h', { fill: primary, scale: 1.35, duration: .18, ease: 'power2.out' }, at)
          .to('#h', { scale: 1, duration: .3, ease: 'back.out' }, at + .18)`
      )
  },
  {
    id: 'award-stamp',
    group: 'proof',
    name: 'Award stamped',
    about:
      'A round badge comes down like a stamp, hits, and a ring of light spreads from it; the award’s name is on it and who gave it under it.',
    use: 'A real award, a certificate or a ranking. Name who gave it.',
    tags: ['award', 'badge', 'stamp', 'winner', 'certified', 'ranked', 'seal', 'prize'],
    seconds: 3.5,
    slots: [
      { name: 'title', about: 'The award, two or three words', example: 'Editor’s pick', max: 16 },
      {
        name: 'year',
        about: 'The year or a short second line',
        example: '2026',
        optional: true,
        max: 10
      },
      {
        name: 'by',
        about: 'Who gave it',
        example: 'Small Business Tools Review',
        max: 40
      }
    ],
    html: (f) =>
      page(
        `.wrap{position:relative;display:grid;place-items:center}
        .seal{position:relative;width:50vmin;height:50vmin;border-radius:50%;background:var(--primary);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1vmin;box-shadow:0 3vmin 9vmin rgba(0,0,0,.45);padding:6vmin;box-sizing:border-box}
        .seal::before{content:"";position:absolute;inset:2.4vmin;border-radius:50%;border:.6vmin dashed var(--on-primary);opacity:.7}
        .seal b{font-size:7.4vmin;line-height:1.05;font-weight:var(--heading-weight);color:var(--on-primary);text-align:center;text-wrap:balance}
        .seal span{font-size:4.4vmin;font-weight:700;letter-spacing:.1em;color:var(--on-primary)}
        .burst{position:absolute;width:50vmin;height:50vmin;border-radius:50%;border:.9vmin solid #fff;opacity:0}
        @media (min-aspect-ratio:11/10){.seal,.burst{width:40vmin;height:40vmin}.seal b{font-size:6vmin}}`,
        `<main class="stage centre"><div class="wrap"><i class="burst"></i><div class="seal"><b>${f.text('title')}</b>${f.text('year') ? `<span>${f.text('year')}</span>` : ''}</div></div><p id="by" style="font-size:4.6vmin;font-weight:600;color:#fff">${f.text('by')}</p></main>`,
        `const hit = .34;
        tl.fromTo('.seal', { scale: 1.9, rotation: -16 }, { scale: 1, rotation: -6, duration: hit, ease: 'power4.in' }, 0)
          .to('.seal', { scale: .94, duration: .06, ease: 'power2.out' }, hit)
          .to('.seal', { scale: 1, duration: .3, ease: 'back.out' }, hit + .06)
          .fromTo('.burst', { opacity: .9, scale: 1 }, { opacity: 0, scale: 1.5, duration: .6, ease: 'power2.out', immediateRender: false }, hit)
          .from('#by', { opacity: 0, y: '3vmin' }, hit + .25)`
      )
  }
]
