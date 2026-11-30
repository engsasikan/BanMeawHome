import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { setupAppUpdates, updateURL } from '../public/app-updates.js';

const response = await worker.fetch(new Request('https://test.local/api/app-version'), {});
assert.equal(response.status, 200);
assert.equal(response.headers.get('Cache-Control'), 'no-store');
assert.match((await response.json()).version, /^[a-f0-9]{16}$/);
assert.equal(updateURL('https://test.local/?neon_auth_session_verifier=private&error=google#household', 'bbbbbbbbbbbbbbbb'), 'https://test.local/?update=bbbbbbbbbbbbbbbb#household');

const originals = Object.fromEntries(['document', 'window', 'location', 'MutationObserver', 'fetch', 'setInterval'].map(key => [key, globalThis[key]]));
const originalNow = Date.now;
const current = 'aaaaaaaaaaaaaaaa', next = 'bbbbbbbbbbbbbbbb';
const tick = () => new Promise(resolve => setImmediate(resolve));
function environment({ blocked = false, version = current, offline = false } = {}) {
  let clock = 20000, mutation, interval;
  const events = {}, clicks = {}, navigations = [];
  const state = { blocked, version, offline };
  const button = { disabled: false, addEventListener: (name, action) => { clicks[name] = action; } };
  const hint = { textContent: '' };
  const banner = { hidden: false, setAttribute() {}, querySelector: key => key === 'button' ? button : hint };
  globalThis.document = {
    hidden: false, body: { append() {} }, createElement: () => banner,
    querySelector: key => key.startsWith('script') ? { src: 'https://test.local/bootstrap.js?v=' + current } : state.blocked ? {} : null,
    getElementById: () => ({ hidden: true }), addEventListener: (name, action) => { events[name] = action; }
  };
  globalThis.window = { addEventListener: (name, action) => { events[name] = action; } };
  globalThis.location = { href: 'https://test.local/?neon_auth_session_verifier=private#household', replace: url => navigations.push(url) };
  globalThis.MutationObserver = class { constructor(action) { mutation = action; } observe() {} };
  globalThis.fetch = async () => { if (state.offline) throw new TypeError('Load failed'); return { ok: true, json: async () => ({ version: state.version }) }; };
  globalThis.setInterval = action => { interval = action; };
  Date.now = () => clock;
  setupAppUpdates();
  return { state, button, banner, hint, navigations, resume: () => { clock += 16000; events.visibilitychange(); }, poll: () => { clock += 16000; interval(); }, mutation: () => mutation(), click: () => clicks.click() };
}
try {
  let app = environment(); await tick(); assert.equal(app.banner.hidden, true);
  app.state.version = next; app.resume(); await tick();
  assert.equal(app.navigations.length, 1, 'safe resume updates automatically');
  assert.equal(app.navigations[0], 'https://test.local/?update=' + next + '#household');

  app = environment({ blocked: true }); await tick();
  app.state.version = next; app.resume(); await tick();
  assert.equal(app.navigations.length, 0, 'open forms must not be lost');
  assert.equal(app.banner.hidden, false); assert.equal(app.button.disabled, true);
  app.click(); assert.equal(app.navigations.length, 0);
  app.state.blocked = false; app.mutation(); assert.equal(app.button.disabled, false);
  app.click(); assert.equal(app.navigations.length, 1);

  app = environment(); await tick(); app.state.version = next; app.poll(); await tick();
  assert.equal(app.banner.hidden, false); assert.equal(app.navigations.length, 0, 'background checks only offer an update');
  app = environment({ offline: true }); await tick(); assert.equal(app.banner.hidden, true); assert.equal(app.navigations.length, 0);
  app = environment({ version: 'invalid' }); await tick(); assert.equal(app.banner.hidden, true);
  console.log('PASS: uncached version endpoint, safe home-screen resume, draft protection, manual update, background/offline checks, callback credential removal.');
} finally {
  Object.assign(globalThis, originals);
  Date.now = originalNow;
}
