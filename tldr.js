// TL;DR landing page: demos, reveals and the sticky tour. Strings come from the page (data-*),
// so English and Chinese share this file. site.js swaps <main> on a language change: init() reruns.
(() => {
  const R = document.documentElement, main = document.querySelector('main.landing');
  if (!main) return;
  R.classList.add('tl-ready');
  const $ = (s, el = main) => el.querySelector(s), $$ = (s, el = main) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 900px)');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const fill = (tpl, n) => tpl.replace('%d', n).replace('%s', n);
  const plural = (el, n) => fill(n === 1 ? el.dataset.one : el.dataset.many, n);
  let paused = R.classList.contains('motion-paused'), step = -1, ticking = false, ios = [], cross = [50, 50];
  const calm = () => paused || reduce.matches;

  function applyMotion() {
    R.classList.toggle('motion-paused', paused);
    R.classList.toggle('calm', calm());
    R.classList.toggle('frames-on', !calm());
    $('.motion-btn')?.setAttribute('aria-pressed', paused);
    if (calm()) $$('.rot > span').forEach((s, i) => { s.classList.toggle('on', !i); s.classList.remove('out'); });
    layout();
  }

  // Framed pages: each .fr section is a scroll track whose .fr-st stage is pinned (CSS). Here: which pages
  // fit (.tall otherwise), the fade of each page (--o), the tour step, the lit sentence, the page dots.
  // Sideways pages (viewport heights of scroll): the title stays for dwell, the swap to the panel takes swap,
  // then the time-lapse steps through its days in tl.
  const HZ = { dwell: .25, swap: .45, tl: .35 };
  let geo = [], pages = [], VH = 1, OV = 1, bgNow = '', curPage = -1, revs = [], secsNow = -1;
  const pinned = el => !!el && el.classList.contains('fr') && !el.classList.contains('tall') && R.classList.contains('frames-on');
  function layout() {
    const on = R.classList.contains('frames-on'), frs = $$('.fr');
    frs.forEach(f => f.classList.remove('tall', 'off', 'dim', 'lifts'));
    lift = 0;
    editors.forEach(ed => { if (ed.size()) ed.render(); });
    if (on) {
      const stage = $('.stage.fr');
      if (stage) stage.style.setProperty('--cap-h', Math.max(...$$('.step .cap', stage).map(c => c.offsetHeight)) + 'px');
      frs.forEach(f => {
        // The hero always pins: what doesn't fit rises out of the way as the scroll starts.
        if (f.classList.contains('hero')) { heroLift(f); return; }
        // The check-in's two slides are each one screen (the panel scrolls inside itself).
        if (f.classList.contains('hz')) return;
        const st = $('.fr-st', f), cs = getComputedStyle(st), kids = [...st.children].flatMap(k => getComputedStyle(k).display === 'contents' ? [...k.children] : [k]).filter(k => k.offsetParent);
        if (!kids.length) return;
        const rs = kids.map(k => k.getBoundingClientRect());
        const h = Math.max(...rs.map(r => r.bottom)) - Math.min(...rs.map(r => r.top));
        if (h > st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) + 2) f.classList.add('tall');
      });
    }
    geo = frs.map(el => ({ el, tour: el.classList.contains('stage'), grow: el.classList.contains('grow'), hero: el.classList.contains('hero'), cmp: el.id === 'compare', hz: el.classList.contains('hz') }));
    // Reveals outside pinned pages fade in with the scroll (--rv), staggered by their --i.
    revs = $$('.reveal').map(el => ({ el, i: +(el.style.getPropertyValue('--i') || 0), fr: el.closest('.fr'), v: -1 }));
    geo.forEach(g => { g.pin = pinned(g.el); g.prev = g.pin && pinned(g.el.previousElementSibling); g.next = g.pin && pinned(g.el.nextElementSibling); });
    const first = geo.find(g => g.pin);
    VH = first ? $('.fr-st', first.el).offsetHeight : innerHeight; OV = VH * .6;
    pages = [];
    geo.forEach((g, gi) => {
      if (!g.pin) return;
      if (g.tour) $$('.step', g.el).forEach((s, i) => pages.push({ gi, step: i, label: $('.kicker', s)?.textContent.trim() }));
      else pages.push({ gi, step: -1, label: ($('.kicker', g.el) || $('.eyebrow', g.el) || $('h1, h2', g.el))?.textContent.trim() });
    });
    dots();
    step = -1; curPage = -2; onScroll();
  }
  function dots() {
    let nav = document.querySelector('.fr-dots');
    if (!nav) { nav = document.createElement('nav'); nav.className = 'fr-dots'; document.body.append(nav); }
    nav.setAttribute('aria-label', R.lang.startsWith('zh') ? '页面' : 'Pages');
    nav.innerHTML = pages.map((p, i) => `<button type="button" data-page="${i}" aria-label="${(p.label || '').replace(/"/g, '&quot;')}" title="${(p.label || '').replace(/"/g, '&quot;')}"></button>`).join('');
  }
  // Scroll position where a page sits fully shown.
  function settleAt(g, s = -1) {
    const r = g.el.getBoundingClientRect(), L = r.height - VH, a0 = g.prev ? OV : 0, span = L - a0 - (g.next ? OV : 0);
    let a = g.prev ? a0 + span / 2 : 0;
    if (g.tour) a = a0 + (Math.max(0, s) + .5) / 4 * span;
    if (g.grow) a = a0 + span;
    // Sideways pages: the title slide (s < 1) or the panel (s = 1, after the time-lapse has played).
    if (g.hz) a = s === 1 ? L - (g.next ? OV : 0) - VH * .05 : OV + VH * HZ.dwell / 2;
    return r.top + scrollY + a;
  }
  function go(top, instant) { scrollTo({ top, behavior: instant || calm() ? 'instant' : 'smooth' }); }

  // Scroll: one rAF-throttled handler. Reads first, then writes.
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const vh = innerHeight;
      let best = null, bo = 0;
      // Page changes (round 5): the outgoing page moves up while it fades out (u: 0 → 1 over the first 60 %
      // of the overlap), then the incoming one moves up into place as it fades in (v: 0 → 1 over the last
      // 60 %). A page with sideways slides (.hz) enters sideways instead. vis: how much of the page is shown.
      const D = VH * .12;
      const st = geo.map(g => {
        const r = g.el.getBoundingClientRect();
        if (!g.pin) return { r, o: 1, vis: 1, ty: 0 };
        const a = -r.top, L = r.height - VH;
        const tin = g.prev ? clamp(a / OV) : 1, u = g.next ? clamp((1 - clamp((L - a) / OV)) / .6) : 0;
        const v = g.hz ? 1 : clamp((tin - .4) / .6);
        const o = Math.min(v, 1 - u), vis = Math.min(g.hz ? (g.prev ? tin : a >= 0 ? 1 : 0) : v, 1 - u);
        const ty = v < 1 ? (1 - v) ** 3 * D : -u * u * D;
        if (vis > bo && r.top <= vh / 2 && r.bottom >= vh / 2) { bo = vis; best = g; }
        return { r, o, vis, ty, a, L, u };
      });
      const bgs = $$('section[data-bg]').map(s => [s, s.getBoundingClientRect()]);
      // The facts ticker sits fixed at the top while Privacy and Price are on screen: it drops down as
      // Privacy arrives and goes back up as the ending comes in (that part follows the scroll); its facts
      // slide sideways on their own timer (CSS animation, round 5).
      const on = R.classList.contains('frames-on');
      const mq = $('.mq'), mr = mq && on ? mq.parentElement.getBoundingClientRect() : null;
      const pi = geo.findIndex(x => x.el.id === 'plans'), pg = geo[pi];
      const mOut = !mr ? 0 : pg?.pin && pg.next ? clamp(st[pi].u / .5) : clamp((vh * .98 - ($('#plans') || mq.parentElement).getBoundingClientRect().bottom) / (vh * .12));
      // Everything else that moves follows the scroll as well (no timers): reveals, the privacy ticks,
      // the routine timer.
      const rv = on ? revs.filter(x => !pinned(x.fr)).map(x => [x, x.el.getBoundingClientRect().top]) : [];
      const pv = $('.pv'), pvr = pv && on ? pv.getBoundingClientRect() : null;
      const rt = $('.rt'), cr = rt && on ? rt.closest('.chaps')?.getBoundingClientRect() : null;
      geo.forEach((g, i) => {
        const { r, o, vis, ty, a, L } = st[i];
        if (g.hz) {
          // Daily check-in and Before and after: two horizontal entrances driven by the vertical scroll.
          // The title slides in from the right, stays, then slides out to the left while the panel slides
          // in from the right; the panel stays until the next page takes over.
          let ax = 0, bx = 0;
          if (g.pin) {
            const inA = clamp(a / OV), sw = clamp((a - OV - VH * HZ.dwell) / (VH * HZ.swap));
            ax = 1 - inA - sw; bx = 1 - sw;
          }
          g.el.style.setProperty('--ax', ax.toFixed(4)); g.el.style.setProperty('--bx', bx.toFixed(4));
          g.el.classList.toggle('hz-b', g.pin && bx < .5);
          // Round 6: until the panel is all the way in, wheel and touch scroll the page (not the panel's own
          // list), so a swap can't stall half way with the panel hanging off the edge.
          g.el.classList.toggle('hz-mv', g.pin && bx > .01 && bx < 1);
        }
        if (g.pin) {
          g.el.style.setProperty('--o', o.toFixed(3));
          g.el.style.setProperty('--ty', ty.toFixed(1) + 'px');
          g.el.classList.toggle('off', o < .002);
          g.el.classList.toggle('dim', vis < .5);
        } else { g.el.style.removeProperty('--o'); g.el.style.removeProperty('--ty'); }
        if (g.tour) {
          // Steps cross-fade by scroll position: step k is fully shown around pos = k, half way between two
          // steps both are half shown. Scrolling back plays it backwards.
          let s = 4, pos = 0;
          if (g.pin) { const a0 = g.prev ? OV : 0; pos = clamp((a - a0) / (L - a0 - (g.next ? OV : 0)) * 4 - .5, 0, 3); s = Math.round(pos); }
          // --sp: how far step k has arrived (0 → 1 as it comes in); its calendar fills and chart draws by it.
          $$('.step', g.el).forEach((el, k) => {
            if (g.pin) {
              el.style.setProperty('--so', clamp(1.5 - 2 * Math.abs(pos - k)).toFixed(3));
              el.style.setProperty('--sp', clamp((pos - k + .7) / .7).toFixed(3));
            } else { el.style.removeProperty('--so'); el.style.removeProperty('--sp'); }
          });
          if (s !== step) {
            step = s;
            $$('.step', g.el).forEach((el, k) => el.classList.toggle('is-on', s === 4 || k === s));
          }
        }
        if (g.hero) heroSeq(calm() ? 0 : g.pin ? clamp(a / (L - (g.next ? OV : 0))) : clamp(-r.top / Math.max(1, r.height - vh)));
        // The time-lapse steps day by day over a short stretch of scroll right after its panel lands.
        if (g.cmp && !calm()) tlSeq(g.pin ? clamp((a - OV - VH * (HZ.dwell + HZ.swap)) / (VH * HZ.tl)) : clamp((vh * .9 - r.top) / (vh * .6)));
        if (g.grow) {
          const words = $$('.lw', g.el);
          const p = calm() ? 1 : g.pin ? clamp((a - (g.prev ? OV : 0)) / (VH * .95)) : clamp((vh * .85 - r.top) / (vh * .55));
          words.forEach((w, k) => w.classList.toggle('lit', k < p * words.length));
          $$('[data-at]', g.el).forEach(el => {
            el.classList.toggle('lit', p >= +el.dataset.at);
            el.style.setProperty('--u', clamp((p - +el.dataset.at) / .08 + 1).toFixed(3));
          });
        }
      });
      rv.forEach(([x, top]) => {
        const v = +clamp((vh * .98 - top) / (vh * .22) - x.i * .3).toFixed(3);
        if (v !== x.v) { x.v = v; x.el.style.setProperty('--rv', v); }
      });
      if (pvr) pv.style.setProperty('--pv', clamp((vh * .92 - pvr.top) / (pvr.height * .7 + 1)).toFixed(3));
      if (cr) routine(clamp((vh * .9 - cr.top) / (cr.height * .55)));
      // Page dots and the page colour follow the most visible page.
      if (mq) {
        if (mr) {
          const peek = Math.min(clamp((vh * .85 - mr.top) / (vh * .12)), 1 - mOut);
          mq.style.setProperty('--my', ((peek - 1) * 105).toFixed(2) + '%');
          mq.classList.toggle('mq-off', peek <= 0);
        } else { mq.style.removeProperty('--my'); mq.classList.remove('mq-off'); }
      }
      baKick();
      let page = -1;
      if (best && bo >= .5) { const gi = geo.indexOf(best); page = pages.findIndex(p => p.gi === gi && (p.step < 0 || p.step === step)); }
      const nav = document.querySelector('.fr-dots');
      if (nav && page !== curPage) {
        curPage = page;
        nav.classList.toggle('show', page >= 0);
        [...nav.children].forEach((b, k) => b.setAttribute('aria-current', k === page));
      }
      let bg = best && bo >= .5 ? best.el.dataset.bg : '';
      if (!bg) for (const [s, r] of bgs) if (r.top <= vh / 2 && r.bottom >= vh / 2) bg = s.dataset.bg;
      if (bg && bg !== bgNow) { bgNow = bg; document.body.style.setProperty('--section-bg', `var(--sb-${bg})`); }
    });
  }

  // Tap sounds (SpeckLog's Soft click kit). Round 4 (2026-12-05), measured: the sounds started when the
  // click fired, i.e. when the button was RELEASED (a mouse click is held ~80-150 ms), the very first one
  // also waited for fetch + decode (and was dropped past 250 ms), and Safari got the AAC (.m4a) files, whose
  // decode keeps the encoder's priming silence at the start. Now: the small WAV files are fetched at load
  // (no AudioContext yet), decoded on the first press, and a mouse or pen press plays its sound on
  // pointerdown, like a key going down; the click then doesn't play it again. Touch keeps the click (a
  // finger that starts a scroll on a chip must not tick). Only taps and keys play sounds; failures stay silent.
  const SND = ['tap', 'mark', 'success', 'toggleOff'], bufs = {}, raw = {};
  let soundOn = true, ac = null, gain = null, decoding = null, pre = null, skipPlay = false;
  try { soundOn = localStorage.getItem('specklog-sound') !== 'off'; } catch {}
  const fetched = Promise.all(SND.map(n => fetch(`sounds/${n}.wav?v=1`)
    .then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); })
    .then(b => { raw[n] = b; }).catch(() => {})));
  function audio() {
    if (!soundOn) return null;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC({ latencyHint: 'interactive' }); gain = ac.createGain(); gain.gain.value = .35; gain.connect(ac.destination);
      }
      // Safari (round 6): an iPhone touch's pointerdown is not a user gesture there (touchend and click
      // are), so a context made on it stays suspended; every later gesture resumes it and plays one
      // silent sample, the WebKit unlock. 'interrupted' is iOS's state after a call or another app's audio.
      if (ac.state !== 'running') {
        ac.resume().catch(() => {});
        try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch {}
      }
      if (!decoding) decoding = fetched.then(() => Promise.all(SND.map(n => raw[n] && new Promise((ok, no) => ac.decodeAudioData(raw[n].slice(0), ok, no))
        .then(b => { bufs[n] = b; }).catch(() => {}))));
    } catch { return null; }
    return ac;
  }
  function play(name) {
    if (skipPlay) { skipPlay = false; return; }
    const a = audio(), b = bufs[name], t0 = performance.now();
    if (!a) return;
    // Only the very first press can find the buffers still decoding (a few ms for these WAVs).
    if (!b) { decoding?.then(() => { if (bufs[name] && performance.now() - t0 < 250) play(name); }); return; }
    try { const src = a.createBufferSource(); src.buffer = b; src.connect(gain); src.start(); } catch {}
  }
  function soundBtn() { $('.sound-btn')?.setAttribute('aria-pressed', soundOn); }
  addEventListener('pointerdown', () => { if (soundOn) audio(); }, { capture: true, passive: true });
  addEventListener('keydown', () => { if (soundOn) audio(); }, { capture: true });
  ['touchend', 'click'].forEach(ev => addEventListener(ev, () => { if (soundOn && ac?.state !== 'running') audio(); }, { capture: true, passive: true }));

  function init() {
    ios.forEach(o => o.disconnect());
    clearInterval(rotT); rotT = setInterval(rotTick, 2200);
    const reveal = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
    }), { rootMargin: '0px 0px -10% 0px' });
    const live = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-live', e.isIntersecting)));
    $$('.reveal').forEach(el => reveal.observe(el));
    $$('.live').forEach(el => live.observe(el));
    baLeg = null; baHold = 0; clearInterval(tlT);
    secsNow = -1;
    ios = [reveal, live];
    $('.motion-btn')?.setAttribute('aria-pressed', paused);
    soundBtn();
    // Calendar days: say the date and the spot count, not just the number.
    const card = $('.cal-day');
    if (card) $$('.cal-g button:not(.fut)').forEach(b => {
      const n = +b.dataset.n;
      b.setAttribute('aria-label', `${fill(card.dataset.date, b.textContent)}, ${n ? plural(card, n) : card.dataset.none}`);
    });
    edInit();
    heroInit();
    bgNow = '';
    layout();
    // A link straight to a framed page (specklog.com/#compare) lands where the page is fully shown.
    const g = location.hash && geo.find(x => x.pin && '#' + x.el.id === location.hash);
    if (g) requestAnimationFrame(() => go(settleAt(g), true));
  }

  // Before / after is the app's Compare Days Overlay: the later photo lies on the earlier one at the Blend
  // slider's strength (0 = only the earlier one, 100 = only the later one).
  function setBA(ba, x) {
    const i = $('input', ba);
    i.value = Math.round(x); ba.style.setProperty('--b', (x / 100).toFixed(3));
    i.setAttribute('aria-valuetext', fill(i.dataset.vt, i.value));
  }
  // Before / after (round 5): Blend fades on its own timer, earlier photo → later photo and back, holding
  // a moment at each end, while it is on screen. Moving the slider by hand holds the fade for 4 s, then it
  // carries on from where the hand left it. Calm / reduced motion: no fade, the slider only.
  const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  const BA_FADE = 2400, BA_REST = 900;
  let baRaf = 0, baLeg = null, baHold = 0;
  function baOn() {
    const ba = $('.ba');
    if (!ba || calm() || document.hidden || ba.closest('.fr.off')) return false;
    const r = ba.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  }
  function baKick() { if (!baRaf && baOn()) baRaf = requestAnimationFrame(baStep); }
  function baStep() {
    baRaf = 0;
    const ba = $('.ba');
    if (!baOn()) { baLeg = null; return; }
    const now = performance.now(), cur = +$('input', ba).value;
    if (now < baHold) baLeg = null;
    else {
      if (!baLeg) { const to = cur >= 50 ? 0 : 100; baLeg = { from: cur, to, t0: now, dur: BA_FADE * Math.abs(to - cur) / 100 }; }
      const p = baLeg.dur ? clamp((now - baLeg.t0) / baLeg.dur) : 1;
      setBA(ba, baLeg.from + (baLeg.to - baLeg.from) * ease(p));
      if (p >= 1) baLeg = { from: baLeg.to, to: 100 - baLeg.to, t0: now + BA_REST, dur: BA_FADE };
    }
    baRaf = requestAnimationFrame(baStep);
  }
  // The time-lapse follows the scroll (onScroll) until someone picks a day or presses Play.
  function tlSeq(p) {
    const tl = $('.tl');
    if (!tl || tl.dataset.touched) return;
    const f = Math.round(p * ($$('.tl-v > *', tl).length - 1));
    if (f !== +tl.dataset.f) { tl.dataset.f = f; frame(tl, f); }
  }
  // Play: the whole time-lapse, first day to last, on a timer (about 1.6 s), like the app's player.
  let tlT = 0;
  function tlPlay(tl) {
    clearInterval(tlT);
    const n = $$('.tl-v > *', tl).length;
    let f = 0;
    tl.dataset.touched = '1'; frame(tl, 0);
    tlT = setInterval(() => { f++; frame(tl, f); if (f >= n - 1) clearInterval(tlT); }, 105);
  }
  // The routine card's step timer counts down as the chapters scroll by.
  function routine(p) {
    const rt = $('.rt'), secs = Math.max(1, Math.round(90 * (1 - p)));
    if (!rt || secs === secsNow) return;
    secsNow = secs;
    const tm = $('.rt-tm', rt);
    tm.textContent = fill(tm.dataset.tpl, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
    rt.style.setProperty('--rt', `${(90 - secs) / .9}%`);
  }

  // Stickers: shared by the hero photo and the editor.
  function addMark(layer, x, y, kind, max) {
    while (layer.children.length >= max) layer.firstElementChild.remove();
    layer.insertAdjacentHTML('beforeend', `<svg class="mk new" data-k="${kind}" viewBox="-12 -12 24 24" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%"><use href="#k-${kind}"/></svg>`);
  }
  const pos = (el, e) => {
    const r = el.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width * 100, 4, 96), clamp((e.clientY - r.top) / r.height * 100, 4, 96)];
  };
  // Mark spots editor, copied from the app (Views/Markup/MarkupEditorView + MarkupRenderer): one sticker
  // style for every mark (Star, Box, Flower, Lucky star, Fish, Heart); Pen paints an area that reveals the
  // style's pattern; a sticker tap drops a 30 pt mark (a drag draws one), which is then selected: drag to
  // move, turn handle above, resize from the corner, move handle below (two fingers or the wheel: turn and
  // size); Erase removes the marks it touches; Pan drags the photo when zoomed in (pinch or wheel zooms).
  // Marks are see-through (the app's default 50% opacity). Severe marks are red and count as Large / painful.
  const W = 360, H = 476, VIEW = 390;   // photo pixels; VIEW = the app's photo width in points
  const OPACITY = .5;
  const rgb = (r, g, b, a = 1) => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
  const STY = {
    star: { fill: [1, .78, .1], edge: [.82, .33, 0], pen: [1, .66, 0], penEdge: [.88, .42, .06] },
    box: { fill: [.38, .70, .50], edge: [.2, .45, .3], pen: [.38, .70, .50], penEdge: [.2, .45, .3] },
    flower: { fill: [1, .42, .62], edge: [.72, 0, .3], pen: [1, .22, .52], penEdge: [.8, .12, .38] },
    luckyStar: { fill: [.45, .75, 1], edge: [.05, .36, .78], pen: [.2, .6, 1], penEdge: [.13, .45, .85] },
    fish: { fill: [.3, .85, .78], edge: [0, .45, .45], pen: [0, .75, .7], penEdge: [.05, .55, .53] },
    heart: { fill: [.74, .56, 1], edge: [.42, .16, .76], pen: [.62, .38, 1], penEdge: [.5, .26, .82] },
  };
  const SEV = { fill: [.93, .07, .12], edge: [.47, .02, .06] };
  // Unit shapes (0…1, y down), as in MarkupRenderer.
  const UNIT = (() => {
    const star = [];
    [[1, 0, Math.PI], [1, 1, -Math.PI / 2], [0, 1, 0], [0, 0, Math.PI / 2]].forEach(([cx, cy, s]) => {
      for (let k = 0; k <= 16; k++) { const t = s - k / 16 * Math.PI / 2; star.push([cx + .5 * Math.cos(t), cy + .5 * Math.sin(t)]); }
    });
    const petals = [];
    for (let k = 0; k < 96; k++) {
      const t = k / 96 * 2 * Math.PI, r = .5 * Math.max(...[-Math.PI / 2, 0, Math.PI / 2, Math.PI].map(f => Math.cos(t - f)));
      petals.push([.5 + r * Math.cos(t), .5 + r * Math.sin(t)]);
    }
    const lucky = [];
    for (let k = 0; k < 10; k++) { const r = k % 2 ? .2 : .5, t = -Math.PI / 2 + k * Math.PI / 5; lucky.push([.5 + r * Math.cos(t), .548 + r * Math.sin(t)]); }
    const poly = pts => 'M' + pts.map(p => p.map(v => v.toFixed(4)).join(' ')).join('L') + 'Z';
    return {
      star: poly(star), flower: poly(petals), luckyStar: poly(lucky),
      fish: 'M.04 .5C.16 .18 .5 .16 .7 .42L.96 .22L.87 .5L.96 .78L.7 .58C.5 .84 .16 .82 .04 .5Z',
      heart: 'M.5 .92C.2 .7 .04 .58 .04 .38C.04 .08 .42 .04 .5 .24C.58 .04 .96 .08 .96 .38C.96 .58 .8 .7 .5 .92Z',
      box: 'M0 0H1V1H0Z',
    };
  })();
  const P2D = {}; Object.keys(UNIT).forEach(k => { P2D[k] = new Path2D(UNIT[k]); });
  const EYE = new Path2D('M.27 .44A.04 .04 0 1 1 .19 .44A.04 .04 0 1 1 .27 .44Z');
  const colors = (style, sev) => sev ? { fill: SEV.fill, edge: SEV.edge, pen: SEV.fill, penEdge: SEV.edge } : STY[style];
  // One sticker in a canvas whose 1 unit = 1 photo pixel times K.
  function drawSticker(ctx, style, cx, cy, side, angle, sev, edgeW, fillA = OPACITY) {
    const c = colors(style, sev);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); ctx.translate(-side / 2, -side / 2); ctx.scale(side, side);
    if (fillA > 0) { ctx.fillStyle = rgb(...c.fill, fillA); ctx.fill(P2D[style]); }
    ctx.lineWidth = edgeW / side; ctx.lineJoin = 'round'; ctx.strokeStyle = rgb(...c.edge); ctx.stroke(P2D[style]);
    if (style === 'fish') { ctx.fillStyle = rgb(...c.edge); ctx.fill(EYE); }
    ctx.restore();
  }
  // All marks of one photo: pen areas (per severity: tint + the style's motif outlines, revealed only where
  // painted, and a thin ring outside), then stickers. Cheap by design (2026-12-05): the pattern is rendered
  // once per style, severity and size (cached); the painted area lives in mask canvases that a pen move only
  // adds its new segment to; a frame is then a few whole-canvas blits (pattern destination-in mask).
  const PAT = new Map();
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const edgeW = K => Math.max(1, Math.min(2.5, VIEW / 150)) * W / VIEW * K;
  function pattern(style, sev, w, h) {
    const key = `${style}|${sev}|${w}|${h}`;
    let c = PAT.get(key);
    if (c) return c;
    if (PAT.size > 24) PAT.clear();
    c = canvas(w, h);
    const x = c.getContext('2d'), K = w / W;
    x.fillStyle = rgb(...colors(style, sev).pen, OPACITY); x.fillRect(0, 0, w, h);
    if (style !== 'box') {
      const cell = Math.max(5, W * .032) * K, motif = cell * .87, ew = Math.max(.6, motif / 15);
      for (let row = 0; row * cell < h + cell; row++) {
        const shift = row % 2 ? cell / 2 : 0;
        for (let col = -1; col * cell < w + cell; col++) drawSticker(x, style, shift + (col + .5) * cell, (row + .5) * cell, motif, 0, sev, ew, 0);
      }
    }
    PAT.set(key, c);
    return c;
  }
  // m: painted area per severity; o: the same strokes widened by the ring; t: scratch for compositing.
  const layers = (w, h) => ({ w, h, m: [canvas(w, h), canvas(w, h)], o: [canvas(w, h), canvas(w, h)], t: canvas(w, h), has: [0, 0] });
  // Adds pen p to its masks from point `from` on (0 = the whole stroke). Round caps make the segments join
  // exactly like one stroke.
  function strokePen(L, p, from) {
    const K = L.w / W, s = p.sev ? 1 : 0, e = edgeW(K);
    L.has[s] = 1;
    [[L.m[s], 0], [L.o[s], e * 2]].forEach(([c, extra]) => {
      const x = c.getContext('2d'), a = p.pts[Math.max(0, from - 1)];
      x.lineWidth = p.w * W * K + extra; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#000';
      x.beginPath(); x.moveTo(a[0] * W * K, a[1] * H * K);
      if (p.pts.length < 2) x.lineTo(a[0] * W * K + .1, a[1] * H * K);
      for (let i = Math.max(1, from); i < p.pts.length; i++) x.lineTo(p.pts[i][0] * W * K, p.pts[i][1] * H * K);
      x.stroke();
    });
  }
  function rebuild(L, marks) {
    [...L.m, ...L.o].forEach(c => c.getContext('2d').clearRect(0, 0, L.w, L.h));
    L.has = [0, 0];
    marks.forEach(m => { if (m.t === 'pen') strokePen(L, m, 0); });
  }
  function compose(cv, L, marks, style) {
    const ctx = cv.getContext('2d'), t = L.t.getContext('2d'), K = L.w / W;
    ctx.clearRect(0, 0, L.w, L.h);
    [0, 1].forEach(s => {
      if (!L.has[s]) return;
      t.globalCompositeOperation = 'copy'; t.drawImage(pattern(style, s, L.w, L.h), 0, 0);
      t.globalCompositeOperation = 'destination-in'; t.drawImage(L.m[s], 0, 0);
      ctx.drawImage(L.t, 0, 0);
      t.globalCompositeOperation = 'copy'; t.drawImage(L.o[s], 0, 0);
      t.globalCompositeOperation = 'source-in'; t.fillStyle = rgb(...colors(style, s).penEdge); t.fillRect(0, 0, L.w, L.h);
      t.globalCompositeOperation = 'destination-out'; t.drawImage(L.m[s], 0, 0);
      ctx.drawImage(L.t, 0, 0);
    });
    t.globalCompositeOperation = 'source-over';
    marks.forEach(m => { if (m.t === 'stk') drawSticker(ctx, style, m.x * W * K, m.y * H * K, m.s * W * K, m.a || 0, m.sev, edgeW(K)); });
  }
  let shared = null;
  function paintMarks(cv, marks, style) {
    if (!shared || shared.w !== cv.width || shared.h !== cv.height) shared = layers(cv.width, cv.height);
    rebuild(shared, marks); compose(cv, shared, marks, style);
  }
  // A default set of marks for a photo (seeded, so each card always gets the same ones).
  function sampleMarks(seed) {
    let n = seed * 9301 + 49297;
    const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
    const out = [], k = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < k; i++) out.push({ t: 'stk', x: .33 + rnd() * .34, y: .5 + rnd() * .25, s: .075 + rnd() * .03, a: (rnd() - .5) * .8, sev: i === 0 && rnd() < .4 ? 1 : 0 });
    out.push({ t: 'pen', w: 16 / VIEW, sev: 0, pts: [[.6 + rnd() * .05, .62], [.64, .64 + rnd() * .03], [.67, .66]] });
    return out;
  }
  // The selected sticker's three knobs carry the app's SF Symbols: arrow.clockwise (turn),
  // arrow.up.left.and.arrow.down.right (resize), arrow.up.and.down.and.arrow.left.and.right (move).
  const KNOB = {
    rot: '<path d="M18.6 12.8A6.7 6.7 0 1 1 16.4 7.3"/><path d="M17.4 3.4v4.5h-4.5"/>',
    size: '<path d="M5.5 5.5 18.5 18.5M5.5 11V5.5H11M18.5 13v5.5H13"/>',
    move: '<path d="M12 3.5v17M3.5 12h17M9.3 6.2 12 3.5l2.7 2.7M9.3 17.8l2.7 2.7 2.7-2.7M6.2 9.3 3.5 12l2.7 2.7M17.8 9.3l2.7 2.7-2.7 2.7"/>',
  };
  // One sticker style for every editor and every marked photo on the page (Star by default, like the app).
  // Marks keep only where they are and their shape; this choice draws them, live.
  let curStyle = 'star';
  const iconSVG = style => `<svg viewBox="-.08 -.08 1.16 1.16" aria-hidden="true"><path d="${UNIT[style]}" fill="${rgb(...STY[style].fill, OPACITY)}" stroke="${rgb(...STY[style].edge)}" stroke-width=".07" stroke-linejoin="round"/>${style === 'fish' ? `<circle cx=".23" cy=".44" r=".05" fill="${rgb(...STY.fish.edge)}"/>` : ''}</svg>`;

  // One editor per .ed-root (the hero's compact one and the full one in Spot marks).
  const editors = new Map();
  function makeEditor(root) {
    const view = $('.ed-view', root), move = $('.ed-move', view), cv = $('canvas', view), sel = $('.ed-sel', view);
    const E = { marks: [], undo: [], redo: [], tool: 'pen', size: 16, style: curStyle, selId: 0, zoom: 1, pan: [0, 0], cross: [.5, .5], ghost: null, act: null, ptrs: new Map(), id: 1, q: [], raf: 0, r: null, vr: null, L: null };
    // Canvas pixels follow the shown size, with the device pixel ratio capped at 2.
    function size() {
      const w = Math.round(clamp(move.clientWidth * Math.min(2, devicePixelRatio || 1), W, W * 1.8));
      if (E.L && w === cv.width) return false;
      cv.width = w; cv.height = Math.round(w * H / W); E.L = layers(cv.width, cv.height);
      return true;
    }
    size();
    const sevNow = () => $('[data-sev="1"]', root)?.getAttribute('aria-pressed') === 'true' ? 1 : 0;
    // During a gesture the photo's box is read once (pointerdown), never per move.
    const box = () => E.r || move.getBoundingClientRect();
    const norm = e => { const r = box(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const px = () => box().width / W;   // screen px per photo px
    const snap = () => { E.undo.push(JSON.stringify(E.marks)); E.redo = []; E.touched = true; };
    const selected = () => E.marks.find(m => m.id === E.selId);
    const shown = () => E.marks.length ? E.marks : E.ghost || [];
    function paint() { rebuild(E.L, shown()); compose(cv, E.L, shown(), E.style); }
    function render() { paint(); ui(); }
    function ui() {
      // Selection outline and handles, turned with the sticker.
      const s = selected();
      sel.hidden = !s;
      if (s) {
        const r = box(), v = E.vr || view.getBoundingClientRect(), side = s.s * r.width;
        // App geometry: 26 pt knobs, the turn and move knobs 30 pt off the box on stems (scaled to the photo).
        const pt = r.width / VIEW;
        Object.assign(sel.style, { left: `${r.left - v.left + s.x * r.width}px`, top: `${r.top - v.top + s.y * r.height}px`, width: `${side}px`, height: `${side}px`, transform: `translate(-50%, -50%) rotate(${s.a || 0}rad)` });
        sel.style.setProperty('--k', `${clamp(26 * pt, 22, 30).toFixed(1)}px`);
        sel.style.setProperty('--g', `${Math.max(22, 30 * pt).toFixed(1)}px`);
      }
      const marks = E.marks, big = marks.filter(m => m.sev).length, small = marks.length - big;
      const cnt = $('.count', root); if (cnt) cnt.textContent = plural(cnt, marks.length);
      api.onChange?.(marks, big, small);
      $$('[data-act=undo]', root).forEach(b => { b.disabled = !E.undo.length; });
      $$('[data-act=redo]', root).forEach(b => { b.disabled = !E.redo.length; });
      $$('[data-act=clear]', root).forEach(b => { b.disabled = !marks.length; });
      hint();
    }
    function hint() {
      const h = $('.hint', root);
      if (!h) return;
      const name = $(`[data-sty="${E.style}"]`, root)?.dataset.name || E.style;
      const t = E.tool === 'pen' ? (E.style === 'box' ? h.dataset.penBox : h.dataset.pen)
        : E.tool === 'sticker' ? (E.selId ? h.dataset.sel : fill(h.dataset.sticker, name.toLowerCase()))
        : h.dataset[E.tool];
      $('.h-t', h).textContent = t;
      // Round 6: Spot marks keeps the hint off the page; it stays the photo's description and hover tip.
      if (h.classList.contains('hint-q')) view.title = t;
    }
    function setTool(t) {
      E.tool = t; view.dataset.tool = t;
      if (t !== 'sticker') E.selId = 0;
      $$('.tool[data-tool]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t));
      render();
    }
    function setStyle(s) {
      E.style = s;
      $$('.stk-i, .stk-pick .sty', root).forEach(i => { i.innerHTML = iconSVG(s).replace(/^<svg[^>]*>|<\/svg>$/g, ''); });
      const name = $(`[data-sty="${s}"]`, root)?.dataset.name;
      if (name) $$('.stk-n', root).forEach(n => { n.textContent = name; });
      $$('[data-sty]', root).forEach(b => b.setAttribute('aria-checked', b.dataset.sty === s));
      render();
    }
    function applyZoom() {
      const lim = (E.zoom - 1) / 2 * 100;
      E.pan = E.pan.map(v => clamp(v, -lim, lim));
      move.style.transform = E.zoom > 1 ? `translate(${E.pan[0]}%, ${E.pan[1]}%) scale(${E.zoom})` : '';
      render();
    }
    const hitSticker = p => [...E.marks].reverse().find(m => {
      if (m.t !== 'stk') return false;
      const dx = (p[0] - m.x) * W, dy = (p[1] - m.y) * H, a = -(m.a || 0);
      const rx = dx * Math.cos(a) - dy * Math.sin(a), ry = dx * Math.sin(a) + dy * Math.cos(a), h = m.s * W / 2 + 4 / px();
      return Math.abs(rx) <= h && Math.abs(ry) <= h;
    });
    function eraseAt(p) {
      const reach = 10 / px();
      const n = E.marks.length;
      E.marks = E.marks.filter(m => m.t === 'stk'
        ? Math.hypot((p[0] - m.x) * W, (p[1] - m.y) * H) > m.s * W / 2 + reach
        : !m.pts.some(q => Math.hypot((p[0] - q[0]) * W, (p[1] - q[1]) * H) < m.w * W / 2 + reach));
      return n !== E.marks.length;
    }
    function down(e) {
      if (e.button > 0) return;
      $$('.stk-menu', root).forEach(m => m.setAttribute('hidden', ''));
      try { view.setPointerCapture(e.pointerId); } catch {}
      E.ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      E.r = move.getBoundingClientRect(); E.vr = view.getBoundingClientRect();
      if (E.ptrs.size === 2) { twoStart(); return; }
      const p = norm(e), h = e.target.closest('.ed-sel [data-h]')?.dataset.h, s = selected();
      if (E.tool === 'pan') { E.act = { k: 'pan', x: e.clientX, y: e.clientY, p: [...E.pan] }; view.classList.add('grabbing'); return; }
      if (E.tool === 'sticker') {
        if (h && s) {
          snap();
          E.act = h === 'rot' ? { k: 'rot', a0: s.a || 0, t0: Math.atan2((p[1] - s.y) * H, (p[0] - s.x) * W) }
            : h === 'size' ? { k: 'size' } : { k: 'move', p0: p, x0: s.x, y0: s.y };
          return;
        }
        const hit = hitSticker(p);
        if (hit) { E.selId = hit.id; snap(); E.act = { k: 'move', p0: p, x0: hit.x, y0: hit.y, tap: true }; render(); return; }
        E.act = { k: 'draw', p0: p }; return;
      }
      if (E.tool === 'erase') { snap(); E.act = { k: 'erase', hit: eraseAt(p) }; if (E.act.hit) render(); return; }
      snap();
      E.act = { k: 'pen', m: { id: E.id++, t: 'pen', w: E.size / VIEW, sev: sevNow(), pts: [p] } };
      E.marks.push(E.act.m); render();
    }
    // Pointer moves only queue points (all coalesced ones for the pen); one frame then draws them.
    function moveEv(e) {
      if (E.ptrs.has(e.pointerId)) E.ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (!E.two && !E.act) return;
      if (E.act?.k === 'pen') {
        const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        (list.length ? list : [e]).forEach(c => E.q.push(norm(c)));
      } else E.last = { clientX: e.clientX, clientY: e.clientY };
      if (!E.raf) E.raf = requestAnimationFrame(flush);
    }
    function flush() {
      E.raf = 0;
      if (E.two) { twoMove(); return; }
      const a = E.act;
      if (!a) { E.q.length = 0; return; }
      if (a.k === 'pen') {
        const m = a.m, n0 = m.pts.length;
        E.q.forEach(p => { const q = m.pts[m.pts.length - 1]; if (Math.hypot((p[0] - q[0]) * W, (p[1] - q[1]) * H) > 1.5) m.pts.push(p); });
        E.q.length = 0;
        if (m.pts.length > n0) { strokePen(E.L, m, n0); compose(cv, E.L, shown(), E.style); }
        return;
      }
      const e = E.last;
      if (!e) return;
      E.last = null;
      const p = norm(e), s = selected();
      if (a.k === 'pan') {
        const r = E.vr || view.getBoundingClientRect();
        E.pan = [a.p[0] + (e.clientX - a.x) / r.width * 100, a.p[1] + (e.clientY - a.y) / r.height * 100]; applyZoom();
      } else if (a.k === 'erase') { if (eraseAt(p)) { a.hit = true; render(); } }
      else if (a.k === 'move' && s) {
        if (a.tap && Math.hypot((p[0] - a.p0[0]) * W, (p[1] - a.p0[1]) * H) * px() < 4) return;
        a.tap = false; s.x = clamp(a.x0 + p[0] - a.p0[0]); s.y = clamp(a.y0 + p[1] - a.p0[1]); render();
      } else if (a.k === 'rot' && s) {
        let ang = a.a0 + Math.atan2((p[1] - s.y) * H, (p[0] - s.x) * W) - a.t0;
        const st = Math.PI / 4, near = Math.round(ang / st) * st;
        if (Math.abs(ang - near) < .07) ang = near;
        s.a = Math.atan2(Math.sin(ang), Math.cos(ang)); render();
      } else if (a.k === 'size' && s) {
        const dx = (p[0] - s.x) * W, dy = (p[1] - s.y) * H, t = -(s.a || 0);
        const rx = dx * Math.cos(t) - dy * Math.sin(t), ry = dx * Math.sin(t) + dy * Math.cos(t);
        s.s = clamp(2 * Math.max(Math.abs(rx), Math.abs(ry)) / W, 14 / VIEW, .6); render();
      } else if (a.k === 'draw') a.p1 = p;
    }
    function up(e) {
      if (E.raf) { cancelAnimationFrame(E.raf); flush(); }
      E.ptrs.delete(e.pointerId);
      if (E.two) { if (E.ptrs.size < 2) E.two = null; return; }
      const a = E.act; E.act = null; view.classList.remove('grabbing');
      if (!E.ptrs.size) E.r = E.vr = null;
      if (!a) return;
      if (a.k === 'pen') { play('tap'); ui(); }
      else if (a.k === 'erase') { if (a.hit) play('toggleOff'); else E.undo.pop(); render(); }
      else if (a.k === 'move' && a.tap) { E.undo.pop(); render(); }
      else if (a.k === 'draw') {
        // A tap drops a 30 pt mark; a drag draws one the size of the drag.
        const p1 = a.p1 || a.p0, w = Math.abs(p1[0] - a.p0[0]) * W, h = Math.abs(p1[1] - a.p0[1]) * H;
        const big = w * px() >= 10 || h * px() >= 10;
        snap();
        const m = { id: E.id++, t: 'stk', x: big ? (a.p0[0] + p1[0]) / 2 : a.p0[0], y: big ? (a.p0[1] + p1[1]) / 2 : a.p0[1], s: big ? Math.max(w, h) / W : 30 / VIEW, a: 0, sev: sevNow() };
        E.marks.push(m); E.selId = m.id; play('mark'); render();
      }
    }
    // Two fingers: on a selected sticker they turn and size it; otherwise (any tool) they zoom the photo.
    function twoStart() {
      E.act = null;
      const [a, b] = [...E.ptrs.values()], s = selected();
      E.two = { d: Math.hypot(b[0] - a[0], b[1] - a[1]), t: Math.atan2(b[1] - a[1], b[0] - a[0]), s: s && { s: s.s, a: s.a || 0 }, z: E.zoom };
      if (s) snap();
    }
    function twoMove() {
      const [a, b] = [...E.ptrs.values()], T = E.two, s = selected();
      const k = Math.hypot(b[0] - a[0], b[1] - a[1]) / T.d, dt = Math.atan2(b[1] - a[1], b[0] - a[0]) - T.t;
      if (T.s && s) { s.s = clamp(T.s.s * k, 14 / VIEW, .6); s.a = T.s.a + dt; render(); }
      else { E.zoom = clamp(T.z * k, 1, 4); applyZoom(); }
    }
    // The wheel only zooms the photo, and only in Pan mode; otherwise it scrolls the page (round 4:
    // a sticker under the pointer no longer grows or shrinks as the page scrolls).
    function wheel(e) {
      if (E.tool === 'pan') { e.preventDefault(); E.zoom = clamp(E.zoom * Math.exp(-e.deltaY * .002), 1, 4); applyZoom(); }
    }
    function key(e) {
      const d = { ArrowLeft: [-.03, 0], ArrowRight: [.03, 0], ArrowUp: [0, -.03], ArrowDown: [0, .03] }[e.key];
      const s = selected();
      if (d) {
        e.preventDefault();
        if (E.tool === 'pan') { E.pan = [E.pan[0] - d[0] * 100, E.pan[1] - d[1] * 100]; applyZoom(); return; }
        if (s && E.tool === 'sticker') { snap(); s.x = clamp(s.x + d[0]); s.y = clamp(s.y + d[1]); render(); return; }
        E.cross = [clamp(E.cross[0] + d[0], .04, .96), clamp(E.cross[1] + d[1], .04, .96)];
        Object.assign($('.cross', view).style, { left: `${E.cross[0] * 100}%`, top: `${E.cross[1] * 100}%` });
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const p = E.cross;
        if (E.tool === 'sticker') { snap(); const m = { id: E.id++, t: 'stk', x: p[0], y: p[1], s: 30 / VIEW, a: 0, sev: sevNow() }; E.marks.push(m); E.selId = m.id; play('mark'); }
        else if (E.tool === 'pen') { snap(); E.marks.push({ id: E.id++, t: 'pen', w: E.size / VIEW, sev: sevNow(), pts: [[...p]] }); play('tap'); }
        else if (E.tool === 'erase') { snap(); if (eraseAt(p)) play('toggleOff'); else E.undo.pop(); }
        render();
      } else if ((e.key === '+' || e.key === '=' || e.key === '-') && s) { e.preventDefault(); snap(); s.s = clamp(s.s * (e.key === '-' ? .85 : 1.18), 14 / VIEW, .6); render(); }
      else if ((e.key === '[' || e.key === ']') && s) { e.preventDefault(); snap(); s.a = (s.a || 0) + (e.key === '[' ? -1 : 1) * Math.PI / 12; render(); }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); act('undo'); }
      else if (e.key === 'Escape' && E.selId) { E.selId = 0; render(); }
    }
    function act(a) {
      if (a === 'undo' && E.undo.length) { E.redo.push(JSON.stringify(E.marks)); E.marks = JSON.parse(E.undo.pop()); play('toggleOff'); }
      else if (a === 'redo' && E.redo.length) { E.undo.push(JSON.stringify(E.marks)); E.marks = JSON.parse(E.redo.pop()); play('tap'); }
      else if (a === 'clear' && E.marks.length) { snap(); E.marks = []; play('toggleOff'); }
      if (!E.marks.some(m => m.id === E.selId)) E.selId = 0;
      render();
    }
    view.addEventListener('pointerdown', down);
    view.addEventListener('pointermove', moveEv);
    view.addEventListener('pointerup', up);
    view.addEventListener('pointercancel', up);
    view.addEventListener('wheel', wheel, { passive: false });
    view.addEventListener('keydown', key);
    $$('.sty-i', root).forEach(i => { i.innerHTML = iconSVG(i.dataset.for); });
    $$('i[data-h]', sel).forEach(i => { i.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${KNOB[i.dataset.h]}</svg>`; });
    // Marks from elsewhere (the hero's, a saved photo's): ids are this editor's own; undo starts over.
    function load(marks) {
      E.marks = marks.map(m => ({ ...m, id: E.id++ })); E.undo = []; E.redo = []; E.selId = 0; render();
    }
    const api = { E, render, setTool, setStyle, act, root, size, load, onChange: null };
    setStyle(E.style); setTool('pen');
    return api;
  }
  function edInit() {
    editors.clear();
    $$('.ed-root').forEach(r => editors.set(r, makeEditor(r)));
    const hero = editors.get($('.hs .ed-root')), mk = editors.get($('#mark .ed-root'));
    // The hero's marks carry into Spot marks (until the visitor edits that one), and Spot marks' marks
    // and counts carry into the check-in, like the app's check-in reading the day's marked photos.
    let ct = 0;
    if (hero) hero.onChange = () => { clearTimeout(ct); ct = setTimeout(carry, 120); };
    if (mk) mk.onChange = (marks, big, small) => counts(marks, big, small);
    // design/annotate (Levi's local helper for photos/marks.json) drives an editor through this.
    window.speckEditor = el => editors.get(el);
    document.dispatchEvent(new CustomEvent('speck-editors'));
  }
  // Every editor, the time-lapse photos and the check-in photo draw with the one chosen sticker.
  function styleAll(s) {
    curStyle = s;
    editors.forEach(ed => ed.setStyle(s));
    paintPile(); ciPhoto();
  }
  // Saved marks for the demo photos (photos/marks.json, made with design/annotate): positions and shapes
  // only. A photo that isn't in the file gets a seeded default set.
  let photoMarks = {};
  const pad2 = i => String(i).padStart(2, '0');
  const marksFor = i => {
    const m = photoMarks[`face-${pad2(i)}`];
    return Array.isArray(m) ? JSON.parse(JSON.stringify(m)) : sampleMarks(i);
  };
  fetch('photos/marks.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => {
    if (!j || typeof j.photos !== 'object') return;
    photoMarks = j.photos; paintPile(); carry();
    const hero = editors.get($('.hs .ed-root'));
    if (hero?.E.ghost) { hero.E.ghost = marksFor(16); hero.render(); }
  }).catch(() => {});
  function carry() {
    const hero = editors.get($('.hs .ed-root')), mk = editors.get($('#mark .ed-root'));
    if (!mk || mk.E.touched) return;
    const src = hero && hero.E.marks.length ? hero.E.marks : marksFor(16);
    mk.load(JSON.parse(JSON.stringify(src)).map(({ id, ...m }) => m));
  }
  // Spot marks → counters: Severe marks are Large / painful, Mild ones Small / mild (the app's
  // "Filled in from your marks"). A counter the visitor changes by hand keeps their number until the
  // marks change again.
  let ciMarks = [];
  function counts(marks, big, small) {
    ciMarks = marks;
    $$('.counter').forEach(c => {
      $('[data-c=big] output', c).textContent = big; $('[data-c=small] output', c).textContent = small;
      const acc = $('.acc', c);
      if (acc) acc.textContent = acc.dataset.tpl.replace('%m', small).replace('%s', big);
      const seen = $('.seen', c);
      if (seen) seen.textContent = plural(seen, marks.length);
    });
    ciPhoto();
  }
  function ciPhoto() {
    const cv = $('.ci-ph canvas');
    if (cv) paintMarks(cv, ciMarks, curStyle);
  }
  function edClick(t) {
    const root = t.closest('.ed-root'), ed = root && editors.get(root);
    if (!ed) return false;
    if (t.matches('.tool[data-tool]')) { play('tap'); ed.setTool(t.dataset.tool); }
    else if (t.matches('.sizes button')) { play('tap'); pick(t); ed.E.size = +t.dataset.size; if (ed.E.tool !== 'pen') ed.setTool('pen'); }
    else if (t.matches('.stk-pick')) {
      play('tap');
      const m = $('.stk-menu', root), open = m.hasAttribute('hidden');
      m.toggleAttribute('hidden', !open); t.setAttribute('aria-expanded', open);
      if (open) $('[aria-checked=true]', m)?.focus();
    } else if (t.matches('[data-sty]')) {
      play('tap'); styleAll(t.dataset.sty);
      $('.stk-menu', root).setAttribute('hidden', ''); $('.stk-pick', root)?.setAttribute('aria-expanded', 'false');
      ed.setTool('sticker'); $('.ed-view', root).focus({ preventScroll: true });
    } else if (t.dataset.act) ed.act(t.dataset.act);
    else if (t.matches('[data-sev]')) { play('tap'); pick(t); }
    else return false;
    return true;
  }

  // Hero sequence (pinned), all in one full-size phone: A) the Mark spots screen, live; B) that photo (or
  // its saved marks) is the first time-lapse photo and fifteen more, each marked, fly in from outside the
  // phone (left, right, top, bottom in turn; their size never changes, only where they are and how
  // see-through) and land on it; C) the Calendar screen comes up and its days fill with colour one by one.
  // B is a snap (round 5): crossing a scroll point plays it on a clock, scrolling back past the point
  // plays it backwards (3x faster). Round 6: the photos come four at a time, one from each side; each
  // fades in fully where it starts, holds there ~1 s, then glides onto the deck (HB timings below). A card
  // with six landed cards over it is hidden (it can't be seen, and on an iPhone every card is a layer). C follows the scroll. On a narrow screen the copy sits above the phone and scrolls
  // away first (--lift). The headline's changing word is on a timer too.
  const LV = [3, 3, 0, 3, 3, 2, 3, 3, 2, 2, 3, 2, 2, 3, 1, 2, 2, 1, 2, 2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 0];
  const DIR = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  let heroQ = '', lift = 0, heroLastQ = 0, hb = 0, hbT = 0, hbRaf = 0, hbAt = 0;
  const HB = { gap: 1.6, fade: .45, hold: 1, move: .8 };
  const HB_S = 3 * HB.gap + HB.fade + HB.hold + HB.move, HB_MS = HB_S * 1000;
  function heroInit() {
    const hs = $('.hs');
    if (!hs) return;
    heroQ = ''; hb = hbT = 0;
    const pile = $('.hs-pile', hs), days = $('.hs-days', hs);
    pile.innerHTML = ''; days.innerHTML = '';
    for (let i = 1; i <= 15; i++) {
      const r = ((i * 37) % 11 - 5) * 1.1, dx = ((i * 53) % 9 - 4) * .6, dy = ((i * 29) % 7 - 3) * .6, [vx, vy] = DIR[(i - 1) % 4];
      pile.insertAdjacentHTML('beforeend', `<div class="hs-card" data-i="${i}" style="--r:${r}deg;--dx:${dx}%;--dy:${dy}%;--vx:${vx};--vy:${vy}"><img src="photos/s/face-${pad2(i)}.jpg" width="360" height="476" alt="" loading="lazy" decoding="async"><canvas width="360" height="476"></canvas></div>`);
    }
    paintPile();
    for (let i = 0; i < 30; i++) days.insertAdjacentHTML('beforeend', `<i class="l${i === 29 ? 'f' : LV[i]}"><b>${i + 1}</b></i>`);
  }
  function paintPile() {
    $$('.hs-card').forEach(c => paintMarks($('canvas', c), marksFor(+c.dataset.i), curStyle));
  }
  // The headline word (skin, spots, routine, progress) changes every 2.2 s while the hero is on screen.
  let rotT = 0;
  function rotTick() {
    const rot = $('.hero .rot'), r = rot?.getBoundingClientRect();
    if (!rot || calm() || document.hidden || r.bottom < 0 || r.top > innerHeight) return;
    const ss = [...rot.children], k = ss.findIndex(x => x.classList.contains('on')), n = (k + 1) % ss.length;
    ss.forEach((x, j) => { x.classList.toggle('on', j === n); x.classList.toggle('out', j === k); });
  }
  // Narrow screens: how far the copy + phone column must rise so the whole phone shows (layout only).
  function heroLift(f) {
    const st = $('.fr-st', f), cs = getComputedStyle(st), kids = [...st.children].filter(k => k.offsetParent);
    lift = 0;
    if (!kids.length) return;
    const top = Math.min(...kids.map(k => k.offsetTop)), bot = Math.max(...kids.map(k => k.offsetTop + k.offsetHeight));
    lift = Math.max(0, Math.ceil(bot - top - (st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom))));
    f.classList.toggle('lifts', lift > 0);
    f.style.setProperty('--lift', lift + 'px');
  }
  function heroSeq(q) {
    heroLastQ = q;
    const tgt = !calm() && q > (lift ? .1 : .06) ? 1 : 0;
    if (calm()) { hb = hbT = 0; cancelAnimationFrame(hbRaf); hbRaf = 0; }
    else if (tgt !== hbT) { hbT = tgt; if (!hbRaf) { hbAt = performance.now(); hbRaf = requestAnimationFrame(hbStep); } }
    heroDraw();
  }
  function hbStep(now) {
    const dt = Math.max(0, Math.min(300, now - hbAt)); hbAt = now;
    hb = hbT > hb ? Math.min(hbT, hb + dt / HB_MS) : Math.max(hbT, hb - 3 * dt / HB_MS);
    heroDraw();
    hbRaf = hb !== hbT ? requestAnimationFrame(hbStep) : 0;
  }
  function heroDraw() {
    const hs = $('.hs'), q = heroLastQ, key = q + ',' + hb;
    if (!hs || key === heroQ) return;
    heroQ = key;
    if (lift) $('#top').style.setProperty('--lq', clamp(q / .08).toFixed(3));
    const qb = hb, qc = clamp((q - .35) / .45);
    hs.style.setProperty('--chrome', (1 - clamp(qb * 6)).toFixed(3));
    hs.style.setProperty('--tlc', (clamp(qb * 6) * (1 - clamp(qc * 4))).toFixed(3));
    hs.style.setProperty('--tp', qb.toFixed(4));
    hs.classList.toggle('hs-b', qb > 0);
    let landed = 1;
    const T = qb * HB_S, cards = $$('.hs-card', hs);
    const es = cards.map((c, i) => clamp((T - Math.floor(i / 4) * HB.gap - HB.fade - HB.hold) / HB.move));
    cards.forEach((c, i) => {
      const t0 = Math.floor(i / 4) * HB.gap, co = clamp((T - t0) / HB.fade), e = es[i];
      const over = es.slice(i + 1).filter(x => x >= 1).length;
      c.style.setProperty('--e', (e < .5 ? 4 * e ** 3 : 1 - (-2 * e + 2) ** 3 / 2).toFixed(4));
      c.style.setProperty('--co', co.toFixed(3));
      c.style.visibility = co > 0 && over < 6 ? 'visible' : 'hidden';
      if (e >= .6) landed++;
    });
    $('.hs-tl', hs).style.visibility = qb > 0 && qc < 1 ? 'visible' : 'hidden';
    const day = $('.hs-tl-d', hs), dt = fill(day.dataset.tpl, landed);
    if (day.textContent !== dt) day.textContent = dt;
    const ce = clamp(qc * 4), cal = $('.hs-calscr', hs);
    cal.style.setProperty('--ce', ce.toFixed(3));
    hs.style.setProperty('--pk', (1 - ce).toFixed(3));
    cal.style.visibility = ce > 0 ? 'visible' : 'hidden';
    $$('.hs-days i', hs).forEach((d, i) => d.style.setProperty('--f', clamp(qc * 36 - 4 - i).toFixed(3)));
    // The photo they marked becomes the first card; with no marks of their own it gets a default set.
    const ed = editors.get($('.hs .ed-root'));
    if (ed) {
      const ghost = qb > 0 && !ed.E.marks.length ? marksFor(16) : null;
      if (!!ghost !== !!ed.E.ghost) { ed.E.ghost = ghost; ed.E.selId = 0; ed.render(); }
    }
    const sv = [1 - clamp(qb * 4), Math.min(clamp(qb * 4), 1 - clamp(qc * 4)), clamp(qc * 4)];
    $$('.hs-steps li').forEach((li, k) => li.style.setProperty('--sv', sv[k].toFixed(3)));
  }

  function pick(btn) {
    btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === btn));
  }

  // Check-in chips: one-answer questions swap, the rest toggle; "None of these" clears the others.
  function chip(c) {
    const q = c.closest('.q'), next = c.getAttribute('aria-pressed') !== 'true';
    if (q.dataset.mode === 'one' || c.hasAttribute('data-none')) $$('.chip', q).forEach(b => b.setAttribute('aria-pressed', 'false'));
    else $('[data-none]', q)?.setAttribute('aria-pressed', 'false');
    c.setAttribute('aria-pressed', next);
    play(next ? 'tap' : 'toggleOff');
  }
  // Which sound a press will make: a mouse or pen press plays it on pointerdown (see the sounds).
  function soundFor(t) {
    const root = t.closest('.ed-root'), ed = root && editors.get(root);
    if (ed) {
      const a = t.dataset.act;
      if (a === 'undo') return ed.E.undo.length ? 'toggleOff' : '';
      if (a === 'redo') return ed.E.redo.length ? 'tap' : '';
      if (a === 'clear') return ed.E.marks.length ? 'toggleOff' : '';
      return t.matches('.tool[data-tool], .sizes button, .stk-pick, [data-sty], [data-sev]') ? 'tap' : '';
    }
    if (t.matches('.chip')) return t.getAttribute('aria-pressed') === 'true' ? 'toggleOff' : 'tap';
    if (t.matches('.save')) return $('.ci .chip[aria-pressed=true]') ? 'success' : 'tap';
    if (t.matches('.ci-cancel')) return 'toggleOff';
    if (t.dataset.d) return +t.dataset.d > 0 ? 'tap' : 'toggleOff';
    if (t.matches('.photo')) return 'mark';
    if (t.matches('.streak, .tl-play, [data-cmp], [data-view], .tl-s button, .cal-g button, .ses button, .tile, .tgl')) return 'tap';
    return '';
  }
  let toastTimer;
  function toast(text) {
    const t = $('.toast');
    t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
  }

  function frame(tl, f) {
    const fr = $$('.tl-v > *', tl), bs = $$('.tl-s button', tl);
    fr.forEach((s, k) => s.classList.toggle('on', k === f));
    bs.forEach((x, k) => x.setAttribute('aria-pressed', k === f));
    const d = $('.tl-d', tl);
    if (d && bs[f]) d.textContent = bs[f].getAttribute('aria-label');
  }

  main.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.closest('.ed-root') && edClick(t)) return;
    if (t.matches('.motion-btn')) {
      paused = !paused;
      try { localStorage.setItem('specklog-motion', paused ? 'off' : 'on'); } catch {}
      applyMotion();
    } else if (t.matches('.sound-btn')) {
      soundOn = !soundOn;
      try { localStorage.setItem('specklog-sound', soundOn ? 'on' : 'off'); } catch {}
      soundBtn();
      play('tap');
    } else if (t.matches('.photo')) {
      play('mark');
      const [x, y] = e.detail ? pos($('.face', t), e) : [20 + Math.random() * 60, 30 + Math.random() * 50];
      const layer = $('.mks', t);
      addMark(layer, x, y, 'star', 8);
      $('.pill-n span', t).textContent = plural($('.pill-n', t), layer.children.length);
    } else if (t.matches('.streak')) {
      play('tap');
      t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop');
      for (let i = 0; i < 5; i++) {
        const f = document.createElement('span');
        f.className = 'fl'; f.textContent = '🔥'; f.setAttribute('aria-hidden', 'true');
        f.style.setProperty('--dx', `${(i - 2) * 1.3 - .5}em`); f.style.animationDelay = `${i * 40}ms`;
        t.append(f); setTimeout(() => f.remove(), 800);
      }
    } else if (t.matches('.chip')) chip(t);
    else if (t.matches('.save')) {
      if (!$('.ci .chip[aria-pressed=true]')) { play('tap'); toast($('.toast').dataset.empty); return; }
      play('success');
      toast($('.toast').dataset.toast);
    } else if (t.matches('.ci-cancel')) {
      // Cancel, like the app's: nothing is kept.
      play('toggleOff');
      $$('.ci [aria-pressed=true]:is(.chip, .tile)').forEach(c => c.setAttribute('aria-pressed', 'false'));
    } else if (t.matches('.tile, .tgl')) {
      const on = t.getAttribute(t.matches('.tgl') ? 'aria-checked' : 'aria-pressed') !== 'true';
      t.setAttribute(t.matches('.tgl') ? 'aria-checked' : 'aria-pressed', on);
      play(on ? 'tap' : 'toggleOff');
    } else if (t.matches('[data-sev], [data-cmp], [data-view], .tl-s button, .cal-g button, .ses button')) {
      play('tap'); pick(t);
      if (t.dataset.cmp) t.closest('.scr').dataset.mode = t.dataset.cmp;
      if (t.dataset.view) t.closest('.scr').dataset.show = t.dataset.view;
      if (t.closest('.tl-s')) { const tl = t.closest('.tl'); clearInterval(tlT); tl.dataset.touched = '1'; frame(tl, $$('button', t.parentElement).indexOf(t)); }
      if (t.closest('.cal-g')) {
        const card = $('.cal-day'), n = +t.dataset.n;
        $('b', card).textContent = fill(card.dataset.date, t.textContent);
        $('.cd-n', card).textContent = n ? plural(card, n) : card.dataset.none;
        $('.cd-e', card).textContent = t.dataset.e;
        $('img', card).src = `photos/s/face-${String(Math.round((+t.textContent - 1) / 28 * 15) + 1).padStart(2, '0')}.jpg`;
      }
    } else if (t.dataset.d) {
      const o = $('output', t.parentElement);
      play(+t.dataset.d > 0 ? 'tap' : 'toggleOff');
      o.textContent = Math.max(0, +o.textContent + +t.dataset.d);
      o.classList.remove('bump'); void o.offsetWidth; o.classList.add('bump');
    } else if (t.matches('.tl-play')) {
      // Round 5: Play used to jump to the last day whenever the page wasn't pinned (and scroll-drove it
      // otherwise); now it always plays every day from the first.
      play('tap');
      tlPlay(t.closest('.tl'));
    }
  });

  main.addEventListener('input', e => {
    if (e.target.matches('.ba input')) { baHold = performance.now() + 4000; baLeg = null; setBA(e.target.closest('.ba'), +e.target.value); }
  });
  main.addEventListener('keydown', e => {
    const sm = $('.stk-menu:not([hidden])');
    if (e.key === 'Escape' && sm) { sm.setAttribute('hidden', ''); const b = $('.stk-pick', sm.parentElement); b.setAttribute('aria-expanded', 'false'); b.focus(); }
  });
  document.addEventListener('click', e => { if (!e.target.closest?.('.stk-wrap')) $$('.stk-menu').forEach(m => m.setAttribute('hidden', '')); });

  // Focus inside a page that isn't showing (keyboard, screen reader) brings that page in.
  main.addEventListener('focusin', e => {
    const fr = e.target.closest?.('.fr'), g = fr && geo.find(x => x.el === fr && x.pin);
    if (!g) return;
    const st = e.target.closest('.step');
    if (g.hz && !fr.classList.contains('dim') && !!e.target.closest('.hz-p') === fr.classList.contains('hz-b')) return;
    if (!g.hz && !fr.classList.contains('dim') && (!st || st.classList.contains('is-on'))) return;
    requestAnimationFrame(() => go(settleAt(g, st ? +st.dataset.step : g.hz && e.target.closest('.hz-p') ? 1 : -1), true));
  });
  // In-page links and the page dots go to where a page is fully shown, not to its (faded) first edge.
  document.addEventListener('click', e => {
    const d = e.target.closest?.('.fr-dots button');
    if (d) { const p = pages[+d.dataset.page], g = geo[p.gi]; go(settleAt(g, p.step)); return; }
    const a = e.target.closest?.('a[href^="#"]'), id = a?.getAttribute('href').slice(1);
    const g = id && geo.find(x => x.pin && x.el.id === id);
    if (!g) return;
    e.preventDefault();
    history.replaceState(null, '', '#' + id);
    go(settleAt(g));
  });
  main.addEventListener('pointerdown', e => {
    if (e.target.closest?.('.ba input')) { baHold = performance.now() + 4000; baLeg = null; }
    // Mouse and pen: the sound goes with the press, not the release.
    const t = e.target.closest?.('button');
    if (!t || t.disabled || e.button > 0 || e.pointerType === 'touch' || !soundOn) return;
    const n = soundFor(t);
    if (n) { play(n); pre = { el: t, at: performance.now() }; }
  });
  // The click that follows such a press doesn't play its sound again (the flag clears after the click).
  main.addEventListener('click', e => {
    const t = e.target.closest?.('button');
    skipPlay = !!t && pre?.el === t && performance.now() - pre.at < 3000;
    pre = null;
  }, true);
  document.addEventListener('click', () => { skipPlay = false; });
  addEventListener('scroll', onScroll, { passive: true });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 150); onScroll(); }, { passive: true });
  addEventListener('load', layout);
  document.addEventListener('visibilitychange', () => { R.classList.toggle('doc-hidden', document.hidden); baKick(); });
  reduce.addEventListener('change', applyMotion);
  new MutationObserver(init).observe(main, { childList: true });
  applyMotion();
  init();
})();
