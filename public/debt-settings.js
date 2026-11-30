export function setupDebtSettings({ content, api, getData, refresh, escapeText: esc, money, inputAmount, submitForm, showToast, showFormError }) {
  const $ = id => document.getElementById(id);
  const form = $('entry-form');
  let editing = false, operation;
  $('entry-card-field').insertAdjacentHTML('beforebegin', '<div id="debt-schedule-fields"><div class="field"><label for="entry-schedule">รูปแบบการชำระ</label><select id="entry-schedule"><option value="once">ชำระครั้งเดียว</option><option value="installment">ผ่อนชำระเป็นงวด</option><option value="monthly">ชำระต่อเนื่องรายเดือน</option></select></div><div class="field" id="installment-count-field" hidden><label for="installment-count">จำนวนงวด</label><input id="installment-count" type="number" inputmode="numeric" min="2" max="120" value="12"></div></div><div class="field" id="configured-card-field"><label for="entry-card-select">เลือกบัตรที่ตั้งค่าไว้</label><select id="entry-card-select"></select><button type="button" class="button secondary" data-debt-settings="add-card">เพิ่มบัตร</button></div><p class="item-note" id="schedule-preview" aria-live="polite"></p>');
  const dialog = document.createElement('dialog');
  dialog.id = 'payment-settings-dialog'; dialog.setAttribute('aria-labelledby', 'payment-settings-title');
  dialog.innerHTML = '<form id="payment-settings-form"><div class="dialog-head"><h2 id="payment-settings-title"></h2><button type="button" class="icon-button" data-close-payment aria-label="ปิด">×</button></div><div id="payment-settings-fields"></div><p class="form-error" id="payment-settings-error" role="alert" hidden></p><div class="dialog-actions"><button type="button" class="button secondary" data-close-payment>ยกเลิก</button><button type="submit" class="button primary">บันทึก</button></div></form>';
  document.body.append(dialog);
  const cards = () => getData()?.cards || [];
  const dateFor = (month, day) => {
    const [y, m] = month.split('-').map(Number);
    return month + '-' + String(Math.min(day, new Date(Date.UTC(y, m, 0)).getUTCDate())).padStart(2, '0');
  };
  const shift = (date, count) => { const [y, m] = date.slice(0, 7).split('-').map(Number); return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 7); };
  const dateLabel = date => new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
  function refreshCards(selected = $('entry-card-select').value) {
    $('entry-card-select').replaceChildren(new Option('ไม่เลือกบัตร / ระบุชื่อบัตรเอง', ''), ...cards().map(c => new Option(c.name + ' · ครบกำหนดวันที่ ' + c.dueDay, c.id)));
    if (cards().some(c => c.id === selected)) $('entry-card-select').value = selected;
  }
  function updatePreview(align = false) {
    const debt = form.elements.type.value === 'debt';
    const mode = editing ? 'once' : $('entry-schedule').value;
    const card = cards().find(c => c.id === $('entry-card-select').value);
    $('installment-count-field').hidden = !debt || mode !== 'installment';
    $('installment-count').required = debt && mode === 'installment';
    $('installment-count').disabled = !debt || mode !== 'installment';
    $('entry-card').disabled = !debt || Boolean(card);
    if (card) {
      $('entry-card').value = card.name;
      if (align && $('entry-date').value) $('entry-date').value = dateFor($('entry-date').value.slice(0, 7), card.dueDay);
    }
    if (!debt) { $('schedule-preview').hidden = true; return; }
    $('schedule-preview').hidden = false;
    $('amount-label').textContent = mode === 'once' ? 'ยอดชำระรายการนี้ (฿)' : mode === 'monthly' ? 'ยอดชำระต่อเดือน (฿)' : 'ยอดชำระต่องวด (฿)';
    $('date-label').textContent = mode === 'once' ? 'วันครบกำหนด' : 'วันครบกำหนดงวดแรก';
    const start = $('entry-date').value;
    if (!start) { $('schedule-preview').textContent = 'กรุณาระบุวันครบกำหนดงวดแรก'; return; }
    const dueDay = card?.dueDay || Number(start.slice(8));
    if (editing) { $('schedule-preview').textContent = 'การแก้ไขมีผลเฉพาะรายการชำระนี้ ไม่เปลี่ยนงวดอื่นหรือการตั้งค่าบัตร'; return; }
    const amount = inputAmount($('entry-amount').value);
    const count = Number($('installment-count').value);
    if (mode === 'installment' && Number.isInteger(count) && count >= 2 && count <= 120) {
      const last = dateFor(shift(start, count - 1), dueDay);
      $('schedule-preview').textContent = count + ' งวด · รวม ' + money(amount * count) + ' · ' + dateLabel(start) + ' ถึง ' + dateLabel(last) + ' · ยอดต่องวดเป็นยอดรวมดอกเบี้ยหรือค่าธรรมเนียมที่ท่านระบุแล้ว';
    } else if (mode === 'monthly') $('schedule-preview').textContent = 'ครบกำหนดทุกวันที่ ' + dueDay + ' เริ่ม ' + dateLabel(start) + ' และสร้างรายการต่อเนื่องจนกว่าจะยุติ แก้ไขยอดแยกแต่ละเดือนได้';
    else $('schedule-preview').textContent = card ? 'ใช้วันครบกำหนดของบัตร หากเดือนไม่มีวันที่ ' + dueDay + ' จะใช้วันสุดท้ายของเดือน' : 'สามารถระบุชื่อบัตรเอง หรือเพิ่มบัตรพร้อมวันครบกำหนดชำระ';
  }
  function populate(entry) {
    editing = Boolean(entry);
    refreshCards(cards().find(c => c.name === entry?.card)?.id || '');
    $('entry-schedule').value = 'once';
    $('installment-count').value = '12';
    $('debt-schedule-fields').hidden = editing || form.elements.type.value !== 'debt';
    updatePreview();
  }
  function setVisible(debt) {
    $('debt-schedule-fields').hidden = !debt || editing;
    $('configured-card-field').hidden = !debt;
    updatePreview();
  }
  function render() {
    const schedules = getData()?.schedules || [];
    return '<details class="panel payment-settings"><summary>การตั้งค่าบัตรและรายการรายเดือน</summary><div class="panel-head"><h2>บัตรที่ใช้ชำระ</h2><button type="button" class="button primary" data-debt-settings="add-card">เพิ่มบัตร</button></div>' +
      '<p class="item-note">การแก้ไขบัตรมีผลเมื่อสร้างรายการใหม่ ตารางชำระที่สร้างไว้แล้วจะคงเดิม หากไม่มีวันที่กำหนดในเดือนนั้นจะใช้วันสุดท้ายของเดือน</p>' +
      (cards().length ? '<ul class="payment-setting-list">' + cards().map(c => '<li><div><strong>' + esc(c.name) + '</strong><p>ครบกำหนดทุกวันที่ ' + c.dueDay + '</p></div><button type="button" class="button secondary" data-debt-settings="edit-card" data-id="' + c.id + '">แก้ไข</button></li>').join('') + '</ul>' : '<p class="item-note">ยังไม่มีบัตรที่ตั้งค่าไว้</p>') +
      '<h2>รายการต่อเนื่องรายเดือน</h2>' + (schedules.length ? '<ul class="payment-setting-list">' + schedules.map(s => '<li><div><strong>' + esc(s.title) + '</strong><p>' + money(s.amount) + ' ต่อเดือน · ทุกวันที่ ' + s.dueDay + (s.card ? ' · ' + esc(s.card) : '') + '</p><span class="badge">' + (s.active ? 'กำลังดำเนินการ' : 'ยุติแล้ว') + '</span></div>' + (s.active ? '<button type="button" class="button secondary" data-debt-settings="stop" data-id="' + s.id + '">ยุติรายเดือน</button>' : '') + '</li>').join('') + '</ul>' : '<p class="item-note">ยังไม่มีรายการต่อเนื่องรายเดือน</p>') + '</details>';
  }
  function open(title, fields, action) {
    $('payment-settings-title').textContent = title; $('payment-settings-fields').innerHTML = fields;
    showFormError('payment-settings-error'); operation = action; dialog.showModal();
  }
  document.addEventListener('click', event => {
    const close = event.target.closest('[data-close-payment]');
    if (close && dialog.contains(close)) { if (!$('payment-settings-form').dataset.busy) dialog.close(); return; }
    const button = event.target.closest('[data-debt-settings]'); if (!button) return;
    const action = button.dataset.debtSettings;
    if (action === 'stop') {
      const schedule = getData()?.schedules.find(s => s.id === button.dataset.id); if (!schedule) return;
      open('ยุติรายการต่อเนื่องรายเดือน', '<p>' + esc(schedule.title) + '</p><p class="action-text">ระบบจะยุติการสร้างรายการใหม่ และยกเลิกรายการที่ยังไม่ชำระตั้งแต่เดือนถัดไป รายการของเดือนปัจจุบันและประวัติการชำระจะยังคงอยู่</p>', async () => { await api('/api/debt-schedules/' + schedule.id + '/stop', 'POST', {}); });
      return;
    }
    const card = cards().find(c => c.id === button.dataset.id);
    open(card ? 'แก้ไขการตั้งค่าบัตร' : 'เพิ่มบัตร', '<div class="field"><label for="payment-card-name">ชื่อบัตร</label><input id="payment-card-name" maxlength="80" required value="' + esc(card?.name || '') + '" placeholder="เช่น KTC หมายเลขท้าย 1234"></div><div class="field"><label for="payment-card-day">วันครบกำหนดชำระของทุกเดือน</label><input id="payment-card-day" type="number" inputmode="numeric" min="1" max="31" value="' + (card?.dueDay || 1) + '" required></div><p class="item-note">ระบุชื่อบัตรและหมายเลข 4 หลักสุดท้าย ไม่ต้องระบุหมายเลขบัตรเต็ม</p>', async () => {
      await api('/api/cards' + (card ? '/' + card.id : ''), card ? 'PUT' : 'POST', { name: $('payment-card-name').value, dueDay: Number($('payment-card-day').value) });
    });
  });
  $('payment-settings-form').addEventListener('submit', event => { event.preventDefault(); submitForm($('payment-settings-form'), 'payment-settings-error', async () => {
    await operation(); dialog.close(); await refresh(); refreshCards(); updatePreview(); showToast('บันทึกการตั้งค่าสำเร็จ');
  }); });
  dialog.addEventListener('cancel', event => { if ($('payment-settings-form').dataset.busy) event.preventDefault(); });
  form.addEventListener('change', event => { if (['entry-card-select', 'entry-date', 'entry-schedule'].includes(event.target.id)) updatePreview(true); });
  form.addEventListener('input', event => { if (['entry-amount', 'installment-count'].includes(event.target.id)) updatePreview(); });
  return { render, populate, setVisible, payload: () => ({ scheduleType: $('entry-schedule').value, installmentCount: Number($('installment-count').value), cardId: $('entry-card-select').value || null }) };
}
