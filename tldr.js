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
    R.classList.toggle('stage-on', wide.matches && !calm());
    $('.motion-btn')?.setAttribute('aria-pressed', paused);
    if (calm()) $$('.rot > span').forEach((s, i) => { s.classList.toggle('on', !i); s.classList.remove('out'); });
    step = -1; onScroll();
  }

  // Scroll: sticky tour step and the lit sentence, one rAF-throttled handler.
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const stage = $('.stage'), on = R.classList.contains('stage-on');
      if (stage) {
        let s = 4;
        if (on) {
          const r = stage.getBoundingClientRect();
          s = Math.min(3, Math.floor(clamp(-r.top / (r.height - innerHeight)) * 4));
        }
        if (s !== step) {
          step = s;
          $$('.step', stage).forEach((el, i) => el.classList.toggle('is-on', s === 4 || i === s));
          $$('.rail li', stage).forEach((el, i) => el.classList.toggle('on', i === s));
        }
      }
      const grow = $('.grow');
      if (grow) {
        const r = grow.getBoundingClientRect(), words = $$('.lw', grow);
        const p = calm() ? 1 : clamp((innerHeight * .85 - r.top) / (innerHeight * .55));
        words.forEach((w, i) => w.classList.toggle('lit', i < p * words.length));
        $$('[data-at]', grow).forEach(el => el.classList.toggle('lit', p >= +el.dataset.at));
      }
    });
  }

  // Tap sounds (SpeckLog's Soft click kit): one AudioContext made on the first tap or key, buffers decoded once.
  // Only taps and keys play them, never scroll or animation. Any failure stays silent.
  const SND = ['tap', 'mark', 'success', 'toggleOff'], bufs = {};
  let soundOn = true, ac = null, gain = null, loading = null;
  try { soundOn = localStorage.getItem('specklog-sound') !== 'off'; } catch {}
  function audio() {
    if (!soundOn) return null;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC(); gain = ac.createGain(); gain.gain.value = .35; gain.connect(ac.destination);
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      if (!loading) {
        const ext = document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"') ? 'm4a' : 'wav';
        loading = Promise.all(SND.map(n => fetch(`sounds/${n}.${ext}?v=1`)
          .then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); })
          .then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no)))
          .then(b => { bufs[n] = b; })
          .catch(() => {})));
      }
    } catch { return null; }
    return ac;
  }
  function play(name) {
    const a = audio(), b = bufs[name], t0 = performance.now();
    if (!a) return;
    // The very first tap waits for the decode, but plays only if it's still in step with the tap.
    if (!b) { loading?.then(() => { if (bufs[name] && performance.now() - t0 < 250) play(name); }); return; }
    try { const src = a.createBufferSource(); src.buffer = b; src.connect(gain); src.start(); } catch {}
  }
  function soundBtn() { $('.sound-btn')?.setAttribute('aria-pressed', soundOn); }
  addEventListener('pointerdown', () => { if (soundOn) audio(); }, { capture: true, passive: true });
  addEventListener('keydown', () => { if (soundOn) audio(); }, { capture: true });

  function init() {
    ios.forEach(o => o.disconnect());
    const reveal = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
    }), { rootMargin: '0px 0px -10% 0px' });
    const live = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-live', e.isIntersecting)));
    const bg = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) document.body.style.setProperty('--section-bg', `var(--sb-${e.target.dataset.bg})`);
    }), { rootMargin: '-50% 0px -50% 0px' });
    $$('.reveal').forEach(el => reveal.observe(el));
    $$('.live').forEach(el => live.observe(el));
    $$('[data-bg]').forEach(el => bg.observe(el));
    // The before/after slider sweeps once (30% → 70% → 50%) the first time it shows, to teach the drag.
    const ba = $('.ba');
    const sweep = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      sweep.disconnect();
      if (!calm()) setTimeout(() => sweepBA(ba), 500);
    }), { threshold: .6 });
    if (ba) { sweep.observe(ba); ba.dataset.touched = ''; }
    ios = [reveal, live, bg, sweep];
    $('.motion-btn')?.setAttribute('aria-pressed', paused);
    soundBtn();
    // Calendar days: say the date and the spot count, not just the number.
    const card = $('.cal-day');
    if (card) $$('.cal-g button:not(.fut)').forEach(b => {
      const n = +b.dataset.n;
      b.setAttribute('aria-label', `${fill(card.dataset.date, b.textContent)}, ${n ? plural(card, n) : card.dataset.none}`);
    });
    foldControls();
    step = -1; onScroll();
  }

  function setBA(ba, x) {
    const i = $('input', ba);
    i.value = Math.round(x); ba.style.setProperty('--x', `${x}%`);
    i.setAttribute('aria-valuetext', fill(i.dataset.vt, i.value));
  }
  function sweepBA(ba) {
    if (!ba || ba.dataset.touched) return;
    const keys = [[0, 50], [.3, 30], [.7, 70], [1, 50]], t0 = performance.now(), dur = 1800;
    const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    (function tick(now) {
      if (ba.dataset.touched || calm()) return;
      const t = clamp((now - t0) / dur);
      let k = 1; while (k < keys.length - 1 && t > keys[k][0]) k++;
      const [ta, xa] = keys[k - 1], [tb, xb] = keys[k];
      setBA(ba, xa + (xb - xa) * ease(clamp((t - ta) / (tb - ta))));
      if (t < 1) requestAnimationFrame(tick);
    })(t0);
  }

  // Site controls (site.js): one round button opens them, so nothing sits on the demos.
  function foldControls() {
    const hdr = document.querySelector('.site-header');
    if (!hdr) return;
    let tog = hdr.querySelector('.ctl-tog');
    if (!tog) {
      hdr.classList.add('ctl-fold');
      tog = document.createElement('button');
      tog.type = 'button'; tog.className = 'ctl-tog'; tog.setAttribute('aria-expanded', 'false');
      tog.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></g></svg>';
      hdr.append(tog);
      const set = open => { hdr.classList.toggle('open', open); tog.setAttribute('aria-expanded', open); };
      tog.addEventListener('click', () => set(!hdr.classList.contains('open')));
      document.addEventListener('click', e => { if (!hdr.contains(e.target)) set(false); });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && hdr.classList.contains('open')) { set(false); tog.focus(); }
      });
    }
    const label = R.lang.startsWith('zh') ? '页面、语言和外观' : 'Pages, language and theme';
    tog.setAttribute('aria-label', label); tog.title = label;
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
  function editorCount() {
    const ed = $('.editor'), marks = $$('.mks .mk', ed), big = marks.filter(m => m.dataset.k === 'severe').length, small = marks.length - big;
    $('.count', ed).textContent = plural($('.count', ed), marks.length);
    $('[data-c=big] output').textContent = big;
    $('[data-c=small] output').textContent = small;
    const acc = $('.acc'); acc.textContent = fill(acc.dataset.tpl, small);
  }
  function pick(btn) {
    btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === btn));
  }

  // Check-in
  function summary() {
    let emo = '';
    $$('.q').forEach(q => {
      const on = $$('.chip[aria-pressed=true]', q).map(c => c.textContent.trim());
      emo += on.map(t => t.split(' ')[0]).join(' ') + ' ';
      $(`[data-q=${q.dataset.key}] dd`).textContent = on.map(t => t.slice(t.indexOf(' ') + 1)).join(R.lang === 'en' ? ', ' : '、') || '—';
    });
    $('.emo').textContent = emo.trim();
    const peek = $('.emo2');
    if (peek) { peek.textContent = emo.trim() || peek.dataset.empty; peek.classList.toggle('none', !emo.trim()); }
  }
  function chip(c) {
    const q = c.closest('.q'), next = c.getAttribute('aria-pressed') !== 'true';
    if (q.dataset.mode === 'one' || c.hasAttribute('data-none')) $$('.chip', q).forEach(b => b.setAttribute('aria-pressed', 'false'));
    else $('[data-none]', q).setAttribute('aria-pressed', 'false');
    c.setAttribute('aria-pressed', next);
    play(next ? 'tap' : 'toggleOff');
    summary();
  }
  let toastTimer;
  function toast(text) {
    const t = $('.toast');
    t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
  }

  let tlTimer;
  function frame(tl, i) {
    $$('.tl-v svg', tl).forEach((s, k) => s.classList.toggle('on', k === i));
    $$('.tl-s button', tl).forEach((b, k) => b.setAttribute('aria-pressed', k === i));
  }

  main.addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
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
      const d = $('.day-chip'); d.textContent = d.dataset.done; d.classList.add('done');
    } else if (t.matches('.reset')) {
      play('toggleOff');
      $$('.chip').forEach(c => c.setAttribute('aria-pressed', 'false')); summary();
      const d = $('.day-chip'); d.textContent = d.dataset.todo; d.classList.remove('done');
    } else if (t.matches('.canvas')) {
      const sev = $('[data-sev="1"]').getAttribute('aria-pressed') === 'true';
      const p = e.detail ? pos($('.face', t), e) : cross;
      play('mark');
      addMark($('.mks', t), p[0], p[1], sev ? 'severe' : $('.tool[aria-pressed=true]').dataset.k, 24);
      editorCount();
    } else if (t.matches('[data-sev], .tool, [data-cmp], [data-view], .tl-s button, .cal-g button')) {
      play('tap'); pick(t);
      if (t.dataset.cmp) t.closest('.scr').dataset.mode = t.dataset.cmp;
      if (t.dataset.view) t.closest('.scr').dataset.show = t.dataset.view;
      if (t.closest('.tl-s')) { clearInterval(tlTimer); frame(t.closest('.tl'), $$('button', t.parentElement).indexOf(t)); }
      if (t.closest('.cal-g')) {
        const card = $('.cal-day'), n = +t.dataset.n;
        $('b', card).textContent = fill(card.dataset.date, t.textContent);
        $('.cd-n', card).textContent = n ? plural(card, n) : card.dataset.none;
        $('.cd-e', card).textContent = t.dataset.e;
        $('use + use', card)?.remove();
        if (n) $('svg', card).insertAdjacentHTML('beforeend', `<use href="#s${n}"/>`);
      }
    } else if (t.dataset.act === 'undo') { play('toggleOff'); $('.editor .mks').lastElementChild?.remove(); editorCount(); }
    else if (t.dataset.act === 'hide') {
      const on = t.getAttribute('aria-pressed') !== 'true';
      play(on ? 'tap' : 'toggleOff');
      t.setAttribute('aria-pressed', on); $('.canvas').classList.toggle('hide-mk', on);
    } else if (t.dataset.d) {
      const o = $('output', t.parentElement);
      play(+t.dataset.d > 0 ? 'tap' : 'toggleOff');
      o.textContent = Math.max(0, +o.textContent + +t.dataset.d);
      o.classList.remove('bump'); void o.offsetWidth; o.classList.add('bump');
    } else if (t.matches('.tl-play')) {
      play('tap');
      const tl = t.closest('.tl'); let i = 0;
      clearInterval(tlTimer); frame(tl, 0);
      tlTimer = setInterval(() => { if (++i > 5) clearInterval(tlTimer); else frame(tl, i); }, 300);
    }
  });

  main.addEventListener('input', e => {
    if (e.target.matches('.ba input')) { const ba = e.target.parentElement; ba.dataset.touched = '1'; setBA(ba, +e.target.value); }
  });
  main.addEventListener('keydown', e => {
    const c = e.target.closest?.('.canvas');
    if (!c) return;
    const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key];
    if (d) {
      e.preventDefault();
      cross = [clamp(cross[0] + d[0], 4, 96), clamp(cross[1] + d[1], 4, 96)];
      Object.assign($('.cross', c).style, { left: `${cross[0]}%`, top: `${cross[1]}%` });
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault(); play('toggleOff'); $('.mks', c).lastElementChild?.remove(); editorCount();
    }
  });

  // Loops: rotating word (2.2 s) and the routine timer (1 s); both idle when off screen or hidden.
  setInterval(() => {
    const rot = $('.rot');
    if (!rot || calm() || document.hidden || !rot.classList.contains('is-live')) return;
    const w = $$('span', rot), i = w.findIndex(s => s.classList.contains('on'));
    w[i].classList.replace('on', 'out');
    setTimeout(() => w[i].classList.remove('out'), 400);
    w[(i + 1) % w.length].classList.add('on');
  }, 2200);
  let secs = 90;
  setInterval(() => {
    const rt = $('.rt');
    if (!rt || paused || document.hidden || !rt.classList.contains('is-live')) return;
    secs = secs > 1 ? secs - 1 : 90;
    const tm = $('.rt-tm', rt);
    tm.textContent = fill(tm.dataset.tpl, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
    rt.style.setProperty('--rt', `${(90 - secs) / .9}%`);
  }, 1000);

  // Keyboard and screen reader focus inside a hidden tour step scrolls the stage to that step.
  main.addEventListener('focusin', e => {
    const st = e.target.closest?.('.step'), stage = $('.stage');
    if (!st || !stage || !R.classList.contains('stage-on') || st.classList.contains('is-on')) return;
    requestAnimationFrame(() => {
      const i = +st.dataset.step, top = stage.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + (i + .5) / 4 * (stage.offsetHeight - innerHeight), behavior: 'instant' });
    });
  });
  main.addEventListener('pointerdown', e => { const ba = e.target.closest?.('.ba'); if (ba) ba.dataset.touched = '1'; });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  document.addEventListener('visibilitychange', () => R.classList.toggle('doc-hidden', document.hidden));
  reduce.addEventListener('change', applyMotion);
  wide.addEventListener('change', applyMotion);
  new MutationObserver(init).observe(main, { childList: true });
  applyMotion();
  init();
})();
