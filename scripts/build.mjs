import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const base = new URL('../', import.meta.url);
const assets = {};
for (const filename of ['index.html', 'styles.css', 'app.js', 'household.js', 'plans.js']) {
  assets[filename] = await readFile(new URL('public/' + filename, base), 'utf8');
}
const handlers = await Promise.all(['database.js', 'household.js', 'plans.js', 'index.js'].map(filename =>
  readFile(new URL('worker/' + filename, base), 'utf8')
));
await mkdir(new URL('dist/server/', base), { recursive: true });
await build({ stdin: { contents: 'const assets = ' + JSON.stringify(assets) + ';\n' + handlers.join('\n'), resolveDir: new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), sourcefile: 'worker.js' }, bundle: true, platform: 'browser', target: 'es2022', format: 'esm', outfile: new URL('../dist/server/index.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') });
