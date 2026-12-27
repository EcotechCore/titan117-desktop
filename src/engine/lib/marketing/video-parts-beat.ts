/**
 * Parts that move on the music's beat (decisions §113 batch 6 and §114). A
 * scene is told when the beats fall in it (`scene.beats`: the music's, or two
 * a second when the video has none), and these parts change on them, so what
 * the eye sees and what the ear hears land together.
 *
 * Our own code on our own clock. The moves are rebuilt from ShotCraft's
 * recipe cards (Apache 2.0, SOURCES.md), named in `from`.
 */
import { page, type VideoPart } from './video-part-kit'

/**
 * What both scripts start from: the beats to change on. `hits(n)` picks n
 * moments from the scene's beats, the first at the scene's start, spread so
 * the last leaves a good hold before the scene ends. `pulse(t)` is 1 on a
 * beat and falls to 0 before the next.
 */
const BEATS = `
  const T = scene.seconds;
  const all = (scene.beats && scene.beats.length ? scene.beats : [0]).filter((b) => b < T - .05);
  const every = all.length > 1 ? all[1] - all[0] : .5;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const round = (v) => Math.round(v * 1000) / 1000;
  const hits = (n) => {
    // A change every beat is a strobe above about 110 a minute: then every second beat.
    let stride = every < .55 ? 2 : 1;
    while (stride > 1 && (n - 1) * stride * every > T * .72) stride--;
    while ((n - 1) * (stride + 1) * every <= T * .6) stride++;
    const from = all[0] > every * .5 ? 0 : all[0];
    return Array.from({ length: n }, (_, i) => (i === 0 ? 0 : round(from + i * stride * every)));
  };
  const pulse = (t) => {
    let last = -1;
    for (const b of all) if (b <= t + 1e-6) last = b;
    return last < 0 ? 0 : Math.pow(1 - clamp((t - last) / every), 3);
  };`

export const BEAT_PARTS: VideoPart[] = [
  {
    id: 'beat-list',
    group: 'words',
    from: 'beat-step-list-theme-cycle',
    name: 'List on the beat',
    about:
      'Three to five short lines in a column; on the beat the next one lights up large in the brand colour while the others stay dim, a counter stepping with it.',
    use: 'Several things said fast, one per beat: features, steps, reasons. Strongest with music.',
    tags: [
      'beat',
      'music',
      'rhythm',
      'list',
      'steps',
      'features',
      'fast',
      'count',
      'reasons',
      'sync'
    ],
    seconds: 4.5,
    slots: [
      {
        name: 'items',
        about: 'Three to five short lines, in the order they are said',
        example: ['Research', 'Writing', 'Design', 'Publishing'],
        list: true,
        max: 20,
        count: [3, 5]
      },
      {
        name: 'title',
        about: 'A few words over the list',
        example: 'One team does',
        optional: true,
        max: 28
      }
    ],
    html: (f) =>
      page(
        `.rows{display:flex;flex-direction:column;gap:1.6vmin}
        .row{display:flex;align-items:center;gap:3vmin;font-size:11vmin;font-weight:var(--heading-weight);letter-spacing:-.02em;line-height:1.14;color:#fff}
        .row i{flex:none;width:1.4vmin;height:10vmin;border-radius:1vmin;background:var(--primary)}
        .row b{font-weight:inherit;padding:.4vmin 2.4vmin;border-radius:calc(var(--radius) * .6)}
        .row.on b{background:var(--primary);color:var(--on-primary)}
        .count{position:absolute;right:9vw;bottom:8vmin;font-size:4.4vmin;font-weight:800;color:#fff;letter-spacing:.06em}
        @media (max-aspect-ratio:3/4){.row{font-size:9vmin}}`,
        `<main class="stage">${f.text('title') ? `<div class="kicker">${f.text('title')}</div>` : ''}<div class="rows">${f
          .list('items')
          .map((item) => `<div class="row"><i></i><b>${item}</b></div>`)
          .join('')}</div><div class="count" data-decor></div></main>`,
        `${BEATS}
        const rows = [...document.querySelectorAll('.row')], count = document.querySelector('.count');
        const at = hits(rows.length);
        scene.onFrame((t) => {
          let on = 0;
          at.forEach((a, i) => { if (t >= a - 1e-6) on = i; });
          const since = t - at[on];
          rows.forEach((row, i) => {
            const mine = i === on;
            row.classList.toggle('on', mine);
            // The lit line jumps forward and settles; the others wait, dim.
            const hop = mine ? Math.pow(1 - clamp(since / .22), 2) : 0;
            row.style.opacity = mine ? 1 : i < on ? .5 : .28;
            row.style.transform = 'translateX(' + round((mine ? 2.2 : 0) + hop * 2.4) + 'vmin)';
            row.firstChild.style.opacity = mine ? 1 : 0;
          });
          count.textContent = (on + 1) + ' / ' + rows.length;
        });`
      )
  },
  {
    id: 'beat-words',
    group: 'words',
    from: 'type-rhythm-sync',
    name: 'Words on the beat',
    about:
      'Three to five words, one at a time, each filling the frame and cut to the next on the beat; the last one stays and its ground pulses with the music.',
    use: 'A line that should hit like a drum: three or four words, one per beat. Strongest with music.',
    tags: ['beat', 'music', 'rhythm', 'words', 'cut', 'punch', 'fast', 'slam', 'impact', 'sync'],
    seconds: 4,
    slots: [
      {
        name: 'words',
        about: 'Three to five words or very short phrases, the strongest last',
        example: ['Plan.', 'Write.', 'Design.', 'All of it.'],
        list: true,
        max: 12,
        count: [3, 5]
      },
      {
        name: 'text',
        about: 'A smaller line under the last word',
        example: 'One team, on your laptop',
        optional: true,
        max: 40
      }
    ],
    html: (f) => {
      const words = f.list('words')
      return page(
        `.stage{align-items:center;justify-content:center;text-align:center;padding:6vmin 5vw}
        .slot{display:grid;justify-items:center;align-items:center}
        .word{grid-area:1/1;font-weight:900;letter-spacing:-.03em;line-height:1.05;color:#fff;white-space:nowrap;opacity:0}
        .word.last{color:var(--on-primary);background:var(--primary);padding:.06em .3em;border-radius:calc(var(--radius) * .8)}
        .ring{position:absolute;left:50%;top:50%;width:70vmin;height:70vmin;margin:-35vmin;border-radius:50%;border:1vmin solid var(--primary);opacity:0}
        .under{opacity:0}`,
        `<main class="stage"><div class="ring" data-decor></div><div class="slot">${words
          .map(
            (word, i) =>
              `<div class="word${i === words.length - 1 ? ' last' : ''}" style="font-size:min(24vmin, ${Math.round(118 / Math.max(4, word.length * 0.62 + 1.2))}vw)">${word}</div>`
          )
          .join('')}</div>${f.text('text') ? `<p class="under">${f.text('text')}</p>` : ''}</main>`,
        `${BEATS}
        const words = [...document.querySelectorAll('.word')], ring = document.querySelector('.ring'), under = document.querySelector('.under');
        const at = hits(words.length), last = at[at.length - 1];
        scene.onFrame((t) => {
          let on = 0;
          at.forEach((a, i) => { if (t >= a - 1e-6) on = i; });
          const since = t - at[on];
          words.forEach((word, i) => {
            word.style.opacity = i === on ? 1 : 0;
            // Each lands a touch large and is still within a tenth of a second.
            const land = i === on ? Math.pow(1 - clamp(since / .12), 2) : 0;
            word.style.transform = 'scale(' + round(1 + land * .14) + ')';
          });
          // Once the last word is up, a ring opens from it on every beat.
          const p = t >= last ? pulse(t) : 0;
          ring.style.opacity = round(p * .55);
          ring.style.transform = 'scale(' + round(1.45 - p * .45) + ')';
          if (under) under.style.opacity = round(clamp((t - last - .25) / .25));
        });`
      )
    }
  }
]
