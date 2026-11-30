import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT } from 'jose';
import { verifyNeonToken } from '../worker/auth.js';
import worker from '../dist/server/index.js';

const { privateKey, publicKey } = await generateKeyPair('EdDSA');
const baseUrl = 'https://auth.banmeaw.example/neondb/auth';
const origin = new URL(baseUrl).origin;
const sign = (claims = {}, issuer = origin, expires = '15m') => new SignJWT({ role: 'authenticated', ...claims })
  .setProtectedHeader({ alg: 'EdDSA' }).setSubject('member-123').setIssuer(issuer).setAudience(origin)
  .setIssuedAt().setExpirationTime(expires).sign(privateKey);
assert.equal(await verifyNeonToken(await sign(), baseUrl, publicKey), 'neon:member-123');
assert.equal(await verifyNeonToken(await sign({ role: 'anonymous' }), baseUrl, publicKey), null);
assert.equal(await verifyNeonToken(await sign({ banned: true }), baseUrl, publicKey), null);
await assert.rejects(verifyNeonToken(await sign({}, 'https://wrong.example'), baseUrl, publicKey));
await assert.rejects(verifyNeonToken(await sign({}, origin, '-1m'), baseUrl, publicKey));
const wrongKey = await generateKeyPair('EdDSA');
await assert.rejects(verifyNeonToken(await sign(), baseUrl, wrongKey.publicKey));
await assert.rejects(verifyNeonToken('forged.token.value', baseUrl, publicKey));
for (const headers of [{}, { 'oai-authenticated-user-id': 'forged-owner' }, { Authorization: 'Bearer forged.token.value' }]) {
  const result = await worker.fetch(new Request('https://banmeaw.example/api/plans', { headers }), { AUTH_PROVIDER: 'neon', NEON_AUTH_BASE_URL: baseUrl });
  assert.equal(result.status, 401);
}
assert.equal((await worker.fetch(new Request('https://banmeaw.example/api/plans', { headers: { 'oai-authenticated-user-id': 'forged-owner' } }), {})).status, 401);
const config = await worker.fetch(new Request('https://banmeaw.example/api/auth-config'), { NEON_AUTH_BASE_URL: baseUrl, DATABASE_URL: 'PRIVATE' });
assert.deepEqual(await config.json(), { provider: 'neon', baseUrl });
console.log('PASS: signed JWT, issuer, expiry, signature, anonymous/banned accounts, spoofed identity headers, default-deny APIs, public auth config.');
