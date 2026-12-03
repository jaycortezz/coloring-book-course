// Turns each worksheet in content/worksheets/*.html into a fillable PDF in content/downloads/.
//
//   npm install            (once, for pdf-lib)
//   node tools/worksheets.mjs
//
// Needs Playwright with Chromium. Every [data-field] becomes a text box (add data-multiline for
// several lines) and every [data-box] becomes a checkbox, placed exactly over the printed design.
// tools/build.mjs then packs content/downloads/ into the encrypted payload.
import { readdir, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = new URL('..', import.meta.url);
const SRC = new URL('content/worksheets/', ROOT);
const OUT = new URL('content/downloads/', ROOT);
const PX_TO_PT = 0.75; // 96 CSS px per inch, 72 PDF points per inch

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
for (const file of (await readdir(SRC)).filter((f) => f.endsWith('.html'))) {
  const page = await browser.newPage({ viewport: { width: 816, height: 1056 } });
  await page.goto(new URL(file, SRC).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  // Where every field sits, per sheet.
  const spots = await page.evaluate(() => [...document.querySelectorAll('[data-field], [data-box]')].map((el) => {
    const sheet = el.closest('.sheet');
    const sheets = [...document.querySelectorAll('.sheet')];
    const r = el.getBoundingClientRect(), s = sheet.getBoundingClientRect();
    // The field's background matches whatever it sits on, so empty fields are invisible.
    let bgEl = el, bg = 'rgba(0, 0, 0, 0)';
    while (bgEl && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(bgEl).backgroundColor; bgEl = bgEl.parentElement; }
    return {
      bg: (bg.match(/\d+/g) || [255, 255, 255]).slice(0, 3).map(Number),
      page: sheets.indexOf(sheet), name: el.dataset.field || el.dataset.box, box: 'box' in el.dataset,
      multi: 'multiline' in el.dataset, x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height,
    };
  }));
  const printed = await page.pdf({ width: '8.5in', height: '11in', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await page.close();

  const pdf = await PDFDocument.load(printed);
  pdf.setTitle(file.replace('.html', '').replace(/-/g, ' '));
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const form = pdf.getForm();
  const pages = pdf.getPages();
  for (const s of spots) {
    const pg = pages[s.page];
    const H = pg.getHeight();
    if (s.box) {
      const pad = 1.5;
      const cb = form.createCheckBox(s.name);
      cb.addToPage(pg, { backgroundColor: rgb(1, 1, 1), x: s.x * PX_TO_PT + pad, y: H - (s.y + s.h) * PX_TO_PT + pad, width: s.w * PX_TO_PT - pad * 2, height: s.h * PX_TO_PT - pad * 2, borderWidth: 0 });
    } else {
      const tf = form.createTextField(s.name);
      if (s.multi) tf.enableMultiline();
      const inset = s.multi ? 4 : 0;
      tf.addToPage(pg, {
        x: s.x * PX_TO_PT + inset, y: H - (s.y + s.h) * PX_TO_PT + inset + (s.multi ? 0 : 2),
        width: s.w * PX_TO_PT - inset * 2, height: s.h * PX_TO_PT - inset * 2 - (s.multi ? 0 : 4),
        borderWidth: 0, font, backgroundColor: rgb(...s.bg.map((c) => c / 255)),
      });
      tf.setFontSize(s.multi ? 10 : 11);
    }
  }
  form.updateFieldAppearances(font);
  const name = file.replace('.html', '.pdf');
  await writeFile(new URL(name, OUT), await pdf.save());
  console.log(`content/downloads/${name}: ${spots.length} fillable fields`);
}
await browser.close();
