// Restores the editable content/ folder from the encrypted assets/payload.js.
//
//   COURSE_PASSWORD='your password' node tools/unpack.mjs
//
// Then edit content/pages.html or content/genie/*, and run tools/build.mjs again.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { webcrypto as crypto } from 'node:crypto';

const ROOT = new URL('..', import.meta.url);
const password = process.env.COURSE_PASSWORD;
if (!password) {
  console.error('Set COURSE_PASSWORD, e.g.  COURSE_PASSWORD="..." node tools/unpack.mjs');
  process.exit(1);
}

const src = await readFile(new URL('assets/payload.js', ROOT), 'utf8');
const P = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
const u8 = (b) => new Uint8Array(Buffer.from(b, 'base64'));
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey(
  { name: 'PBKDF2', salt: u8(P.salt), iterations: P.iter, hash: 'SHA-256' },
  base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
);
let content;
try {
  content = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8(P.iv) }, key, u8(P.ct))));
} catch (e) {
  console.error('Wrong password.');
  process.exit(1);
}

const out = (p) => new URL(p, ROOT);
await mkdir(out('content/genie/'), { recursive: true });
await writeFile(out('content/pages.html'), content.pages);
if (content.files && Object.keys(content.files).length) {
  await mkdir(out('content/downloads/'), { recursive: true });
  for (const [name, b64] of Object.entries(content.files)) await writeFile(out('content/downloads/' + name), Buffer.from(b64, 'base64'));
}
if (content.worksheets && Object.keys(content.worksheets).length) {
  await mkdir(out('content/worksheets/'), { recursive: true });
  for (const [name, html] of Object.entries(content.worksheets)) await writeFile(out('content/worksheets/' + name), html);
}
await writeFile(out('content/genie/genie.css'), content.genie.css);
await writeFile(out('content/genie/genie.js'), content.genie.js);
await writeFile(out('content/genie/index.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Prompt Genie · The AI Coloring Book Blueprint</title>
  <meta name="robots" content="noindex">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="genie.css">
</head>
<body>
${content.genie.body}

  <script src="genie.js"></script>
</body>
</html>
`);
console.log('Restored content/pages.html, content/genie/, content/worksheets/ and content/downloads/');
