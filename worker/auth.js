import { createRemoteJWKSet, jwtVerify } from 'jose';

const authKeySets = new Map();
export async function verifyNeonToken(token, baseUrl, keys) {
  const base = new URL(baseUrl);
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ['EdDSA'], issuer: base.origin, audience: base.origin,
    requiredClaims: ['sub', 'exp', 'iat'], maxTokenAge: '16 minutes'
  });
  if (payload.role === 'anonymous' || payload.banned === true || !payload.sub) return null;
  return 'neon:' + payload.sub;
}
async function authenticatedUser(request, env) {
  // This mode is only for the Sites gateway, which owns and replaces this header.
  if (env.AUTH_PROVIDER === 'sites') return request.headers.get('oai-authenticated-user-id');
  if (!env.NEON_AUTH_BASE_URL) return null;
  const authorization = request.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  const base = new URL(env.NEON_AUTH_BASE_URL);
  if (base.protocol !== 'https:') return null;
  const jwksUrl = base.href.replace(/\/$/, '') + '/.well-known/jwks.json';
  if (!authKeySets.has(jwksUrl)) authKeySets.set(jwksUrl, createRemoteJWKSet(new URL(jwksUrl)));
  try {
    return await verifyNeonToken(authorization.slice(7), base.href, authKeySets.get(jwksUrl));
  } catch { return null; }
}
