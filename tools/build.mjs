// Encrypts the course content into assets/payload.js.
//
//   COURSE_PASSWORD='your password' node tools/build.mjs
//
// Reads (never committed):  content/pages.html, content/genie/{index.html,genie.css,genie.js},
//                           content/downloads/* (worksheets students can download; see tools/worksheets.mjs)
// Writes (committed):       assets/payload.js  (AES-256-GCM, key from PBKDF2-SHA256)
//
// Lost the content/ folder? Rebuild it from the payload with tools/unpack.mjs.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { webcrypto as crypto } from 'node:crypto';

const ROOT = new URL('..', import.meta.url);
const ITERATIONS = 200000;
const password = process.env.COURSE_PASSWORD;
if (!password) {
  console.error('Set COURSE_PASSWORD, e.g.  COURSE_PASSWORD="..." node tools/build.mjs');
  process.exit(1);
}

const read = (p) => readFile(new URL(p, ROOT), 'utf8');
const genieHtml = await read('content/genie/index.html');
const body = genieHtml.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>\s*/g, '').trim();

// Downloads travel inside the encrypted payload, so only students can get them.
const files = {};
try {
  for (const name of await readdir(new URL('content/downloads/', ROOT))) {
    files[name] = (await readFile(new URL('content/downloads/' + name, ROOT))).toString('base64');
  }
} catch (e) { /* no downloads yet */ }
const worksheets = {};
try {
  for (const name of await readdir(new URL('content/worksheets/', ROOT))) worksheets[name] = await read('content/worksheets/' + name);
} catch (e) { /* none */ }

const content = {
  v: 1,
  files,
  worksheets,
  pages: await read('content/pages.html'),
  genie: { body, css: await read('content/genie/genie.css'), js: await read('content/genie/genie.js') },
};

const enc = new TextEncoder();
const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey(
  { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
  base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
);
const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(content)));
const b64 = (u8) => Buffer.from(u8).toString('base64');

const payload = { v: 1, iter: ITERATIONS, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
await writeFile(
  new URL('assets/payload.js', ROOT),
  '/* Encrypted course content. Built by tools/build.mjs. Do not edit by hand. */\nwindow.MAGAZINE_PAYLOAD = ' + JSON.stringify(payload) + ';\n'
);
console.log(`Encrypted ${content.pages.length + body.length} chars of content and ${Object.keys(files).length} download(s) into assets/payload.js`);
