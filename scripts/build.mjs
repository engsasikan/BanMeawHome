import { mkdir, readFile, writeFile } from 'node:fs/promises';

const base = new URL('../', import.meta.url);
const assets = {};
for (const filename of ['index.html', 'styles.css', 'app.js']) {
  assets[filename] = await readFile(new URL('public/' + filename, base), 'utf8');
}
const handler = await readFile(new URL('worker/index.js', base), 'utf8');
await mkdir(new URL('dist/server/', base), { recursive: true });
await writeFile(
  new URL('dist/server/index.js', base),
  'const assets = ' + JSON.stringify(assets) + ';\n' + handler
);
