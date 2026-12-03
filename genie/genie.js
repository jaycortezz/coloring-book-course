/*
 * Prompt Genie: turns three answers into a ready-to-paste ChatGPT prompt.
 * To change the art styles or the prompt wording, edit STYLES and buildPrompt() below.
 */
(function () {
  // The five art styles in the dropdown.
  //   desc: what the student sees under the dropdown
  //   look: how the style is described to ChatGPT
  //   lines: the line-weight instruction
  const STYLES = [
    {
      name: 'Bold & Easy',
      desc: 'Thick outlines, big simple shapes, little detail. Relaxing and great for all ages.',
      look: 'bold and easy: large, simple shapes with minimal small details and plenty of open space to color',
      lines: 'Very thick, even black outlines',
    },
    {
      name: 'Cute & Cozy',
      desc: 'Chubby, rounded characters with happy faces in cozy little settings.',
      look: 'cute and cozy (kawaii-inspired): chubby, rounded characters with happy expressions, cozy settings, and simple backgrounds',
      lines: 'Medium-thick, smooth black outlines',
    },
    {
      name: 'Mandala & Patterns',
      desc: 'Detailed, repeating patterns and decorative designs. Popular with adults.',
      look: 'mandala and pattern: symmetrical, decorative designs filled with repeating ornamental patterns and many small areas to color',
      lines: 'Thin to medium, crisp black lines',
    },
    {
      name: 'Detailed Scenes',
      desc: 'Full, intricate scenes with lots to discover. Best for experienced colorers.',
      look: 'detailed scenes: intricate, full-page scenes rich with objects, textures, and background detail, all drawn as line art',
      lines: 'Thin, clean black lines',
    },
    {
      name: 'Cartoon & Whimsical',
      desc: 'Playful, expressive cartoon drawings with a fun storybook feel.',
      look: 'cartoon and whimsical: playful, expressive cartoon drawings with exaggerated shapes and a fun storybook feel',
      lines: 'Medium, confident black outlines',
    },
  ];

  const $ = (id) => document.getElementById(id);
  const theme = $('theme'), count = $('count'), style = $('style');
  const out = $('prompt'), copyBtn = $('copy'), status = $('status');

  style.innerHTML = STYLES.map((s, i) => `<option value="${i}">${s.name}</option>`).join('');

  // Remember the student's last answers on this device (a convenience only).
  const KEY = 'promptGenie.simple.v1';
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (saved.theme) theme.value = saved.theme;
    if (saved.count) count.value = saved.count;
    if (saved.style in STYLES) style.value = saved.style;
  } catch (e) { /* storage unavailable */ }

  function buildPrompt(t, n, s) {
    const one = n === 1;
    return [
      `I'm making a coloring book and I need your help creating the ${one ? 'page' : 'pages'}.`,
      '',
      'THE BOOK',
      `- Theme: ${t}`,
      `- Number of designs: ${n}`,
      `- Art style: ${s.look}`,
      '',
      'EVERY PAGE MUST BE',
      '- A single coloring page: one design per image',
      '- Black-and-white line art: black outlines on a pure white background',
      `- ${s.lines}`,
      '- No shading, gray tones, color, or solid black areas',
      '- No text, borders, frames, signatures, or watermarks',
      '- Portrait orientation for an 8.5 × 11 inch page, with the whole design inside the page and nothing cut off',
      one ? null : '- The same art style on every page, so the book looks consistent',
      "- Original artwork: no copyrighted characters, logos, brands, or copies of other artists' work",
      '',
      'HOW WE\'LL WORK',
      ...(one
        ? [
            '1. Create the page now.',
            "2. Then stop. If I give feedback, fix the page and stop again.",
          ]
        : [
            `1. First, list ${n} unique page ideas that fit the theme, numbered. Make each one clearly different. Don't create any images yet.`,
            '2. Wait for me to approve the list or ask for changes.',
            '3. Then create page 1 only, and stop.',
            '4. Only create the next page when I reply "next". If I give feedback instead, fix that page and stop again.',
          ]),
    ].filter((x) => x !== null).join('\n');
  }

  let current = '';
  function update() {
    const s = STYLES[style.value] || STYLES[0];
    $('style-desc').textContent = s.desc;
    const t = theme.value.trim();
    const n = Math.min(Math.max(parseInt(count.value, 10) || 0, 0), 200);
    try { localStorage.setItem(KEY, JSON.stringify({ theme: theme.value, count: count.value, style: style.value })); } catch (e) { /* ignore */ }

    if (!t || !n) {
      current = '';
      out.classList.add('is-empty');
      out.textContent = !t ? 'Type your theme in step 1 and your prompt will appear here.' : 'Enter how many designs you want in step 2.';
      copyBtn.disabled = true;
      return;
    }
    current = buildPrompt(t, n, s);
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
      setTimeout(() => { copyBtn.textContent = '📋 Copy Prompt'; copyBtn.classList.remove('is-done'); }, 2500);
    } else {
      const r = document.createRange(); r.selectNodeContents(out);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      status.textContent = 'Your browser blocked copying. The prompt is selected, so press Ctrl+C (or ⌘C).';
    }
  }

  [theme, count, style].forEach((el) => el.addEventListener('input', update));
  style.addEventListener('change', update);
  $('genie').addEventListener('submit', (e) => e.preventDefault());
  copyBtn.addEventListener('click', copy);
  update();
})();
