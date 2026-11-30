import { createAuthClient } from '@neon/auth';
import { BetterAuthVanillaAdapter } from '@neon/auth/vanilla/adapters';
import { isEmbeddedBrowser, authErrorMessage } from './auth-help.js';
import { setupAppUpdates } from './app-updates.js';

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
const browserHelp = document.createElement('div');
browserHelp.id = 'auth-browser-help';
browserHelp.className = 'auth-browser-help';
browserHelp.hidden = !isEmbeddedBrowser(navigator.userAgent);
browserHelp.innerHTML = '<p>หากเปิดผ่าน LINE หรือแอปอื่น ให้เลือกเมนู ⋯ หรือปุ่มแชร์ แล้วเลือกเปิดใน Safari หรือ Chrome ก่อนเข้าสู่ระบบด้วย Google</p><button type="button" class="button secondary" id="auth-copy-link">คัดลอกลิงก์เพื่อเปิดในเบราว์เซอร์</button><p id="auth-copy-status" class="auth-hint" role="status"></p><input id="auth-browser-url" aria-label="ลิงก์สำหรับเปิดใน Safari หรือ Chrome" readonly hidden>';
$('auth-message').before(browserHelp);
$('auth-copy-link').addEventListener('click', async () => {
  // Do not copy OAuth verifiers, error parameters or other temporary credentials.
  const url = location.origin + '/';
  try {
    await navigator.clipboard.writeText(url);
    $('auth-copy-status').textContent = 'คัดลอกแล้ว เปิด Safari หรือ Chrome แล้ววางลิงก์ในช่องที่อยู่';
  } catch {
    $('auth-browser-url').hidden = false;
    $('auth-browser-url').value = url;
    $('auth-browser-url').select();
    $('auth-copy-status').textContent = 'กดค้างที่ลิงก์เพื่อคัดลอก แล้วเปิดใน Safari หรือ Chrome';
  }
});
const signedOut = () => {
  $('app-shell').hidden = true;
  $('auth-screen').hidden = false;
  $('google-login').disabled = !client;
};
async function startApp(user) {
  $('auth-screen').hidden = true;
  $('app-shell').hidden = false;
  $('account-label').textContent = user?.email || 'บัญชีการเงินส่วนบุคคล';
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
  expired() { signedOut(); message('เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'); }
};
async function initialize() {
  $('auth-retry').hidden = true;
  message('กำลังตรวจสอบการเข้าสู่ระบบ…');
  try {
    const response = await fetch('/api/auth-config');
    if (!response.ok) throw new Error('ไม่สามารถเปิดระบบยืนยันตัวตนได้');
    const config = await response.json();
    if (config.provider === 'sites') return startApp();
    if (!config.baseUrl) throw new Error('ยังไม่มีการตั้งค่าระบบยืนยันตัวตน');
    client ||= createAuthClient(config.baseUrl, { adapter: BetterAuthVanillaAdapter({ fetchOptions: { credentials: 'include' } }) });
    const session = await client.getSession();
    if (session.error) throw new Error('ไม่สามารถตรวจสอบบัญชีได้ กรุณาดำเนินการอีกครั้ง');
    if (session.data?.user && session.data?.session) return startApp(session.data.user);
    signedOut();
    const error = new URL(location.href).searchParams.get('error');
    message(error ? 'เข้าสู่ระบบ Google ไม่สำเร็จ กรุณาดำเนินการอีกครั้ง' : 'เลือกบัญชี Google เพื่อเริ่มต้นใช้งาน');
  } catch (error) { signedOut(); message(authErrorMessage(error)); browserHelp.hidden = false; $('auth-retry').hidden = false; }
}
$('google-login').addEventListener('click', async () => {
  if (!client) return;
  $('google-login').disabled = true;
  message('กำลังเชื่อมต่อกับ Google…');
  try {
    const result = await client.signIn.social({ provider: 'google', callbackURL: location.origin + '/', errorCallbackURL: location.origin + '/?error=google' });
    if (result.error) throw new Error('เข้าสู่ระบบ Google ไม่สำเร็จ กรุณาดำเนินการอีกครั้ง');
  } catch (error) { message(authErrorMessage(error)); browserHelp.hidden = false; $('google-login').disabled = false; }
});
$('auth-retry').addEventListener('click', initialize);
$('sign-out').addEventListener('click', async () => {
  $('sign-out').disabled = true;
  try {
    const result = await client.signOut();
    if (result.error) throw new Error('ออกจากระบบไม่สำเร็จ กรุณาดำเนินการอีกครั้ง');
    // A full navigation drops all previously rendered private data and in-memory UI state.
    location.replace(location.origin + '/');
  } catch (error) { $('sign-out').disabled = false; alert(error.message); }
});
setupAppUpdates();
initialize();
