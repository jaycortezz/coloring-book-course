/* Prompt Genie: app logic (routing, forms, My Book autofill, copy). */
(function () {
  const { MODULES, TOOLS, OPTIONS } = window.GENIE;
  const app = document.getElementById('app');
  const byId = Object.fromEntries(TOOLS.map((t, i) => [t.id, Object.assign(t, { index: i })]));
  const modOf = (n) => MODULES.find((m) => m.n === n);

  /* ---------- tiny utils ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const has = (x) => (Array.isArray(x) ? x.length > 0 : x !== undefined && x !== null && String(x).trim() !== '');
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  /* ---------- My Book (autofill memory) ---------- */
  const MEM_KEY = 'promptGenie.myBook.v1';
  let mem = store.get(MEM_KEY, {});
  const MEM_FIELDS = [
    { key: 'title', label: 'Book title', type: 'text', placeholder: 'e.g., Cozy Cat Café' },
    { key: 'subtitle', label: 'Subtitle', type: 'text' },
    { key: 'author', label: 'Author or pen name', type: 'text' },
    { key: 'theme', label: 'What the book is about', type: 'text', placeholder: 'e.g., Cozy cats in a little bakery' },
    { key: 'audience', label: 'Audience', type: 'select', options: OPTIONS.AUDIENCE },
    { key: 'pages', label: 'Number of coloring pages', type: 'number' },
    { key: 'trim', label: 'Book size', type: 'select', options: OPTIONS.TRIM },
    { key: 'detail', label: 'Detail level', type: 'select', options: OPTIONS.DETAIL },
    { key: 'orientation', label: 'Page shape', type: 'select', options: OPTIONS.ORIENT },
    { key: 'style', label: 'Art style instruction', type: 'textarea', placeholder: 'Paste the reusable style instruction from Module 2' },
  ];
  const saveMem = () => { store.set(MEM_KEY, mem); updateBookBadge(); };

  /* ---------- per-tool answers (kept for "Edit my answers") ---------- */
  const answers = {};
  let lastModule = 1;

  /* ---------- routing ---------- */
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const t = /^tool\/([\w-]+)/.exec(h);
    if (t && byId[t[1]]) renderTool(byId[t[1]]);
    else {
      const m = /^m([1-6])$/.exec(h);
      renderHome(m ? +m[1] : lastModule, !!m);
    }
  }
  window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });

  /* ---------- HOME ---------- */
  function renderHome(n, fromTab) {
    lastModule = n;
    const mod = modOf(n);
    document.title = 'Prompt Genie · The AI Coloring Book Blueprint';
    app.innerHTML = `
      <section class="hero">
        <p class="eyebrow">Companion tool · The AI Coloring Book Blueprint</p>
        <h1>What are you working on today?</h1>
        <p class="lede">Pick a step, answer a few quick questions, and Prompt Genie writes the prompt for you. Then paste it into ChatGPT, where the creating happens.</p>
        <ol class="how" aria-label="How it works">
          <li><span>1</span>Pick a task</li>
          <li><span>2</span>Answer a few questions</li>
          <li><span>3</span>Copy &amp; paste into ChatGPT</li>
        </ol>
      </section>

      <nav class="tabs" aria-label="Course modules">
        ${MODULES.map((m) => `
          <a href="#/m${m.n}" class="tab${m.n === n ? ' is-active' : ''}" style="--mc:${m.color}" ${m.n === n ? 'aria-current="page"' : ''}>
            <span class="tab-n">${m.n}</span><span class="tab-name">${m.short}</span>
          </a>`).join('')}
      </nav>

      <section class="module" style="--mc:${mod.color}" aria-labelledby="mod-h">
        <header class="module-head">
          <p class="module-kicker">Module ${mod.n}</p>
          <h2 id="mod-h">${esc(mod.name)}</h2>
          <p>${esc(mod.blurb)}</p>
        </header>
        <div class="cards">
          ${TOOLS.filter((t) => t.module === n).map((t) => `
            <a class="card" href="#/tool/${t.id}">
              <span class="card-icon" aria-hidden="true">${t.icon}</span>
              <span class="card-title">${esc(t.title)}</span>
              <span class="card-sum">${esc(t.summary)}</span>
              <span class="card-go" aria-hidden="true">→</span>
            </a>`).join('')}
        </div>
      </section>`;
    if (fromTab) app.querySelector('.tab.is-active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  /* ---------- TOOL ---------- */
  function initialValues(tool) {
    if (answers[tool.id]) return { values: answers[tool.id], fromMem: {} };
    const values = {}, fromMem = {};
    tool.fields.forEach((fd) => {
      if (fd.mem && has(mem[fd.mem]) && (fd.type !== 'chips' || fd.options.includes(mem[fd.mem]))) {
        values[fd.id] = mem[fd.mem]; fromMem[fd.id] = true;
      } else if (fd.type === 'multi') values[fd.id] = [];
      else values[fd.id] = fd.default ?? '';
    });
    return { values, fromMem };
  }

  function renderTool(tool, showResult) {
    const mod = modOf(tool.module);
    lastModule = tool.module;
    document.title = `${tool.title} · Prompt Genie`;
    app.innerHTML = `
      <a class="back" href="#/m${mod.n}">← Module ${mod.n}: ${esc(mod.name)}</a>
      <article class="tool" style="--mc:${mod.color}">
        <header class="tool-head">
          <span class="tool-icon" aria-hidden="true">${tool.icon}</span>
          <div>
            <p class="module-kicker">Module ${mod.n}</p>
            <h1>${esc(tool.title)}</h1>
            <p class="tool-desc">${esc(tool.desc)}</p>
          </div>
        </header>
        <div id="stage"></div>
      </article>`;
    showResult ? renderResult(tool) : renderForm(tool);
  }

  function fieldHTML(fd, val, fromMem) {
    const id = `f-${fd.id}`;
    const req = fd.required ? '<span class="req" aria-hidden="true">*</span>' : '';
    const tag = fromMem ? '<span class="memtag" title="Filled in from My Book">📖 My Book</span>' : '';
    const hint = fd.hint ? `<p class="hint" id="${id}-hint">${esc(fd.hint)}</p>` : '';
    const describedBy = fd.hint ? ` aria-describedby="${id}-hint"` : '';
    let control = '';
    if (fd.type === 'text') {
      control = `<input id="${id}" name="${fd.id}" type="text" value="${esc(val)}" placeholder="${esc(fd.placeholder || '')}"${describedBy} autocomplete="off">`;
    } else if (fd.type === 'number') {
      control = `<input id="${id}" name="${fd.id}" type="number" inputmode="numeric" value="${esc(val)}" min="${fd.min ?? ''}" max="${fd.max ?? ''}" placeholder="${esc(fd.placeholder || '')}"${describedBy} class="num">`;
    } else if (fd.type === 'textarea') {
      control = `<textarea id="${id}" name="${fd.id}" rows="${fd.rows || 3}" placeholder="${esc(fd.placeholder || '')}"${describedBy}>${esc(val)}</textarea>`;
    } else if (fd.type === 'chips' || fd.type === 'multi') {
      const multi = fd.type === 'multi';
      const sel = multi ? new Set(val || []) : null;
      return `
        <fieldset class="field" data-field="${fd.id}">
          <legend>${esc(fd.label)}${req}${tag}</legend>
          ${hint}
          <div class="chips" role="${multi ? 'group' : 'radiogroup'}">
            ${fd.options.map((o, i) => {
              const on = multi ? sel.has(o) : o === val;
              return `<label class="chip"><input type="${multi ? 'checkbox' : 'radio'}" name="${fd.id}" value="${esc(o)}" ${on ? 'checked' : ''} id="${id}-${i}"><span>${esc(o)}</span></label>`;
            }).join('')}
          </div>
          <p class="err" role="alert"></p>
        </fieldset>`;
    }
    return `
      <div class="field" data-field="${fd.id}">
        <label for="${id}">${esc(fd.label)}${req}${tag}</label>
        ${hint}
        ${control}
        <p class="err" role="alert"></p>
      </div>`;
  }

  function renderForm(tool) {
    const stage = document.getElementById('stage');
    const { values, fromMem } = initialValues(tool);
    const main = tool.fields.filter((fd) => !fd.more);
    const more = tool.fields.filter((fd) => fd.more);
    const moreOpen = more.some((fd) => has(values[fd.id]) && values[fd.id] !== (fd.default ?? '') && !fromMem[fd.id]);
    stage.innerHTML = `
      <form class="form" novalidate>
        ${main.map((fd) => fieldHTML(fd, values[fd.id], fromMem[fd.id])).join('')}
        ${more.length ? `
          <details class="more"${moreOpen ? ' open' : ''}>
            <summary>More options <span>(optional)</span></summary>
            <div class="more-body">${more.map((fd) => fieldHTML(fd, values[fd.id], fromMem[fd.id])).join('')}</div>
          </details>` : ''}
        <div class="form-foot">
          <button type="submit" class="btn primary big">✨ Generate Prompt</button>
          <p class="fine"><span class="req">*</span> required</p>
        </div>
      </form>`;
    const form = stage.querySelector('form');
    form.addEventListener('submit', (e) => { e.preventDefault(); generate(tool, form); });
    form.addEventListener('input', (e) => {
      const fld = e.target.closest('.field');
      if (fld) { fld.classList.remove('has-err'); fld.querySelector('.err').textContent = ''; fld.querySelector('.memtag')?.remove(); }
    });
  }

  function readForm(tool, form) {
    const v = {};
    tool.fields.forEach((fd) => {
      if (fd.type === 'multi') v[fd.id] = [...form.querySelectorAll(`input[name="${fd.id}"]:checked`)].map((i) => i.value);
      else if (fd.type === 'chips') v[fd.id] = form.querySelector(`input[name="${fd.id}"]:checked`)?.value ?? fd.default ?? '';
      else v[fd.id] = form.elements[fd.id].value;
    });
    return v;
  }

  function generate(tool, form) {
    const v = readForm(tool, form);
    const errs = {};
    tool.fields.forEach((fd) => { if (fd.required && !has(v[fd.id])) errs[fd.id] = fd.type === 'multi' ? 'Pick at least one.' : 'Please fill this in.'; });
    Object.assign(errs, (tool.validate && tool.validate(v)) || {});
    form.querySelectorAll('.field').forEach((el) => { el.classList.remove('has-err'); el.querySelector('.err').textContent = ''; });
    const bad = Object.keys(errs);
    if (bad.length) {
      bad.forEach((id) => {
        const el = form.querySelector(`[data-field="${id}"]`);
        if (!el) return;
        el.classList.add('has-err');
        el.querySelector('.err').textContent = errs[id];
        el.closest('details')?.setAttribute('open', '');
      });
      const first = form.querySelector(`[data-field="${bad[0]}"]`);
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      first?.querySelector('input, textarea')?.focus({ preventScroll: true });
      return;
    }
    answers[tool.id] = v;
    // Remember book basics for other tools.
    let changed = false;
    tool.fields.forEach((fd) => { if (fd.mem && has(v[fd.id]) && mem[fd.mem] !== v[fd.id]) { mem[fd.mem] = v[fd.id]; changed = true; } });
    if (changed) saveMem();
    renderResult(tool);
    document.querySelector('.tool-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- RESULT ---------- */
  function renderResult(tool) {
    const v = answers[tool.id];
    if (!v) return renderForm(tool);
    const stage = document.getElementById('stage');
    const prompt = tool.build(v).replace(/\n{3,}/g, '\n\n').trim();
    const before = typeof tool.before === 'function' ? tool.before(v) : tool.before;
    const after = tool.after;
    const next = TOOLS[tool.index + 1];
    stage.innerHTML = `
      <section class="result" aria-labelledby="res-h">
        <div class="result-head">
          <h2 id="res-h">Your prompt is ready!</h2>
          <p>Copy it, then paste it into ChatGPT. You can tweak the wording below first if you like.</p>
        </div>
        ${before ? `<p class="callout before"><strong>Before you paste:</strong> ${esc(before)}</p>` : ''}
        <label class="sr-only" for="prompt-out">Generated prompt</label>
        <textarea id="prompt-out" class="prompt" spellcheck="false">${esc(prompt)}</textarea>
        <div class="actions">
          <button type="button" class="btn primary big copy">📋 Copy Prompt</button>
          <a class="btn ghost" href="https://chatgpt.com/" target="_blank" rel="noopener">Open ChatGPT ↗</a>
        </div>
        <p class="copied" role="status" aria-live="polite"></p>
        ${after ? `<p class="callout after"><strong>Next:</strong> ${esc(after)}</p>` : ''}
        <div class="secondary">
          <button type="button" class="btn link edit">✏️ Edit my answers</button>
          <button type="button" class="btn link restart">↺ Start over</button>
        </div>
        ${next ? `
          <a class="upnext" href="#/tool/${next.id}" style="--mc:${modOf(next.module).color}">
            <span class="upnext-k">Up next${next.module !== tool.module ? ` · Module ${next.module}` : ''}</span>
            <span class="upnext-t">${next.icon} ${esc(next.title)}</span>
            <span class="upnext-s">${esc(next.summary)}</span>
          </a>` : `
          <p class="callout done">🎉 That’s the last step in the course. Congratulations on getting your book this far!</p>`}
      </section>`;
    const ta = stage.querySelector('.prompt');
    const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 4, window.innerHeight * 0.7) + 'px'; };
    fit(); ta.addEventListener('input', fit);
    stage.querySelector('.copy').addEventListener('click', (e) => copyText(ta.value, e.currentTarget));
    stage.querySelector('.edit').addEventListener('click', () => { renderForm(tool); document.querySelector('.tool-head')?.scrollIntoView({ block: 'start' }); });
    stage.querySelector('.restart').addEventListener('click', () => {
      // Start over clears this tool's answers. My Book basics still autofill.
      delete answers[tool.id];
      renderForm(tool);
      document.querySelector('.tool-head')?.scrollIntoView({ block: 'start' });
    });
  }

  async function copyText(text, btn) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    const status = document.querySelector('.copied');
    if (ok) {
      btn.textContent = '✅ Copied!'; btn.classList.add('is-done');
      status.textContent = 'Copied! Now open ChatGPT and paste it in (Ctrl+V or ⌘V).';
      setTimeout(() => { btn.textContent = '📋 Copy Prompt'; btn.classList.remove('is-done'); }, 2500);
    } else {
      const out = document.getElementById('prompt-out');
      out.focus(); out.select();
      status.textContent = 'Your browser blocked copying. The prompt is selected, so press Ctrl+C (or ⌘C) to copy it.';
    }
  }

  /* ---------- My Book drawer ---------- */
  const dlg = document.getElementById('mybook');
  function updateBookBadge() {
    const n = MEM_FIELDS.filter((m) => has(mem[m.key])).length;
    document.querySelectorAll('.book-count').forEach((el) => { el.textContent = n ? n : ''; el.hidden = !n; });
  }
  function openBook() {
    const body = dlg.querySelector('.book-fields');
    body.innerHTML = MEM_FIELDS.map((m) => {
      const id = `mb-${m.key}`, val = mem[m.key] ?? '';
      let c;
      if (m.type === 'select') c = `<select id="${id}" name="${m.key}"><option value="">Not set</option>${m.options.map((o) => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      else if (m.type === 'textarea') c = `<textarea id="${id}" name="${m.key}" rows="5" placeholder="${esc(m.placeholder || '')}">${esc(val)}</textarea>`;
      else c = `<input id="${id}" name="${m.key}" type="${m.type}" value="${esc(val)}" placeholder="${esc(m.placeholder || '')}">`;
      return `<div class="field${m.type === 'textarea' ? ' wide' : ''}"><label for="${id}">${esc(m.label)}</label>${c}</div>`;
    }).join('');
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  }
  function closeBook() { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); }
  document.querySelectorAll('[data-open-book]').forEach((b) => b.addEventListener('click', openBook));
  dlg.querySelector('[data-close]').addEventListener('click', closeBook);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeBook(); });
  dlg.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    mem = {};
    MEM_FIELDS.forEach((m) => { const v = (fd.get(m.key) || '').toString(); if (v.trim()) mem[m.key] = v; });
    saveMem();
    Object.keys(answers).forEach((k) => delete answers[k]); // let forms pick up the new basics
    closeBook(); route();
  });
  const clearBtn = dlg.querySelector('[data-clear]');
  let clearArmed = null;
  clearBtn.addEventListener('click', () => {
    // Two-step confirm (no browser pop-ups): first click arms, second click clears.
    if (!clearArmed) {
      clearBtn.textContent = 'Click again to clear';
      clearArmed = setTimeout(() => { clearArmed = null; clearBtn.textContent = 'Clear everything'; }, 3000);
      return;
    }
    clearTimeout(clearArmed); clearArmed = null; clearBtn.textContent = 'Clear everything';
    mem = {}; store.del(MEM_KEY); updateBookBadge();
    Object.keys(answers).forEach((k) => delete answers[k]);
    closeBook(); route();
  });

  updateBookBadge();
  route();
})();
