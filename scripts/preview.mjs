import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

try { process.loadEnvFile(); } catch (error) { if (error.code !== 'ENOENT') throw error; }

const { values: options } = parseArgs({
  options: {
    host: { type: 'string', default: '127.0.0.1' },
    port: { type: 'string', default: process.env.PORT || '3000' },
    strictPort: { type: 'boolean' }
  }
});
const build = spawnSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status || 1);
const { default: worker } = await import('../dist/server/index.js');
const sqlite = new DatabaseSync(':memory:');
const migrations = new URL('../drizzle/', import.meta.url);
for (const filename of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(new URL(filename, migrations), 'utf8'));
}

const db = {
  prepare(sql) {
    return {
      bind(...bindings) {
        const statement = sqlite.prepare(sql);
        return {
          async run() {
            return { meta: { changes: Number(statement.run(...bindings).changes) } };
          },
          async all() {
            if (!statement.columns().length) return { results: [], meta: { changes: Number(statement.run(...bindings).changes) } };
            return { results: statement.all(...bindings) };
          }
        };
      }
    };
  },
  batch(statements) {
    return Promise.all(statements.map(statement => statement.all()));
  }
};

createServer(async (incoming, outgoing) => {
  try {
    const host = incoming.headers.host;
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const headers = new Headers(incoming.headers);
    headers.set('oai-authenticated-user-id', 'local-preview');
    const origin = headers.get('origin');
    if (origin && new URL(origin).host === host) headers.set('origin', 'http://' + host);
    const request = new Request('http://' + host + incoming.url, {
      method: incoming.method,
      headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined
    });
    const response = await worker.fetch(request, { DB: db, DATABASE_URL: process.env.DATABASE_URL, AUTH_PROVIDER: process.env.NEON_AUTH_BASE_URL ? 'neon' : 'sites', NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    outgoing.writeHead(500).end();
  }
}).listen(Number(options.port), options.host);
