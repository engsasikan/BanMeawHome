import assert from 'node:assert/strict';
import { isEmbeddedBrowser, authErrorMessage } from '../public/auth-help.js';

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
assert.equal(isEmbeddedBrowser(iphone + ' Mobile/22A3354 Line/14.20.0'), true);
assert.equal(isEmbeddedBrowser(iphone + ' [FBAN/FBIOS;FBAV/500.0.0]'), true);
assert.equal(isEmbeddedBrowser(iphone + ' Instagram 350.0.0'), true);
assert.equal(isEmbeddedBrowser('Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36'), true);
assert.equal(isEmbeddedBrowser(iphone + ' Version/18.0 Mobile/15E148 Safari/604.1'), false);
assert.equal(isEmbeddedBrowser('Mozilla/5.0 Chrome/142.0.0.0 Safari/537.36'), false);
for (const error of [new TypeError('Load failed'), new TypeError('Failed to fetch'), new Error('fetch failed'), { name: 'AbortError' }]) {
  assert.match(authErrorMessage(error), /Safari/);
  assert.doesNotMatch(authErrorMessage(error), /Load failed|Failed to fetch/);
}
assert.equal(authErrorMessage(new Error('กรุณาเข้าสู่ระบบอีกครั้ง')), 'กรุณาเข้าสู่ระบบอีกครั้ง');
assert.match(authErrorMessage(null), /เข้าสู่ระบบไม่สำเร็จ/);
console.log('PASS: LINE/Facebook/Instagram/Android webviews, normal browsers, network errors and Thai error messages.');
