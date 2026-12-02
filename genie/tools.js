/*
 * Prompt Genie: modules, tools, and prompt templates.
 *
 * Every tool is a small form plus a `build(v)` function that turns the
 * student's answers (v) into a ready-to-copy ChatGPT prompt.
 * To change wording, edit the text inside the build functions below.
 *
 * Field types: text, textarea, number, chips (pick one), multi (pick several)
 * Field options: required, default, placeholder, hint, more (hidden under "More options"),
 *                mem (key in the student's "My Book" autofill: theme, audience, style,
 *                title, subtitle, author, pages, trim, detail, orientation)
 */
(function () {
  /* ---------- helpers ---------- */
  // Join lines, dropping skipped (false/null) ones but keeping '' as a blank line. Arrays are flattened.
  const L = (...xs) =>
    xs.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false && x !== 0).join('\n');
  const dash = (arr) => arr.filter(Boolean).map((s) => '- ' + s);
  const numbered = (arr) => arr.filter(Boolean).map((s, i) => `${i + 1}. ${s}`);
  const splitLines = (t) => String(t || '').split('\n').map((s) => s.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim()).filter(Boolean);
  const has = (x) => (Array.isArray(x) ? x.length > 0 : x !== undefined && x !== null && String(x).trim() !== '');
  const or = (x, fallback) => (has(x) ? x : fallback);
  const andList = (arr) => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1]);
  const lc = (arr) => arr.map((s) => s.toLowerCase());

  /* ---------- shared options ---------- */
  const AUDIENCE = ['Kids (ages 4–8)', 'Older kids (8–12)', 'Teens', 'Adults', 'All ages'];
  const DETAIL = ['Simple & bold', 'Medium', 'Detailed'];
  const ORIENT = ['Portrait', 'Square', 'Landscape'];
  const TRIM = ['8.5 × 11 in', '8 × 10 in', '8.5 × 8.5 in', '6 × 9 in'];
  const MOODS = ['Cozy', 'Playful', 'Whimsical', 'Calming', 'Elegant', 'Nostalgic', 'Funny', 'Adventurous'];

  const TRIM_SIZE = { '8.5 × 11 in': [8.5, 11], '8 × 10 in': [8, 10], '8.5 × 8.5 in': [8.5, 8.5], '6 × 9 in': [6, 9] };
  const trimDims = (t) => TRIM_SIZE[t] || TRIM_SIZE['8.5 × 11 in'];
  const trimText = (t) => { const [w, h] = trimDims(t); return `${w} × ${h} in`; };
  const trimShape = (t) => { const [w, h] = trimDims(t); return w === h ? 'square' : 'portrait (taller than it is wide)'; };
  const fmt = (n, d = 3) => String(Number(n.toFixed(d)));

  const DETAIL_TEXT = {
    'Simple & bold': 'Simple and bold: large shapes, thick outlines, and only a few small details. Easy to color.',
    Medium: 'Medium: a balanced mix of larger shapes and some smaller details.',
    Detailed: 'Detailed and intricate: many smaller areas and patterns, but every line stays clean and clear.',
  };
  const ORIENT_TEXT = {
    Portrait: 'Portrait (vertical) orientation, taller than it is wide.',
    Square: 'Square format.',
    Landscape: 'Landscape (horizontal) orientation, wider than it is tall.',
  };

  const ORIGINAL =
    "Original artwork only. Do not copy or imitate a specific artist's work, and do not include copyrighted characters, logos, brand names, or trademarked designs.";

  // The core rules for every black-and-white coloring page.
  const lineArt = (v) =>
    dash([
      'Black-and-white line art: crisp black outlines on a pure white background.',
      'No shading, gray tones, gradients, or large solid-black areas.',
      'Clean, closed outlines with spaces large enough to color.',
      v.detail && 'Detail level: ' + (DETAIL_TEXT[v.detail] || v.detail),
      v.orientation && 'Orientation: ' + (ORIENT_TEXT[v.orientation] || v.orientation),
      'Keep the whole main subject inside the page with a comfortable margin. Nothing important cut off at the edges.',
      'No text, letters, numbers, borders, frames, signatures, or watermarks.',
      has(v.avoid) && 'Do not include: ' + v.avoid.trim(),
      ORIGINAL,
    ]);

  /* ---------- reusable fields ---------- */
  const F = {
    theme: { id: 'theme', label: 'What is your book about?', type: 'text', mem: 'theme', placeholder: 'e.g., Cozy cats in a little bakery', required: true },
    audience: { id: 'audience', label: 'Who is it for?', type: 'chips', options: AUDIENCE, mem: 'audience', default: 'Adults' },
    style: {
      id: 'style', label: 'Your art style', type: 'textarea', mem: 'style', rows: 4,
      hint: 'Paste the art style instruction you saved in Module 2. No style yet? Describe the look in a sentence.',
      placeholder: 'e.g., Bold, even black outlines, cute rounded characters, simple backgrounds with lots of open space…',
    },
    detail: { id: 'detail', label: 'How detailed?', type: 'chips', options: DETAIL, mem: 'detail', default: 'Medium' },
    orientation: { id: 'orientation', label: 'Page shape', type: 'chips', options: ORIENT, mem: 'orientation', default: 'Portrait' },
    trim: { id: 'trim', label: 'Book size', type: 'chips', options: TRIM, mem: 'trim', default: '8.5 × 11 in', hint: '8.5 × 11 in is the most popular coloring book size.' },
    pages: { id: 'pages', label: 'How many coloring pages?', type: 'number', mem: 'pages', default: '30', min: 1, max: 200 },
    title: { id: 'title', label: 'Book title', type: 'text', mem: 'title', placeholder: 'e.g., Cozy Cat Café' },
    subtitle: { id: 'subtitle', label: 'Subtitle (optional)', type: 'text', mem: 'subtitle', placeholder: 'e.g., A Relaxing Coloring Book for Adults' },
    avoid: { id: 'avoid', label: 'Anything to keep out?', type: 'text', more: true, placeholder: 'e.g., no spiders, no holiday themes' },
    notes: { id: 'notes', label: 'Anything else ChatGPT should know?', type: 'textarea', more: true, rows: 3, placeholder: 'Optional extra details' },
  };
  const f = (key, over) => Object.assign({}, F[key], over || {});

  /* ---------- modules ---------- */
  const MODULES = [
    { n: 1, short: 'Plan', name: 'Plan Your Coloring Book', color: '#E2603B', blurb: 'Find your niche, shape your concept, and plan your pages.' },
    { n: 2, short: 'Style', name: 'Develop Your Art Style', color: '#7A5BD6', blurb: 'Brief ChatGPT, test your look, and lock in a style you can reuse.' },
    { n: 3, short: 'Pages', name: 'Create Your Coloring Pages', color: '#16917F', blurb: 'Turn your scene list into finished pages, one at a time.' },
    { n: 4, short: 'Cover', name: 'Design Your Book Cover', color: '#D2457A', blurb: 'Plan, create, and polish a full-color cover.' },
    { n: 5, short: 'PDFs', name: 'Build Your Print-Ready PDFs', color: '#2E74D0', blurb: 'Organize your artwork and assemble the interior and cover files.' },
    { n: 6, short: 'Publish', name: 'Publish on Amazon KDP', color: '#C98A12', blurb: 'Write your listing and check it before you submit.' },
  ];

  /* ---------- tools ---------- */
  const TOOLS = [
    /* ===== MODULE 1 ===== */
    {
      id: 'niche-brainstorm', module: 1, icon: '💡',
      title: 'Niche Brainstorm',
      summary: 'Find coloring book themes you’d love to make.',
      desc: 'Tell Prompt Genie what you enjoy and it writes a prompt that gets ChatGPT to suggest niche ideas, likely audiences, and page ideas for each.',
      fields: [
        { id: 'interests', label: 'What topics do you enjoy?', type: 'textarea', rows: 3, required: true, placeholder: 'e.g., cats, baking, gardening, the ocean, vintage cars' },
        f('audience', { options: ['Not sure yet'].concat(AUDIENCE), default: 'Not sure yet', mem: null }),
        f('avoid', { label: 'Any themes to skip?', placeholder: 'e.g., nothing spooky' }),
      ],
      build: (v) => L(
        'I want to create a coloring book to self-publish on Amazon KDP, and I need help choosing a niche: the theme that gives the book its identity.',
        '',
        `Here's what I'm interested in: ${v.interests.trim()}`,
        v.audience === 'Not sure yet'
          ? "I'm not sure who my audience is yet, so please suggest who each idea would suit."
          : `My intended audience: ${v.audience}.`,
        has(v.avoid) && `Please skip: ${v.avoid.trim()}`,
        '',
        'Please brainstorm 8 coloring book niche ideas based on my interests. For each idea, give me:',
        numbered([
          'A short name for the theme',
          'Who it would appeal to',
          'Why it could work as a coloring book',
          '10 quick, varied page ideas (different subjects, settings, and activities, not the same picture with one small change)',
        ]),
        '',
        'Only suggest themes that can be filled with original artwork. Nothing that depends on copyrighted characters, franchises, brands, logos, or sports teams.',
        '',
        'Finish by recommending your top 3 ideas, with a sentence on why each one has enough variety to fill a whole book. Then ask me which one I would like to develop further.'
      ),
      after: 'Pick your favorite three themes. For each one, make sure you can list at least ten different page ideas.',
    },
    {
      id: 'develop-concept', module: 1, icon: '📘',
      title: 'Develop My Concept',
      summary: 'Turn a theme into a clear book plan.',
      desc: 'Shapes your chosen theme into a concept: a one-line summary, sections that keep it varied, sample pages, and the right detail level for your audience.',
      fields: [
        f('theme'),
        f('audience'),
        { id: 'mood', label: 'What mood are you going for?', type: 'multi', options: MOODS, hint: 'Pick as many as you like.' },
        f('pages', { label: 'Roughly how many coloring pages?' }),
        f('notes'),
      ],
      build: (v) => L(
        'Help me develop my coloring book idea into a clear concept I can build a whole book around.',
        '',
        `My theme: ${v.theme.trim()}`,
        `Audience: ${v.audience}`,
        has(v.mood) && `Mood I'm going for: ${lc(v.mood).join(', ')}`,
        has(v.pages) && `Planned number of coloring pages: about ${v.pages}`,
        has(v.notes) && `Extra notes: ${v.notes.trim()}`,
        '',
        'Please give me:',
        numbered([
          'A one-sentence concept statement that sums up the book.',
          'The angle that makes it feel distinct and appealing to my audience.',
          '4–6 sub-themes or sections that would keep the book varied (for example, different settings, seasons, or activities).',
          '12 sample page ideas spread across those sections.',
          'The detail level that suits my audience (simple and bold vs. intricate), and why.',
          'Risks to watch out for, such as running out of ideas, pages feeling repetitive, or ideas that get too close to copyrighted characters or brands.',
        ]),
        '',
        'Keep everything original. If anything about my idea is unclear, ask me up to 3 quick questions first.'
      ),
    },
    {
      id: 'art-style-description', module: 1, icon: '🎨',
      title: 'Art Style Description',
      summary: 'Put the look you like into words.',
      desc: 'Not sure how to describe a style? This prompt has ChatGPT describe a reference image (or your notes) in plain language, then turn it into an original style direction for your book.',
      fields: [
        { id: 'method', label: 'How will you show ChatGPT the style?', type: 'chips', options: ['I’ll upload a reference image', 'I’ll describe what I like'], default: 'I’ll upload a reference image' },
        { id: 'likes', label: 'What do you like about the look?', type: 'textarea', rows: 3, placeholder: 'e.g., thick rounded outlines, cute chubby animals, little flowers in the background', hint: 'Optional if you’re uploading an image. Required if you’re describing it.' },
        f('theme', { required: false }),
        { id: 'dislikes', label: 'Anything you don’t want in your style?', type: 'text', more: true, placeholder: 'e.g., no realistic faces, nothing too busy' },
      ],
      validate: (v) => (v.method === 'I’ll describe what I like' && !has(v.likes) ? { likes: 'Tell Prompt Genie what you like about the look.' } : null),
      build: (v) => {
        const upload = v.method === 'I’ll upload a reference image';
        const book = has(v.theme) ? `an original black-and-white coloring book about ${v.theme.trim()}` : 'an original black-and-white coloring book';
        return L(
          upload
            ? `I'm creating ${book}. I've attached a reference image with a look I like.`
            : `I'm creating ${book}. I know the kind of look I like, but I need help putting it into words.`,
          has(v.likes) && (upload ? `What I like about it: ${v.likes.trim()}` : `Here's what I like: ${v.likes.trim()}`),
          '',
          upload
            ? 'Please describe the visible art style in plain, simple language. Focus on:'
            : 'Please turn this into a clear art style description in plain, simple language. Cover:',
          dash([
            'Line quality (thick, thin, clean, sketchy, or varied)',
            'Level of detail',
            'Shapes and proportions (rounded, geometric, realistic, or exaggerated)',
            'Composition (centered subject, full scene, close-up, or open background)',
            'Overall mood and feel',
          ]),
          '',
          upload &&
            'Important: this is only to understand the style. Do not recreate the reference image, copy its subjects or composition, or name or imitate a specific artist.',
          upload && '',
          'Then write an original style direction for my coloring book in 3–4 sentences. Adapt it for coloring pages: black outlines on a white background, no shading or gray, and areas big enough to color.',
          has(v.dislikes) && `Leave out: ${v.dislikes.trim()}`
        );
      },
      before: (v) => (v.method === 'I’ll upload a reference image' ? 'In ChatGPT, attach your reference image (the + or paperclip button) before you send this prompt.' : null),
      after: 'Save the style direction ChatGPT writes. You’ll use it in your Project Brief and test illustration.',
    },
    {
      id: 'scene-list', module: 1, icon: '🗂️',
      title: 'Scene List',
      summary: 'Plan every page before you draw.',
      desc: 'Creates a numbered, varied list of every illustration you plan to make, and points out scenes that are too similar.',
      fields: [
        f('theme'),
        f('audience'),
        f('pages', { label: 'How many scenes do you need?' }),
        { id: 'include', label: 'Must-have scenes or subjects', type: 'text', more: true, placeholder: 'e.g., a cat chef, a rainy window scene' },
        f('avoid'),
      ],
      build: (v) => L(
        `I'm planning a coloring book about ${v.theme.trim()} for ${v.audience.toLowerCase()}. I want ${or(v.pages, 30)} coloring pages, and I need a scene list: an organized list of every illustration I plan to make.`,
        '',
        `Please create a numbered list of ${or(v.pages, 30)} scene ideas. For each scene, write one short line describing the main subject and the setting or details that make that page different.`,
        '',
        'Guidelines:',
        dash([
          'Make every scene clearly different. Vary the subjects, settings, activities, and compositions (close-ups, full scenes, single large subjects, and patterned designs).',
          'Avoid pages that are the same picture with one small object swapped.',
          'Group the list into a few loose categories so the book feels organized.',
          'Keep everything original: no copyrighted characters, brands, logos, or famous artworks.',
          has(v.include) && `Be sure to include: ${v.include.trim()}`,
          has(v.avoid) && `Leave out: ${v.avoid.trim()}`,
        ]),
        '',
        "After the list, point out any scenes that feel too similar and suggest replacements. Don't create any images yet."
      ),
      after: 'Review the list, cut ideas that feel too similar, and save your final scene list. Module 3 uses it.',
    },

    /* ===== MODULE 2 ===== */
    {
      id: 'project-brief', module: 2, icon: '📋',
      title: 'Project Brief',
      summary: 'Your first message in a new ChatGPT project.',
      desc: 'Turns your planning notes into a clear opening message, so ChatGPT understands your book before you make any artwork.',
      fields: [
        f('title', { label: 'Working title (optional)' }),
        f('theme'),
        f('audience'),
        f('style', { label: 'Your art style direction', hint: 'Paste the style description from Module 1, or describe the look in a sentence.' }),
        f('trim', { more: true }),
        f('pages', { label: 'Planned number of illustrations', more: true }),
        f('avoid', { label: 'Things that should never appear' }),
      ],
      build: (v) => L(
        "I'm starting a new coloring book project, and I'd like you to be my creative assistant for this whole conversation. Here's my project brief. Please keep it in mind for everything we do here.",
        '',
        'PROJECT BRIEF',
        dash([
          has(v.title) && `Working title: ${v.title.trim()}`,
          `Theme: ${v.theme.trim()}`,
          `Audience: ${v.audience}`,
          `Art style: ${or(v.style, 'to be decided together: clean, friendly line art').trim()}`,
          'Type of pages: single-sided black-and-white coloring pages',
          `Book size: ${trimText(v.trim)}, ${trimShape(v.trim).split(' ')[0]}`,
          has(v.pages) && `Planned number of illustrations: ${v.pages}`,
        ]),
        '',
        'REQUIREMENTS FOR EVERY ILLUSTRATION',
        dash([
          'Black-and-white line art only: crisp black outlines on a clean white background.',
          'No shading, gray tones, gradients, or large solid-black areas.',
          'Clean, closed outlines with areas big enough to color.',
          'No text, borders, frames, signatures, or watermarks.',
          'Original artwork only: no copyrighted characters, brands, logos, or imitation of a specific artist.',
          has(v.avoid) && `Never include: ${v.avoid.trim()}`,
        ]),
        '',
        "For now, please don't create any images. Reply with a short summary of the brief in your own words and tell me you're ready for the first test illustration."
      ),
      before: 'Start a new ChatGPT project or chat just for this book, then paste this as your first message.',
    },
    {
      id: 'test-illustration', module: 2, icon: '🧪',
      title: 'Test Illustration',
      summary: 'Try your style on one page first.',
      desc: 'Creates a prompt for a single test page, so you can check that ChatGPT understands your style before you make the whole collection.',
      fields: [
        { id: 'scene', label: 'Which scene should we test?', type: 'text', required: true, placeholder: 'e.g., A cat napping in a basket of yarn by a sunny window' },
        f('style'),
        f('detail'),
        f('orientation'),
        f('avoid'),
      ],
      build: (v) => L(
        "Let's create a test illustration to check the art style before I make the full collection.",
        '',
        'Please generate ONE coloring page illustration of this scene:',
        v.scene.trim(),
        '',
        `Art style: ${or(v.style, 'clean, friendly line art').trim()}`,
        '',
        'Requirements:',
        lineArt(v),
        '',
        'Create only this one image, then stop. Under the image, briefly tell me how you applied the style, then wait for my feedback before making any changes or new images.'
      ),
      after: 'Look closely: line thickness, detail level, room to color, and the overall style. Then use “Refine Lines & Detail” or “Adjust Composition” to give specific feedback.',
    },
    {
      id: 'refine-lines', module: 2, icon: '✏️',
      title: 'Refine Lines & Detail',
      summary: 'Fix line thickness and detail level.',
      desc: 'Pick what’s off with your test image and get a clear revision request. ChatGPT changes only what you ask and keeps everything else.',
      fields: [
        {
          id: 'issues', label: 'What needs to change?', type: 'multi', required: true, hint: 'Pick a few at a time. It’s easier to see what helped.',
          options: ['Lines too thin', 'Lines too thick', 'Lines sketchy or uneven', 'Gaps in the outlines', 'Too much detail', 'Not enough detail', 'Gray shading appeared', 'Solid black areas'],
        },
        { id: 'keep', label: 'What’s already working?', type: 'text', placeholder: 'e.g., the cat’s face and the cozy mood' },
        f('notes', { label: 'Anything else to change?' }),
      ],
      build: (v) => {
        const FIX = {
          'Lines too thin': 'Make all outlines noticeably bolder: a medium-thick, even line weight throughout.',
          'Lines too thick': 'Make the outlines thinner and more refined, keeping them clean and consistent.',
          'Lines sketchy or uneven': 'Use smooth, confident, consistent outlines with no sketchy or doubled strokes.',
          'Gaps in the outlines': 'Close every gap in the outlines so each area is a fully enclosed shape that can be colored.',
          'Too much detail': 'Reduce the detail: fewer tiny shapes, larger open areas to color.',
          'Not enough detail': 'Add more interesting detail and pattern inside the shapes, while keeping lines clean.',
          'Gray shading appeared': 'Remove all gray shading, gradients, and tones. Black outlines on pure white only.',
          'Solid black areas': 'Replace solid black areas with outlined shapes that can be colored in.',
        };
        return L(
          "Thanks, let's refine the last illustration. Please change only the following and keep everything else (subject, composition, and style) the same:",
          '',
          dash(v.issues.map((i) => FIX[i] || i)),
          has(v.notes) && '- ' + v.notes.trim(),
          '',
          has(v.keep) && `What's working and should stay the same: ${v.keep.trim()}`,
          has(v.keep) && '',
          'Keep it black-and-white line art on a white background with no shading or gray. Generate ONE revised image, then stop and wait for my feedback.'
        );
      },
    },
    {
      id: 'adjust-composition', module: 2, icon: '📐',
      title: 'Adjust Composition & Consistency',
      summary: 'Fix layout, complexity, and style drift.',
      desc: 'For when the subject is too small, the background is too busy, or a page doesn’t match the others. Creates a focused revision request.',
      fields: [
        {
          id: 'issues', label: 'What needs to change?', type: 'multi', required: true,
          options: ['Subject too small', 'Something cut off at the edge', 'Background too busy', 'Background too empty', 'Too many tiny areas to color', 'Doesn’t match my other pages', 'Wrong orientation'],
        },
        f('orientation', { label: 'Page shape it should be' }),
        { id: 'keep', label: 'What’s already working?', type: 'text', placeholder: 'e.g., the line style is perfect' },
        f('notes', { label: 'Anything else to change?' }),
      ],
      build: (v) => {
        const FIX = {
          'Subject too small': 'Make the main subject larger so it fills more of the page.',
          'Something cut off at the edge': 'Zoom out slightly so the whole subject fits inside the page with a margin on every side.',
          'Background too busy': 'Simplify the background so it supports the main subject instead of competing with it.',
          'Background too empty': 'Add a simple, relevant background or setting so the page feels complete.',
          'Too many tiny areas to color': 'Make the shapes larger and remove tiny areas that would be hard to color.',
          'Doesn’t match my other pages': 'Match the approved pages earlier in this conversation: same line weight, detail level, proportions, and background treatment.',
          'Wrong orientation': `Change the layout to ${(ORIENT_TEXT[v.orientation] || 'portrait').toLowerCase()}`,
        };
        return L(
          "Let's adjust the composition of the last illustration. Please change only the following:",
          '',
          dash(v.issues.map((i) => FIX[i] || i)),
          has(v.notes) && '- ' + v.notes.trim(),
          '',
          'Keep:',
          dash([
            'The same subject and art style',
            has(v.keep) && v.keep.trim(),
            ORIENT_TEXT[v.orientation],
            'Black-and-white line art on a pure white background, with no shading, gray, text, or borders',
          ]),
          '',
          'Generate ONE revised image, then stop and wait for my feedback.'
        );
      },
    },
    {
      id: 'style-instruction', module: 2, icon: '🔑',
      title: 'Reusable Style Instruction',
      summary: 'Lock in your style for every page.',
      desc: 'Once you love a test image, this prompt has ChatGPT write one reusable style instruction you can paste into every future illustration request.',
      fields: [
        { id: 'liked', label: 'What do you like about your approved test image?', type: 'textarea', rows: 3, required: true, placeholder: 'e.g., thick even outlines, cute round characters, simple background, lots of open space' },
        f('theme', { required: false }),
        f('detail'),
        f('orientation'),
      ],
      build: (v) => L(
        `I'm happy with the art style we've landed on in this conversation. Please write a reusable ART STYLE INSTRUCTION that I can paste at the start of every future image request, so all of my coloring pages look like they belong in the same book${has(v.theme) ? ` (${v.theme.trim()})` : ''}.`,
        '',
        `What I like about the approved illustration: ${v.liked.trim()}`,
        '',
        'The instruction should:',
        dash([
          'Be about 80–120 words, written as direct instructions ("Use…", "Keep…").',
          `Describe the line weight, level of detail (${v.detail.toLowerCase()}), shapes and proportions, how backgrounds are handled, and composition.`,
          `Specify ${v.orientation.toLowerCase()} orientation, black outlines on a pure white background, and no shading, gray, text, borders, or watermarks.`,
          'End with a short "Always" list and a short "Never" list.',
          'Be specific enough that a brand-new chat could reproduce this style from the instruction alone.',
          'Not mention any artist names or copyrighted characters.',
        ]),
        '',
        "Reply with just the instruction inside a code block so it's easy to copy."
      ),
      after: 'When ChatGPT replies, copy the style instruction and save it in “My Book” (top right). Prompt Genie will add it to every illustration prompt for you.',
    },

    /* ===== MODULE 3 ===== */
    {
      id: 'scene-to-prompt', module: 3, icon: '🖼️',
      title: 'Scene → Illustration Prompt',
      summary: 'Turn one idea into a ready image prompt.',
      desc: 'Describe a single scene and Prompt Genie wraps it in your style and all the coloring page rules, ready to paste.',
      fields: [
        { id: 'scene', label: 'Describe the scene', type: 'textarea', rows: 3, required: true, placeholder: 'e.g., A fox reading a book under a giant mushroom, with fireflies and ferns around it' },
        f('style'),
        f('detail'),
        f('orientation'),
        f('avoid'),
      ],
      build: (v) => L(
        'Create a coloring page illustration of this scene:',
        v.scene.trim(),
        '',
        has(v.style) && `Art style: ${v.style.trim()}`,
        has(v.style) && '',
        'Requirements:',
        lineArt(v),
        '',
        'Generate only this one image, then stop and wait for my feedback.'
      ),
    },
    {
      id: 'batch-scenes', module: 3, icon: '📝',
      title: 'Batch of Scene Descriptions',
      summary: 'Expand ideas into detailed scenes.',
      desc: 'Turns your theme into a set of unique, detailed scene descriptions you can review before generating any images.',
      fields: [
        f('theme'),
        f('audience'),
        { id: 'count', label: 'How many scene descriptions?', type: 'number', default: '10', min: 1, max: 60 },
        { id: 'done', label: 'Scenes you’ve already made', type: 'textarea', rows: 3, more: true, placeholder: 'One per line, so ChatGPT avoids repeats' },
        f('style', { more: true }),
      ],
      build: (v) => L(
        `I'm making a coloring book about ${v.theme.trim()} for ${v.audience.toLowerCase()}. Please write ${or(v.count, 10)} unique scene descriptions I can turn into coloring pages.`,
        '',
        'For each scene, write 2–3 sentences covering:',
        dash(['The main subject and what it is doing', 'The setting and a few background details', 'The composition (close-up, full scene, centered subject, etc.)']),
        '',
        'Make each scene clearly different from the others by varying the subjects, settings, activities, and compositions. Leave enough open space in each scene for coloring. Keep everything original: no copyrighted characters, brands, or logos.',
        has(v.style) && `\nThese scenes will be drawn in this style: ${v.style.trim()}`,
        has(v.done) && ["\nI've already made these pages, so don't repeat them or anything too similar:", dash(splitLines(v.done))],
        '',
        "Number the list. Don't create any images yet. I'll review the descriptions first."
      ),
    },
    {
      id: 'one-at-a-time', module: 3, icon: '⏯️',
      title: 'Generate One at a Time',
      summary: 'Make your pages with the stop-and-wait method.',
      desc: 'The main production prompt. ChatGPT creates one page, stops, and waits for you to reply “next” before making the next one.',
      fields: [
        f('style', { required: true }),
        { id: 'scenes', label: 'Your scene list', type: 'textarea', rows: 6, required: true, placeholder: 'One scene per line:\nA fox reading under a mushroom\nOwls having a tea party\nA hedgehog gardening', hint: 'One scene per line. Paste your scene list from Module 1.' },
        f('detail'),
        f('orientation'),
        { id: 'start', label: 'Start from scene number', type: 'number', default: '1', min: 1, more: true, hint: 'Continuing from an earlier session? Start partway through the list.' },
        f('avoid'),
      ],
      validate: (v) => (splitLines(v.scenes).length === 0 ? { scenes: 'Add at least one scene.' } : null),
      build: (v) => {
        const scenes = splitLines(v.scenes);
        const start = Math.min(Math.max(parseInt(v.start, 10) || 1, 1), scenes.length);
        return L(
          "We're now creating the coloring pages for my book. Below are my art style and my scene list. Please follow this workflow exactly.",
          '',
          'ART STYLE (use for every page):',
          v.style.trim(),
          '',
          'REQUIREMENTS FOR EVERY PAGE:',
          lineArt(v),
          '- Keep the style consistent with every page before it.',
          '',
          'SCENE LIST:',
          numbered(scenes),
          '',
          'WORKFLOW (VERY IMPORTANT):',
          numbered([
            `Generate ONLY ONE illustration at a time, starting with scene ${start}.`,
            'After each image, STOP. Do not generate the next image until I reply "next".',
            'If I reply with feedback instead, revise that same page and stop again.',
            'Never combine scenes, skip scenes, or create more than one image per reply.',
            `Under each image, write the page number and scene, like: "Page ${start} of ${scenes.length}: ${scenes[start - 1]}".`,
          ]),
          '',
          `Please start now with scene ${start} only.`
        );
      },
      after: 'Reply “next” to move on, or describe what to fix. Save each approved image to your project folder as you go (e.g., page-01.png, page-02.png).',
    },
    {
      id: 'fix-illustration', module: 3, icon: '🩹',
      title: 'Fix an Illustration',
      summary: 'Correct problems in a page.',
      desc: 'Shading, stray text, cut-off subjects, odd hands? Pick the problems and get a precise fix request that leaves the rest of the page alone.',
      fields: [
        {
          id: 'problems', label: 'What’s wrong with it?', type: 'multi', required: true,
          options: ['Gray shading or solid black areas', 'Text, letters, or a signature', 'A border or frame', 'A watermark or logo', 'Something cut off at the edge', 'An unwanted object', 'Anatomy looks wrong', 'Broken or sketchy lines', 'Too busy to color', 'Doesn’t match my style'],
        },
        { id: 'specifics', label: 'Describe it in your own words (optional)', type: 'textarea', rows: 2, placeholder: 'e.g., remove the teacup on the left; the cat has three ears' },
        f('style', { more: true, label: 'Your art style (for reference)' }),
      ],
      build: (v) => {
        const FIX = {
          'Gray shading or solid black areas': 'Remove all gray shading, gradients, and solid black fills, leaving outlines only.',
          'Text, letters, or a signature': 'Remove all text, letters, numbers, and signatures.',
          'A border or frame': 'Remove the border or frame around the image.',
          'A watermark or logo': 'Remove any watermark or logo.',
          'Something cut off at the edge': 'Zoom out slightly so the full subject fits inside the page with a margin on all sides.',
          'An unwanted object': 'Remove the unwanted object described below.',
          'Anatomy looks wrong': 'Fix the anatomy so bodies, limbs, faces, and hands look natural and are the correct number.',
          'Broken or sketchy lines': 'Make all outlines clean, smooth, and fully closed with no gaps or sketchy strokes.',
          'Too busy to color': 'Simplify: fewer tiny details and larger open areas to color.',
          'Doesn’t match my style': 'Bring it back in line with the art style used for my approved pages.',
        };
        return L(
          'This illustration needs a few fixes. Please revise the image you just made (or the image I attached) and change ONLY these things:',
          '',
          dash(v.problems.map((p) => FIX[p] || p)),
          has(v.specifics) && `\nDetails: ${v.specifics.trim()}`,
          '',
          'Keep everything else the same: the subject, scene, composition, and line style. It must stay black-and-white line art on a pure white background.',
          has(v.style) && `\nFor reference, my art style is: ${v.style.trim()}`,
          '',
          'Generate ONE corrected image, then stop and wait for my approval.'
        );
      },
    },
    {
      id: 'keep-consistent', module: 3, icon: '🔁',
      title: 'Keep Artwork Consistent',
      summary: 'Get back on-style mid-book.',
      desc: 'Starting a new chat, or pages drifting from your style? This prompt re-anchors ChatGPT to your style instruction and the one-at-a-time workflow.',
      fields: [
        { id: 'situation', label: 'What’s happening?', type: 'chips', options: ['Starting a new chat', 'Pages are drifting from my style', 'Coming back after a break'], default: 'Pages are drifting from my style' },
        f('style', { label: 'Your art style instruction', required: true }),
        { id: 'drift', label: 'What has been changing? (optional)', type: 'text', placeholder: 'e.g., lines getting thinner, backgrounds getting busier' },
        { id: 'next', label: 'Next scene to create (optional)', type: 'text', placeholder: 'e.g., A bunny baking muffins' },
      ],
      build: (v) => {
        const INTRO = {
          'Starting a new chat': "I'm continuing my coloring book project in a new chat. Here is the art style every page must follow.",
          'Pages are drifting from my style': "The last few pages have been drifting away from my book's style. Let's reset.",
          'Coming back after a break': "I'm returning to my coloring book project after a break. Let's get back to exactly the same style.",
        };
        return L(
          INTRO[v.situation],
          '',
          'ART STYLE INSTRUCTION:',
          v.style.trim(),
          has(v.drift) && `\nWhat's been changing that I want to stop: ${v.drift.trim()}`,
          '',
          'Rules for every page from now on:',
          dash([
            'Follow the art style instruction above exactly: same line weight, detail level, proportions, and background treatment.',
            'Black-and-white line art on a pure white background. No shading, gray, text, borders, or watermarks.',
            ORIGINAL,
            'One illustration at a time. After each image, stop and wait until I reply "next".',
          ]),
          '',
          has(v.next)
            ? `First, confirm the style back to me in 3–4 short bullet points. Then create the next page: ${v.next.trim()}`
            : 'Confirm the style back to me in 3–4 short bullet points, then wait for my next scene.'
        );
      },
    },

    /* ===== MODULE 4 ===== */
    {
      id: 'cover-concepts', module: 4, icon: '🧭',
      title: 'Cover Concepts',
      summary: 'Explore cover ideas before you create one.',
      desc: 'Gets ChatGPT to pitch several cover ideas: main image, layout, colors, and how each would look as a small thumbnail on Amazon.',
      fields: [
        f('title', { hint: 'Leave blank if you haven’t chosen one yet.' }),
        f('theme'),
        f('audience'),
        { id: 'mood', label: 'Cover mood', type: 'multi', options: MOODS },
      ],
      build: (v) => L(
        "I need a cover for my coloring book, and I'd like some concept ideas before creating any artwork.",
        '',
        'Book details:',
        dash([
          has(v.title) ? `Title: ${v.title.trim()}` : 'Title: not chosen yet',
          `Theme: ${v.theme.trim()}`,
          `Audience: ${v.audience}`,
          has(v.mood) && `Mood: ${lc(v.mood).join(', ')}`,
        ]),
        '',
        'Please suggest 5 different cover concepts. For each, describe:',
        numbered([
          'The main visual: the one subject that tells shoppers what the book is about',
          'The composition and where the title would sit',
          'A color palette that fits the theme and stands out',
          'How it would look as a small thumbnail on Amazon',
          'Why it would appeal to my audience',
        ]),
        '',
        'Keep the covers clean and uncluttered with one clear focal point. Everything must be original: no copyrighted characters, brands, or logos. Remember the cover is full color, even though the inside pages are black-and-white line art.',
        '',
        "Don't create any images yet. Recommend your favorite concept and ask me which one I'd like to develop."
      ),
    },
    {
      id: 'cover-illustration', module: 4, icon: '🌈',
      title: 'Full-Color Cover Illustration',
      summary: 'Create your front cover artwork.',
      desc: 'Builds an image prompt for a full-color front cover with readable title space, a clear focal point, and safe margins.',
      fields: [
        f('title', { required: true }),
        f('subtitle'),
        { id: 'visual', label: 'Describe the main image', type: 'textarea', rows: 3, required: true, placeholder: 'e.g., A cozy orange cat in an apron holding a tray of cupcakes, in front of a little pastel bakery' },
        { id: 'palette', label: 'Color palette', type: 'text', placeholder: 'e.g., warm peach, sage green, and cream' },
        { id: 'textMode', label: 'Title text', type: 'chips', options: ['Put the title on the art', 'Leave space for the title'], default: 'Put the title on the art', hint: 'Choose “leave space” if you’ll add the title yourself in a design app.' },
        f('trim', { more: true }),
      ],
      build: (v) => {
        const onArt = v.textMode === 'Put the title on the art';
        return L(
          'Please create ONE full-color front cover illustration for my coloring book.',
          '',
          dash([
            `Title: "${v.title.trim()}"`,
            has(v.subtitle) && `Subtitle: "${v.subtitle.trim()}"`,
            `Main image: ${v.visual.trim()}`,
            has(v.palette) && `Color palette: ${v.palette.trim()}`,
            `Shape: ${trimShape(v.trim)}, to match a ${trimText(v.trim)} book`,
          ]),
          '',
          'Cover requirements:',
          dash([
            'Full color and eye-catching, with one clear focal point. This is the cover, not a coloring page.',
            onArt
              ? `Include the title${has(v.subtitle) ? ' and subtitle' : ''} in large, bold, easy-to-read lettering. Spell ${has(v.subtitle) ? 'them' : 'it'} exactly as written above.`
              : 'Leave clear, uncluttered space at the top for the title. Do not add any text.',
            'Keep the title and important artwork well away from the edges so nothing gets trimmed off in printing.',
            'Make it readable and appealing even as a small thumbnail.',
            'Uncluttered composition. Avoid lots of tiny competing elements.',
            ORIGINAL,
          ]),
          '',
          'Create only this one image, then stop and wait for my feedback.'
        );
      },
      after: 'This is your cover artwork. The print-ready full-wrap cover (back + spine + front) gets built in Module 5.',
    },
    {
      id: 'title-ideas', module: 4, icon: '🏷️',
      title: 'Title & Subtitle Ideas',
      summary: 'Find a title that fits your cover.',
      desc: 'Brainstorms short, clear titles and descriptive subtitles that read well on a cover and avoid trademarked names.',
      fields: [
        f('theme'),
        f('audience'),
        { id: 'special', label: 'What’s special about your book?', type: 'text', placeholder: 'e.g., 50 cozy designs, single-sided pages, relaxing' },
        { id: 'tone', label: 'Tone', type: 'chips', options: ['Fun', 'Cozy', 'Elegant', 'Simple & clear'], default: 'Fun' },
      ],
      build: (v) => L(
        'Help me come up with a title and subtitle for my coloring book.',
        '',
        dash([
          `Theme: ${v.theme.trim()}`,
          `Audience: ${v.audience}`,
          has(v.special) && `What's special about it: ${v.special.trim()}`,
          `Tone: ${v.tone.toLowerCase()}`,
        ]),
        '',
        'Please give me 15 title + subtitle combinations:',
        dash([
          'Titles should be short, memorable, and easy to read on a small cover.',
          "Subtitles should explain what's inside and who it's for, and naturally include words a shopper might search for (like \"coloring book\").",
          'No trademarked names, famous characters, brand names, or titles of existing books.',
          'No misleading claims like "bestselling" or "award-winning".',
        ]),
        '',
        'Finish with your top 3 picks and a sentence on why each works.'
      ),
    },
    {
      id: 'refine-cover', module: 4, icon: '🪄',
      title: 'Refine Cover Composition',
      summary: 'Polish your cover until it pops.',
      desc: 'Pick what’s not working on your cover and get a focused revision request that keeps the parts you like.',
      fields: [
        {
          id: 'issues', label: 'What needs to change?', type: 'multi', required: true,
          options: ['Title is hard to read', 'Text is misspelled', 'Too cluttered', 'Main subject too small', 'Colors feel dull', 'Doesn’t look like a coloring book', 'Weak as a thumbnail', 'Something too close to the edge'],
        },
        f('title', { hint: 'Needed if the text is misspelled.' }),
        { id: 'keep', label: 'What’s already working?', type: 'text', placeholder: 'e.g., love the cat and the colors' },
        f('notes', { label: 'Anything else to change?' }),
      ],
      validate: (v) => (v.issues.includes('Text is misspelled') && !has(v.title) ? { title: 'Type the correct title so ChatGPT can fix the spelling.' } : null),
      build: (v) => {
        const FIX = {
          'Title is hard to read': 'Make the title larger, bolder, and higher-contrast against the background so it reads at thumbnail size.',
          'Text is misspelled': `Fix the title text so it is spelled exactly: "${(v.title || '').trim()}"`,
          'Too cluttered': 'Simplify the composition. Remove competing elements and keep one clear focal point.',
          'Main subject too small': 'Make the main subject larger and more prominent.',
          'Colors feel dull': 'Use brighter, more saturated colors with stronger contrast.',
          'Doesn’t look like a coloring book': 'Make it clearer that this is a coloring book, for example by showing part of the artwork as uncolored line art or adding colored pencils.',
          'Weak as a thumbnail': 'Make it read clearly at a small thumbnail size: bigger shapes, fewer details, strong contrast.',
          'Something too close to the edge': 'Move the title and important artwork farther from the edges so nothing gets trimmed off.',
        };
        return L(
          "Let's refine the cover you just made. Please change only the following:",
          '',
          dash(v.issues.map((i) => FIX[i] || i)),
          has(v.notes) && '- ' + v.notes.trim(),
          '',
          has(v.keep) && `Keep what's working: ${v.keep.trim()}`,
          'Keep it full color and original, with the same overall concept.',
          '',
          'Generate ONE revised cover, then stop and wait for my feedback.'
        );
      },
    },

    /* ===== MODULE 5 ===== */
    {
      id: 'organize-artwork', module: 5, icon: '🗃️',
      title: 'Organize Your Artwork',
      summary: 'Check your ZIP before building PDFs.',
      desc: 'After you upload your ZIP, this prompt has ChatGPT list every file, catch missing or duplicate pages, and propose a page order. No PDFs yet.',
      fields: [
        f('pages', { label: 'How many approved illustrations?', required: true }),
        { id: 'cover', label: 'Is your cover artwork in the ZIP?', type: 'chips', options: ['Yes', 'No'], default: 'Yes' },
        f('trim'),
      ],
      build: (v) => {
        const [w, h] = trimDims(v.trim);
        const cover = v.cover === 'Yes';
        return L(
          "I've uploaded a ZIP file containing the approved artwork for my coloring book. Before we build any PDFs, please help me check and organize it.",
          '',
          `I expect it to contain ${v.pages} interior coloring page illustrations${cover ? ' and my front cover artwork' : ''}. The book size is ${trimText(v.trim)}.`,
          '',
          'Please:',
          numbered([
            'Unzip the file and list every file inside, with its file name, image size in pixels, and file type.',
            `Confirm whether there are exactly ${v.pages} interior illustrations. Tell me if any are missing or if there are extras.`,
            `Flag possible problems: duplicates or near-duplicates, files that aren't images, anything that looks like a test or rejected version, and images too small to print sharply (under about ${Math.round(w * 300)} × ${Math.round(h * 300)} pixels, which is 300 DPI at this book size).`,
            cover ? 'Identify which file is the cover artwork.' : null,
            'Propose a page order for the interior (using the file names) as a numbered list.',
          ]),
          '',
          "Don't create any PDFs yet. Wait for me to confirm the file list and page order."
        );
      },
      before: 'In ChatGPT, attach your ZIP file (the + or paperclip button) before you send this prompt.',
    },
    {
      id: 'interior-pdf', module: 5, icon: '📄',
      title: 'Format the Interior PDF',
      summary: 'Assemble your print-ready pages.',
      desc: 'Gives ChatGPT exact instructions for the interior PDF: page size, margins, page order, and a blank page behind each illustration.',
      fields: [
        f('trim'),
        f('pages', { label: 'Number of illustrations', required: true }),
        { id: 'blank', label: 'Blank page behind each illustration?', type: 'chips', options: ['Yes (recommended)', 'No'], default: 'Yes (recommended)', hint: 'Stops markers bleeding through onto the next design.' },
        { id: 'extras', label: 'Extra pages at the front', type: 'multi', options: ['“This book belongs to” page', 'Color test page'], more: true },
        { id: 'bleed', label: 'Bleed', type: 'chips', options: ['No bleed (art stays inside margins)', 'Bleed (art runs to the page edge)'], default: 'No bleed (art stays inside margins)', more: true, hint: 'Most coloring books don’t need bleed. Choose the same option in KDP.' },
      ],
      build: (v) => {
        const [w, h] = trimDims(v.trim);
        const bleed = /^Bleed/.test(v.bleed);
        const blank = /^Yes/.test(v.blank);
        const n = parseInt(v.pages, 10) || 0;
        const extras = v.extras || [];
        const per = blank ? 2 : 1;
        let total = (extras.length + n) * per;
        const pad = total % 2 === 1;
        if (pad) total += 1;
        const pw = bleed ? w + 0.125 : w;
        const ph = bleed ? h + 0.25 : h;
        return L(
          'Please create the print-ready INTERIOR PDF for my coloring book using the illustrations and page order we confirmed.',
          '',
          'Page setup:',
          dash([
            `Trim size: ${w} × ${h} in.`,
            bleed
              ? `With bleed: make every page ${fmt(pw)} × ${fmt(ph)} in (trim size plus 0.125 in on the outside edge and 0.125 in at the top and bottom).`
              : `No bleed: make every page exactly ${w} × ${h} in.`,
            bleed
              ? 'Scale each illustration to fill the page, but keep all important line work at least 0.5 in inside the trim edge.'
              : 'Center each illustration on its page and scale it to fit with at least a 0.5 in margin on all sides (a little more on the inside/spine edge).',
            'Never stretch, distort, or crop the artwork. Keep the original aspect ratio.',
            'Keep images at full quality (aim for 300 DPI at print size). Do not compress them heavily.',
          ]),
          '',
          'Page order:',
          dash([
            extras.length && `Start with: ${andList(extras.map((e) => e.replace(/[“”]/g, '"')))}${blank ? ', each followed by a blank page' : ''}.`,
            blank
              ? 'Then each illustration on its own right-hand (odd-numbered) page, followed by a completely blank page, so the back of every design is blank.'
              : 'Then the illustrations one per page, in order.',
            pad && 'Add one blank page at the very end so the total page count is even.',
          ]),
          `Expected total: ${total} pages.`,
          total < 24 && `Note: KDP paperbacks need at least 24 pages. Tell me if we're under the minimum.`,
          '',
          'When finished, give me the PDF to download and tell me: the page size, the total page count, and which pages are blank. Remind me to check everything against the current KDP print specifications and in KDP Previewer.'
        );
      },
      after: 'Open the PDF and check the beginning, middle, and end: missing images, page order, unexpected blank pages, and artwork too close to the edge.',
    },
    {
      id: 'cover-pdf', module: 5, icon: '📚',
      title: 'Full-Wrap Cover PDF',
      summary: 'Back, spine, and front in one file.',
      desc: 'Instructions for a full-wrap paperback cover. The spine and full-size math is done for you as an estimate to confirm with KDP’s cover calculator.',
      fields: [
        f('trim'),
        { id: 'total', label: 'Total interior page count', type: 'number', required: true, min: 24, max: 900, hint: 'Count every page in your interior PDF, including blank pages.' },
        { id: 'paper', label: 'Paper', type: 'chips', options: ['White', 'Cream'], default: 'White' },
        { id: 'kdpSize', label: 'Full cover size from KDP’s cover calculator (optional)', type: 'text', placeholder: 'e.g., 17.6 × 11.25 in', hint: 'If you have it, ChatGPT will use these exact numbers.' },
        { id: 'back', label: 'Back cover text (optional)', type: 'textarea', rows: 3, more: true, placeholder: 'A short description for the back cover' },
      ],
      build: (v) => {
        const [w, h] = trimDims(v.trim);
        const p = parseInt(v.total, 10) || 0;
        const per = v.paper === 'Cream' ? 0.0025 : 0.002252;
        const spine = p * per;
        const fw = w * 2 + spine + 0.25;
        const fh = h + 0.25;
        const spineText = p >= 80;
        return L(
          "Please create my print-ready FULL-WRAP paperback cover PDF using the front cover artwork I've provided.",
          '',
          'A full-wrap cover is one wide page laid out left to right as: BACK COVER | SPINE | FRONT COVER.',
          '',
          'Book specs:',
          dash([
            `Trim size: ${w} × ${h} in`,
            `Interior: ${p} pages, ${v.paper.toLowerCase()} paper, black-and-white`,
            has(v.kdpSize)
              ? `Full cover size from KDP's cover calculator: ${v.kdpSize.trim()}. Use these exact dimensions.`
              : `Estimated spine width: ${fmt(spine)} in (${p} pages × ${per} in per page)`,
            !has(v.kdpSize) && `Estimated full cover size, including 0.125 in bleed on every side: ${fmt(fw)} × ${fmt(fh)} in`,
          ]),
          !has(v.kdpSize) && "(These are estimates. I'll confirm them with KDP's cover calculator.)",
          '',
          'Layout:',
          dash([
            'Front cover (right side): my cover artwork, scaled to fill the front panel plus bleed without stretching.',
            spineText
              ? 'Spine (middle): the book title in readable text running down the spine, centered, with clear space on both sides so it stays off the folds.'
              : 'Spine (middle): no text (the spine is too thin). Fill it with a background color that matches the cover.',
            has(v.back)
              ? `Back cover (left side): a background that matches the front, with this text: "${v.back.trim()}"`
              : 'Back cover (left side): a simple background that matches the front. No text needed.',
            'Leave an empty area about 2 × 1.2 in in the lower-right corner of the back cover for the barcode KDP adds.',
            'Keep all text and important artwork at least 0.25 in inside the trim edges.',
            'Output a single-page PDF at 300 DPI.',
          ]),
          '',
          "When you're done, tell me the final PDF size and the spine width you used. Remind me to check it with KDP's cover calculator and in KDP Previewer before publishing."
        );
      },
      before: 'Attach your front cover artwork in ChatGPT if it’s not already in the conversation.',
    },
    {
      id: 'review-pdfs', module: 5, icon: '🔍',
      title: 'Review Your PDFs',
      summary: 'Catch layout problems before upload.',
      desc: 'Has ChatGPT inspect your finished PDFs against the course checklist and report any problems without changing anything.',
      fields: [
        { id: 'which', label: 'What are you reviewing?', type: 'chips', options: ['Both PDFs', 'Interior PDF', 'Cover PDF'], default: 'Both PDFs' },
        f('trim'),
        f('pages', { label: 'Number of illustrations' }),
        { id: 'total', label: 'Expected interior page count', type: 'number', min: 1, more: true },
      ],
      build: (v) => {
        const interior = v.which !== 'Cover PDF';
        const cover = v.which !== 'Interior PDF';
        const what = v.which === 'Both PDFs' ? 'interior PDF and full-wrap cover PDF' : v.which === 'Interior PDF' ? 'interior PDF' : 'full-wrap cover PDF';
        return L(
          `I've attached my ${what}. Please review ${v.which === 'Both PDFs' ? 'them' : 'it'} carefully before I upload to Amazon KDP. Don't change anything. Just report what you find.`,
          '',
          'What I expect:',
          dash([
            `Trim size: ${trimText(v.trim)}`,
            has(v.pages) && `${v.pages} illustrations`,
            has(v.total) && `${v.total} interior pages in total`,
          ]),
          '',
          'Please check:',
          dash([
            interior && 'The interior page size and page count match the planned book.',
            interior && 'The pages are in the correct order.',
            interior && 'Blank reverse pages appear where intended (and nowhere unexpected).',
            interior && 'Illustrations are not cropped, stretched, distorted, or too close to the edge.',
            cover && 'The cover has the correct BACK | SPINE | FRONT arrangement and looks sized for my trim and page count.',
            cover && 'Cover text is readable, spelled correctly, and kept away from the edges and spine folds.',
            cover && 'There is a clear space on the back cover for the barcode.',
            'The files are final versions with no leftover test images.',
          ]),
          '',
          'Report your findings as a table with columns: Check | OK or Problem | Notes. Then list any fixes I should make, most important first.',
          '',
          "Remind me that this review doesn't replace KDP Previewer."
        );
      },
      before: 'Attach your PDF file(s) in ChatGPT before you send this prompt.',
    },

    /* ===== MODULE 6 ===== */
    {
      id: 'title-brainstorm', module: 6, icon: '🔤',
      title: 'Brainstorm Listing Titles',
      summary: 'Search-friendly titles for Amazon.',
      desc: 'Generates title and subtitle options written for your Amazon listing: clear to shoppers and easy to find, without keyword stuffing.',
      fields: [
        f('theme'),
        f('audience'),
        f('pages', { label: 'Number of designs' }),
        { id: 'features', label: 'Anything else that stands out?', type: 'text', more: true, placeholder: 'e.g., large print, single-sided, gift for cat lovers' },
      ],
      build: (v) => L(
        'Help me brainstorm the title and subtitle for my coloring book listing on Amazon KDP.',
        '',
        dash([
          `Theme: ${v.theme.trim()}`,
          `Audience: ${v.audience}`,
          has(v.pages) && `Number of designs: ${v.pages}`,
          has(v.features) && `Stand-out features: ${v.features.trim()}`,
        ]),
        '',
        'Please give me 10 title + subtitle options:',
        dash([
          "The title should be clear and memorable. The subtitle should say what's inside and who it's for, using words shoppers would naturally search for.",
          'Keep the title and subtitle together under 200 characters.',
          'No trademarked names, brand names, famous characters, other authors, or existing book titles.',
          'No misleading claims ("bestseller", "#1", "free") and no keyword stuffing. It should read naturally.',
        ]),
        '',
        'Then recommend your top 3 and explain why.'
      ),
    },
    {
      id: 'product-description', module: 6, icon: '🛍️',
      title: 'KDP Listing Copy',
      summary: 'Write your product description.',
      desc: 'Turns your book details into a friendly, honest product description, in plain text and in KDP-ready formatting.',
      fields: [
        f('title', { required: true }),
        f('theme'),
        f('audience'),
        f('pages', { label: 'Number of designs' }),
        { id: 'features', label: 'Features to mention', type: 'multi', options: ['Single-sided pages', 'Large 8.5 × 11 pages', 'Bold, easy designs', 'Detailed designs', 'Relaxing / stress relief', 'Great gift idea'] },
        { id: 'extra', label: 'Other details', type: 'textarea', rows: 2, more: true, placeholder: 'e.g., each page has a different cat character' },
      ],
      build: (v) => L(
        'Please write the product description for my coloring book listing on Amazon KDP.',
        '',
        'Book details (use only these facts):',
        dash([
          `Title: ${v.title.trim()}`,
          `Theme: ${v.theme.trim()}`,
          `Audience: ${v.audience}`,
          has(v.pages) && `Number of designs: ${v.pages}`,
          has(v.features) && `Features: ${v.features.join('; ')}`,
          has(v.extra) && `Other details: ${v.extra.trim()}`,
        ]),
        '',
        'Structure:',
        numbered([
          'An inviting 1–2 sentence opening hook.',
          "A short paragraph about what's inside.",
          'A bulleted list of the key features.',
          'A friendly closing line.',
        ]),
        '',
        'Guidelines:',
        dash([
          '150–250 words, in a warm tone that suits my audience.',
          "Only describe what's actually in the book. Don't invent features, page counts, or claims like \"bestselling\".",
          "Don't mention other brands, authors, or books.",
        ]),
        '',
        'Give me two versions: (1) plain text, and (2) the same text formatted with simple HTML tags KDP accepts (<b>, <i>, <ul>, <li>, <br>).'
      ),
      after: 'Read every line and remove anything that isn’t true about your book before pasting it into KDP.',
    },
    {
      id: 'keywords', module: 6, icon: '🔎',
      title: 'Keyword Ideas',
      summary: 'Help shoppers find your book.',
      desc: 'Suggests search phrases for KDP’s 7 keyword boxes, plus backups, with no trademarks or misleading terms.',
      fields: [
        f('theme'),
        f('audience'),
        f('title', { hint: 'So ChatGPT doesn’t waste slots repeating it.' }),
      ],
      build: (v) => L(
        'Help me choose keywords for my coloring book on Amazon KDP. KDP gives me 7 keyword boxes, and each one can hold a short phrase.',
        '',
        dash([
          `Theme: ${v.theme.trim()}`,
          `Audience: ${v.audience}`,
          has(v.title) && `Title: ${v.title.trim()}`,
        ]),
        '',
        'Please suggest:',
        dash([
          '7 keyword phrases for the boxes (each under 50 characters), plus 10 backup phrases.',
          'Phrases real shoppers would actually type, with a mix of specific and broader terms.',
          has(v.title) && "Avoid wasting slots repeating words that are already in my title.",
        ]),
        '',
        'Rules: no trademarked terms, brand names, character names, other authors, or misleading words ("free", "bestseller", "new"). Every keyword must honestly describe my book.',
        '',
        'Show them in a table: Keyword | Why it fits.'
      ),
    },
    {
      id: 'listing-details', module: 6, icon: '🧾',
      title: 'Book Listing Details',
      summary: 'Draft every listing field at once.',
      desc: 'Creates a complete fill-in sheet for your KDP paperback listing: title, subtitle, description, keywords, and category ideas.',
      fields: [
        f('title', { required: true }),
        f('subtitle'),
        { id: 'author', label: 'Author or pen name', type: 'text', mem: 'author', placeholder: 'e.g., Jamie Rivers' },
        f('theme'),
        f('audience'),
        f('pages', { label: 'Number of designs', more: true }),
        f('trim', { more: true }),
      ],
      build: (v) => L(
        "Help me prepare all the details for my coloring book's Amazon KDP paperback listing. Use only the information I give you.",
        '',
        'My book:',
        dash([
          `Title: ${v.title.trim()}`,
          has(v.subtitle) && `Subtitle: ${v.subtitle.trim()}`,
          has(v.author) && `Author / pen name: ${v.author.trim()}`,
          `Theme: ${v.theme.trim()}`,
          `Audience: ${v.audience}`,
          has(v.pages) && `Number of designs: ${v.pages}`,
          `Trim size: ${trimText(v.trim)}, single-sided black-and-white coloring pages`,
        ]),
        '',
        'Please draft, as a fill-in sheet I can copy field by field:',
        numbered([
          'Title and subtitle (check that together they are under 200 characters)',
          'Author name as it should appear',
          'Book description (150–250 words, honest, with a short bullet list of features)',
          '7 keyword phrases',
          '3 category ideas, described as browse paths (e.g., Crafts & Hobbies > Coloring Books)',
          /Kids/.test(v.audience) ? 'A suggested reading age range' : null,
        ]),
        '',
        'Mark anything I need to decide or verify in KDP with [CHECK]. No trademarked terms, competitor names, or claims you can\'t confirm from my details.'
      ),
      after: 'Pick categories from the list KDP actually shows you. Its options can differ from ChatGPT’s suggestions.',
    },
    {
      id: 'review-listing', module: 6, icon: '✅',
      title: 'Review My Listing',
      summary: 'A final check before you submit.',
      desc: 'Paste your listing and get an honest review: accuracy, spelling, misleading claims, trademarks, and keyword stuffing, plus a corrected version.',
      fields: [
        { id: 'listing', label: 'Paste your listing', type: 'textarea', rows: 7, required: true, placeholder: 'Title, subtitle, description, keywords…' },
        f('pages', { label: 'Number of designs (to check accuracy)' }),
        f('trim', { more: true }),
      ],
      build: (v) => L(
        "I'm about to submit my coloring book to Amazon KDP. Please review my listing before I do.",
        '',
        'Facts about the book:',
        dash([
          has(v.pages) && `${v.pages} coloring designs`,
          `Trim size: ${trimText(v.trim)}`,
          'Black-and-white coloring pages',
        ]),
        '',
        'MY LISTING:',
        '"""',
        v.listing.trim(),
        '"""',
        '',
        'Please check for:',
        dash([
          "Anything that doesn't match the facts about the book",
          'Spelling and grammar mistakes',
          'Misleading or unprovable claims ("bestselling", "#1", "award-winning")',
          'Trademarked terms, brand names, character names, or other authors and books',
          'Keyword stuffing or awkward, unnatural wording',
          'Whether the title, subtitle, and description clearly agree with each other',
        ]),
        '',
        "Show the results as a table: Issue | Why it matters | Suggested fix. Then give me a corrected version of the full listing. If something is fine, say so. Don't invent problems."
      ),
      after: 'Last step: upload your files, check KDP Previewer, review pricing, and submit. Submission starts KDP’s review. It isn’t instant publication.',
    },
  ];

  window.GENIE = { MODULES, TOOLS, OPTIONS: { AUDIENCE, DETAIL, ORIENT, TRIM } };
})();
