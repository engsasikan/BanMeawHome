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
    content.innerHTML = '<div class="single-stack"><div class="home-tabs" role="group" aria-label="เลือกสมุดหนี้">' +
      ['shared', 'receivables'].map(v => '<button type="button" data-plan="tab" data-id="' + v + '" aria-pressed="' + (view === v) + '">' + (v === 'shared' ? 'หนี้ร่วมในบ้าน' : 'คนที่ต้องคืนเงินเรา') + '</button>').join('') + '</div>' +
      '<section class="panel"><div class="panel-head"><div><h2>' + (shared ? 'เตรียมจ่ายด้วยกัน' : 'สมุดลูกหนี้ของฉัน') + '</h2><p>' + (shared ? (data.home ? esc(data.home.name) + ' · ' + data.home.members.length + ' คน' : 'สร้างหรือเข้าร่วมบ้านในเมนูบ้านของเรา') : 'บันทึกเงินที่ให้คนอื่นยืมและกำหนดคืน เห็นเฉพาะบัญชีคุณ') + '</p></div>' +
      ((!shared || data.home) ? btn('add', shared ? '+ เพิ่มหนี้ร่วม' : '+ เพิ่มลูกหนี้') : '<a class="button primary" href="#household">ตั้งค่าบ้าน</a>') + '</div>' +
      (shared ? '<div class="plan-filters"><div class="field"><label for="plan-month">เดือนที่ครบกำหนด</label><input id="plan-month" type="month" min="2000-01" max="2099-12" value="' + month + '"></div>' + btn('next', 'เดือนหน้า') + btn('all', 'ทุกเดือน') + '</div>' : '') +
      '<div class="home-balance"><div><p>' + (shared ? 'ส่วนของฉันที่ยังต้องจ่าย' : 'ยอดรอรับคืนทั้งหมด') + '</p><strong>' + money(outstanding) + '</strong></div></div>' +
      (entries.length ? '<div class="plan-list">' + entries.map(d => '<article class="plan-card"><div class="panel-head"><div><h3>' + esc(d.title) + '</h3><p>' + (!shared ? esc(d.person) + ' · ' : '') + 'กำหนด' + (shared ? 'จ่าย ' : 'คืน ') + dateLabel(d.date) +
        (d.date < today() && (shared ? d.shares.some(s => !s.paidOn) : !d.paidOn) ? ' <span class="badge overdue">เลยกำหนด</span>' : '') + '</p></div><strong>' + money(d.amount) + '</strong></div>' +
        (shared && d.card ? '<p class="item-meta">บัตร: ' + esc(d.card) + '</p>' : '') +
        (d.note ? '<p class="item-note">' + esc(d.note) + '</p>' : '') + (shared ? '<ul class="share-list">' + d.shares.map(s => '<li><span>' + esc(s.name) + (s.userId === data.userId ? ' (ฉัน)' : '') + '</span><strong>' + money(s.amount) + '</strong><span class="badge ' + (s.paidOn ? 'paid' : '') + '">' + (s.paidOn ? 'จ่ายแล้ว ' + dateLabel(s.paidOn) : 'รอจ่าย') + '</span>' +
          ((s.userId === data.userId || data.home.isOwner || d.creatorId === data.userId) ? btn(s.paidOn ? 'undo-share' : 'pay-share', s.paidOn ? 'ยกเลิกสถานะ' : 'บันทึกจ่ายแล้ว', d.id, 'data-user="' + esc(s.userId) + '"') : '') + '</li>').join('') + '</ul>' :
          '<div class="home-controls"><span class="badge ' + (d.paidOn ? 'paid' : '') + '">' + (d.paidOn ? 'รับคืนแล้ว ' + dateLabel(d.paidOn) : 'รอรับคืน') + '</span>' + btn(d.paidOn ? 'undo-receivable' : 'pay-receivable', d.paidOn ? 'ยกเลิกสถานะ' : 'บันทึกรับคืนแล้ว', d.id) + '</div>') + '</article>').join('') + '</div>' :
      '<div class="empty"><h3>' + (shared ? 'ยังไม่มีหนี้ร่วมในเดือนนี้' : 'ยังไม่มีลูกหนี้') + '</h3><p>' + (shared ? 'เพิ่มบิล กำหนดจ่าย และเลือกคนที่จะหารด้วย' : 'เพิ่มชื่อคนที่ยืม ยอดเงิน และวันกำหนดคืน') + '</p></div>') +
      '<p class="item-note">การบันทึกสถานะที่นี่ไม่เพิ่มรายรับรายจ่ายอัตโนมัติ โปรดบันทึกเงินเข้าออกจริงในเมนูรายรับรายจ่าย</p></section></div>';
  }
  async function refresh() {
    const read = ++sequence;
    content.setAttribute('aria-busy', 'true');
    try {
      const result = await api('/api/plans');
      if (read === sequence) { data = result; render(); }
    } catch (e) { if (isActive()) { content.innerHTML = '<section class="panel"><p role="alert">' + esc(e.message) + '</p>' + btn('refresh', 'ลองอีกครั้ง') + '</section>'; } }
    finally { if (read === sequence && isActive()) content.setAttribute('aria-busy', 'false'); }
  }
  function open(title, fields, action) {
    $('plans-title').textContent = title;
    $('plans-fields').innerHTML = fields;
    showFormError('plans-error'); operation = action;
    dialog.showModal(); dialog.querySelector('input')?.focus();
  }
  function add() {
    const shared = view === 'shared';
    const due = (month || nextMonth()) + '-01';
    open(shared ? 'เพิ่มหนี้ร่วม' : 'เพิ่มคนที่ต้องคืนเงินเรา',
      (!shared ? field('plan-person', 'ชื่อคนที่ต้องคืนเงิน', 'text', '', 'maxlength="80"') : '') +
      field('plan-title', 'ชื่อรายการ', 'text', '', 'maxlength="100"') +
      '<div class="form-row">' + field('plan-amount', 'ยอดรวม (฿)', 'text', '', 'inputmode="decimal" maxlength="15"') + field('plan-date', shared ? 'กำหนดจ่าย' : 'กำหนดคืน', 'date', due, 'min="2000-01-01" max="2099-12-31"') + '</div>' +
      (shared ? '<fieldset class="split-members"><legend>เลือกคนที่หารด้วย</legend>' + data.home.members.map((m, i) => '<label class="member-share"><input type="checkbox" name="participant" value="' + esc(m.id) + '" checked><span>' + esc(m.name) + '</span><input aria-label="ยอดของ ' + esc(m.name) + '" id="share-' + i + '" class="custom-share" type="text" inputmode="decimal" value="0.00" disabled></label>').join('') + '</fieldset><div class="field"><label for="split-mode">วิธีแบ่ง</label><select id="split-mode"><option value="equal">หารเท่ากัน</option><option value="custom">ระบุยอดแต่ละคน</option></select></div><p id="split-preview" class="item-note"></p>' : '') +
      (shared ? field('plan-card', 'บัตรที่เกิดหนี้ (ไม่บังคับ)', 'text', '', 'maxlength="80" placeholder="เช่น KTC เลขท้าย 1234"').replace(' required>', '>') : '') +
      '<div class="field"><label for="plan-note">หมายเหตุ (ไม่บังคับ)</label><textarea id="plan-note" maxlength="500" rows="2"></textarea></div>', async () => {
        const amount = inputAmount($('plan-amount').value);
        if (!amount) throw new Error('กรอกยอดมากกว่า 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง');
        const payload = { title: $('plan-title').value, amount, date: $('plan-date').value, note: $('plan-note').value };
        if (shared) {
          payload.card = $('plan-card').value.trim();
          payload.shares = selectedShares(amount);
          if (!payload.shares.length || payload.shares.reduce((sum, s) => sum + s.amount, 0) !== amount) throw new Error('เลือกสมาชิก และตรวจยอดหารรวมให้เท่ากับยอดหนี้');
        } else payload.person = $('plan-person').value;
        await api('/api/plans/' + (shared ? 'shared' : 'receivables'), 'POST', payload);
        showToast('บันทึกแล้ว');
      });
    if (shared) updateShares();
  }
  function selectedShares(amount) {
    const selected = [...form.querySelectorAll('[name="participant"]')].map((el, i) => ({ el, i })).filter(s => s.el.checked);
    return selected.map((s, index) => ({ userId: s.el.value, amount: $('split-mode').value === 'equal' ? Math.floor(amount / selected.length) + (index < amount % selected.length ? 1 : 0) : inputAmount($('share-' + s.i).value) }));
  }
  function updateShares() {
    const amount = inputAmount($('plan-amount').value);
    const shares = selectedShares(amount);
    form.querySelectorAll('[name="participant"]').forEach((el, i) => {
      const input = $('share-' + i); input.disabled = !el.checked || $('split-mode').value === 'equal';
      if ($('split-mode').value === 'equal') input.value = ((shares.find(s => s.userId === el.value)?.amount || 0) / 100).toFixed(2);
    });
    const sum = shares.reduce((n, s) => n + s.amount, 0);
    $('split-preview').textContent = 'แบ่ง ' + shares.length + ' คน · รวม ' + money(sum) + (sum !== amount ? ' · ยังต่างจากยอดรวม ' + money(amount - sum) : ' · ยอดตรงกัน');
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
    open(undo ? 'ยกเลิกสถานะ' : shared ? 'บันทึกจ่ายแล้ว' : 'บันทึกรับคืนแล้ว', '<p class="action-text">' + esc(entry.title) + '</p>' +
      (undo ? '<p>รายการนี้จะกลับเป็นยอดค้างอีกครั้ง</p>' : field('plan-paid-date', shared ? 'วันที่จ่ายจริง' : 'วันที่รับคืนจริง', 'date', today(), 'min="2000-01-01" max="' + today() + '"')), async () => {
      await api('/api/plans/' + (shared ? 'shared/' + id + '/shares/' + encodeURIComponent(user) : 'receivables/' + id + '/payment'), undo ? 'DELETE' : 'PUT', undo ? {} : { date: $('plan-paid-date').value });
      showToast('อัปเดตสถานะแล้ว');
    });
  });
  return { refresh };
}
