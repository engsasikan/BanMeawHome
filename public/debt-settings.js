export function setupDebtSettings({ content, api, getData, refresh, escapeText: esc, money, inputAmount, submitForm, showToast, showFormError }) {
  const $ = id => document.getElementById(id);
  const form = $('entry-form');
  let editing = false, monthlyEdit = false, operation;
  $('entry-title').closest('.field').insertAdjacentHTML('beforebegin', '<fieldset id="payment-method-field" class="type-switch payment-methods"><legend>วิธีชำระเงิน</legend><label><input type="radio" name="paymentMethod" value="cash" checked><span>เงินสด</span></label><label><input type="radio" name="paymentMethod" value="card"><span>บัตรเครดิต</span></label><label><input type="radio" name="paymentMethod" value="qr"><span>สแกนชำระ</span></label></fieldset>');
  $('entry-card-field').insertAdjacentHTML('beforebegin', '<div id="debt-schedule-fields"><div class="field"><label for="entry-schedule">รูปแบบการชำระ</label><select id="entry-schedule"><option value="once">ชำระครั้งเดียว</option><option value="installment">ผ่อนชำระเป็นงวด</option><option value="monthly">ชำระต่อเนื่องรายเดือน</option></select></div><div class="field" id="installment-count-field" hidden><label for="installment-count">จำนวนงวด</label><input id="installment-count" type="number" inputmode="numeric" min="2" max="120" value="12"></div></div><div class="field" id="configured-card-field"><label for="entry-card-select">เลือกบัตรที่ตั้งค่าไว้</label><select id="entry-card-select"></select><button type="button" class="button secondary" data-debt-settings="add-card">เพิ่มบัตร</button></div><p class="item-note" id="schedule-preview" aria-live="polite"></p>');
  $('configured-card-field').insertAdjacentHTML('afterend', '<div class="field" id="payment-due-month-field" hidden><label for="payment-due-month">เดือนที่ต้องชำระ</label><input id="payment-due-month" type="month" min="2000-01" max="2099-12"><p class="item-note">เลือกเดือนตามรอบบิลของบัตร ระบบใช้วันครบกำหนดที่ตั้งค่าไว้ ไม่ใช้วันที่ทำรายการเป็นวันชำระ</p></div>');
  $('debt-schedule-fields').insertAdjacentHTML('beforebegin', '<div class="field" id="monthly-edit-field" hidden><label for="monthly-edit-scope">การเปลี่ยนยอดชำระรายเดือน</label><select id="monthly-edit-scope"><option value="future">เดือนนี้และเดือนถัดไปที่ยังไม่ชำระ</option><option value="single">เดือนนี้เท่านั้น</option></select><p class="item-note">ปรับยอดต้นแบบสำหรับเดือนถัดไปด้วย รายการที่ชำระแล้วจะคงยอดเดิม การแก้ไขข้อมูลอื่นมีผลเฉพาะรายการนี้</p></div>');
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
    const type = form.elements.type.value;
    const expense = type === 'expense';
    const debt = type === 'debt';
    const method = form.elements.paymentMethod.value;
    const cardExpense = expense && method === 'card';
    const creditDebt = debt && $('entry-category').value === 'บัตรเครดิต';
    const requiresCard = creditDebt || cardExpense;
    const usesCard = debt || cardExpense;
    const placeholder = $('entry-card-select').options[0];
    if (placeholder) placeholder.textContent = requiresCard ? 'กรุณาเลือกบัตรที่ตั้งค่าไว้' : 'ไม่เลือกบัตร / ระบุชื่อบัตรเอง';
    if (requiresCard && !$('entry-card-select').value && cards().length === 1) $('entry-card-select').value = cards()[0].id;
    const mode = editing ? 'once' : $('entry-schedule').value;
    const card = usesCard ? cards().find(c => c.id === $('entry-card-select').value) : null;
    $('payment-method-field').hidden = !expense;
    form.querySelectorAll('[name="paymentMethod"]').forEach(input => { input.required = expense; input.disabled = !expense || (editing && input.value === 'card'); });
    $('entry-schedule').querySelector('[value="monthly"]').disabled = expense;
    if (expense && mode === 'monthly') $('entry-schedule').value = 'once';
    $('debt-schedule-fields').hidden = !usesCard || editing;
    $('configured-card-field').hidden = !usesCard;
    $('entry-card-select').required = requiresCard;
    $('entry-card-select').disabled = !usesCard;
    $('payment-due-month-field').hidden = !usesCard || !card;
    $('payment-due-month').required = usesCard && Boolean(card);
    $('payment-due-month').disabled = !usesCard || !card;
    $('entry-card-field').hidden = !debt || creditDebt || Boolean(card);
    $('entry-card').disabled = !debt || creditDebt || Boolean(card);
    $('entry-date').closest('.field').hidden = debt && (creditDebt || Boolean(card));
    $('entry-date').required = !(debt && (creditDebt || card));
    $('entry-date').disabled = debt && (creditDebt || Boolean(card));
    $('installment-count-field').hidden = !usesCard || mode !== 'installment';
    $('installment-count').required = usesCard && mode === 'installment';
    $('installment-count').disabled = !usesCard || mode !== 'installment';
    if (card) {
      $('entry-card').value = card.name;
      if (debt && $('payment-due-month').value && (align || !editing)) $('entry-date').value = dateFor($('payment-due-month').value, card.dueDay);
    }
    $('amount-label').textContent = usesCard && mode !== 'once' ? mode === 'monthly' ? 'ยอดชำระต่อเดือน (฿)' : 'ยอดชำระต่องวด (฿)' : debt ? 'ยอดชำระรายการนี้ (฿)' : 'จำนวนเงิน (฿)';
    $('date-label').textContent = debt ? mode === 'once' ? 'วันครบกำหนด' : 'วันครบกำหนดงวดแรก' : 'วันที่ทำรายการ';
    $('schedule-preview').hidden = !usesCard;
    if (!usesCard) return;
    if (requiresCard && !card) { $('schedule-preview').textContent = cards().length ? 'กรุณาเลือกบัตร ระบบจะคำนวณวันครบกำหนดจากการตั้งค่าบัตรให้อัตโนมัติ' : 'กรุณาเพิ่มบัตรและตั้งค่าวันชำระก่อนบันทึกรายการ'; return; }
    const start = cardExpense ? (card && $('payment-due-month').value ? dateFor($('payment-due-month').value, card.dueDay) : '') : $('entry-date').value;
    if (!start) { $('schedule-preview').textContent = 'กรุณาเลือกบัตรและเดือนที่ต้องชำระ'; return; }
    const dueDay = card?.dueDay || Number(start.slice(8));
    if (editing) { $('schedule-preview').textContent = (card ? 'ครบกำหนดชำระ ' + dateLabel(start) + ' · ' : '') + (monthlyEdit ? 'เลือกขอบเขตการเปลี่ยนยอดชำระรายเดือนได้ด้านบน' : 'การแก้ไขมีผลเฉพาะรายการชำระนี้ ไม่เปลี่ยนงวดอื่นหรือการตั้งค่าบัตร'); return; }
    const amount = inputAmount($('entry-amount').value);
    const count = Number($('installment-count').value);
    if (mode === 'installment' && Number.isInteger(count) && count >= 2 && count <= 120) {
      const last = dateFor(shift(start, count - 1), dueDay);
      $('schedule-preview').textContent = count + ' งวด · รวม ' + money(amount * count) + ' · ' + dateLabel(start) + ' ถึง ' + dateLabel(last) + ' · ยอดต่องวดรวมดอกเบี้ยหรือค่าธรรมเนียมตามที่ระบุ';
    } else if (mode === 'monthly') $('schedule-preview').textContent = 'ครบกำหนดทุกวันที่ ' + dueDay + ' เริ่ม ' + dateLabel(start) + ' และสร้างรายการต่อเนื่องจนกว่าจะยุติ';
    else $('schedule-preview').textContent = card ? 'ครบกำหนดชำระ ' + dateLabel(start) + (cardExpense ? ' · บันทึกเป็นหนี้บัตรก่อน และนับเป็นรายจ่ายเมื่อบันทึกชำระบัตร' : ' · ใช้วันที่ตามการตั้งค่าบัตร') : 'สามารถระบุชื่อบัตรเอง หรือเพิ่มบัตรพร้อมวันครบกำหนดชำระ';
  }
  function populate(entry) {
    editing = Boolean(entry);
    monthlyEdit = entry?.scheduleType === 'monthly';
    $('monthly-edit-field').hidden = !monthlyEdit;
    $('monthly-edit-scope').value = 'future';
    $('entry-date').disabled = false;
    $('entry-date').required = true;
    $('entry-date').closest('.field').hidden = false;
    form.elements.paymentMethod.value = entry ? entry.paymentMethod || '' : 'cash';
    refreshCards(cards().find(c => c.name === entry?.card)?.id || '');
    $('entry-schedule').value = 'once';
    $('installment-count').value = '12';
    const date = $('entry-date').value;
    $('payment-due-month').value = form.elements.type.value === 'debt' ? date.slice(0,7) : shift(date,1);
    updatePreview();
  }
  function setVisible() { updatePreview(); }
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
  form.addEventListener('change', event => { if (['entry-card-select', 'entry-category', 'entry-date', 'entry-schedule', 'payment-due-month'].includes(event.target.id) || event.target.name === 'paymentMethod') updatePreview(true); });
  form.addEventListener('input', event => { if (['entry-amount', 'installment-count'].includes(event.target.id)) updatePreview(); });
  return { render, populate, setVisible, payload: () => ({ editScope: monthlyEdit ? $('monthly-edit-scope').value : 'single', scheduleType: $('entry-schedule').value, installmentCount: Number($('installment-count').value), cardId: $('entry-card-select').value || null, paymentMethod: form.elements.type.value === 'expense' ? form.elements.paymentMethod.value : null, dueMonth: $('payment-due-month').value }) };
}
