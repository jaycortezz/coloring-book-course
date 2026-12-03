/*
 * Prompt Genie: turns a few answers into a ready-to-paste ChatGPT prompt (a test page or the whole book).
 * To change the art styles or the prompt wording, edit STYLES, testPrompt() and bookPrompt() below.
 */
(function () {
  // The five art styles in the dropdown.
  //   desc:   what the student sees under the dropdown
  //   art:    the art direction ChatGPT gets (written like a creative brief)
  //   lines:  the line-work instruction
  //   layout: the composition note specific to this style
  const STYLES = [
    {
      name: 'Bold & Easy',
      desc: 'Thick outlines, big simple shapes, little detail. Relaxing and great for all ages.',
      art: 'Clean, confident, chunky line work in the spirit of modern bold-and-easy coloring books. Objects are simplified to their most recognizable silhouettes, shapes are large and friendly, and the page feels calm and uncluttered. It should be relaxing to color with markers and easy for any age or skill level.',
      lines: 'Very thick, uniform outlines, like a broad marker, with no thin, sketchy, or broken strokes.',
      layout: 'Keep the number of elements low and every colorable area generous. Nothing smaller than a fingertip.',
    },
    {
      name: 'Cute & Cozy',
      desc: 'Chubby, rounded characters with happy faces in cozy little settings.',
      art: 'Charming, kawaii-inspired illustration: soft rounded forms, chubby proportions, and small happy faces where they fit (even on objects). The scenes feel warm, cozy, and heartwarming, like a sticker-book world you want to step into.',
      lines: 'Smooth, medium-thick outlines with rounded corners and no harsh angles.',
      layout: 'Center an adorable main subject and surround it with a few small cozy accents (little props, plants, hearts, or stars), leaving plenty of room to color.',
    },
    {
      name: 'Mandala & Patterns',
      desc: 'Detailed, repeating patterns and decorative designs. Popular with adults.',
      art: "Ornamental, meditative design. The theme's subjects are built into symmetrical or radiating compositions and filled with intricate repeating motifs such as florals, paisleys, geometric bands, and scallops. Rich and absorbing for adult colorers who love detail.",
      lines: 'Fine to medium crisp lines, perfectly even, with precise and consistent repetition.',
      layout: 'Organize the design around a strong center or clear symmetry. Let the pattern density build toward the focal point, with many small, fully enclosed areas to color.',
    },
    {
      name: 'Detailed Scenes',
      desc: 'Full, intricate scenes with lots to discover. Best for experienced colorers.',
      art: 'Immersive, richly detailed illustration: full-page scenes with real depth, layered foreground, middle ground, and background, and plenty of objects, textures, and little story details to discover, all drawn in line. Made for experienced colorers who want hours of absorption.',
      lines: 'Fine, clean lines, with a slightly heavier outline on the main subjects so the page stays readable.',
      layout: 'Use the full page with a clear sense of depth. Vary the size of the colorable areas from large to small so the eye can rest.',
    },
    {
      name: 'Cartoon & Whimsical',
      desc: 'Playful, expressive cartoon drawings with a fun storybook feel.',
      art: 'Playful storybook cartoon illustration: expressive, slightly exaggerated shapes, lively poses, and a sense of humor and movement. Fun and imaginative, like a page torn from a favorite picture book.',
      lines: 'Medium, confident outlines with lively, slightly varied weight.',
      layout: 'Give the scene energy: a dynamic main subject, a hint of a story, and medium-sized areas that are fun to color.',
    },
  ];

  const $ = (id) => document.getElementById(id);
  const theme = $('theme'), count = $('count'), style = $('style'), scene = $('scene');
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
    if (saved.style in STYLES) style.value = saved.style;
    if (saved.mode) modeInputs.forEach((r) => (r.checked = r.value === saved.mode));
  } catch (e) { /* storage unavailable */ }

  // Shared sections of the brief.
  const artDirection = (s) => [`ART DIRECTION: ${s.name.toUpperCase()}`, s.art, `Line work: ${s.lines}`];
  const composition = (s) => [
    'COMPOSITION',
    '- One clear focal point, so the eye knows exactly where to start.',
    '- Fill the page with confidence: balanced shapes, breathing room near the edges, and nothing important cropped.',
    `- ${s.layout}`,
    '- Background details should set the scene and support the subject, never crowd it.',
  ];
  const printRules = [
    'PRINT-READY LINE ART',
    '- Pure black line art on a clean white background, composed for an 8.5 × 11 inch portrait page.',
    '- Every shape fully closed, so it can be colored cleanly.',
    '- No shading, hatching, gray tones, color, or filled black areas. Suggest texture with line only.',
    '- No text, borders, frames, signatures, or watermarks.',
    "- Entirely original: no copyrighted characters, logos, brands, or imitation of a specific artist's work.",
  ];
  const themeNote = 'Lean into what makes this theme instantly recognizable: its signature objects, shapes, patterns, textures, and atmosphere. Every page should feel unmistakably on-theme.';

  function testPrompt(t, s, sc) {
    return [
      "You are an experienced coloring book illustrator. I'm developing a new coloring book, and before producing the full collection I want to test the art direction on a single page.",
      '',
      'THE PROJECT',
      `A coloring book themed around ${t}. ${themeNote}`,
      '',
      'THE TEST PAGE',
      sc
        ? `Show: ${sc}. Interpret it with care and give it the theme's most characteristic details.`
        : 'Choose one scene that captures the heart of this theme: a strong, representative example of what the whole book will feel like.',
      '',
      ...artDirection(s),
      '',
      ...composition(s),
      '',
      ...printRules,
      '',
      'AFTER THE IMAGE',
      "Stop. Don't create anything else. Then give me a few short bullet points:",
      '1. How you interpreted the art direction.',
      '2. Anything you would adjust to make the page even better for coloring.',
      'Then wait for my feedback.',
    ].join('\n');
  }

  function bookPrompt(t, n, s) {
    if (n === 1) {
      return [
        "You are an experienced coloring book illustrator, and I'd like you to create a coloring page for me.",
        '',
        'THE PROJECT',
        `A coloring page themed around ${t}. ${themeNote}`,
        '',
        ...artDirection(s),
        '',
        ...composition(s),
        '',
        ...printRules,
        '',
        'Create the page now, then stop. If I give feedback, revise the page and stop again.',
      ].join('\n');
    }
    return [
      `You are an experienced coloring book illustrator and art director. Together we're creating a complete ${n}-page coloring book, and I'd like you to guide it from plan to finished pages.`,
      '',
      'THE PROJECT',
      `A ${n}-page coloring book themed around ${t}. ${themeNote}`,
      '',
      ...artDirection(s),
      '',
      ...composition(s),
      '',
      ...printRules,
      '',
      'CONSISTENCY',
      '- Every page should look like it came from the same illustrator on the same day: the same line weight, level of detail, and way of drawing recurring things.',
      '- If we tested a page earlier in this chat and I approved it, treat it as the style reference for the whole book.',
      '',
      'STEP 1: PLAN THE BOOK (no images yet)',
      `Plan ${n} page ideas that make a varied, well-paced collection:`,
      '- Mix wide scenes, close-up subjects, and single-object or pattern-focused pages.',
      '- Explore different settings, moments, and corners of the theme.',
      '- No two pages should share the same main subject and composition.',
      `- Group the pages into 3–5 sections and number them 1–${n}, each with a short title and a one-line description.`,
      'Finish with a 3-line style guide you will follow for every page, then wait for me to approve the plan or ask for changes.',
      '',
      'STEP 2: CREATE THE PAGES (after I approve)',
      '- Create page 1 only, then stop.',
      '- Only create the next page when I reply "next". If I give feedback instead, revise that page and stop again.',
      `- Never skip, combine, or batch pages. In your reply (never on the image), label each one "Page X of ${n}: [title]".`,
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
      localStorage.setItem(KEY, JSON.stringify({ mode: m, theme: theme.value, count: count.value, scene: scene.value, style: style.value }));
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
    current = m === 'test' ? testPrompt(t, s, scene.value.trim()) : bookPrompt(t, n, s);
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

  [theme, count, style, scene, ...modeInputs].forEach((el) => el.addEventListener('input', update));
  [style, ...modeInputs].forEach((el) => el.addEventListener('change', update));
  $('genie').addEventListener('submit', (e) => e.preventDefault());
  copyBtn.addEventListener('click', copy);
  update();
})();
