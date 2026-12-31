/**
 * Ready parts that show a real screenshot inside a device (decisions §117.7):
 * a phone, a laptop, a browser window, the two together, a screen that slides
 * to the next picture, and screens as a stack of cards.
 *
 * A screenshot drawn whole inside a small device can't be read, so every one
 * of these starts on the whole screen and then goes close to the part that
 * matters, or shows a part of it from the start: the picture ends at three
 * quarters of its own size or more (the scene check's rule for a capture). A desk's
 * screen never cuts the page at its sides: it holds the page whole, or the named area whole.
 *
 * The devices are plain boxes of our own: no maker's phone or laptop is drawn.
 */
import { SUMS, TURNS, page, type Filled, type PartSlot, type VideoPart } from './video-part-kit'

const PICTURE: PartSlot = {
  name: 'picture',
  about: 'A screenshot of the product, in the allowed folders',
  example: 'app/video-editor.png',
  picture: true,
  max: 300
}
const AREA: PartSlot = {
  name: 'area',
  about: 'The part of the screenshot to go close to',
  example: '62 8 36 44',
  area: true,
  optional: true,
  max: 30
}

const CSS = `
  .stage{padding:6vmin 7vw}
  .scr{position:relative;overflow:hidden;background:#fff}
  .shot{position:absolute;left:0;top:0;transform-origin:0 0}
  .shot img{display:block;max-width:none}
  .tag{padding:1.5vmin 3.8vmin;border-radius:10vmin;background:var(--primary);color:var(--on-primary);font-size:4.8vmin;font-weight:800;line-height:1.25;text-align:center;box-shadow:0 1.2vmin 4vmin rgba(0,0,0,.45)}
  .ph{position:relative;flex:none;width:29vmin;height:60vmin;border-radius:5vmin;background:#0b0f17;padding:1.3vmin;box-shadow:0 0 0 .4vmin rgba(255,255,255,.2),0 4vmin 10vmin rgba(0,0,0,.5);box-sizing:border-box}
  .ph .scr{width:100%;height:100%;border-radius:3.8vmin}
  .ph::after{content:"";position:absolute;top:2.5vmin;left:50%;width:8vmin;height:1.8vmin;margin-left:-4vmin;border-radius:2vmin;background:#0b0f17}
  .lp{flex:none;width:80vmin}
  .lid{border-radius:2.2vmin 2.2vmin 0 0;background:#0b0f17;padding:1.6vmin 1.6vmin 1.8vmin;transform-origin:50% 100%;box-shadow:0 0 0 .3vmin rgba(255,255,255,.16)}
  .lid .scr{width:100%;aspect-ratio:16/10;border-radius:.8vmin}
  .base{position:relative;height:2.4vmin;margin:0 -5vmin;border-radius:.6vmin .6vmin 3vmin 3vmin;background:linear-gradient(#cfd4dc,#8b929e);box-shadow:0 3vmin 7vmin rgba(0,0,0,.5)}
  .base::after{content:"";position:absolute;left:50%;top:0;width:14vmin;height:.9vmin;margin-left:-7vmin;border-radius:0 0 1vmin 1vmin;background:rgba(11,15,23,.35)}
`
const shot = (src: string, id: string): string =>
  `<div class="scr" id="scr${id}"><div class="shot" id="shot${id}"><img alt="The product" src="${src}"></div></div>`

/**
 * Lay a picture in its screen: at p = 0 it fills the screen from its top, at p = 1 the area
 * is in the middle and the picture is close enough to read. Never past the picture's edge.
 *
 * "whole" is a desk's screen (a laptop, a browser window; decisions §117.1): the page is
 * fitted to the screen's width, so its sides are never cut. Where its words can be read
 * like that it stays whole; where they would be too small, the named area is shown
 * enlarged, itself whole inside the screen. A page shorter than the screen stands in the
 * middle of it, on its own colour, read from its lower edge.
 */
const PAN = `const tint = (st, sc) => {if (sc.dataset.g) return;const im = st.querySelector('img');if (!im || !im.naturalWidth) return;sc.dataset.g = '1';
    try {const c = document.createElement('canvas');c.width = c.height = 1;const g = c.getContext('2d'), h = Math.max(1, Math.round(im.naturalHeight * .02));
      g.drawImage(im, 0, im.naturalHeight - h, Math.max(1, Math.round(im.naturalWidth * .02)), h, 0, 0, 1, 1);const d = g.getImageData(0, 0, 1, 1).data;sc.style.background = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')'} catch (e) {}};
  const pan = (st, sc, a, p, whole) => {const nw = st.offsetWidth, nh = st.offsetHeight, fw = sc.clientWidth, fh = sc.clientHeight;if (!nw || !nh || !fw) return;
  if (whole) tint(st, sc);
  const s0 = whole ? fw / nw : Math.max(fw / nw, fh / nh);const aw = Math.max(1, a[2] / 100 * nw), ah = Math.max(1, a[3] / 100 * nh);
  const near = Math.min(1.5, Math.min(fw / aw, fh / ah) * .9);
  const s1 = whole ? (s0 >= .72 ? s0 : Math.max(s0, near)) : Math.max(.76, s0, near);
  const s = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * p);
  const cx = nw / 2 + ((a[0] / 100 * nw + aw / 2) - nw / 2) * p, cy = fh / (2 * s0) + ((a[1] / 100 * nh + ah / 2) - fh / (2 * s0)) * p;
  const x = Math.min(0, Math.max(fw - nw * s, fw / 2 - cx * s)), y = nh * s < fh ? (fh - nh * s) / 2 : Math.min(0, Math.max(fh - nh * s, fh / 2 - cy * s));
  st.style.transform = 'translate(' + r2(x) + 'px,' + r2(y) + 'px) scale(' + Math.round(s * 100000) / 100000 + ')'};
  /** A picture that only shows a part of itself, from its top left, close enough to read. */
  const crop = (img, sc) => {const nw = img.naturalWidth, nh = img.naturalHeight, fw = sc.clientWidth, fh = sc.clientHeight;if (!nw || !fw) return;
    const s = Math.max(.76, fw / nw, fh / nh);img.style.width = r2(nw * s) + 'px';img.style.height = r2(nh * s) + 'px'};`
const areaOf = (f: Filled, name: string, or: number[]): string => f.json(f.areas(name)[0] ?? or)

export const DEVICE_PARTS: VideoPart[] = [
  {
    id: 'phone-frame',
    group: 'app',
    name: 'In a phone',
    about:
      'A phone comes up holding the screenshot, a heading beside it; then the picture inside goes close to one part of the screen and holds there, large enough to read.',
    use: 'A phone app, or a page as it looks on a phone. Give the part of the screenshot the line is about.',
    tags: ['phone', 'mobile', 'device', 'handset', 'ios', 'android', 'mockup', 'screenshot'],
    seconds: 5,
    slots: [
      PICTURE,
      AREA,
      {
        name: 'title',
        about: 'A heading beside the phone',
        example: 'Works in your pocket',
        max: 28
      },
      {
        name: 'text',
        about: 'A smaller line under it',
        example: 'Approve a task from anywhere.',
        optional: true,
        max: 52
      }
    ],
    html: (f) =>
      page(
        `${CSS}.dv{flex-direction:row;align-items:center;justify-content:center;gap:7vmin}
        .tx{display:flex;flex-direction:column;gap:2.4vmin;min-width:0;max-width:60vmin}.tx h2{font-size:7.4vmin}
        @media (max-aspect-ratio:3/4){.dv{flex-direction:column-reverse;gap:5vmin}.ph{width:46vmin;height:95vmin}.tx{text-align:center;max-width:none}}`,
        `<main class="stage dv"><div class="ph">${shot(f.image('picture'), '')}</div><div class="tx"><h2 id="t">${f.text('title')}</h2>${f.text('text') ? `<p id="s">${f.text('text')}</p>` : ''}</div></main>`,
        `${SUMS}${PAN}const st = $('#shot'), sc = $('#scr'), a = ${areaOf(f, 'area', [20, 6, 60, 40])};
        const z0 = S * .33, zd = Math.min(.8, S * .13);
        scene.onFrame((t) => pan(st, sc, a, io((t - z0) / zd)));
        const words = scene.split('#t');
        tl.from('.ph', { y: '9vmin', rotation: 5, duration: m.move * 1.3, ease: 'back.out' }, 0)
          .from(words, { opacity: 0, y: '2.4vmin', stagger: Math.max(.06, m.stagger) }, .15)
          .from('#s', { opacity: 0, y: '2vmin' }, '>-0.1')`
      )
  },
  {
    id: 'laptop-frame',
    group: 'app',
    name: 'In a laptop',
    about:
      'A laptop opens its lid on the screenshot; then the picture inside goes close to one part of the screen and a label names it.',
    use: 'A desktop app or a site as it looks at a desk. Give the part of the screenshot the line is about.',
    tags: ['laptop', 'desktop', 'computer', 'device', 'mac', 'pc', 'mockup', 'screenshot', 'lid'],
    seconds: 5,
    slots: [
      PICTURE,
      AREA,
      {
        name: 'label',
        about: 'A few words above the laptop',
        example: 'Your whole team, in one window',
        optional: true,
        max: 32
      }
    ],
    html: (f) =>
      page(
        `${CSS}@media (max-aspect-ratio:11/10){.lp{width:74vmin}}`,
        `<main class="stage centre" style="gap:3.2vmin">${f.text('label') ? `<div class="tag">${f.text('label')}</div>` : ''}<div class="lp"><div class="lid">${shot(f.image('picture'), '')}</div><div class="base"></div></div></main>`,
        `${SUMS}${PAN}const st = $('#shot'), sc = $('#scr'), a = ${areaOf(f, 'area', [20, 6, 60, 44])};
        const z0 = S * .33, zd = Math.min(.8, S * .13);
        scene.onFrame((t) => pan(st, sc, a, io((t - z0) / zd), true));
        tl.fromTo('.lid', { rotationX: -84, perspective: 1600 }, { rotationX: 0, perspective: 1600, duration: .7, ease: 'power3.out' }, .05)
          .from('.lp', { y: '5vmin', duration: .6, ease: 'expo.out' }, 0)
          .from('.tag', { opacity: 0, y: '-2vmin' }, .45)`
      )
  },
  {
    id: 'browser-tabs',
    group: 'app',
    name: 'In a browser',
    about:
      'A browser window with its tabs and its address lands holding the screenshot; then the picture inside goes close to one part of the page.',
    use: 'A website or a web app. The tabs and the address are words you give: the real page names and the real address.',
    tags: ['browser', 'tabs', 'website', 'web', 'page', 'address', 'url', 'site', 'screenshot'],
    seconds: 5,
    slots: [
      PICTURE,
      AREA,
      {
        name: 'tabs',
        about: 'One to three tab names, the open one first',
        example: ['Pricing', 'Features', 'Blog'],
        list: true,
        max: 10,
        count: [1, 3]
      },
      {
        name: 'address',
        about: 'The address shown, short',
        example: 'titan117.com/pricing',
        optional: true,
        max: 26
      }
    ],
    html: (f) =>
      page(
        `${CSS}.bw{width:100%;max-width:124vmin;border-radius:calc(var(--radius) + 1.4vmin);background:var(--light);overflow:hidden;box-shadow:0 4vmin 11vmin rgba(0,0,0,.5)}
        .tabs{display:flex;align-items:flex-end;gap:.8vmin;padding:1.4vmin 1.6vmin 0;background:#d9dee6}
        .tabs i{flex:none;width:1.7vmin;height:1.7vmin;border-radius:50%;background:rgba(16,24,40,.28);margin:0 .2vmin 2vmin}
        .tab{padding:1.3vmin 2.8vmin;border-radius:1.4vmin 1.4vmin 0 0;font-size:3.4vmin;font-weight:700;color:#344054;white-space:nowrap}
        .tab.on{background:var(--light);color:#101828}
        .addr{margin:1.4vmin 1.6vmin;padding:1vmin 2.6vmin;border-radius:10vmin;background:rgba(16,24,40,.07);font-size:3.3vmin;font-weight:600;color:#344054;text-align:left}
        .bw .scr{width:100%;aspect-ratio:2/1}
        @media (max-aspect-ratio:11/10){.bw .scr{aspect-ratio:4/3}}
        @media (max-aspect-ratio:3/4){.bw .scr{aspect-ratio:4/5}}`,
        `<main class="stage centre"><div class="bw"><div class="tabs"><i></i><i></i><i></i>${f
          .list('tabs')
          .map((tab, i) => `<div class="tab${i ? '' : ' on'}">${tab}</div>`)
          .join(
            ''
          )}</div>${f.text('address') ? `<div class="addr">${f.text('address')}</div>` : '<div style="height:1.4vmin"></div>'}${shot(f.image('picture'), '')}</div></main>`,
        `${SUMS}${PAN}const st = $('#shot'), sc = $('#scr'), a = ${areaOf(f, 'area', [20, 6, 60, 44])};
        const z0 = S * .33, zd = Math.min(.8, S * .13);
        scene.onFrame((t) => pan(st, sc, a, io((t - z0) / zd), true));
        tl.from('.bw', { y: '7vmin', scale: .93, duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from('.tab', { y: '3vmin', opacity: 0, duration: .3, stagger: .08 }, .15)
          .from('.addr', { opacity: 0, duration: .3 }, .3)`
      )
  },
  {
    id: 'phone-and-laptop',
    group: 'app',
    name: 'Phone and laptop together',
    about:
      'A laptop and, in front of it, a phone, each holding a screenshot; both go close to the part of their screen that matters, the laptop first.',
    use: 'The same product on a desk and in a pocket. Two screenshots when you have them; one is shown in both when you have one.',
    tags: ['devices', 'phone', 'laptop', 'both', 'responsive', 'everywhere', 'sync', 'screenshot'],
    seconds: 5.5,
    slots: [
      PICTURE,
      AREA,
      {
        name: 'phone',
        about: 'The screenshot for the phone; the first picture when left out',
        example: 'app/tasks.png',
        picture: true,
        optional: true,
        max: 300
      },
      {
        name: 'phoneArea',
        about: 'The part of the phone’s screenshot to go close to',
        example: '4 10 40 60',
        area: true,
        optional: true,
        max: 30
      },
      {
        name: 'label',
        about: 'A few words above them',
        example: 'At your desk and on the way',
        optional: true,
        max: 30
      }
    ],
    html: (f) =>
      page(
        `${CSS}.duo{position:relative;flex:none}.lp{width:72vmin}
        .duo .ph{position:absolute;right:-9vmin;bottom:-2.4vmin;width:21vmin;height:43vmin;border-radius:3.6vmin;padding:1vmin}
        .duo .ph .scr{border-radius:2.7vmin}.duo .ph::after{top:1.9vmin;width:6vmin;height:1.3vmin;margin-left:-3vmin}
        @media (max-aspect-ratio:11/10){.lp{width:66vmin}.duo{margin-right:6vmin}}`,
        `<main class="stage centre" style="gap:3.2vmin">${f.text('label') ? `<div class="tag">${f.text('label')}</div>` : ''}<div class="duo"><div class="lp"><div class="lid">${shot(f.image('picture'), '')}</div><div class="base"></div></div><div class="ph">${shot(f.image('phone') || f.image('picture'), '2')}</div></div></main>`,
        `${SUMS}${PAN}const st = $('#shot'), sc = $('#scr'), st2 = $('#shot2'), sc2 = $('#scr2');
        const a = ${areaOf(f, 'area', [20, 6, 60, 44])}, b = ${areaOf(f, 'phoneArea', [2, 8, 36, 60])};
        const z0 = S * .32, zd = Math.min(.7, S * .12);
        scene.onFrame((t) => {pan(st, sc, a, io((t - z0) / zd), true);pan(st2, sc2, b, io((t - z0 - .12) / zd))});
        tl.from('.lp', { x: '-6vmin', y: '4vmin', duration: m.move * 1.2, ease: 'expo.out' }, 0)
          .from('.duo .ph', { x: '14vmin', y: '10vmin', rotation: 8, duration: m.move * 1.4, ease: 'back.out' }, .12)
          .from('.tag', { opacity: 0, y: '-2vmin' }, .4)`
      )
  },
  {
    id: 'screen-slide',
    group: 'app',
    name: 'Screen slides to the next',
    about:
      'One window, and inside it two or three screenshots in turn: each slides out to the left as the next slides in, with a label that changes with it.',
    use: 'A few screens of the product one after another, when the order is the story: first this, then this.',
    tags: ['slides', 'screens', 'several', 'next', 'carousel', 'sequence', 'swipe', 'screenshot'],
    seconds: 6,
    slots: [
      {
        name: 'pictures',
        about: 'Two or three screenshots, in order',
        example: ['app/home.png', 'app/tasks.png', 'app/done.png'],
        list: true,
        picture: true,
        max: 300,
        count: [2, 3]
      },
      {
        name: 'labels',
        about: 'A few words for each',
        example: ['Ask for it', 'Watch it work', 'Get it done'],
        list: true,
        max: 24,
        count: [2, 3]
      }
    ],
    html: (f) =>
      page(
        `${CSS}.fr{width:100%;max-width:126vmin;border-radius:calc(var(--radius) + 1.4vmin);overflow:hidden;box-shadow:0 0 0 .5vmin rgba(255,255,255,.2),0 4vmin 11vmin rgba(0,0,0,.5)}
        .fr .scr{width:100%;aspect-ratio:21/9}.row{position:absolute;inset:0;display:flex}.pane{position:relative;flex:none;width:100%;height:100%;overflow:hidden}
        .pane img{display:block;max-width:none;position:absolute;left:0;top:0}
        .tags{display:grid;justify-items:center}.tags .tag{grid-area:1/1}
        @media (max-aspect-ratio:11/10){.fr .scr{aspect-ratio:5/4}}
        @media (max-aspect-ratio:3/4){.fr .scr{aspect-ratio:4/5}}`,
        `<main class="stage centre" style="gap:3.2vmin"><div class="tags">${f
          .list('labels')
          .map((label) => `<div class="tag">${label}</div>`)
          .join('')}</div><div class="fr"><div class="scr" id="scr"><div class="row" id="row">${f
          .list('pictures')
          .map((src) => `<div class="pane"><img alt="The product" src="${src}"></div>`)
          .join('')}</div></div></div></main>`,
        `${SUMS}${PAN}${TURNS}const sc = $('#scr'), row = $('#row'), imgs = $$('.pane img'), tags = $$('.tag'), n = imgs.length;
        const dur = Math.min(.45, S * .07);
        scene.onFrame((t) => {imgs.forEach((img) => crop(img, sc));
          const i = turnOf(n, t), q = i === 0 ? 0 : io((t - startOf(n, i)) / dur), pos = i === 0 ? 0 : i - 1 + q;
          row.style.transform = 'translateX(' + r2(-pos * 100) + '%)';
          tags.forEach((tag, k) => {const on = k === i ? (i === 0 ? 1 : cl((q - .5) * 2)) : k === i - 1 ? cl(1 - q * 2) : 0;
            tag.style.opacity = r2(on);tag.style.transform = 'translateY(' + r2((1 - on) * (k === i ? 1 : -1) * u) + 'px)'})});
        tl.from('.fr', { y: '6vmin', scale: .94, duration: m.move * 1.2, ease: 'expo.out' }, 0)`
      )
  },
  {
    id: 'screen-cards',
    group: 'app',
    name: 'Screens as a stack of cards',
    about:
      'Two or three screenshots as a stack of cards, each showing a readable part of its screen; the front card slips away to the back and the next comes forward, in turn.',
    use: 'There is more than one screen worth seeing and none is the hero: a glance at each.',
    tags: [
      'cards',
      'stack',
      'screens',
      'several',
      'shuffle',
      'deck',
      'many',
      'glance',
      'screenshot'
    ],
    seconds: 6,
    slots: [
      {
        name: 'pictures',
        about: 'Two or three screenshots, the first in front',
        example: ['app/home.png', 'app/tasks.png', 'app/done.png'],
        list: true,
        picture: true,
        max: 300,
        count: [2, 3]
      },
      {
        name: 'title',
        about: 'A heading above',
        example: 'Everything in one place',
        optional: true,
        max: 30
      }
    ],
    html: (f) =>
      page(
        `${CSS}.deck{position:relative;flex:none;width:78vmin;height:50vmin}
        .cd{position:absolute;left:0;bottom:0;width:64vmin;height:40vmin;border-radius:calc(var(--radius) + 1vmin);overflow:hidden;background:#fff;box-shadow:0 0 0 .4vmin rgba(255,255,255,.22),0 3vmin 8vmin rgba(0,0,0,.5);transform-origin:50% 50%}
        .cd img{display:block;max-width:none;position:absolute;left:0;top:0}
        @media (max-aspect-ratio:3/4){.deck{width:82vmin;height:74vmin}.cd{width:68vmin;height:62vmin}}
        @media (min-aspect-ratio:11/10){.deck{width:98vmin;height:52vmin}.cd{width:84vmin;height:42vmin}}`,
        `<main class="stage centre" style="gap:3.2vmin">${f.text('title') ? `<h2 style="font-size:7vmin">${f.text('title')}</h2>` : ''}<div class="deck">${f
          .list('pictures')
          .map((src) => `<div class="cd"><img alt="The product" src="${src}"></div>`)
          .join('')}</div></main>`,
        `${SUMS}${PAN}${TURNS}const cards = $$('.cd'), n = cards.length, dur = Math.min(.5, S * .08);
        const pose = (d) => ({ x: d * 7 * u, y: -d * 5 * u, s: 1 - d * .08 });
        scene.onFrame((t) => {const i = turnOf(n, t), q = i === 0 ? 1 : io((t - startOf(n, i)) / dur);
          cards.forEach((card, k) => {crop(card.querySelector('img'), card);
            const now = ((k - i) % n + n) % n, was = i === 0 ? now : ((k - (i - 1)) % n + n) % n;
            let x, y, s, rot = 0, z = n - now;
            if (was === 0 && i > 0 && q < 1) {
              // The card that was in front leaves to the left, then comes in again at the back.
              const back = pose(n - 1), w = card.offsetWidth;
              if (q < .5) {const p = q * 2;x = -p * w * .75;y = p * 3 * u;s = 1;rot = -9 * p;z = n + 1}
              else {const p = (q - .5) * 2;x = back.x - (1 - p) * w * .75;y = back.y;s = back.s;rot = -9 * (1 - p);z = 0}
            } else {const a = pose(was), b = pose(now);x = a.x + (b.x - a.x) * q;y = a.y + (b.y - a.y) * q;s = a.s + (b.s - a.s) * q}
            card.style.zIndex = String(z);
            card.style.transform = 'translate(' + r2(x) + 'px,' + r2(y) + 'px) rotate(' + r2(rot) + 'deg) scale(' + r2(s) + ')'})});
        tl.from('h2', { y: '3vmin' }, 0)
          .from('.deck', { y: '6vmin', scale: .94, duration: m.move * 1.2, ease: 'expo.out' }, 0)`
      )
  },
  {
    // Decisions §117.1: a site's own photo, shown large; the only part made for a picture that is not a screen.
    id: 'photo-band',
    group: 'app',
    name: 'A photo, full frame',
    about:
      'A photo fills the whole frame and pushes in slowly; a few words stand on a card beside it.',
    use: 'A picture of the place, the people or the thing itself: a shop, a dish, a team, a product in the hand. One of the site’s own pictures saved by brand_from_site.',
    tags: [
      'photo',
      'picture',
      'image',
      'photograph',
      'place',
      'people',
      'food',
      'shop',
      'team',
      'real',
      'full'
    ],
    seconds: 3.5,
    slots: [
      {
        name: 'picture',
        about: 'A photo in the allowed folders',
        example: 'marketing/brand/photos/the-bakery-1.png',
        picture: true,
        max: 300
      },
      { name: 'title', about: 'Two to five words', example: 'Baked at five', max: 34 },
      {
        name: 'text',
        about: 'A second, smaller line',
        example: 'Warm by eight',
        optional: true,
        max: 56
      }
    ],
    html: (f) =>
      page(
        `.pv{position:absolute;inset:0;overflow:hidden;background:var(--dark)}
        .pv img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}
        .pw{position:absolute;inset:0;display:flex;align-items:center;padding:0 6vw 14vh;box-sizing:border-box}
        .pc{max-width:44vw;padding:4vmin 4.8vmin;border-radius:calc(var(--radius) + 1vmin);background:var(--dark);box-shadow:0 2vmin 8vmin rgba(0,0,0,.5)}
        .pc h2{font-size:8vmin}.pc p{margin-top:1.8vmin}
        @media (max-aspect-ratio:11/10){.pw{align-items:flex-start;padding:8vh 6vw 0}.pc{max-width:none}}`,
        `<div class="pv"><img alt="A photo" src="${f.image('picture')}"></div><div class="pw"><div class="pc"><h2>${f.text('title')}</h2>${f.text('text') ? `<p>${f.text('text')}</p>` : ''}</div></div>`,
        `tl.fromTo('.pv img', { scale: 1.02 }, { scale: 1.12, duration: scene.seconds, ease: 'none' }, 0)
          .from('.pc', { x: '-5vmin', opacity: 0, duration: m.move, ease: 'expo.out' }, .15)
          .from('.pc p', { opacity: 0, y: '1.6vmin' }, '>-0.1')`
      )
  },
  {
    // Decisions §117.1: a captured section with little in it (a heading and a line) is not
    // shown as a card that is mostly blank: its words are set in our own type, the capture small beside them.
    id: 'words-and-shot',
    group: 'app',
    name: 'Words, with the page beside them',
    about:
      'A heading and a line in large type on one side; the screenshot they come from stands small on the other, tilted a little, and settles.',
    use: 'A part of a page that holds only a heading and a line or two: say it in our own type and show where it is from. Not for a screen full of things; use a camera part there.',
    tags: [
      'section',
      'heading',
      'beside',
      'split',
      'words',
      'sparse',
      'short',
      'screenshot',
      'page'
    ],
    seconds: 3.5,
    slots: [
      {
        name: 'picture',
        about: 'The screenshot the words come from',
        example: 'marketing/brand/shots/home-how-it-works-desktop.png',
        picture: true,
        max: 300
      },
      { name: 'title', about: 'The heading, two to five words', example: 'How it works', max: 34 },
      {
        name: 'text',
        about: 'The line under it',
        example: 'Tell Titan the job in plain words',
        optional: true,
        max: 80
      }
    ],
    html: (f) =>
      page(
        `.ws{flex-direction:row;align-items:center;gap:6vw;padding:9vmin 7vw 16vh}
        .wt{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:3vmin}
        .wt h2{font-size:10.5vmin}.wt p{font-size:4.8vmin}
        .wt i{display:block;width:14vmin;height:1vmin;border-radius:1vmin;background:var(--primary);transform-origin:0 50%}
        .wp{flex:0 0 36%;min-width:0;border-radius:calc(var(--radius) + .6vmin);overflow:hidden;box-shadow:0 3vmin 9vmin rgba(0,0,0,.5);background:#fff}
        .wp img{display:block;width:100%;max-height:52vh;object-fit:cover;object-position:0 0}
        @media (max-aspect-ratio:11/10){.ws{flex-direction:column;align-items:stretch;justify-content:center;gap:7vmin;padding:9vmin 8vw 20vh}.wt{flex:0 0 auto}.wp{flex:0 0 auto}.wp img{max-height:30vh}}`,
        `<div class="stage ws"><div class="wt"><h2>${f.text('title')}</h2><i></i>${f.text('text') ? `<p>${f.text('text')}</p>` : ''}</div><div class="wp"><img data-decor alt="The page these words are from" src="${f.image('picture')}"></div></div>`,
        `tl.from('.wt h2', { y: '4vmin', opacity: 0, duration: m.move, ease: 'expo.out' }, .1)
          .from('.wt i', { scaleX: 0, duration: m.move * .8 }, '>-0.25')
          .from('.wt p', { y: '2vmin', opacity: 0 }, '>-0.2')
          .fromTo('.wp', { rotation: 3, scale: .9, opacity: 0 }, { rotation: 0, scale: 1, opacity: 1, duration: m.move * 1.2, ease: 'expo.out' }, .25)
          .to('.wp', { scale: 1.04, duration: Math.max(.5, scene.seconds - 1.2), ease: 'none' }, '>')`
      )
  }
]
