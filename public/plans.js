export function setupPlans({ content, isActive, api, escapeText: esc, money, inputAmount, today, shortDate, showToast, submitForm, showFormError }) {
  const $ = id => document.getElementById(id);
  let data, operation, sequence = 0;
  let view = 'shared';
  let month = nextMonth();
  const dialog = $('plans-dialog');
  const form = $('plans-form');
  const dateLabel = value => shortDate.format(new Date(value + 'T00:00:00Z'));
  function nextMonth() {
    const [y, m] = today().slice(0, 7).split('-').map(Number);
    return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  }
  const btn = (action, label, id = '', extra = '') => '<button type="button" class="button secondary" data-plan="' + action + '" data-id="' + esc(id) + '" ' + extra + '>' + label + '</button>';
  const field = (id, label, type = 'text', value = '', extra = '') => '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + type + '" value="' + esc(value) + '" ' + extra + ' required></div>';
  function render() {
    if (!isActive() || !data) return;
    const shared = view === 'shared';
    const entries = shared ? data.debts.filter(d => !month || d.date.startsWith(month)) : data.receivables;
    const outstanding = shared ? entries.reduce((sum, d) => sum + d.shares.filter(s => s.userId === data.userId && !s.paidOn).reduce((n, s) => n + s.amount, 0), 0) : entries.filter(e => !e.paidOn).reduce((sum, e) => sum + e.amount, 0);
    content.innerHTML = '<div class="single-stack"><div class="home-tabs" role="group" aria-label="เลือกประเภทหนี้">' +
      ['shared', 'receivables'].map(v => '<button type="button" data-plan="tab" data-id="' + v + '" aria-pressed="' + (view === v) + '">' + (v === 'shared' ? 'หนี้สินร่วมในครัวเรือน' : 'ลูกหนี้ส่วนบุคคล') + '</button>').join('') + '</div>' +
      '<section class="panel"><div class="panel-head"><div><h2>' + (shared ? 'ภาระหนี้สินร่วม' : 'ทะเบียนลูกหนี้ส่วนบุคคล') + '</h2><p>' + (shared ? (data.home ? esc(data.home.name) + ' · ' + data.home.members.length + ' คน' : 'กรุณาสร้างหรือเข้าร่วมครัวเรือนในเมนูครัวเรือน') : 'บันทึกรายการเงินให้ยืมและกำหนดชำระคืน โดยแสดงเฉพาะเจ้าของบัญชี') + '</p></div>' +
      ((!shared || data.home) ? btn('add', shared ? '+ เพิ่มหนี้สินร่วม' : '+ เพิ่มลูกหนี้') : '<a class="button primary" href="#household">จัดการครัวเรือน</a>') + '</div>' +
      (shared ? '<div class="plan-filters"><div class="field"><label for="plan-month">เดือนที่ครบกำหนด</label><input id="plan-month" type="month" min="2000-01" max="2099-12" value="' + month + '"></div>' + btn('next', 'เดือนถัดไป') + btn('all', 'ทุกช่วงเวลา') + '</div>' : '') +
      '<div class="home-balance"><div><p>' + (shared ? 'ยอดคงค้างชำระส่วนบุคคล' : 'ยอดรอรับชำระคืนรวม') + '</p><strong>' + money(outstanding) + '</strong></div></div>' +
      (entries.length ? '<div class="plan-list">' + entries.map(d => '<article class="plan-card"><div class="panel-head"><div><h3>' + esc(d.title) + '</h3><p>' + (!shared ? esc(d.person) + ' · ' : '') + (shared ? 'ครบกำหนดชำระ ' : 'ครบกำหนดชำระคืน ') + dateLabel(d.date) +
        (d.date < today() && (shared ? d.shares.some(s => !s.paidOn) : !d.paidOn) ? ' <span class="badge overdue">เกินกำหนดชำระ</span>' : '') + '</p></div><strong>' + money(d.amount) + '</strong></div>' +
        (shared && d.card ? '<p class="item-meta">บัตร: ' + esc(d.card) + '</p>' : '') +
        (d.note ? '<p class="item-note">' + esc(d.note) + '</p>' : '') + (shared ? '<ul class="share-list">' + d.shares.map(s => '<li><span>' + esc(s.name) + (s.isGuest ? ' <span class="item-meta">(ผู้ร่วมจ่ายเพิ่มเติม)</span>' : '') + (s.userId === data.userId ? ' (ตนเอง)' : '') + '</span><strong>' + money(s.amount) + '</strong><span class="badge ' + (s.paidOn ? 'paid' : '') + '">' + (s.paidOn ? 'ชำระแล้ว ' + dateLabel(s.paidOn) : 'รอชำระ') + '</span>' +
          ((s.userId === data.userId || data.home.isOwner || d.creatorId === data.userId) ? btn(s.paidOn ? 'undo-share' : 'pay-share', s.paidOn ? 'ยกเลิกสถานะ' : 'บันทึกการชำระเงิน', d.id, 'data-user="' + esc(s.userId) + '"') : '') + '</li>').join('') + '</ul>' :
          '<div class="home-controls"><span class="badge ' + (d.paidOn ? 'paid' : '') + '">' + (d.paidOn ? 'รับชำระคืนแล้ว ' + dateLabel(d.paidOn) : 'รอรับชำระคืน') + '</span>' + btn(d.paidOn ? 'undo-receivable' : 'pay-receivable', d.paidOn ? 'ยกเลิกสถานะ' : 'บันทึกการรับชำระคืน', d.id) + '</div>') + '</article>').join('') + '</div>' :
      '<div class="empty"><h3>' + (shared ? 'ยังไม่มีรายการหนี้สินร่วมในเดือนที่เลือก' : 'ยังไม่มีลูกหนี้') + '</h3><p>' + (shared ? 'เพิ่มภาระหนี้ ระบุวันครบกำหนด และเลือกสมาชิกที่รับผิดชอบร่วมกัน' : 'ระบุชื่อลูกหนี้ จำนวนเงิน และวันครบกำหนดชำระคืน') + '</p></div>') +
      '<p class="item-note">การปรับปรุงสถานะในหน้านี้ไม่สร้างรายการรายรับรายจ่ายอัตโนมัติ กรุณาบันทึกรายรับรายจ่ายที่เกิดขึ้นจริงในเมนูรายรับรายจ่าย</p></section></div>';
  }
  async function refresh() {
    const read = ++sequence;
    content.setAttribute('aria-busy', 'true');
    try {
      const result = await api('/api/plans');
      if (read === sequence) { data = result; render(); }
    } catch (e) { if (isActive()) { content.innerHTML = '<section class="panel"><p role="alert">' + esc(e.message) + '</p>' + btn('refresh', 'ดำเนินการอีกครั้ง') + '</section>'; } }
    finally { if (read === sequence && isActive()) content.setAttribute('aria-busy', 'false'); }
  }
  function open(title, fields, action) {
    $('plans-title').textContent = title;
    $('plans-fields').innerHTML = fields;
    showFormError('plans-error'); operation = action;
    dialog.showModal(); dialog.querySelector('input')?.focus();
  }
  function add(scope = 'home') {
    const shared = view === 'shared';
    const due = (month || nextMonth()) + '-01';
    open(shared ? 'เพิ่มหนี้สินร่วม' : 'เพิ่มรายการลูกหนี้',
      (!shared ? field('plan-person', 'ชื่อลูกหนี้', 'text', '', 'maxlength="80"') : '') +
      field('plan-title', 'ชื่อรายการ', 'text', '', 'maxlength="100"') +
      '<div class="form-row">' + field('plan-amount', 'ยอดรวม (฿)', 'text', '', 'inputmode="decimal" maxlength="15"') + field('plan-date', shared ? 'วันครบกำหนดชำระ' : 'วันครบกำหนดชำระคืน', 'date', due, 'min="2000-01-01" max="2099-12-31"') + '</div>' +
      (shared ? '<div class="field"><label for="participant-scope">ผู้ร่วมแบ่งค่าใช้จ่าย</label><select id="participant-scope"><option value="home">เฉพาะสมาชิกในบ้านที่เลือก</option><option value="plus">สมาชิกในบ้านที่เลือก + อีก 1 คน</option></select><p class="item-note">เลือกผู้ร่วมจ่ายเป็นรายบิล คนเพิ่มเติมไม่ต้องมีบัญชีและจะไม่เพิ่มในรายชื่อสมาชิกบ้าน</p></div>' : '') +
      (shared ? '<fieldset class="split-members"><legend>เลือกสมาชิกร่วมรับผิดชอบ</legend>' + data.home.members.map((m, i) => '<label class="member-share"><input type="checkbox" name="participant" value="' + esc(m.id) + '" checked><span>' + esc(m.name) + '</span><input aria-label="ยอดรับผิดชอบของ ' + esc(m.name) + '" id="share-' + i + '" class="custom-share" type="text" inputmode="decimal" value="0.00" disabled></label>').join('') + '</fieldset><div id="extra-participant" class="extra-participant" hidden><div class="field"><label for="guest-name">ชื่อผู้ร่วมจ่ายเพิ่มเติม</label><input id="guest-name" maxlength="40" placeholder="เช่น คุณแม่"></div><div class="field"><label for="guest-share">ยอดรับผิดชอบของคนเพิ่มเติม (฿)</label><input id="guest-share" class="custom-share" inputmode="decimal" value="0.00" disabled></div></div><div class="field"><label for="split-mode">วิธีจัดสรรยอด</label><select id="split-mode"><option value="equal">แบ่งเท่ากัน</option><option value="custom">กำหนดยอดรายบุคคล</option></select></div><p id="split-preview" class="item-note"></p>' : '') +
      (shared ? field('plan-card', 'บัตรที่เกี่ยวข้อง (ไม่บังคับ)', 'text', '', 'maxlength="80" placeholder="เช่น KTC หมายเลขท้าย 1234"').replace(' required>', '>') : '') +
      '<div class="field"><label for="plan-note">หมายเหตุ (ไม่บังคับ)</label><textarea id="plan-note" maxlength="500" rows="2"></textarea></div>', async () => {
        const amount = inputAmount($('plan-amount').value);
        if (!amount) throw new Error('กรุณาระบุยอดมากกว่า 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง');
        const payload = { title: $('plan-title').value, amount, date: $('plan-date').value, note: $('plan-note').value };
        if (shared) {
          payload.card = $('plan-card').value.trim();
          if (!form.querySelector('[name="participant"]:checked')) throw new Error('กรุณาเลือกสมาชิกในบ้านอย่างน้อย 1 คน');
          if ($('participant-scope').value === 'plus' && !$('guest-name').value.trim()) throw new Error('กรุณาระบุชื่อผู้ร่วมจ่ายเพิ่มเติม');
          payload.shares = selectedShares(amount);
          if (!payload.shares.length || payload.shares.reduce((sum, s) => sum + s.amount, 0) !== amount) throw new Error('กรุณาเลือกสมาชิกและตรวจสอบให้ยอดจัดสรรรวมเท่ากับยอดหนี้');
        } else payload.person = $('plan-person').value;
        await api('/api/plans/' + (shared ? 'shared' : 'receivables'), 'POST', payload);
        showToast('บันทึกข้อมูลสำเร็จ');
      });
    if (shared) { $('participant-scope').value = scope === 'plus' ? 'plus' : 'home'; updateShares(); }
  }
  function selectedShares(amount) {
    const selected = [...form.querySelectorAll('[name="participant"]')].map((el, i) => ({ userId: el.value, input: $('share-' + i), selected: el.checked })).filter(s => s.selected);
    if ($('participant-scope').value === 'plus') selected.push({ userId: 'guest', name: $('guest-name').value.trim(), input: $('guest-share') });
    return selected.map((s, index) => ({ userId: s.userId, ...(s.userId === 'guest' ? { name: s.name } : {}), amount: $('split-mode').value === 'equal' ? Math.floor(amount / selected.length) + (index < amount % selected.length ? 1 : 0) : inputAmount(s.input.value) }));
  }
  function updateShares() {
    const extra = $('participant-scope').value === 'plus';
    $('extra-participant').hidden = !extra;
    $('guest-name').required = extra;
    $('guest-name').disabled = !extra;
    const custom = $('split-mode').value === 'custom';
    $('guest-share').disabled = !extra || !custom;
    const amount = inputAmount($('plan-amount').value);
    const shares = selectedShares(amount);
    form.querySelectorAll('[name="participant"]').forEach((el, i) => {
      const input = $('share-' + i); input.disabled = !el.checked || !custom;
      if (!custom) input.value = ((shares.find(s => s.userId === el.value)?.amount || 0) / 100).toFixed(2);
    });
    if (!custom) $('guest-share').value = ((shares.find(s => s.userId === 'guest')?.amount || 0) / 100).toFixed(2);
    const homeCount = shares.filter(s => s.userId !== 'guest').length;
    const sum = shares.reduce((n, s) => n + s.amount, 0);
    $('split-preview').textContent = 'สมาชิกในบ้านที่เลือก ' + homeCount + ' คน' + (extra ? ' + ผู้ร่วมจ่ายเพิ่มเติม 1 คน' : '') + ' = หาร ' + shares.length + ' คน · รวม ' + money(sum) + (!homeCount ? ' · กรุณาเลือกสมาชิกในบ้านอย่างน้อย 1 คน' : sum !== amount ? ' · ส่วนต่างจากยอดรวม ' + money(amount - sum) : ' · ยอดรวมถูกต้อง');
  }
  form.addEventListener('input', () => { if ($('split-mode')) updateShares(); });
  form.addEventListener('change', () => { if ($('split-mode')) updateShares(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    submitForm(form, 'plans-error', async () => { await operation(); dialog.close(); await refresh(); });
  });
  content.addEventListener('change', e => { if (e.target.id === 'plan-month') { month = e.target.value; render(); } });
  content.addEventListener('click', e => {
    const control = e.target.closest('[data-plan]'); if (!control || !isActive()) return;
    const { plan: action, id, user } = control.dataset;
    if (action === 'tab') { view = id; render(); return; }
    if (action === 'refresh') return refresh();
    if (action === 'next' || action === 'all') { month = action === 'next' ? nextMonth() : ''; render(); return; }
    if (action === 'add') return add();
    const undo = action.startsWith('undo');
    const shared = action.endsWith('share');
    const entry = (shared ? data.debts : data.receivables).find(d => d.id === id);
    if (!entry) return;
    open(undo ? 'ยกเลิกสถานะ' : shared ? 'บันทึกการชำระเงิน' : 'บันทึกการรับชำระคืน', '<p class="action-text">' + esc(entry.title) + '</p>' +
      (undo ? '<p>รายการนี้จะกลับสู่สถานะค้างชำระ</p>' : field('plan-paid-date', shared ? 'วันที่ชำระเงิน' : 'วันที่ได้รับชำระคืน', 'date', today(), 'min="2000-01-01" max="' + today() + '"')), async () => {
      await api('/api/plans/' + (shared ? 'shared/' + id + '/shares/' + encodeURIComponent(user) : 'receivables/' + id + '/payment'), undo ? 'DELETE' : 'PUT', undo ? {} : { date: $('plan-paid-date').value });
      showToast('ปรับปรุงสถานะสำเร็จ');
    });
  });
  return { refresh, addShared(scope = 'home') { if (!data?.home) { showToast('กรุณาสร้างหรือเข้าร่วมครัวเรือนก่อน'); return; } view = 'shared'; render(); add(scope); } };
}
