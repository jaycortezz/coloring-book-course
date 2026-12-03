/* The AI Coloring Book Blueprint: magazine engine.
 * - Unlocks the encrypted course content (assets/payload.js) with the course password.
 * - Lays pages out as leaves with a front and back; turning a page rotates a leaf around the spine.
 * - Desktop shows two-page spreads; narrow screens show one page at a time.
 * - Mounts Prompt Genie (from the encrypted content) in an overlay.
 */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const desk = $('#desk'), book = $('#book');
  const gate = $('#gate'), pwInput = $('#pw'), remember = $('#remember'), gateBtn = $('#gate-btn'), gateErr = $('#gate-err');
  const prevBtn = $('#prev'), nextBtn = $('#next'), indicator = $('#indicator');
  const resume = $('#resume');

  const KEY_STORE = 'aicbb.key.v1', PAGE_STORE = 'aicbb.page.v1', CHECK_STORE = 'aicbb.checks.v1', GENIE_STORE = 'aicbb.genie.v1';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TURN_MS = reduced ? 1 : 900;
  const FAST_MS = reduced ? 1 : 420;

  let pages = [];     // [{ node, id, title, module }]
  let leaves = [];
  let mode = 'single';
  let f = 0;          // number of leaves turned
  let maxF = 0;
  let busy = false;
  let opened = false;
  let content = null; // decrypted { pages, genie }

  /* ---------------- crypto ---------------- */
  const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const b64e = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  async function keyFromPassword(pw) {
    const P = window.MAGAZINE_PAYLOAD;
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64d(P.salt), iterations: P.iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']
    );
  }
  async function decrypt(key) {
    const P = window.MAGAZINE_PAYLOAD;
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(P.iv) }, key, b64d(P.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  /* ---------------- cover art: line-art flowers, partly colored in ---------------- */
  function drawCover(svg) {
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, parent) => {
      const e = document.createElementNS(NS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      (parent || svg).append(e);
      return e;
    };
    const g = el('g', { fill: '#fff', stroke: '#1b1712', 'stroke-width': 3.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const leaf = (x, y, len, ang, fill) => {
      const lg = el('g', { transform: `translate(${x} ${y}) rotate(${ang})` }, g);
      el('path', { d: `M0 0 C ${len * .3} ${-len * .34} ${len * .75} ${-len * .3} ${len} 0 C ${len * .75} ${len * .3} ${len * .3} ${len * .34} 0 0 Z`, fill }, lg);
      el('path', { d: `M${len * .1} 0 Q ${len * .5} ${-len * .05} ${len * .88} 0`, fill: 'none', 'stroke-width': 2 }, lg);
    };
    const flower = (cx, cy, r, n, colorFn, center) => {
      const fg = el('g', {}, g);
      const w = Math.PI * r / n * 1.2;
      for (let i = 0; i < n; i++) {
        el('path', {
          d: `M0 0 C ${r * .22} ${-w} ${r * .95} ${-w * .92} ${r} 0 C ${r * .95} ${w * .92} ${r * .22} ${w} 0 0 Z`,
          fill: colorFn(i), transform: `translate(${cx} ${cy}) rotate(${i * 360 / n})`,
        }, fg);
      }
      el('circle', { cx, cy, r: r * .3, fill: center }, fg);
      for (let j = 0; j < 7; j++) {
        const a = j / 7 * Math.PI * 2;
        el('circle', { cx: cx + Math.cos(a) * r * .15, cy: cy + Math.sin(a) * r * .15, r: 2.3, fill: '#1b1712', stroke: 'none' }, fg);
      }
    };
    el('path', { d: 'M250 200 C 240 280 228 330 214 420', fill: 'none' }, g);
    el('path', { d: 'M105 300 C 118 340 128 380 136 420', fill: 'none' }, g);
    el('path', { d: 'M335 345 C 338 365 340 390 342 420', fill: 'none' }, g);
    leaf(232, 312, 72, -150, '#8fd0aa');
    leaf(236, 350, 64, -32, '#fff');
    leaf(124, 352, 56, -40, '#8fd0aa');
    leaf(120, 378, 50, -148, '#fff');
    leaf(338, 382, 42, -35, '#fff');
    flower(250, 168, 106, 12, (i) => (i >= 2 && i <= 6 ? '#f7a6bd' : '#fff'), '#f7c948');
    flower(105, 262, 72, 9, (i) => (i < 4 ? '#b9a5f0' : '#fff'), '#fff');
    flower(336, 318, 48, 8, () => '#fff', '#f7c948');
    const star = (x, y, s) => el('path', { d: `M${x} ${y - s} Q ${x} ${y} ${x + s} ${y} Q ${x} ${y} ${x} ${y + s} Q ${x} ${y} ${x - s} ${y} Q ${x} ${y} ${x} ${y - s} Z`, fill: '#fff', 'stroke-width': 2.4 }, g);
    star(372, 92, 10); star(150, 52, 9);
    const pg = el('g', { transform: 'translate(36 400) rotate(-38)', 'stroke-width': 3 }, g);
    el('rect', { x: 0, y: -11, width: 190, height: 22, rx: 2, fill: '#e2603b' }, pg);
    el('line', { x1: 0, y1: -3.6, x2: 190, y2: -3.6, 'stroke-width': 1.6 }, pg);
    el('line', { x1: 0, y1: 3.6, x2: 190, y2: 3.6, 'stroke-width': 1.6 }, pg);
    el('path', { d: 'M190 -11 L228 0 L190 11 Z', fill: '#f1d7b0' }, pg);
    el('path', { d: 'M215 -3.8 L228 0 L215 3.8 Z', fill: '#e2603b' }, pg);
  }

  /* ---------------- pages ---------------- */
  function coverPage() {
    const node = $('#cover-tpl').content.firstElementChild.cloneNode(true);
    drawCover($('svg', node));
    return { node, id: 'cover', title: '', module: '' };
  }
  function parsePages(html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    return [...t.content.children].filter((el) => el.matches('section.page')).map((el) => ({
      node: el, id: el.dataset.id || '', title: el.dataset.title || '', module: el.dataset.module || '',
    }));
  }
  const indexOf = (id) => pages.findIndex((p) => p.id === id);

  /* ---------------- sizing ---------------- */
  function wantMode() {
    if (!opened) return 'single';
    return innerWidth >= 820 && innerWidth / innerHeight > 0.95 ? 'spread' : 'single';
  }
  function layout() {
    const vw = innerWidth, vh = innerHeight;
    const set = (k, v) => root.style.setProperty(k, v);
    let pw, ph;
    if (!opened) {
      const wide = vw >= 860 && vh >= 520;
      desk.dataset.layout = wide ? 'wide' : 'narrow';
      if (wide) {
        const gateW = 300, gap = 56;
        ph = Math.min(vh * 0.74, 760);
        pw = Math.min(ph * 0.773, vw - gateW - gap * 2 - 80);
        ph = pw / 0.773;
        set('--lock-x', -(gateW + gap) / 2 + 'px');
        set('--lock-y', '0px');
      } else {
        const gateH = 300;
        ph = Math.min(vh - gateH - 24, ((vw - 40) * 0.8) / 0.773);
        ph = Math.max(ph, 200);
        pw = ph * 0.773;
        set('--lock-x', '0px');
        set('--lock-y', -(gateH / 2) + 'px');
      }
    } else if (mode === 'spread') {
      ph = Math.min(vh - 56 - 76, 1100);
      pw = Math.min(ph * 0.773, (vw - 48) / 2);
      ph = pw / 0.773;
    } else {
      pw = Math.min(vw - 16, 640);
      ph = vh - 56 - 74;
    }
    set('--pw', Math.floor(pw) + 'px');
    set('--ph', Math.floor(ph) + 'px');
  }

  /* ---------------- building the magazine ---------------- */
  function makeFace(idx, side) {
    const face = document.createElement('div');
    face.className = 'face ' + side;
    const p = pages[idx];
    if (!p) { face.classList.add('blank'); return face; }
    face.dataset.page = idx;
    if (p.module) face.dataset.module = p.module;
    const inner = p.node.cloneNode(true);
    inner.classList.add('page-inner');
    face.append(inner);
    if (idx > 0 && p.id !== 'back') {
      const fo = document.createElement('footer');
      fo.className = 'folio';
      fo.innerHTML = '<span class="fo-n"></span><span class="fo-t"></span>';
      fo.firstChild.textContent = idx;
      fo.lastChild.textContent = p.title;
      face.append(fo);
    }
    if (opened) {
      const last = idx === pages.length - 1;
      if (side === 'front' && !last) face.append(corner('next'));
      if (side === 'back') face.append(corner('prev'));
    }
    return face;
  }
  function corner(dir) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'corner ' + dir;
    b.setAttribute('aria-label', dir === 'next' ? 'Turn to the next page' : 'Turn to the previous page');
    b.tabIndex = -1;
    return b;
  }

  function build(keepPage) {
    mode = wantMode();
    desk.dataset.mode = mode;
    root.classList.toggle('reader', opened && mode === 'single');
    layout();
    book.innerHTML = '';
    leaves = [];
    const per = mode === 'spread' ? 2 : 1;
    const n = Math.ceil(pages.length / per);
    for (let k = 0; k < n; k++) {
      const leaf = document.createElement('div');
      leaf.className = 'leaf';
      leaf.append(makeFace(k * per, 'front'), makeFace(per === 2 ? k * per + 1 : -1, 'back'));
      book.append(leaf);
      leaves.push(leaf);
    }
    // In spreads, an even page total puts the back cover on the back of the last leaf: allow turning it.
    maxF = mode === 'spread' && pages.length % 2 === 0 ? n : n - 1;
    f = pageToF(keepPage || 0);
    hydrate(book);
    fitSoon();
    book.classList.add('instant');
    placeAll();
    void book.offsetWidth;
    book.classList.remove('instant');
    update();
  }

  const pageToF = (p) => {
    p = Math.max(0, Math.min(p, pages.length - 1));
    return Math.min(mode === 'spread' ? Math.ceil(p / 2) : p, maxF);
  };
  const currentPage = () => (mode === 'spread' ? (f === 0 ? 0 : 2 * f - 1) : f);

  function placeAll() {
    leaves.forEach((leaf, k) => {
      const flipped = k < f;
      leaf.classList.toggle('flipped', flipped);
      leaf.style.zIndex = flipped ? k + 1 : leaves.length - k;
      const near = k >= f - 2 && k <= f + 1;
      leaf.classList.toggle('far', !near);
      leaf.classList.toggle('current', k === f);
      const visible = k === f || (mode === 'spread' && k === f - 1);
      leaf.inert = !visible;
      leaf.setAttribute('aria-hidden', String(!visible));
    });
    book.classList.toggle('closed', mode === 'spread' && f === 0);
    book.classList.toggle('closed-end', mode === 'spread' && f === leaves.length);
  }

  function update() {
    const total = pages.length - 1;
    if (f === 0) indicator.textContent = 'Cover';
    else if (mode === 'spread' && 2 * f - 1 >= total) indicator.textContent = 'Back cover';
    else if (mode === 'spread') indicator.textContent = `Pages ${2 * f - 1}–${Math.min(2 * f, total)} of ${total}`;
    else indicator.textContent = `Page ${f} of ${total}`;
    prevBtn.disabled = f === 0;
    nextBtn.disabled = f >= maxF;
  }

  /* ---------------- turning pages ---------------- */
  function turnTo(target) {
    target = Math.max(0, Math.min(target, maxF));
    if (busy || target === f || !leaves.length) return;
    const dir = target > f ? 1 : -1;
    if (root.classList.contains('reader')) { readerTurn(target, dir); return; }
    // Long jumps: skip ahead instantly, then riffle the last few pages.
    if (Math.abs(target - f) > 5) {
      f = target - dir * 4;
      book.classList.add('instant');
      placeAll();
      void book.offsetWidth;
      book.classList.remove('instant');
    }
    const steps = Math.abs(target - f);
    const many = steps > 1;
    const ms = many ? FAST_MS : TURN_MS;
    book.style.setProperty('--dur', ms + 'ms');
    busy = true;
    leaves.forEach((l) => l.classList.remove('far'));
    let i = 0;
    const step = () => {
      const k = dir > 0 ? f : f - 1;
      const leaf = leaves[k];
      if (!leaf) { busy = false; placeAll(); update(); return; }
      leaf.inert = false;
      leaf.setAttribute('aria-hidden', 'false');
      leaf.classList.add('turning');
      leaf.style.zIndex = 2000 + i;
      f += dir;
      leaf.classList.toggle('flipped', dir > 0);
      book.classList.toggle('closed', mode === 'spread' && f === 0);
      book.classList.toggle('closed-end', mode === 'spread' && f === leaves.length);
      setTimeout(() => leaf.classList.remove('turning'), ms);
      i += 1;
      if (i < steps) setTimeout(step, many ? 90 : ms);
      else setTimeout(() => { busy = false; placeAll(); update(); afterTurn(); }, ms + 30);
    };
    update();
    step();
  }
  // Phone reader: swap pages with a short slide and go back to the top of the new page.
  function readerTurn(target, dir) {
    leaves.forEach((l) => l.classList.remove('enter-next', 'enter-prev'));
    f = target;
    placeAll();
    update();
    const leaf = leaves[f];
    void leaf.offsetWidth;
    leaf.classList.add(dir > 0 ? 'enter-next' : 'enter-prev');
    window.scrollTo(0, 0);
    afterTurn();
  }
  const next = () => turnTo(f + 1);
  const prev = () => turnTo(f - 1);

  function afterTurn() {
    const p = currentPage();
    unlockGenieAt(p);
    store.set(PAGE_STORE, String(p));
    try { history.replaceState(null, '', p > 0 ? '#page-' + p : location.pathname + location.search); } catch (e) { /* ignore */ }
    resume.hidden = true;
  }

  function goto(id) {
    const i = indexOf(id);
    if (i < 0) return;
    closeGenie();
    turnTo(pageToF(i));
  }

  /* ---------------- page features ---------------- */
  const escAttr = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getChecks = () => { try { return JSON.parse(store.get(CHECK_STORE) || '{}'); } catch (e) { return {}; } };

  function hydrate(scope) {
    $$('[data-page-of]', scope).forEach((el) => { const i = indexOf(el.dataset.pageOf); el.textContent = i > 0 ? i : ''; });
    const checks = getChecks();
    $$('input[data-check]', scope).forEach((cb) => { cb.checked = !!checks[cb.dataset.check]; });
    updateProgress();
    $$('.prompt-box', scope).forEach((box) => {
      if (box.querySelector('.copy-btn')) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'copy-btn';
      b.textContent = 'Copy prompt';
      box.append(b);
    });
    $$('.img-ph', scope).forEach((ph) => {
      const src = (ph.dataset.src || '').trim();
      ph.classList.toggle('has-img', !!src);
      ph.innerHTML = src
        ? `<img src="${escAttr(src)}" alt="${escAttr(ph.dataset.alt || '')}" loading="lazy">`
        : '<span class="ph-icon" aria-hidden="true">🖼️</span><span>Example image<br>coming soon</span>';
    });
    $$('.video', scope).forEach((v) => {
      const src = (v.dataset.src || '').trim();
      v.innerHTML = src
        ? `<iframe src="${escAttr(src)}" title="Module video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>`
        : '<div class="video-ph"><span class="play" aria-hidden="true"></span><b>Video walkthrough</b><span>Coming soon</span></div>';
    });
  }
  function updateProgress() {
    const keys = pages.flatMap((p) => $$('input[data-check^="c-"]', p.node).map((i) => i.dataset.check));
    if (!keys.length) return;
    const checks = getChecks();
    const done = keys.filter((k) => checks[k]).length;
    $$('[data-progress]', book).forEach((el) => { el.textContent = `${done} of ${keys.length} done${done === keys.length ? ' 🎉' : ''}`; });
  }

  async function copyText(text, btn) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    const label = btn.textContent;
    btn.textContent = ok ? 'Copied!' : 'Select the text and copy it';
    btn.classList.toggle('done', ok);
    setTimeout(() => { btn.textContent = label; btn.classList.remove('done'); }, 2200);
  }

  /* ---------------- Prompt Genie ----------------
   * The Genie stays out of sight until the student reaches Module 2, Lesson 2 (data-id "m2-l2"),
   * so it's met at the point in the course where it's meant to be used. */
  const genieUnlocked = () => store.get(GENIE_STORE) === '1';
  function syncGenieButton() { desk.classList.toggle('genie-locked', !genieUnlocked()); }
  function unlockGenieAt(p) {
    if (genieUnlocked()) return;
    const at = indexOf('m2-l2');
    const lastShown = mode === 'spread' ? Math.min(p + 1, pages.length - 1) : p;
    if (at >= 0 && lastShown >= at) { store.set(GENIE_STORE, '1'); syncGenieButton(); }
  }
  syncGenieButton();

  /* ---------------- fit pages on desktop ----------------
   * Spreads never scroll: if a page's content is taller than the page, shrink its text a little
   * (down to 82%). Only a page that still doesn't fit falls back to scrolling. */
  function fitPages() {
    $$('.page-inner', book).forEach((el) => {
      el.style.setProperty('--fit', 1);
      el.classList.toggle('scrolls', false);
      if (mode !== 'spread' || el.classList.contains('p-cover')) return;
      let fit = 1;
      while (el.scrollHeight > el.clientHeight + 1 && fit > 0.82) {
        fit = Math.round((fit - 0.03) * 100) / 100;
        el.style.setProperty('--fit', fit);
      }
      el.classList.toggle('scrolls', el.scrollHeight > el.clientHeight + 1);
    });
  }
  let fitTimer = 0;
  const fitSoon = () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitPages, 60); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSoon);
  let genieMounted = false;
  const genieOverlay = $('#genie');
  function openGenie() {
    if (!content) return;
    if (!genieMounted) mountGenie();
    genieOverlay.hidden = false;
    setTimeout(() => $('#genie-close').focus(), 0);
  }
  function closeGenie() { genieOverlay.hidden = true; }
  function mountGenie() {
    const host = $('#genie-host');
    const shadow = host.attachShadow({ mode: 'open' });
    const css = content.genie.css
      .replace(/:root\b/g, ':host')
      .replace(/(^|[\s,}])body(?=\s*[{,])/gm, '$1.genie-body');
    shadow.innerHTML = `<style>${css}\n:host{display:block}.genie-body{min-height:100%}</style><div class="genie-body">${content.genie.body}</div>`;
    window.GENIE_ROOT = shadow;
    const s = document.createElement('script');
    s.textContent = content.genie.js;
    document.body.append(s);
    genieMounted = true;
  }
  $('#genie-close').addEventListener('click', closeGenie);
  genieOverlay.addEventListener('click', (e) => { if (e.target === genieOverlay) closeGenie(); });

  /* ---------------- downloads ---------------- */
  function download(name, btn) {
    const b64 = content && content.files && content.files[name];
    if (!b64) { btn.textContent = 'Not available yet'; return; }
    const bytes = b64d(b64);
    const type = /\.pdf$/i.test(name) ? 'application/pdf' : 'application/octet-stream';
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    const label = btn.textContent;
    btn.textContent = '✓ Downloaded';
    setTimeout(() => { btn.textContent = label; }, 2500);
  }

  /* ---------------- events ---------------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-goto], [data-genie], [data-download], .copy-btn, .corner');
    if (!t || !opened) return;
    if (t.matches('[data-goto]')) { e.preventDefault(); goto(t.dataset.goto); }
    else if (t.matches('[data-genie]')) openGenie();
    else if (t.matches('[data-download]')) download(t.dataset.download, t);
    else if (t.matches('.copy-btn')) copyText(t.parentElement.querySelector('pre').textContent, t);
    else if (t.matches('.corner.next')) next();
    else if (t.matches('.corner.prev')) prev();
  });
  book.addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-check]');
    if (!cb) return;
    const checks = getChecks();
    if (cb.checked) checks[cb.dataset.check] = 1; else delete checks[cb.dataset.check];
    store.set(CHECK_STORE, JSON.stringify(checks));
    // keep the master copy in sync so rebuilt pages remember it
    updateProgress();
  });
  prevBtn.addEventListener('click', prev);
  nextBtn.addEventListener('click', next);
  document.addEventListener('keydown', (e) => {
    if (!genieOverlay.hidden) { if (e.key === 'Escape') closeGenie(); return; }
    if (!opened || e.target.closest('input, textarea, select')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
  });
  let touch = null;
  book.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; touch = { x: t.clientX, y: t.clientY }; }, { passive: true });
  book.addEventListener('touchend', (e) => {
    if (!touch) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? next : prev)();
  }, { passive: true });

  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (busy) return;
      if (wantMode() !== mode) build(currentPage());
      else { layout(); fitSoon(); }
    }, 120);
  });

  /* ---------------- unlocking ---------------- */
  function savedPage() {
    const h = /^#page-(\d+)$/.exec(location.hash);
    const n = h ? +h[1] : +(store.get(PAGE_STORE) || 0);
    return Number.isFinite(n) ? n : 0;
  }

  function openMagazine() {
    opened = true;
    pages = [coverPage(), ...parsePages(content.pages)];
    desk.dataset.state = 'open';
    build(0);
    const target = Math.min(savedPage(), pages.length - 1);
    setTimeout(() => {
      turnTo(1);
      if (target > 2) {
        setTimeout(() => {
          $('#resume-text').textContent = `Pick up where you left off on page ${target}?`;
          resume.hidden = false;
          $('#resume-go').onclick = () => { resume.hidden = true; turnTo(pageToF(target)); };
        }, TURN_MS + 200);
      }
    }, reduced ? 0 : 850);
  }
  $('#resume-x').addEventListener('click', () => { resume.hidden = true; });

  function showError(msg) {
    gateErr.textContent = msg;
    gate.classList.remove('shake');
    void gate.offsetWidth;
    gate.classList.add('shake');
  }

  gate.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (content) { openMagazine(); return; }
    const pw = pwInput.value;
    if (!pw) { showError('Enter your course password.'); pwInput.focus(); return; }
    gateBtn.disabled = true;
    gateBtn.textContent = 'Opening…';
    gateErr.textContent = '';
    try {
      const key = await keyFromPassword(pw);
      content = await decrypt(key);
      if (remember.checked) store.set(KEY_STORE, b64e(await crypto.subtle.exportKey('raw', key)));
      openMagazine();
    } catch (err) {
      showError('That password didn’t work. Check it and try again.');
      pwInput.select();
    } finally {
      gateBtn.disabled = false;
      gateBtn.textContent = 'Open the magazine';
    }
  });

  $('#gate-forget').addEventListener('click', () => {
    store.del(KEY_STORE);
    content = null;
    $('#gate-pw').hidden = false;
    $('#gate-welcome').hidden = true;
    $('#gate-forget').hidden = true;
    pwInput.focus();
  });

  async function init() {
    pages = [coverPage()];
    build(0);
    if (!window.MAGAZINE_PAYLOAD || !window.crypto || !crypto.subtle) {
      gateErr.textContent = !window.MAGAZINE_PAYLOAD
        ? 'The course content hasn’t been built yet.'
        : 'This browser can’t open the magazine. Try an up-to-date Chrome, Safari, Edge, or Firefox.';
      gateBtn.disabled = true;
      return;
    }
    const saved = store.get(KEY_STORE);
    if (saved) {
      try {
        const key = await crypto.subtle.importKey('raw', b64d(saved), 'AES-GCM', false, ['decrypt']);
        content = await decrypt(key);
        $('#gate-pw').hidden = true;
        $('#gate-welcome').hidden = false;
        $('#gate-forget').hidden = false;
      } catch (err) {
        store.del(KEY_STORE); // password changed since last visit
      }
    }
  }
  init();
})();
