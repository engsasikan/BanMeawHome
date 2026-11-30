export function updateBlocked(doc = document) {
  return Boolean(doc.querySelector('dialog[open], form[data-busy="true"]'));
}

export function updateURL(current, version) {
  const previous = new URL(current);
  const url = new URL(previous.pathname, previous.origin);
  url.searchParams.set('update', version);
  url.hash = previous.hash;
  return url.href;
}

export function setupAppUpdates() {
  const script = document.querySelector('script[src*="/bootstrap.js"]');
  const current = script ? new URL(script.src).searchParams.get('v') : null;
  if (!current) return;
  let latest, checking = false, lastCheck = 0, resumeRequested = false;
  const banner = document.createElement('aside');
  banner.className = 'app-update-banner';
  banner.hidden = true;
  banner.setAttribute('aria-label', 'อัปเดตแอปพลิเคชัน');
  banner.innerHTML = '<div><strong>มีแอปรุ่นใหม่พร้อมใช้งาน</strong><p id="app-update-hint" role="status">อัปเดตเพื่อใช้งานหน้าจอและฟังก์ชันล่าสุด</p></div><button class="button primary" type="button">อัปเดตแอป</button>';
  document.body.append(banner);
  const button = banner.querySelector('button');
  const hint = banner.querySelector('p');
  function sync() {
    const blocked = updateBlocked();
    button.disabled = blocked;
    hint.textContent = blocked ? 'บันทึกหรือปิดแบบฟอร์มก่อนอัปเดต ข้อมูลที่กำลังกรอกจะยังอยู่' : 'อัปเดตเพื่อใช้งานหน้าจอและฟังก์ชันล่าสุด';
  }
  function applyUpdate() {
    if (!latest || updateBlocked()) return;
    button.disabled = true;
    location.replace(updateURL(location.href, latest));
  }
  button.addEventListener('click', applyUpdate);
  const observer = new MutationObserver(() => { if (latest) sync(); });
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open', 'data-busy'] });
  async function check(resuming = false) {
    if (resuming) resumeRequested = true;
    if (document.hidden || checking || (!resuming && Date.now() - lastCheck < 15000)) return;
    checking = true;
    lastCheck = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('/api/app-version', { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal });
      if (!response.ok) return;
      const data = await response.json();
      if (!/^[a-f0-9]{16}$/.test(data.version) || data.version === current) return;
      latest = data.version;
      banner.hidden = false;
      sync();
      // A home-screen app may resume its old document instead of loading a new page.
      // Only update automatically on resume, after sign-in, with no open form.
      if (resumeRequested && document.getElementById('auth-screen')?.hidden && !updateBlocked()) applyUpdate();
    } catch { /* Offline checks do not interrupt the current app or its forms. */ }
    finally { clearTimeout(timeout); checking = false; resumeRequested = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(true); });
  window.addEventListener('pageshow', event => { if (event.persisted) check(true); });
  window.addEventListener('focus', () => check());
  window.addEventListener('online', () => check());
  setInterval(() => check(), 60000);
  check();
}
