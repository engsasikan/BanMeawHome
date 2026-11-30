import { mkdir, readFile, writeFile } from 'node:fs/promises';

const base = new URL('../', import.meta.url);
const assets = {};
for (const filename of ['index.html', 'styles.css', 'app.js', 'household.js']) {
  assets[filename] = await readFile(new URL('public/' + filename, base), 'utf8');
}
const handlers = await Promise.all(['household.js', 'index.js'].map(filename =>
  readFile(new URL('worker/' + filename, base), 'utf8')
));
await mkdir(new URL('dist/server/', base), { recursive: true });
await writeFile(
  new URL('dist/server/index.js', base),
  'const assets = ' + JSON.stringify(assets) + ';\n' + handlers.join('\n')
);
