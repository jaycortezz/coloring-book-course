# The AI Coloring Book Blueprint: Course Site

The course home for **The AI Coloring Book Blueprint**. It's a magazine that sits closed on a wooden desk. A student enters the course password, the magazine opens, and they turn pages with **Next page** (or the arrow keys, a swipe, or the folded page corner). The **Prompt Genie** opens from the top bar and from inside the lessons.

Hosted on GitHub Pages. Plain HTML/CSS/JS with no backend.

## How the password works

This repository is public, so the course itself is **encrypted**:

- `assets/payload.js` holds every page and the Prompt Genie, encrypted with AES-256-GCM. The key comes from the password (PBKDF2, 200,000 rounds).
- The browser decrypts it only after the correct password is entered. Without the password, the file is unreadable.
- Only the cover (in `index.html`) is public.
- "Keep me signed in" stores the decryption key in that browser, so returning students skip the password.

The editable source lives in `content/`, which is **git-ignored and never committed**.

| Path | What it is |
|---|---|
| `index.html` | Public shell: desk, cover, password card, Genie overlay |
| `assets/magazine.css` | Magazine look, page-turn animation, page typography |
| `assets/magazine.js` | Unlocking, page turning, contents links, checklists, copy buttons, videos, Genie mount |
| `assets/payload.js` | Encrypted course content (generated, don't edit) |
| `content/pages.html` | Every magazine page *(local only)* |
| `content/genie/` | Prompt Genie: `genie.js` (styles and prompt wording), `genie.css`, `index.html` *(local only)* |
| `content/worksheets/` | Worksheet designs (HTML) *(local only)* |
| `content/downloads/` | Fillable PDFs students download, made from the worksheets *(local only)* |
| `tools/build.mjs` | Encrypts `content/` (pages, Genie, downloads) into `assets/payload.js` |
| `tools/worksheets.mjs` | Turns `content/worksheets/*.html` into fillable PDFs in `content/downloads/` |
| `tools/unpack.mjs` | Decrypts `assets/payload.js` back into `content/` |

## Editing the course

```sh
# 1. Get the editable files back (only needed on a fresh clone)
COURSE_PASSWORD='the password' node tools/unpack.mjs

# 2. Edit content/pages.html or content/genie/*

# 3. Re-encrypt, then commit assets/payload.js
COURSE_PASSWORD='the password' node tools/build.mjs
```

**Changing the password:** unpack with the old password, then build with the new one. Students who chose "Keep me signed in" are asked for the new password automatically.

To preview, open `index.html` in a browser after building.

### Pages

Each page is a `<section class="page" data-id="…" data-title="…" data-module="…">` in `content/pages.html`, in reading order. On desktop, pages show as two-page spreads (odd pages on the left, so module openers go on odd pages) and never scroll: a page that runs long shrinks its text slightly, so keep pages short or split them in two. On phones, pages scroll like a normal web page. Useful building blocks:

- `<a data-goto="m3">`: jump to the page with that `data-id`.
- `<button data-genie>`: open the Prompt Genie. The Genie is introduced at Module 2, Lesson 2 (`data-id="m2-l2"`); its top-bar button stays hidden until a student reaches that page.
- `<div class="prompt-box"><pre>…</pre></div>`: a dark prompt card with a **Copy prompt** button.
- `<input type="checkbox" data-check="unique-key">`: a checkbox that the browser remembers.

### Worksheets (downloads)

Worksheets are designed as HTML in `content/worksheets/` and turned into fillable PDFs:

```sh
npm install                      # once (pdf-lib)
node tools/worksheets.mjs        # content/worksheets/*.html → content/downloads/*.pdf
COURSE_PASSWORD='the password' node tools/build.mjs
```

In the HTML, every `data-field="name"` becomes a fillable text box (add `data-multiline` for a big box) and every `data-box="name"` becomes a checkbox. Link a download from a page with `<button data-download="niche-worksheet.pdf">`. Downloads are packed inside the encrypted payload, so only students can get them.

### Style gallery images

The style gallery (Module 1, Lesson 2) has image placeholders: `<div class="img-ph" data-src="" data-alt="…">`. Put the image in `assets/styles/` (for example `assets/styles/bold-easy.jpg`) and set `data-src="assets/styles/bold-easy.jpg"`, then rebuild. Images in `assets/` are public, which is fine for example art. Landscape or square images work best: they're shown at a 6:5 crop.

### Adding videos

Each video is a `<div class="video" data-src=""></div>`. Until it has a URL, it shows "Video walkthrough · Coming soon". Put an embed URL in `data-src`, for example:

- YouTube (unlisted): `https://www.youtube-nocookie.com/embed/VIDEO_ID`
- Vimeo: `https://player.vimeo.com/video/VIDEO_ID`

Then rebuild.

### The cover

The cover is `#cover-tpl` in `index.html`; its artwork is drawn by `drawCover()` in `assets/magazine.js`. To use a designed cover instead, replace the `<svg class="cover-art">` with an `<img>` (portrait, about 1600 × 2070 px) and remove the masthead and cover lines if they're part of the image.

## Publishing on GitHub Pages

Settings → Pages → Source: **Deploy from a branch** → pick the branch and **/ (root)** → Save.

Note: earlier commits (before the content moved to `content/`) contain the Prompt Genie in plain text in git history. The course lessons were never committed in plain text.
