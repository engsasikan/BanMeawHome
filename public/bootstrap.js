import { createAuthClient } from '@neon/auth';
import { BetterAuthVanillaAdapter } from '@neon/auth/vanilla/adapters';

const $ = id => document.getElementById(id);
function syncVisibleHeight() {
  const viewport = window.visualViewport;
  document.documentElement.style.setProperty('--visible-height', (viewport?.height || window.innerHeight) + 'px');
  document.documentElement.style.setProperty('--keyboard-offset', Math.max(0, window.innerHeight - (viewport ? viewport.height + viewport.offsetTop : window.innerHeight)) + 'px');
}
syncVisibleHeight();
window.visualViewport?.addEventListener('resize', syncVisibleHeight);
window.visualViewport?.addEventListener('scroll', syncVisibleHeight);
window.addEventListener('resize', syncVisibleHeight);
let client, started = false;
const message = value => { $('auth-message').textContent = value; };
const signedOut = () => {
  $('app-shell').hidden = true;
  $('auth-screen').hidden = false;
  $('google-login').disabled = !client;
};
async function startApp(user) {
  $('auth-screen').hidden = true;
  $('app-shell').hidden = false;
  $('account-label').textContent = user?.email || 'สมุดการเงินส่วนตัว';
  $('sign-out').hidden = !client;
  if (!started) { started = true; await import('/app.js'); }
}
window.banmeawAuth = {
  async headers() {
    if (!client) return {};
    const result = await client.getSession();
    const token = result.data?.session?.token;
    if (result.error || !token) {
      signedOut(); message('กรุณาเข้าสู่ระบบอีกครั้ง');
      throw new Error('กรุณาเข้าสู่ระบบอีกครั้ง');
    }
    return { Authorization: 'Bearer ' + token };
  },
  expired() { signedOut(); message('การเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'); }
};
async function initialize() {
  $('auth-retry').hidden = true;
  message('กำลังตรวจสอบการเข้าสู่ระบบ…');
  try {
    const response = await fetch('/api/auth-config');
    if (!response.ok) throw new Error('เปิดระบบเข้าสู่ระบบไม่ได้');
    const config = await response.json();
    if (config.provider === 'sites') return startApp();
    if (!config.baseUrl) throw new Error('ยังไม่ได้ตั้งค่าระบบเข้าสู่ระบบของเว็บ');
    client ||= createAuthClient(config.baseUrl, { adapter: BetterAuthVanillaAdapter({ fetchOptions: { credentials: 'include' } }) });
    const session = await client.getSession();
    if (session.error) throw new Error('ตรวจสอบบัญชีไม่ได้ กรุณาลองอีกครั้ง');
    if (session.data?.user && session.data?.session) return startApp(session.data.user);
    signedOut();
    const error = new URL(location.href).searchParams.get('error');
    message(error ? 'เข้าสู่ระบบ Google ไม่สำเร็จ กรุณาลองอีกครั้ง' : 'เลือกบัญชี Google เพื่อเริ่มใช้งาน');
  } catch (error) { signedOut(); message(error.message || 'เชื่อมต่อไม่ได้ กรุณาลองอีกครั้ง'); $('auth-retry').hidden = false; }
}
$('google-login').addEventListener('click', async () => {
  if (!client) return;
  $('google-login').disabled = true;
  message('กำลังเปิด Google…');
  try {
    const result = await client.signIn.social({ provider: 'google', callbackURL: location.origin + '/', errorCallbackURL: location.origin + '/?error=google' });
    if (result.error) throw new Error('เข้าสู่ระบบ Google ไม่สำเร็จ กรุณาลองอีกครั้ง');
  } catch (error) { message(error.message); $('google-login').disabled = false; }
});
$('auth-retry').addEventListener('click', initialize);
$('sign-out').addEventListener('click', async () => {
  $('sign-out').disabled = true;
  try {
    const result = await client.signOut();
    if (result.error) throw new Error('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
    // A full navigation drops all previously rendered private data and in-memory UI state.
    location.replace(location.origin + '/');
  } catch (error) { $('sign-out').disabled = false; alert(error.message); }
});
initialize();
