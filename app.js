/* ==========================================================================
   La Gazette des Foulées — moteur du journal
   - feuillets 3D qui se courbent en tournant (bandes verticales imbriquées)
   - une page se déchire puis s'envole dans le vent
   - sons synthétisés (WebAudio), particules (canvas)
   ========================================================================== */
(function () {
  'use strict';

  const G = window.GAZETTE;
  const $ = (s) => document.querySelector(s);
  const div = (cls) => { const d = document.createElement('div'); if (cls) d.className = cls; return d; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const smooth = (t) => t * t * (3 - 2 * t);
  // ?slow=6 ralentit toutes les animations (pratique pour les inspecter image par image)
  const TS = Math.min(12, Math.max(0.2, parseFloat(new URLSearchParams(location.search).get('slow')) || 1));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * TS));
  const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const params = new URLSearchParams(location.search);
  const clean = (s) => (s || '').replace(/[<>]/g, '').trim().slice(0, 32);
  const ctx = { pour: clean(params.get('pour')), de: clean(params.get('de')) };

  /* grain du papier : une petite image de bruit, calculée une seule fois (bien plus léger qu'un filtre SVG) */
  (function makeGrain() {
    try {
      const n = 180, cv = document.createElement('canvas'); cv.width = cv.height = n;
      const c = cv.getContext('2d'), im = c.createImageData(n, n), d = im.data, r = mulberry32(7);
      for (let i = 0; i < n * n; i++) {
        const v = 0.3 + 0.4 * (r() + r()) / 2;
        d[i * 4] = 82; d[i * 4 + 1] = 61; d[i * 4 + 2] = 36;
        d[i * 4 + 3] = Math.round(clamp(0.5 * v - 0.12, 0, 1) * 255 * 1.6);
      }
      c.putImageData(im, 0, 0);
      document.documentElement.style.setProperty('--grain', `url(${cv.toDataURL('image/png')})`);
    } catch (e) { /* sans grain, tant pis */ }
  })();

  const stage = $('#stage'), tilt = $('#tilt'), book = $('#book');
  const hint = $('#hint'), nav = $('#nav'), prevBtn = $('#prev'), nextBtn = $('#next'), pageno = $('#pageno');
  const sndBtn = $('#snd'), caption = $('#caption');
  stage.style.perspective = '2600px';

  /* ------------------------------------------------------------ pages */
  const pages = G.buildPages(ctx);
  const masters = {};
  pages.forEach((p) => {
    const t = document.createElement('template');
    t.innerHTML = p.html.trim();
    p.el = t.content.firstElementChild;
    masters[p.id] = p.el;
  });
  const pn = (p) => parseInt(p.id.slice(1), 10);

  /* ------------------------------------------------------------ état */
  let mode = 'spread', W = 520, H = 722, hingeX = 520, N = 16, GE = [];
  let sheets = [], pos = 0, shiftX = 0;
  let locked = false, tearing = false, tearDone = false, session = null, pendingResize = false;
  let stackR, stackL, castR, castL;

  /* ------------------------------------------------------------ mise en page */
  function computeLayout() {
    const vw = innerWidth, vh = innerHeight;
    const spread = vw >= 760 && vw / vh >= 1.05;
    let w, h;
    if (spread) {
      const R = 0.68;
      h = Math.min(vh * 0.8, (vw * 0.94) / 2 / R);
      w = h * R;
    } else {
      const availW = vw * 0.92, availH = vh * (vh < 700 ? 0.73 : 0.78);
      const R = clamp(availW / availH, 0.58, 0.7);
      h = Math.min(availH, availW / R);
      w = h * R;
    }
    return { mode: spread ? 'spread' : 'single', W: Math.round(w), H: Math.round(h) };
  }

  const blankPage = (cls) => { const d = div('page blank ' + (cls || '')); return d; };

  function buildSheetList() {
    const list = [];
    if (mode === 'spread') {
      for (let i = 0; i < pages.length; i += 2) {
        const f = pages[i], b = pages[i + 1];
        if (tearDone && f.torn) continue;
        list.push({ front: f, back: b });
      }
    } else {
      for (const p of pages) {
        if (p.tornBack) continue;
        if (tearDone && p.torn) continue;
        list.push({ front: p, back: null });
      }
    }
    return list;
  }

  function rebuild(keepId) {
    const L = computeLayout();
    mode = L.mode; W = L.W; H = L.H;
    const lowPower = (navigator.hardwareConcurrency || 8) <= 4;   // petits processeurs : moins de bandes à courber
    N = innerWidth < 760 || lowPower ? 10 : 16;
    GE = Array.from({ length: N }, (_, i) => Math.pow(i / (N - 1), 1.35));
    hingeX = mode === 'spread' ? W : 0;
    const root = document.documentElement.style;
    root.setProperty('--W', W + 'px');
    root.setProperty('--H', H + 'px');
    root.setProperty('--bw', (mode === 'spread' ? 2 * W : W) + 'px');
    book.style.perspective = Math.max(1700, W * 3.6) + 'px';

    book.textContent = '';
    sheets = buildSheetList();
    stackL = div('stack l'); stackR = div('stack r');
    stackL.style.left = (hingeX - W) + 'px'; stackR.style.left = hingeX + 'px';
    castR = div('cast'); castL = div('cast');
    castR.style.left = hingeX + 'px'; castL.style.left = (hingeX - W) + 'px';
    castR.style.zIndex = castL.style.zIndex = 700;
    castR.style.display = castL.style.display = 'none';
    book.append(stackL, stackR);
    sheets.forEach(makeSheetEl);
    book.append(castR, castL);

    if (keepId != null) {
      let idx = sheets.findIndex((s) => s.front.id === keepId);
      if (idx >= 0) pos = idx;
      else {
        idx = sheets.findIndex((s) => s.back && s.back.id === keepId);
        pos = idx >= 0 ? idx + 1 : clamp(pos, 0, sheets.length);
      }
    }
    pos = clamp(pos, 0, sheets.length);
    stackKey = '';
    layoutStatic();
  }

  function makeSheetEl(s) {
    const el = div('sheet');
    el.style.left = hingeX + 'px';
    const f = div('face f'), b = div('face b');
    s.front.el.classList.remove('lp'); s.front.el.classList.add('rp');
    f.append(s.front.el);
    if (s.back) { s.back.el.classList.remove('rp'); s.back.el.classList.add('lp'); b.append(s.back.el); }
    else b.append(blankPage('lp'));
    el.append(f, b);
    s.el = el;
    book.append(el);
  }

  function layoutStatic() {
    const n = sheets.length;
    sheets.forEach((s, i) => {
      const flipped = i < pos;
      s.el.style.transform = flipped ? 'rotateY(-180deg)' : 'rotateY(0deg)';
      s.el.style.zIndex = flipped ? 10 + i : 10 + (n - i);
      const near = i >= pos - 2 && i <= pos + 1;
      s.el.style.visibility = near && !(mode === 'single' && flipped) ? 'visible' : 'hidden';
    });
    updateStacks(pos);
    setShift(pos);
    updateNav();
    hint.classList.toggle('off', pos > 0);
  }

  let stackKey = '';
  function updateStacks(posf) {
    const n = sheets.length;
    const rem = n - posf, done = posf;
    const kR = clamp(Math.round(rem * 0.8), 0, 6), kL = mode === 'spread' ? clamp(Math.round(done * 0.8), 0, 6) : 0;
    const key = kR + '|' + kL + '|' + (rem > 0.02) + '|' + (done > 0.02);
    if (key === stackKey) return;
    stackKey = key;
    const lines = (k, dir) => {
      let s = '';
      for (let i = 1; i <= k; i++) s += `${dir * i}px ${i}px 0 ${i % 2 ? '#cdc2a8' : '#f2eadb'},`;
      return s;
    };
    const drop = '0 3px 6px rgba(0,0,0,.5), 0 22px 46px rgba(0,0,0,.62), 0 50px 90px rgba(0,0,0,.4)';
    stackR.style.display = rem > 0.02 ? 'block' : 'none';
    stackR.style.boxShadow = lines(kR, 1) + drop;
    stackL.style.display = mode === 'spread' && done > 0.02 ? 'block' : 'none';
    stackL.style.boxShadow = lines(kL, -1) + drop;
  }

  /* inclinaison douce selon la souris + décalage du livre fermé */
  const par = { x: 0, y: 0, tx: 0, ty: 0, run: false };
  function applyTilt() {
    tilt.style.transform = `translate3d(${shiftX.toFixed(1)}px,0,0) rotateX(${(-par.y * 3).toFixed(2)}deg) rotateY(${(par.x * 4).toFixed(2)}deg)`;
  }
  function setShift(posf) {
    let sx = 0;
    if (mode === 'spread') {
      const n = sheets.length;
      const a = smooth(clamp(1 - posf, 0, 1));
      const b = smooth(clamp(posf - (n - 1), 0, 1));
      sx = (-W / 2) * a + (W / 2) * b;
    }
    shiftX = sx;
    applyTilt();
  }
  function parLoop() {
    par.x += (par.tx - par.x) * 0.08; par.y += (par.ty - par.y) * 0.08;
    applyTilt();
    if (Math.abs(par.tx - par.x) > 0.002 || Math.abs(par.ty - par.y) > 0.002) requestAnimationFrame(parLoop); else par.run = false;
  }
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || reduceMotion) return;
    par.tx = e.clientX / innerWidth - 0.5; par.ty = e.clientY / innerHeight - 0.5;
    if (!par.run) { par.run = true; requestAnimationFrame(parLoop); }
  });

  /* ------------------------------------------------------------ bandes (page qui se courbe) */
  function place(el, left) {
    el.style.position = 'absolute'; el.style.inset = 'auto';
    el.style.left = left + 'px'; el.style.top = '0';
    el.style.width = W + 'px'; el.style.height = H + 'px';
  }

  function makeBend(frontEl, backEl, opts) {
    opts = opts || {};
    const root = div('bend');
    root.style.left = hingeX + 'px';
    const sw = W / N, fw = sw + 0.8;
    const strips = [];
    let parent = root;
    for (let i = 0; i < N; i++) {
      const st = div('strip');
      st.style.width = sw + 'px';
      st.style.left = (i ? sw : 0) + 'px';
      const sf = div('sface sf'), sb = div('sface sb');
      sf.style.width = sb.style.width = fw + 'px';
      const cf = frontEl.cloneNode(true); place(cf, -i * sw);
      if (opts.clipFront) cf.style.clipPath = opts.clipFront;
      if (opts.bandFront) cf.append(opts.bandFront.cloneNode(true));
      sf.append(cf);
      const cb = backEl ? backEl.cloneNode(true) : blankPage('lp');
      place(cb, -(W - fw - i * sw));
      if (opts.clipBack) cb.style.clipPath = opts.clipBack;
      if (opts.bandBack) cb.append(opts.bandBack.cloneNode(true));
      sb.append(cb);
      const shf = div('shade'), shb = div('shade');
      sf.append(shf); sb.append(shb);
      st.append(sf, sb);
      parent.append(st);
      parent = st;
      strips.push({ st, shf, shb });
    }
    return { root, strips };
  }

  function pose(bend, abs) {
    let prev = 0;
    const S = bend.strips;
    for (let i = 0; i < S.length; i++) {
      const a = abs[i];
      S[i].st.style.transform = `rotateY(${(a - prev).toFixed(3)}deg)`;
      prev = a;
      const c = Math.cos((a * Math.PI) / 180);
      S[i].shf.style.opacity = (0.36 * (1 - c)).toFixed(3);
      S[i].shb.style.opacity = (0.36 * (1 + c)).toFixed(3);
    }
  }

  const KAPPA = 34;
  function flipAngles(u) {
    const th = -180 * u, curl = -KAPPA * Math.sin(2 * Math.PI * u);
    return GE.map((g) => clamp(th + curl * g, -180, 0));
  }

  function updateCast(abs, u) {
    const sw = W / N;
    let xe = 0;
    for (let i = 0; i < abs.length; i++) xe += sw * Math.cos((abs[i] * Math.PI) / 180);
    const a = (0.5 * Math.sin(Math.PI * u)).toFixed(3);
    const pct = (Math.abs(xe) / W) * 100;
    if (xe > 0) {
      castR.style.display = 'block'; castL.style.display = 'none';
      castR.style.background = `linear-gradient(90deg, rgba(0,0,0,${a}) 0, rgba(0,0,0,${a}) ${pct.toFixed(1)}%, rgba(0,0,0,0) ${(pct + 22).toFixed(1)}%)`;
    } else if (mode === 'spread') {
      castL.style.display = 'block'; castR.style.display = 'none';
      castL.style.background = `linear-gradient(270deg, rgba(0,0,0,${a}) 0, rgba(0,0,0,${a}) ${pct.toFixed(1)}%, rgba(0,0,0,0) ${(pct + 22).toFixed(1)}%)`;
    } else { castR.style.display = castL.style.display = 'none'; }
  }

  /* ------------------------------------------------------------ tweens */
  function tween(from, to, dur, easeFn, cb) {
    return new Promise((res) => {
      const t0 = performance.now();
      (function step(now) {
        const t = clamp((now - t0) / (dur * TS), 0, 1);
        cb(from + (to - from) * easeFn(t), t);
        if (t < 1) requestAnimationFrame(step); else res();
      })(t0);
    });
  }

  /* ------------------------------------------------------------ tourner les pages */
  function beginFlip(dir) {
    const idx = dir > 0 ? pos : pos - 1;
    if (idx < 0 || idx >= sheets.length) return null;
    const s = sheets[idx];
    const bend = makeBend(s.front.el, s.back ? s.back.el : null);
    bend.root.style.zIndex = 800;
    book.append(bend.root);
    s.el.style.visibility = 'hidden';
    session = { idx, s, bend, dir, u: dir > 0 ? 0 : 1 };
    renderFlip(session.u);
    return session;
  }

  function renderFlip(u) {
    session.u = u;
    const abs = flipAngles(u);
    pose(session.bend, abs);
    updateCast(abs, u);
    const posf = session.idx + u;
    updateStacks(posf);
    setShift(posf);
  }

  function finishFlip(toU) {
    const { idx, s, bend } = session;
    bend.root.remove();
    castR.style.display = castL.style.display = 'none';
    pos = toU > 0.5 ? idx + 1 : idx;
    s.el.style.visibility = 'visible';
    session = null;
    layoutStatic();
  }

  async function flip(dir, opts) {
    opts = opts || {};
    if (locked || tearing) return;
    if ((dir > 0 && pos >= sheets.length) || (dir < 0 && pos <= 0)) return;
    locked = true;
    sound.resume();
    hideCaption();
    nav.classList.remove('show');
    const sess = beginFlip(dir);
    sound.flip(opts.dur ? 1.5 : 1);
    const to = dir > 0 ? 1 : 0;
    await tween(sess.u, to, opts.dur || (reduceMotion ? 350 : 1150), ease, (u) => renderFlip(u));
    finishFlip(to);
    locked = false;
    afterSettle();
  }

  function afterSettle() {
    updateNav();
    if (!tearDone && !tearing && pos < sheets.length && sheets[pos].front.torn) startTear();
    if (pendingResize && !locked && !tearing) { pendingResize = false; onResize(); }
  }

  async function restart() {
    if (locked || tearing) return;
    while (pos > 0) { await flip(-1, { dur: 430 }); await sleep(30); }
  }

  function updateNav() {
    const n = sheets.length;
    nav.classList.toggle('show', pos > 0 && !locked && !tearing);
    prevBtn.disabled = pos <= 0; nextBtn.disabled = pos >= n;
    let txt = '';
    if (mode === 'spread') {
      const L = pos > 0 ? pn(sheets[pos - 1].back) : null;
      const R = pos < n ? pn(sheets[pos].front) : null;
      if (L && R) txt = R - L === 1 ? `p. ${L}–${R}` : `p. ${L} · ${R}`;
      else txt = L ? `p. ${L}` : R ? `p. ${R}` : '';
    } else {
      const s = sheets[Math.min(pos, n - 1)];
      txt = 'p. ' + pn(s.front);
    }
    pageno.textContent = txt;
  }

  /* ------------------------------------------------------------ gestes */
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    if (e.target.closest('a, button')) return;
    sound.resume();
    if (locked || tearing) return;
    drag = { x0: e.clientX, y0: e.clientY, t0: performance.now(), started: false, dir: 0, lastX: e.clientX, lastT: performance.now(), vx: 0, id: e.pointerId };
  });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    const now = performance.now();
    drag.vx = (e.clientX - drag.lastX) / Math.max(1, now - drag.lastT);
    drag.lastX = e.clientX; drag.lastT = now;
    if (!drag.started) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      const dir = dx < 0 ? 1 : -1;
      if ((dir > 0 && pos >= sheets.length) || (dir < 0 && pos <= 0)) { drag = null; return; }
      locked = true; hideCaption(); nav.classList.remove('show');
      beginFlip(dir);
      sound.flip(1);
      drag.started = true; drag.dir = dir;
    }
    const span = mode === 'spread' ? W * 1.15 : W * 0.95;
    const u = drag.dir > 0 ? clamp(-dx / span, 0, 1) : 1 - clamp(dx / span, 0, 1);
    renderFlip(u);
  });
  async function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null;
    if (d.started) {
      const u = session.u;
      const progress = d.dir > 0 ? u : 1 - u;
      const flick = d.dir > 0 ? d.vx < -0.5 : d.vx > 0.5;
      const commit = progress > 0.3 || flick;
      const to = commit ? (d.dir > 0 ? 1 : 0) : (d.dir > 0 ? 0 : 1);
      await tween(u, to, 260 + 520 * Math.abs(to - u), ease, (v) => renderFlip(v));
      finishFlip(to);
      locked = false;
      afterSettle();
    } else if (e && e.type === 'pointerup' && performance.now() - d.t0 < 600) {
      const x = e.clientX;
      const dir = mode === 'spread' ? (x > innerWidth / 2 + shiftX ? 1 : -1) : (x > innerWidth * 0.33 ? 1 : -1);
      flip(pos === 0 ? 1 : dir);
    }
  }
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);

  addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); flip(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); flip(-1); }
    else if (e.key === 'Home') restart();
  });
  prevBtn.addEventListener('click', () => flip(-1));
  nextBtn.addEventListener('click', () => flip(1));
  book.addEventListener('click', (e) => { if (e.target.closest('[data-action="restart"]')) restart(); });

  /* ------------------------------------------------------------ la déchirure */
  const M = 38;
  const rj = mulberry32(20261225);
  const JN = Array.from({ length: M }, () => (rj() - 0.5) * 2);
  const JW = Array.from({ length: M }, () => 0.5 + rj() * 1.2);
  const JW2 = Array.from({ length: M }, () => 0.4 + rj() * 0.9);
  const jx = (k) => W * 0.036 + JN[k] * W * (k % 2 ? 0.009 : 0.016) + Math.sin(k * 0.5) * W * 0.008;
  const jy = (k) => (k / (M - 1)) * H;
  function frontPoint(yf) {
    const k0 = clamp(Math.floor((yf / H) * (M - 1)), 0, M - 2);
    const f = clamp((yf - jy(k0)) / (jy(k0 + 1) - jy(k0)), 0, 1);
    return [lerp(jx(k0), jx(k0 + 1), f), yf];
  }
  function jagList(yf) {
    const out = [];
    for (let k = 0; k < M; k++) { const y = jy(k); if (y < yf - 0.01) out.push([jx(k), y]); else break; }
    out.push(frontPoint(yf));
    return out;
  }
  const pts = (arr) => arr.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',');
  const polyA = (yf) => `polygon(0px 0px,${pts(jagList(yf))},${W}px ${yf.toFixed(1)}px,${W}px ${H}px,0px ${H}px)`;
  const polyB = (yf) => `polygon(${pts(jagList(yf))},${W}px ${yf.toFixed(1)}px,${W}px 0px)`;
  const polyBMirror = () => `polygon(${pts(jagList(H).map(([x, y]) => [W - x, y]))},0px ${H}px,0px 0px)`;

  function fiberSvg(kind, mirror) {
    const full = jagList(H);
    let a = full.map(([x, y]) => [x, y]);
    let b;
    if (kind === 'B') b = full.map(([x, y], i) => [x + (W * (JW[Math.min(i, M - 1)])) / 100, y]);
    else b = full.map(([x, y], i) => [x - (W * (JW2[Math.min(i, M - 1)])) / 100, y]);
    let poly = a.concat(b.reverse());
    if (mirror) poly = poly.map(([x, y]) => [W - x, y]);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'fiber');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.style.zIndex = 20;
    svg.innerHTML = `<polygon points="${poly.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ')}" fill="#f6f0e0" stroke="rgba(60,40,15,.28)" stroke-width=".7"/>`;
    return svg;
  }

  function pagePiece() {
    const p = masters.p8.cloneNode(true);
    p.style.position = 'absolute'; p.style.inset = '0'; p.style.width = '100%'; p.style.height = '100%';
    return p;
  }

  function screenPoint(px, py) {
    const r = book.getBoundingClientRect();
    return [r.left + (hingeX + px) * (r.width / (mode === 'spread' ? 2 * W : W)), r.top + py * (r.height / H)];
  }

  /* La page part en un éclair : déchirure + envol en ~1 s, sans temps mort ni reste visible. */
  async function startTear() {
    tearing = true; locked = true;
    nav.classList.remove('show');
    const K = pos, sheet = sheets[K];
    const frontEl = sheet.front.el, backEl = sheet.back ? sheet.back.el : null;
    const quick = reduceMotion;

    sound.resume();
    sound.windTo(0.85, 0.25);
    fx.windTarget(0.85);
    await sleep(quick ? 60 : 90);

    /* 1. la page se déchire d'un trait, du haut vers le bas */
    sheet.el.style.visibility = 'hidden';
    const tearEl = div('tear');
    tearEl.style.left = hingeX + 'px'; tearEl.style.zIndex = 790;
    tearEl.style.transformStyle = 'preserve-3d';
    const A = div(''), Bo = div(''), Bi = div('');
    Bi.style.cssText = 'position:absolute;inset:0';
    const pA = pagePiece(), pB = pagePiece();
    const bandA = fiberSvg('A', false), bandB = fiberSvg('B', false);
    A.append(pA, bandA);
    Bi.append(pB, bandB);
    Bo.append(Bi);
    tearEl.append(A, Bo);
    book.append(tearEl);
    A.style.clipPath = polyA(0); Bi.style.clipPath = polyB(0);
    bandA.style.clipPath = 'inset(0 0 100% 0)';

    sound.tear(quick ? 0.25 : 0.4);
    const td = quick ? 240 : 380;
    let tf = { x: 0, y: 0, z: 0, r: 0 };
    let lastEmit = 0;
    await tween(0, 1, td, (t) => t * t * (3 - 2 * t), (s, t) => {
      const yf = s * H;
      A.style.clipPath = polyA(yf);
      Bi.style.clipPath = polyB(yf);
      bandA.style.clipPath = `inset(0 0 ${(H - yf).toFixed(1)}px 0)`;
      const [px, py] = frontPoint(yf);
      Bo.style.transformOrigin = `${px.toFixed(1)}px ${py.toFixed(1)}px`;
      tf = { x: s * W * 0.05, y: -s * H * 0.02, z: s * 46, r: s * 9 };
      Bo.style.transform = `translate3d(${tf.x.toFixed(1)}px,${tf.y.toFixed(1)}px,${tf.z.toFixed(1)}px) rotateZ(${tf.r.toFixed(2)}deg)`;
      Bo.style.filter = `drop-shadow(${(-s * 1.2).toFixed(1)}px ${(s * 6).toFixed(1)}px ${(s * 9).toFixed(1)}px rgba(0,0,0,.4))`;
      const now = performance.now();
      if (now - lastEmit > 40 && t < 0.98) {
        lastEmit = now;
        const [sx, sy] = screenPoint(px, py);
        fx.emit(sx, sy, 2, 0.6);
      }
    });

    /* 2. arrachée, elle file dans le vent. Le petit talon collé à la reliure s'efface avec elle :
          il ne doit rester aucun morceau de la page dans le journal. */
    const [pxEnd] = frontPoint(H);
    const fly = makeBend(frontEl, backEl, {
      clipFront: polyB(H), clipBack: polyBMirror(),
      bandFront: fiberSvg('B', false), bandBack: fiberSvg('B', true)
    });
    fly.root.classList.add('fly');
    fly.root.style.zIndex = 810;
    fly.root.style.transformOrigin = `${pxEnd.toFixed(1)}px ${H}px`;
    fly.root.style.transform = `translate3d(${tf.x}px,${tf.y}px,${tf.z}px) rotateZ(${tf.r}deg)`;
    book.append(fly.root);
    Bo.remove();
    pose(fly, GE.map(() => 0));
    A.style.transition = `opacity ${(0.2 * TS).toFixed(2)}s linear`;
    A.style.opacity = '0';
    sound.windTo(1, 0.2);

    const fdur = quick ? 380 : 620;
    const Dx = innerWidth * 1.0, Dy = -innerHeight * 1.1;
    let lastEmit2 = 0;
    await tween(0, 1, fdur, (t) => t, (tau) => {
      const time = (tau * fdur) / 1000;
      const tx = tf.x + Dx * Math.pow(tau, 1.5) + W * 0.1 * Math.sin(tau * 8) * tau;
      const ty = tf.y + Dy * Math.pow(tau, 1.7) + H * 0.06 * Math.sin(tau * 6 + 1) * tau;
      const tz = tf.z + 360 * Math.sin(Math.PI * Math.min(1, tau * 1.1));
      const sc = 1 - 0.45 * tau;
      const rz = tf.r + 48 * tau + 16 * Math.sin(tau * 6) * tau;
      const rx = 64 * Math.sin(tau * 3.7) * Math.sqrt(tau);
      const ry = 78 * Math.sin(tau * 2.7 + 0.8) * Math.sqrt(tau);
      fly.root.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,${tz.toFixed(1)}px) rotateZ(${rz.toFixed(1)}deg) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
      const amp = 14 + 30 * Math.min(1, tau * 3);
      const abs = GE.map((g, i) => amp * Math.pow(g, 1.15) * Math.sin(time * 24 - i * 0.65) * (0.35 + 0.65 * Math.min(1, tau * 4)));
      pose(fly, abs);
      fx.windTarget(0.85 + 0.15 * Math.sin(tau * 3));
      const now = performance.now();
      if (now - lastEmit2 > 55 && tau < 0.8) {
        lastEmit2 = now;
        const r = fly.root.getBoundingClientRect();
        fx.emit(r.left + r.width * 0.5, r.top + r.height * 0.5, 2, 1.1);
      }
    });
    fly.root.remove();
    tearEl.remove();

    /* 3. la page n'existe plus dans le journal : elle est dans l'enveloppe, et nulle part ailleurs */
    sheets.splice(K, 1);
    sheet.el.remove();
    tearDone = true;
    const row = masters.p2.querySelector('.toc-secret');
    if (row) row.classList.add('gone');
    stackKey = '';
    tearing = false; locked = false;
    layoutStatic();

    sound.windTo(0, 1.6);
    fx.windTarget(0);
    showCaption();
    if (pendingResize) { pendingResize = false; onResize(); }
  }

  let capTimer = 0;
  function showCaption() {
    caption.classList.add('show');
    clearTimeout(capTimer);
    capTimer = setTimeout(hideCaption, 9000);
  }
  function hideCaption() { caption.classList.remove('show'); clearTimeout(capTimer); }

  /* ------------------------------------------------------------ vent et poussière (canvas) */
  const fx = (() => {
    const cv = $('#fx'), c = cv.getContext('2d');
    let w = 0, h = 0, dpr = 1, wind = 0, windT = 0, running = false, last = 0;
    const streaks = [], scraps = [];
    const rnd = Math.random;
    function resize() {
      dpr = Math.min(2, devicePixelRatio || 1);
      w = innerWidth; h = innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function windTarget(v) { windT = v; start(); }
    function emit(x, y, n, power) {
      for (let i = 0; i < n; i++) {
        scraps.push({
          x: x + (rnd() - 0.5) * 12, y: y + (rnd() - 0.5) * 12,
          vx: (120 + rnd() * 520) * power, vy: (-60 - rnd() * 360) * power + (rnd() - 0.4) * 80,
          rot: rnd() * 6.28, vr: (rnd() - 0.5) * 12, flip: rnd() * 6.28, vf: 4 + rnd() * 9,
          size: 2.5 + rnd() * 5.5, life: 0, ttl: 1.2 + rnd() * 1.6, col: rnd() < 0.7 ? '#f4eddc' : '#d9cfb6'
        });
      }
      start();
    }
    function start() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      wind += (windT - wind) * Math.min(1, dt * 2.2);
      c.clearRect(0, 0, w, h);
      if (!reduceMotion && wind > 0.03) {
        const rate = wind * 42;
        let k = rate * dt; while (k > 0) { if (rnd() < k) streaks.push({ x: -80 + rnd() * (w + 160), y: rnd() * h, len: 80 + rnd() * 240 * (0.5 + wind), v: 900 + rnd() * 1300, life: 0, ttl: 0.45 + rnd() * 0.6, a: 0.05 + rnd() * 0.12 }); k -= 1; }
      }
      c.lineCap = 'round';
      for (let i = streaks.length - 1; i >= 0; i--) {
        const s = streaks[i]; s.life += dt;
        if (s.life > s.ttl) { streaks.splice(i, 1); continue; }
        s.x += s.v * 0.94 * dt; s.y -= s.v * 0.34 * dt;
        const f = Math.sin((s.life / s.ttl) * Math.PI);
        c.strokeStyle = `rgba(255,240,215,${(s.a * f).toFixed(3)})`;
        c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - s.len * 0.94, s.y + s.len * 0.34); c.stroke();
      }
      for (let i = scraps.length - 1; i >= 0; i--) {
        const p = scraps[i]; p.life += dt;
        if (p.life > p.ttl) { scraps.splice(i, 1); continue; }
        p.vx += (500 * wind + 120) * dt; p.vy += (-120 * wind + 90) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.flip += p.vf * dt;
        const f = 1 - Math.pow(p.life / p.ttl, 3);
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.flip));
        c.globalAlpha = f; c.fillStyle = p.col;
        c.fillRect(-p.size, -p.size * 0.7, p.size * 2, p.size * 1.4);
        c.restore();
      }
      if (windT < 0.02 && wind < 0.03 && !streaks.length && !scraps.length) { running = false; c.clearRect(0, 0, w, h); return; }
      requestAnimationFrame(frame);
    }
    addEventListener('resize', resize);
    resize();
    return { windTarget, emit };
  })();

  /* ------------------------------------------------------------ sons (WebAudio, tout est synthétisé) */
  const sound = (() => {
    let ac = null, master = null, noise = null, on = true;
    let windGain = null;
    function init() {
      if (ac) return;
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ac.destination);
        const len = ac.sampleRate * 2;
        noise = ac.createBuffer(1, len, ac.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        // vent permanent (gain à 0 tant qu'on ne l'appelle pas)
        const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
        const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 520; f1.Q.value = 0.6;
        const f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1300; f2.Q.value = 3;
        windGain = ac.createGain(); windGain.gain.value = 0;
        const g2 = ac.createGain(); g2.gain.value = 0.18;
        const lfo = ac.createOscillator(); lfo.frequency.value = 0.37;
        const lfoG = ac.createGain(); lfoG.gain.value = 260;
        lfo.connect(lfoG); lfoG.connect(f1.frequency); lfo.start();
        src.connect(f1); src.connect(f2); f2.connect(g2); g2.connect(windGain); f1.connect(windGain); windGain.connect(master);
        src.start();
      } catch (e) { ac = null; }
    }
    function resume() { init(); if (ac && ac.state === 'suspended') ac.resume(); }
    function burst(t, d, freq, q, gain, type) {
      const s = ac.createBufferSource(); s.buffer = noise;
      const f = ac.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + d * 0.15); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t, Math.random() * 1.5); s.stop(t + d + 0.05);
    }
    return {
      resume,
      prepare: init,
      flip(speed) {
        if (!ac || !on) return;
        const t = ac.currentTime, d = 0.6 / (speed || 1);
        const s = ac.createBufferSource(); s.buffer = noise;
        const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
        f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(3400, t + d * 0.45); f.frequency.exponentialRampToValueAtTime(1400, t + d);
        const g = ac.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + d * 0.32); g.gain.exponentialRampToValueAtTime(0.001, t + d);
        s.connect(f); f.connect(g); g.connect(master);
        s.start(t, Math.random() * 1.5); s.stop(t + d + 0.05);
        burst(t + d * 0.78, 0.09, 220, 1, 0.12);  // petit "tap" quand la page retombe
      },
      tear(dur) {
        if (!ac || !on) return;
        const t0 = ac.currentTime;
        const n = Math.round(dur * 26);
        for (let i = 0; i < n; i++) {
          const p = i / n, t = t0 + p * dur + Math.random() * 0.02;
          burst(t, 0.02 + Math.random() * 0.035, 2200 + Math.random() * 3800, 0.8, (0.1 + 0.25 * Math.sin(Math.PI * Math.min(1, p * 1.2))) * (0.5 + Math.random() * 0.8), 'highpass');
        }
        burst(t0, dur * 0.9, 380, 0.5, 0.16);
        burst(t0 + dur, 0.3, 160, 1, 0.2);
      },
      windTo(level, secs) {
        if (!ac || !windGain) return;
        const t = ac.currentTime;
        windGain.gain.cancelScheduledValues(t);
        windGain.gain.setTargetAtTime(on ? level : 0, t, Math.max(0.05, secs / 3));
      },
      toggle() {
        on = !on;
        if (ac) master.gain.setTargetAtTime(on ? 0.9 : 0, ac.currentTime, 0.05);
        return on;
      }
    };
  })();
  sndBtn.addEventListener('click', () => {
    sound.resume();
    sndBtn.setAttribute('aria-pressed', String(sound.toggle()));
  });

  /* ------------------------------------------------------------ décor */
  function buildSprig() {
    const svg = $('#sprig'), r = mulberry32(5);
    const P = (t) => [(1 - t) * (1 - t) * 8 + 2 * (1 - t) * t * 130 + t * t * 310, (1 - t) * (1 - t) * 178 + 2 * (1 - t) * t * 150 + t * t * 46];
    const T = (t) => { const a = P(Math.max(0, t - 0.01)), b = P(Math.min(1, t + 0.01)); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    const greens = ['#17432c', '#1f5a3a', '#2a6e47', '#123823'];
    let s = '<path d="M8 178 Q130 150 310 46" stroke="#3a2815" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
    for (let i = 0; i < 48; i++) {
      const t = 0.05 + (i / 48) * 0.93, [x, y] = P(t), a = T(t);
      for (const side of [-1, 1]) {
        const ang = a + side * (0.7 + r() * 0.55), len = 26 + r() * 22 * (1 - t * 0.4);
        s += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + Math.cos(ang) * len).toFixed(1)}" y2="${(y + Math.sin(ang) * len).toFixed(1)}" stroke="${greens[(r() * 4) | 0]}" stroke-width="2.5" stroke-linecap="round"/>`;
      }
    }
    for (let i = 0; i < 7; i++) {
      const t = 0.18 + r() * 0.62, [x, y] = P(t), bx = x + (r() - 0.5) * 14, by = y + (r() - 0.5) * 14;
      s += `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="5.2" fill="#c2302a"/><circle cx="${(bx - 1.6).toFixed(1)}" cy="${(by - 1.8).toFixed(1)}" r="1.5" fill="#f3b3ab" opacity=".8"/>`;
    }
    svg.innerHTML = s;
  }
  function buildBokeh() {
    const b = $('#bokeh'), r = mulberry32(9);
    for (let i = 0; i < 10; i++) {
      const e = document.createElement('i'), sz = 36 + r() * 120;
      e.style.cssText = `width:${sz}px;height:${sz}px;left:${r() * 100}%;top:${r() * 100}%;animation-delay:${-r() * 5}s;animation-duration:${4 + r() * 4}s`;
      b.append(e);
    }
  }

  /* ------------------------------------------------------------ compte à rebours */
  function tickCountdown() {
    const ms = Math.max(0, new Date(G.CONFIG.eventDate).getTime() - Date.now());
    const set = (sel, v) => { const e = masters.p11.querySelector(sel); if (e) e.textContent = v; };
    set('[data-cd-d]', String(Math.floor(ms / 864e5)));
    set('[data-cd-h]', String(Math.floor(ms / 36e5) % 24).padStart(2, '0'));
    set('[data-cd-m]', String(Math.floor(ms / 6e4) % 60).padStart(2, '0'));
    set('[data-cd-s]', String(Math.floor(ms / 1e3) % 60).padStart(2, '0'));
  }

  /* ------------------------------------------------------------ redimensionnement */
  let rzTimer = 0;
  function onResize() {
    if (locked || tearing || session) { pendingResize = true; return; }
    const keep = pos < sheets.length ? sheets[pos].front.id : (sheets.length ? sheets[sheets.length - 1].back && sheets[sheets.length - 1].back.id : null);
    rebuild(keep);
  }
  addEventListener('resize', () => { clearTimeout(rzTimer); rzTimer = setTimeout(onResize, 140); });

  /* ------------------------------------------------------------ démarrage */
  buildSprig(); buildBokeh();
  // Le son se prépare dès le chargement (en veille) : son initialisation ne gèle plus le premier toucher
  setTimeout(() => { try { sound.prepare(); } catch (e) { /* pas de son */ } }, 700);
  tickCountdown(); setInterval(tickCountdown, 1000);

  const startAt = parseInt(params.get('p'), 10);
  if (!isNaN(startAt)) pos = startAt;
  rebuild(null);
  afterSettle();

  window.__gazette = { flip, restart, get pos() { return pos; }, get mode() { return mode; }, get sheets() { return sheets.length; }, get tearDone() { return tearDone; } };
})();
