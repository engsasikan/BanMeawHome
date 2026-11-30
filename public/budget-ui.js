export function setupBudget({ api, getMonth, getDefaultMonth = getMonth, getBudget, refresh, money, inputAmount, submitForm, shortMonth, showToast }) {
  const $ = id => document.getElementById(id);
  const form = $('entry-form');
  $('entry-date').closest('.form-row').insertAdjacentHTML('afterend', '<div class="field" id="entry-budget-field"><label for="entry-budget-month">เดือนงบประมาณ</label><input id="entry-budget-month" type="month" min="2000-01" max="2099-12"><p class="item-note" id="entry-budget-hint">เลือกเดือนที่นำเงินก้อนนี้ไปใช้ วันที่รับเงินจริงยังคงเดิม</p></div>');
  function visible() {
    const kind = form.elements.type.value;
    const enabled = kind === 'income' || (kind === 'expense' && form.elements.paymentMethod?.value !== 'card');
    $('entry-budget-field').hidden = !enabled;
    $('entry-budget-month').disabled = !enabled;
    $('entry-budget-month').required = enabled;
    $('entry-budget-hint').textContent = kind === 'income' ? 'เลือกเดือนที่นำเงินก้อนนี้ไปใช้ เช่น รับวันที่ 30 พ.ย. แต่จัดไว้สำหรับเดือน ธ.ค.' : 'เลือกเดือนที่ใช้รับผิดชอบค่าใช้จ่ายนี้ วันที่จ่ายเงินจริงยังคงเดิม';
  }
  const dialog = document.createElement('dialog');
  dialog.id = 'budget-dialog'; dialog.setAttribute('aria-labelledby', 'budget-dialog-title');
  dialog.innerHTML = '<form id="budget-form"><div class="dialog-head"><h2 id="budget-dialog-title">เงินยกมาต้นเดือน</h2><button type="button" class="icon-button" data-close-budget aria-label="ปิด">×</button></div><p id="budget-opening-period" class="item-note"></p><div class="field"><label for="budget-opening" id="budget-setting-label">ยอดเงินยกมา (฿)</label><input id="budget-opening" inputmode="decimal" maxlength="15" required></div><p class="item-note" id="budget-setting-help">ระบุเฉพาะเงินคงเหลือเดิมที่นำมาใช้เดือนนี้ และยังไม่รวมอยู่ในรายรับที่จัดให้เดือนนี้ ระบบไม่ยกยอดอัตโนมัติและไม่นับยอดนี้เป็นรายรับใหม่</p><p class="form-error" id="budget-error" role="alert" hidden></p><div class="dialog-actions"><button type="button" class="button secondary" data-close-budget>ยกเลิก</button><button type="submit" class="button primary">บันทึก</button></div></form>';
  document.body.append(dialog);
  const openingForm = $('budget-form');
  let openingMonth, setting = 'openingAmount';
  dialog.querySelectorAll('[data-close-budget]').forEach(button => button.addEventListener('click', () => { if (!openingForm.dataset.busy) dialog.close(); }));
  dialog.addEventListener('cancel', event => { if (openingForm.dataset.busy) event.preventDefault(); });
  openingForm.addEventListener('submit', event => { event.preventDefault(); submitForm(openingForm, 'budget-error', async () => {
    const value = $('budget-opening').value.trim();
    const amount = inputAmount(value);
    if (!amount && !/^0(?:\.0{1,2})?$/.test(value)) throw new Error('กรุณาระบุจำนวนเงินตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง');
    await api('/api/budget', 'PUT', { month: openingMonth, [setting]: amount });
    dialog.close(); showToast(setting === 'foodAllowance' ? 'บันทึกงบอาหารแล้ว' : 'บันทึกเงินยกมาแล้ว'); await refresh();
  }); });
  function openSetting(food = false) {
    openingMonth = getMonth(); setting = food ? 'foodAllowance' : 'openingAmount';
    $('budget-dialog-title').textContent = food ? 'ตั้งงบอาหารประจำรอบ' : 'เงินยกมาต้นเดือน';
    $('budget-setting-label').textContent = food ? 'งบอาหารทั้งรอบ (฿)' : 'ยอดเงินยกมา (฿)';
    $('budget-setting-help').textContent = food ? 'กันเงินไว้สำหรับอาหาร ไม่สร้างรายจ่ายก้อนใหม่ ระบบหักทีละรายการจากหมวดอาหารและเครื่องดื่มในงบเดือนนี้ รวมยอดที่บันทึกไปแล้วด้วย' : 'ระบุเฉพาะเงินคงเหลือเดิมที่ยังไม่รวมในรายรับของรอบนี้ ไม่ใช่รายรับใหม่และไม่ยกยอดอัตโนมัติ';
    $('budget-opening').value = ((getBudget()?.[setting] || 0) / 100).toFixed(2);
    $('budget-opening-period').textContent = shortMonth.format(new Date(openingMonth + '-01T00:00:00Z'));
    $('budget-error').hidden = true; dialog.showModal(); $('budget-opening').focus();
  }
  form.addEventListener('change', event => { if (event.target.name === 'type' || event.target.name === 'paymentMethod') visible(); });
  return {
    visible,
    populate(entry) { $('entry-budget-month').value = entry?.budgetMonth || entry?.date?.slice(0, 7) || getDefaultMonth(); visible(); },
    payload() { return { budgetMonth: $('entry-budget-month').disabled ? null : $('entry-budget-month').value }; },
    openOpening: () => openSetting(false),
    openFood: () => openSetting(true),
    food(budget) {
      const meals = budget.spending.filter(row => row.category === 'อาหารและเครื่องดื่ม');
      return '<section class="panel food-budget"><div class="panel-head"><div><h2>งบอาหาร</h2><p>หักตามรายจ่ายหมวดอาหารและเครื่องดื่มทีละรายการ</p></div><button type="button" class="button secondary" data-action="budget-food">' + (budget.foodAllowance ? 'แก้งบอาหาร' : 'ตั้งงบอาหาร') + '</button></div>' +
        (budget.foodAllowance ? '<div class="food-budget-values"><div><p>กันไว้ทั้งรอบ</p><strong>' + money(budget.foodAllowance) + '</strong></div><div><p>ใช้ไปแล้ว</p><strong>' + money(budget.foodSpent) + '</strong></div><div><p>อาหารที่ยังใช้ได้</p><strong>' + money(budget.foodRemaining) + '</strong></div></div><progress aria-label="ใช้จ่ายจากงบอาหาร" max="' + budget.foodAllowance + '" value="' + Math.min(budget.foodSpent, budget.foodAllowance) + '"></progress>' +
        (budget.foodSpent > budget.foodAllowance ? '<p class="form-error">เกินงบอาหาร ' + money(budget.foodSpent - budget.foodAllowance) + '</p>' : '') +
        (meals.length ? '<details><summary>ดูรายการที่หักงบอาหาร (' + meals.length + ' รายการ)</summary><ul>' + meals.map(row => '<li><span>' + escapeBudgetText(row.title) + '</span><strong>' + money(row.amount) + '</strong></li>').join('') + '</ul></details>' : '<p class="item-note">ยังไม่มีรายจ่ายอาหารในรอบนี้</p>') : '<p class="item-note">กำหนดงบอาหาร เช่น 3,000 บาท ระบบจะกันเฉพาะส่วนที่ยังไม่ได้ใช้ โดยไม่หักอาหารที่จ่ายแล้วซ้ำ</p>') + '</section>';
    },
    summary(budget) {
      const line = (label, amount, style = '') => '<div class="' + style + '"><dt>' + label + '</dt><dd>' + money(amount) + '</dd></div>';
      return '<section class="panel budget-breakdown"><div class="panel-head"><div><h2>เงินก้อนนี้เหลือเท่าไร</h2><p>รอบสำหรับเดือน ' + shortMonth.format(new Date(budget.month + '-01T00:00:00Z')) + '</p></div><button class="button secondary" type="button" data-action="budget-opening">ตั้งเงินยกมา</button></div><dl>' +
        line('เงินที่จัดให้รอบนี้', budget.incomeAmount) + line('เงินยกมา', budget.openingAmount) + line('หัก จ่ายจริงแล้ว', -budget.spentAmount) + line('เงินที่ยังไม่จ่ายออก', budget.cashRemaining, 'budget-subtotal') +
        line('กันชำระหนี้ (' + budget.debtCount + ' รายการ)', -budget.debtReserved) + line('กันรายการรอชำระ (' + budget.plannedCount + ' รายการ)', -budget.plannedReserved) + line(budget.available < 0 ? 'เงินไม่พอกันบิล ขาดอีก' : 'เหลือหลังกันบิล', Math.abs(budget.available), 'budget-subtotal') +
        (budget.foodAllowance ? line('ในยอดนี้กันเป็นอาหารที่ยังใช้ได้', -budget.foodRemaining) : '') + line(budget.freeAvailable < 0 ? 'เงินสำหรับเรื่องอื่นขาดอีก' : 'ใช้เรื่องอื่นได้อีก', Math.abs(budget.freeAvailable), 'budget-result') +
        '</dl><p class="item-note">อาหารที่ซื้อแล้วรวมอยู่ในยอดจ่ายจริงแล้ว กันเพิ่มเฉพาะงบอาหารที่ยังเหลือ เมื่อชำระบิลระบบนำยอดออกจากรอชำระ จึงไม่หักซ้ำ หนี้ร่วมยังไม่รวมในหน้านี้</p></section>';
    }
  };
}

function escapeBudgetText(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}
