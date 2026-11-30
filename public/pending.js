export function setupPending({ content, api, isActive, getMonth, financeTabs, escapeText: esc, money, inputAmount, today, shortDate, categoryLabel, categories, submitForm, showToast }) {
  let data, sequence = 0, filter = 'all', operation;
  const dialog = document.createElement('dialog');
  dialog.id = 'pending-dialog';
  dialog.setAttribute('aria-labelledby', 'pending-dialog-title');
  dialog.innerHTML = '<form id="pending-form"><div class="dialog-head"><h2 id="pending-dialog-title"></h2><button class="icon-button" type="button" data-pending-close aria-label="ปิด">×</button></div><div id="pending-fields"></div><p class="form-error" id="pending-error" role="alert" hidden></p><div class="dialog-actions"><button class="button secondary" type="button" data-pending-close>ยกเลิก</button><button class="button primary" type="submit" id="pending-save">บันทึก</button></div></form>';
  document.body.append(dialog);
  const $ = id => document.getElementById(id);
  const form = $('pending-form');
  const field = (id, label, type, value, extra = '') => '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="' + type + '" value="' + esc(value) + '" ' + extra + '></div>';
  const button = (action, text, id = '', primary = false) => '<button type="button" class="button ' + (primary ? 'subtle' : 'secondary') + '" data-pending="' + action + '" data-id="' + esc(id) + '">' + text + '</button>';
  const dateLabel = value => shortDate.format(new Date(value + 'T00:00:00Z'));
  const monthLabel = value => new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + '-01T00:00:00Z'));
  const isOverdue = e => !e.paidOn && (e.date ? e.date < today() : e.month < today().slice(0, 7));
  const sum = rows => rows.reduce((total, e) => total + e.amount, 0);
  function row(entry) {
    const schedule = data.schedules.find(s => s.id === entry.scheduleId);
    return '<article class="pending-item"><div class="pending-item-head"><div><p class="item-meta">' + (entry.date ? (entry.date === today() ? 'วันนี้ · ' : '') + dateLabel(entry.date) : monthLabel(entry.month) + ' · ยังไม่กำหนดวัน') + '</p><h3>' + esc(entry.title) + '</h3></div><strong class="pending-amount">' + money(entry.paidOn ? entry.actualAmount : entry.amount) + '</strong></div>' +
      '<p class="item-meta">' + esc(categoryLabel(entry.category)) + (entry.scheduleId ? ' · รายเดือน' + (schedule?.endMonth ? ' · สิ้นสุด ' + monthLabel(schedule.endMonth) : '') : '') + '</p>' +
      '<p class="item-meta">' + (entry.paidOn ? 'ชำระแล้ว ' + dateLabel(entry.paidOn) + ' · ' + ({ cash: 'เงินสด', transfer: 'โอนเงิน', qr: 'สแกนชำระ' }[entry.paymentMethod] || '') + ' · ประมาณการ ' + money(entry.amount) : '<span class="badge ' + (isOverdue(entry) ? 'overdue' : '') + '">' + (isOverdue(entry) ? 'เกินกำหนดชำระ' : 'รอชำระ') + '</span> · ยอดประมาณการ') + '</p>' +
      (entry.note ? '<p class="item-note">' + esc(entry.note) + '</p>' : '') +
      '<div class="pending-actions">' + (entry.paidOn ? button('undo', 'ยกเลิกการชำระ', entry.id) : button('pay', 'บันทึกชำระ', entry.id, true) + button('edit', 'แก้ไข', entry.id) + button('delete', 'ลบ', entry.id)) +
      (entry.scheduleId && !schedule?.endMonth ? button('stop', 'ยุติหลังเดือนนี้', entry.id) : '') + '</div></article>';
  }
  function render() {
    if (!isActive() || !data) return;
    const pending = data.entries.filter(e => !e.paidOn);
    const todayEntries = data.dueToday;
    const overdue = [...data.entries, ...data.overdue].filter(isOverdue);
    const shown = (filter === 'today' ? todayEntries : filter === 'overdue' ? overdue : data.entries.filter(e => filter === 'paid' ? e.paidOn : !e.paidOn)).sort((a, b) => (a.date || a.month + '-32').localeCompare(b.date || b.month + '-32'));
    content.innerHTML = financeTabs('pending') + '<div class="single-stack pending-page"><section class="panel"><div class="panel-head"><div><h2>รายการรอชำระ</h2><p>วางแผนค่าใช้จ่ายเงินสด โอนเงิน และสแกนชำระ</p></div></div>' +
      '<div class="pending-summary"><p>ยอดที่ต้องเตรียม · ' + monthLabel(getMonth()) + '</p><strong>' + money(sum(pending)) + '</strong><p>' + pending.length + ' รายการ · วันนี้ ' + money(sum(todayEntries)) + '</p>' + (data.overdue.length ? '<p class="item-meta">ยอดค้างจากเดือนอื่น ' + money(sum(data.overdue)) + ' เพิ่มเติมจากยอดเดือนที่เลือก</p>' : '') + '</div>' +
      '<div class="pending-filters" role="group" aria-label="กรองรายการรอชำระ">' + [['all', 'เดือนที่เลือก'], ['today', 'วันนี้'], ['overdue', 'เกินกำหนด (' + overdue.length + ')'], ['paid', 'ชำระแล้ว']].map(([key, label]) => '<button class="button secondary" type="button" data-pending="filter" data-id="' + key + '" aria-pressed="' + (filter === key) + '">' + label + '</button>').join('') + '</div>' +
      (shown.length ? shown.map(row).join('') : '<div class="empty"><h3>' + (filter === 'all' ? 'ยังไม่มีรายการรอชำระในเดือนนี้' : 'ไม่มีรายการในช่วงที่เลือก') + '</h3><p>เพิ่มแผนค่าใช้จ่ายและบันทึกยอดจริงเมื่อชำระ</p>' + button('add', 'วางแผนชำระ') + '</div>') +
      '<p class="item-note pending-footnote">แผนชำระยังไม่รวมเป็นรายจ่าย เมื่อบันทึกชำระ ระบบจะนับยอดจ่ายจริงในวันที่ชำระให้โดยอัตโนมัติ</p></section></div>';
  }
  async function refresh() {
    const read = ++sequence, month = getMonth();
    content.setAttribute('aria-busy', 'true');
    try {
      const result = await api('/api/pending?month=' + month);
      if (read === sequence && isActive() && getMonth() === month) { data = result; render(); }
    } catch (error) {
      if (read === sequence && isActive()) content.innerHTML = financeTabs('pending') + '<section class="panel"><p role="alert">' + esc(error.message) + '</p>' + button('refresh', 'ดำเนินการอีกครั้ง') + '</section>';
    } finally { if (read === sequence && isActive()) content.setAttribute('aria-busy', 'false'); }
  }
  function open(title, fields, action, saveLabel = 'บันทึก') {
    form.reset();
    $('pending-dialog-title').textContent = title;
    $('pending-fields').innerHTML = fields;
    $('pending-error').hidden = true;
    $('pending-save').textContent = saveLabel;
    operation = action;
    dialog.showModal();
    form.querySelector('input, select')?.focus();
  }
  function syncDate() {
    const exact = $('pending-date-mode').value === 'day';
    $('pending-date-field').hidden = !exact;
    $('pending-date').disabled = !exact;
    $('pending-date').required = exact;
    $('pending-month').required = !exact;
  }
  function add(entry = null) {
    const month = entry?.month || getMonth();
    const date = entry?.date || (month === today().slice(0, 7) ? today() : month + '-01');
    const available = [...new Set([...categories, entry?.category].filter(Boolean))];
    open(entry ? 'แก้ไขแผนชำระ' : 'วางแผนชำระ',
      field('pending-title', 'ชื่อรายการ', 'text', entry?.title || '', 'required maxlength="100" placeholder="เช่น ค่าเช่าบ้าน"') +
      field('pending-amount', 'ยอดประมาณการ (฿)', 'text', entry ? (entry.amount / 100).toFixed(2) : '', 'required inputmode="decimal" maxlength="15"') +
      '<div class="field"><label for="pending-category">หมวดหมู่</label><select id="pending-category">' + available.map(c => '<option value="' + esc(c) + '"' + (c === (entry?.category || 'ที่พักและบิล') ? ' selected' : '') + '>' + esc(categoryLabel(c)) + '</option>').join('') + '</select></div>' +
      (entry ? '' : '<div class="field"><label for="pending-repeat">รูปแบบรายการ</label><select id="pending-repeat"><option value="once">ครั้งเดียว</option><option value="monthly">ทุกเดือนจนกว่าจะยุติ</option></select></div>') +
      '<div class="field"><label for="pending-date-mode">กำหนดชำระ</label><select id="pending-date-mode"><option value="day"' + (entry && !entry.date ? '' : ' selected') + '>ระบุวันที่</option><option value="month"' + (entry && !entry.date ? ' selected' : '') + '>ระบุเฉพาะเดือน</option></select></div>' +
      field('pending-month', entry?.scheduleId ? 'เดือนของรายการ' : 'เดือนที่ต้องชำระ / เดือนเริ่มต้น', 'month', month, 'min="2000-01" max="2099-12"' + (entry?.scheduleId ? ' readonly' : '')) +
      '<div id="pending-date-field">' + field('pending-date', 'วันที่ต้องชำระ / วันเริ่มต้น', 'date', date, 'min="2000-01-01" max="2099-12-31"') + '</div>' +
      (entry?.scheduleId ? '<div class="field"><label for="pending-scope">ขอบเขตการแก้ไข</label><select id="pending-scope"><option value="future">เดือนนี้และเดือนถัดไปที่ยังไม่ชำระ</option><option value="single">เดือนนี้เท่านั้น</option></select></div>' : '') +
      '<div class="field"><label for="pending-note">หมายเหตุ (ไม่บังคับ)</label><textarea id="pending-note" maxlength="500" rows="2">' + esc(entry?.note || '') + '</textarea></div><p class="item-note">ยอดนี้ใช้วางแผนเท่านั้น สามารถระบุยอดจ่ายจริงเมื่อชำระได้ รายเดือนที่กำหนดวันที่ 29–31 จะใช้วันสุดท้ายเมื่อเดือนนั้นมีวันไม่ถึง</p>', async () => {
        const exact = $('pending-date-mode').value === 'day';
        const payload = { title: $('pending-title').value, amount: inputAmount($('pending-amount').value), category: $('pending-category').value,
          month: exact ? $('pending-date').value.slice(0, 7) : $('pending-month').value, date: exact ? $('pending-date').value : null, note: $('pending-note').value,
          repeat: entry ? undefined : $('pending-repeat').value, scope: entry?.scheduleId ? $('pending-scope').value : 'single' };
        await api('/api/pending' + (entry ? '/' + entry.id : ''), entry ? 'PUT' : 'POST', payload);
        filter = 'all';
        showToast('บันทึกแผนชำระแล้ว');
      });
    syncDate();
  }
  function action(kind, entry) {
    if (kind === 'edit') return add(entry);
    if (kind === 'pay') return open('บันทึกชำระ · ' + entry.title,
      field('pending-actual', 'ยอดจ่ายจริง (฿)', 'text', (entry.amount / 100).toFixed(2), 'required inputmode="decimal" maxlength="15"') +
      field('pending-paid-date', 'วันที่ชำระ', 'date', today(), 'required min="2000-01-01" max="' + today() + '"') +
      field('pending-paid-budget', 'หักจากเงินสำหรับเดือน', 'month', data.activeBudgetMonth || entry.month, 'required min="2000-01" max="2099-12"') +
      '<div class="field"><label for="pending-method">วิธีชำระ</label><select id="pending-method"><option value="transfer">โอนเงิน</option><option value="qr" selected>สแกนชำระ</option><option value="cash">เงินสด</option></select></div><p class="item-note">ระบบจะบันทึกยอดจริงเป็นรายจ่ายให้หนึ่งรายการ ไม่ต้องเพิ่มรายจ่ายซ้ำ</p>', async () => {
        await api('/api/pending/' + entry.id + '/payment', 'PUT', { amount: inputAmount($('pending-actual').value), date: $('pending-paid-date').value, paymentMethod: $('pending-method').value, budgetMonth: $('pending-paid-budget').value });
        showToast('บันทึกชำระและปรับยอดรายจ่ายแล้ว');
      }, 'ยืนยันการชำระ');
    const stop = kind === 'stop', undo = kind === 'undo';
    open(stop ? 'ยุติแผนรายเดือน' : undo ? 'ยกเลิกการชำระ' : 'ลบแผนชำระ', '<p>' + esc(entry.title) + '</p><p class="item-note">' + (stop ? 'คงรายการถึง ' + monthLabel(entry.month) + ' และยกเลิกรายการหลังจากนั้นที่ยังไม่ชำระ รายการที่ชำระแล้วจะคงเดิม' : undo ? 'รายการจะกลับไปรอชำระ และยอดรายจ่ายที่เชื่อมโยงจะถูกนำออก' : 'ลบเฉพาะรายการเดือนนี้ แผนรายเดือนจะยังสร้างรายการเดือนถัดไป') + '</p>', async () => {
      await api(stop ? '/api/pending/' + entry.scheduleId + '/stop' : '/api/pending/' + entry.id + (undo ? '/payment' : ''), stop ? 'POST' : 'DELETE', stop ? { month: entry.month } : undefined);
      showToast(stop ? 'ยุติแผนรายเดือนแล้ว' : undo ? 'ยกเลิกการชำระแล้ว' : 'ลบรายการแล้ว');
    }, stop ? 'ยืนยันยุติแผน' : undo ? 'ยืนยันยกเลิกการชำระ' : 'ยืนยันลบ');
  }
  dialog.querySelectorAll('[data-pending-close]').forEach(button => button.addEventListener('click', () => { if (!form.dataset.busy) dialog.close(); }));
  dialog.addEventListener('cancel', event => { if (form.dataset.busy) event.preventDefault(); });
  form.addEventListener('change', event => {
    if (event.target.id === 'pending-date-mode') syncDate();
    if (event.target.id === 'pending-date' && !form.querySelector('#pending-month').readOnly) $('pending-month').value = $('pending-date').value.slice(0, 7);
    if (event.target.id === 'pending-month' && $('pending-date-mode').value === 'day') $('pending-date').value = $('pending-month').value + '-01';
  });
  form.addEventListener('submit', event => { event.preventDefault(); submitForm(form, 'pending-error', async () => { await operation(); dialog.close(); await refresh(); }); });
  content.addEventListener('click', event => {
    const control = event.target.closest('[data-pending]');
    if (!control || !isActive()) return;
    const { pending: kind, id } = control.dataset;
    if (kind === 'filter') { filter = id; render(); content.querySelector('[data-pending="filter"][data-id="' + id + '"]')?.focus(); return; }
    if (kind === 'add') return add();
    if (kind === 'refresh') return refresh();
    const entry = [...(data?.entries || []), ...(data?.overdue || []), ...(data?.dueToday || [])].find(e => e.id === id);
    if (entry) action(kind, entry);
  });
  return { refresh, add, showPaid: () => { filter = 'paid'; } };
}
