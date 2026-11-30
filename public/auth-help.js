export function isEmbeddedBrowser(userAgent = '') {
  return /\bLine\/|\bFBAN\b|\bFBAV\/|Instagram|MicroMessenger|TikTok|BytedanceWebview|\bwv\b/i.test(userAgent);
}

export function authErrorMessage(error) {
  const message = typeof error?.message === 'string' ? error.message : '';
  if (error?.name === 'AbortError' || /load failed|failed to fetch|network|fetch failed|connection|timeout/i.test(message)) {
    return 'ไม่สามารถเชื่อมต่อระบบเข้าสู่ระบบได้ กรุณาลองอีกครั้ง หากเปิดผ่าน LINE หรือแอปอื่น ให้เปิดลิงก์นี้ใน Safari หรือ Chrome';
  }
  return /[ก-๙]/.test(message) ? message : 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง หรือเปิดเว็บใน Safari หรือ Chrome';
}
