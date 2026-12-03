/*
 * Prompt Genie: turns a few answers into ready-to-paste ChatGPT image prompts (a test page or the whole book).
 * To change the art styles or the prompt wording, edit STYLES, tail(), testPrompt() and bookPrompt() below.
 */
(function () {
  // The five art styles in the dropdown.
  //   desc: what the student sees under the dropdown
  //   tags: the style words added to every image prompt
  const STYLES = [
    { name: 'Bold & Easy', desc: 'Thick outlines, big simple shapes, little detail. Relaxing and great for all ages.',
      tags: 'thick bold black outlines, large simple shapes, minimal detail' },
    { name: 'Cute & Cozy', desc: 'Chubby, rounded characters with happy faces in cozy little settings.',
      tags: 'smooth rounded black outlines, cute and cozy style, chubby original characters with happy faces' },
    { name: 'Mandala & Patterns', desc: 'Detailed, repeating patterns and decorative designs. Popular with adults.',
      tags: 'fine crisp black lines, symmetrical design filled with intricate repeating patterns' },
    { name: 'Detailed Scenes', desc: 'Full, intricate scenes with lots to discover. Best for experienced colorers.',
      tags: 'fine clean black lines, highly detailed full-page scene with foreground and background detail' },
    { name: 'Cartoon & Whimsical', desc: 'Playful, expressive cartoon drawings with a fun storybook feel.',
      tags: 'medium black outlines, playful whimsical cartoon style, expressive exaggerated shapes' },
  ];

  const $ = (id) => document.getElementById(id);
  const theme = $('theme'), count = $('count'), style = $('style'), scene = $('scene'), avoid = $('avoid');
  const out = $('prompt'), copyBtn = $('copy'), status = $('status');
  const modeInputs = [...document.querySelectorAll('input[name="mode"]')];
  const mode = () => (modeInputs.find((r) => r.checked) || modeInputs[0]).value;

  style.innerHTML = STYLES.map((s, i) => `<option value="${i}">${s.name}</option>`).join('');

  // Remember the student's last answers on this device (a convenience only).
  const KEY = 'promptGenie.simple.v2';
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (saved.theme) theme.value = saved.theme;
    if (saved.count) count.value = saved.count;
    if (saved.scene) scene.value = saved.scene;
    if (saved.avoid) avoid.value = saved.avoid;
    if (saved.style in STYLES) style.value = saved.style;
    if (saved.mode) modeInputs.forEach((r) => (r.checked = r.value === saved.mode));
  } catch (e) { /* storage unavailable */ }

  // Added to every image prompt so trends and aesthetics (e.g., "Y2K kitty") never turn into famous characters or brands.
  const ORIGINAL = 'Interpret any named aesthetic or trend as general visual inspiration only. Create original characters and designs, with no recognizable copyrighted characters, logos, brand marks, or trademarked designs.';

  // The fixed part of every image prompt, in the course's format.
  const tail = (s, avoid) =>
    `Coloring book page, portrait orientation, ${s.tags}, pure black and white, no shading, gray, or solid black fills, white background, no text or border, with every object fully inside the page. ${ORIGINAL}` +
    (avoid ? ` Do not include ${avoid}.` : '');

  const sentence = (x) => { x = x.replace(/[.\s]+$/, ''); return x.charAt(0).toUpperCase() + x.slice(1); };

  function testPrompt(t, s, sc, avoid) {
    const scene = sc ? `${sentence(sc)}, ${t} theme` : `A scene of ${t}, filled with the theme's most recognizable objects`;
    return `${scene}. ${tail(s, avoid)}`;
  }

  function bookPrompt(t, n, s, avoid) {
    if (n === 1) return testPrompt(t, s, '', avoid);
    return [
      `Create a ${n}-page coloring book about ${t} in a ${s.name} style.`,
      '',
      `First, write ${n} numbered image prompts, one for each page. Make every scene different, with a clear main subject and 3 to 5 specific objects that fit the theme. Write each prompt in exactly this format:`,
      '',
      `[Scene description]. ${tail(s, avoid)}`,
      '',
      "Don't create any images yet. Wait for me to approve the list.",
      '',
      'After I approve, create page 1 only, then stop. Only create the next page when I reply "next". If I give feedback instead, fix that page and stop again.',
    ].join('\n');
  }

  let current = '';
  function update() {
    const m = mode();
    document.querySelectorAll('[data-for]').forEach((el) => { el.hidden = el.dataset.for !== m; });
    const s = STYLES[style.value] || STYLES[0];
    $('style-desc').textContent = s.desc;
    const t = theme.value.trim();
    const n = Math.min(Math.max(parseInt(count.value, 10) || 0, 0), 200);
    try {
      localStorage.setItem(KEY, JSON.stringify({ mode: m, theme: theme.value, count: count.value, scene: scene.value, avoid: avoid.value, style: style.value }));
    } catch (e) { /* ignore */ }

    let msg = '';
    if (!t) msg = "Type what your coloring book is about and your prompt will appear here.";
    else if (m === 'book' && !n) msg = 'Enter how many designs you want.';
    if (msg) {
      current = '';
      out.classList.add('is-empty');
      out.textContent = msg;
      copyBtn.disabled = true;
      return;
    }
    const av = avoid.value.trim().replace(/[.\s]+$/, '');
    current = m === 'test' ? testPrompt(t, s, scene.value.trim(), av) : bookPrompt(t, n, s, av);
    out.classList.remove('is-empty');
    out.textContent = current;
    copyBtn.disabled = false;
  }

  async function copy() {
    if (!current) return;
    let ok = false;
    try { await navigator.clipboard.writeText(current); ok = true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = current; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    if (ok) {
      copyBtn.textContent = '✅ Copied!';
      copyBtn.classList.add('is-done');
      status.textContent = 'Copied! Now paste it into ChatGPT (Ctrl+V or ⌘V).';
      setTimeout(() => { copyBtn.textContent = '📋 Copy Prompt'; copyBtn.classList.remove('is-done'); status.textContent = ''; }, 2500);
    } else {
      const r = document.createRange(); r.selectNodeContents(out);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      status.textContent = 'Your browser blocked copying. The prompt is selected, so press Ctrl+C (or ⌘C).';
    }
  }

  [theme, count, style, scene, avoid, ...modeInputs].forEach((el) => el.addEventListener('input', update));
  [style, ...modeInputs].forEach((el) => el.addEventListener('change', update));
  $('genie').addEventListener('submit', (e) => e.preventDefault());
  copyBtn.addEventListener('click', copy);

  // Start over: clear every answer and the remembered copy on this device.
  $('reset').addEventListener('click', () => {
    theme.value = ''; scene.value = ''; avoid.value = ''; count.value = '30'; style.value = '0';
    modeInputs.forEach((r) => (r.checked = r.value === 'test'));
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    status.textContent = '';
    update();
    theme.focus();
  });
  update();
})();
