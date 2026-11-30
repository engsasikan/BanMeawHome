export function setupBudget({ api, getMonth, getDefaultMonth = getMonth, getBudget, refresh, money, inputAmount, submitForm, shortMonth, showToast }) {
  const $ = id => document.getElementById(id);
  let foodView = 'today';
  const bangkokDay = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date());
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-food-view]');
    if (!button || !button.closest('.food-budget')) return;
    foodView = button.dataset.foodView === 'all' ? 'all' : 'today';
    const region = button.closest('.food-history');
    const budget = getBudget();
    if (!region || !budget) return;
    region.outerHTML = renderFoodHistory(budget, foodView, bangkokDay(), money);
    document.querySelector('[data-food-view="' + foodView + '"]')?.focus();
  });
  const form = $('entry-form');
  $('entry-date').closest('.form-row').insertAdjacentHTML('afterend', '<div class="field" id="entry-budget-field"><label for="entry-budget-month">เดือนงบประมาณ</label><input id="entry-budget-month" type="month" min="2000-01" max="2099-12"><p class="item-note" id="entry-budget-hint">เลือกเดือนที่นำเงินก้อนนี้ไปใช้ วันที่รับเงินจริงยังคงเดิม</p></div>');
  $('entry-budget-field').insertAdjacentHTML('afterend', '<div class="field" id="entry-food-field" hidden><label class="food-budget-choice"><input id="entry-food-budget" type="checkbox" checked><span>หักจากงบอาหารของรอบนี้</span></label><p class="item-note">หากไม่เลือก ยังนับเป็นรายจ่ายตามจริง แต่ไม่ใช้เงินในงบอาหารที่กันไว้</p></div>');
  function visible() {
    const kind = form.elements.type.value;
    const enabled = kind === 'income' || (kind === 'expense' && form.elements.paymentMethod?.value !== 'card');
    const food = enabled && kind === 'expense' && $('entry-category').value === 'อาหารและเครื่องดื่ม';
    $('entry-food-field').hidden = !food;
    $('entry-food-budget').disabled = !food;
    $('entry-budget-field').hidden = !enabled;
    $('entry-budget-month').disabled = !enabled;
    $('entry-budget-month').required = enabled;
    $('entry-budget-hint').textContent = kind === 'income' ? 'ระบุเดือนของเงินเดือนหรือรายรับ วันที่รับเงินจริงยังคงเดิม' : 'เลือกเดือนที่ใช้รับผิดชอบค่าใช้จ่ายนี้ วันที่จ่ายเงินจริงยังคงเดิม';
  }
  const dialog = document.createElement('dialog');
  dialog.id = 'budget-dialog'; dialog.setAttribute('aria-labelledby', 'budget-dialog-title');
  dialog.innerHTML = '<form id="budget-form"><div class="dialog-head"><h2 id="budget-dialog-title">เงินยกมาต้นเดือน</h2><button type="button" class="icon-button" data-close-budget aria-label="ปิด">×</button></div><p id="budget-opening-period" class="item-note"></p><div class="field"><label for="budget-opening" id="budget-setting-label">ยอดเงินยกมา (฿)</label><input id="budget-opening" inputmode="decimal" maxlength="15" required></div><p class="item-note" id="budget-setting-help">ระบุเฉพาะเงินคงเหลือเดิมที่นำมาใช้เดือนนี้ และยังไม่รวมอยู่ในรายรับที่จัดให้เดือนนี้ ระบบไม่ยกยอดอัตโนมัติและไม่นับยอดนี้เป็นรายรับใหม่</p><p class="form-error" id="budget-error" role="alert" hidden></p><div class="dialog-actions"><button type="button" class="button secondary" data-close-budget>ยกเลิก</button><button type="submit" class="button primary">บันทึก</button></div></form>';
  document.body.append(dialog);
  $('budget-setting-help').insertAdjacentHTML('beforebegin', '<div class="field" id="budget-target-field" hidden><label id="budget-target-label" for="budget-target-month">อาหารสำหรับเดือน</label><input id="budget-target-month" type="month" min="2000-01" max="2099-12"></div>');
  const openingForm = $('budget-form');
  let openingMonth, setting = 'openingAmount';
  dialog.querySelectorAll('[data-close-budget]').forEach(button => button.addEventListener('click', () => { if (!openingForm.dataset.busy) dialog.close(); }));
  dialog.addEventListener('cancel', event => { if (openingForm.dataset.busy) event.preventDefault(); });
  openingForm.addEventListener('submit', event => { event.preventDefault(); submitForm(openingForm, 'budget-error', async () => {
    if (setting === 'billMonth') {
      await api('/api/budget', 'PUT', { month: openingMonth, billMonth: $('budget-target-month').value });
      dialog.close(); showToast('บันทึกเดือนที่กันบิลแล้ว'); await refresh(); return;
    }
    const value = $('budget-opening').value.trim();
    const amount = inputAmount(value);
    if (!amount && !/^0(?:\.0{1,2})?$/.test(value)) throw new Error('กรุณาระบุจำนวนเงินตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง');
    await api('/api/budget', 'PUT', { month: openingMonth, [setting]: amount, ...(setting === 'foodAllowance' ? { foodMonth: $('budget-target-month').value } : {}) });
    dialog.close(); showToast(setting === 'foodAllowance' ? 'บันทึกงบอาหารแล้ว' : 'บันทึกเงินยกมาแล้ว'); await refresh();
  }); });
  function openSetting(food = false, bills = false) {
    openingMonth = getMonth(); setting = bills ? 'billMonth' : food ? 'foodAllowance' : 'openingAmount';
    $('budget-opening').disabled = bills;
    $('budget-opening').closest('.field').hidden = bills;
    $('budget-target-field').hidden = !(food || bills);
    $('budget-target-month').disabled = !(food || bills);
    $('budget-target-month').required = food || bills;
    $('budget-target-month').value = (food ? getBudget()?.foodMonth : getBudget()?.billMonth) || getMonth();
    $('budget-target-label').textContent = bills ? 'บิลครบกำหนดเดือน' : 'อาหารสำหรับเดือน';
    $('budget-dialog-title').textContent = bills ? 'เลือกบิลที่กันเงินรอบนี้ไว้ชำระ' : food ? 'ตั้งงบอาหารประจำรอบ' : 'เงินยกมาต้นเดือน';
    $('budget-setting-label').textContent = food ? 'งบอาหารทั้งรอบ (฿)' : 'ยอดเงินยกมา (฿)';
    $('budget-setting-help').textContent = bills ? 'เงินเดือนเดือนหนึ่งอาจกันไว้จ่ายบิลครบกำหนดเดือนถัดไป เลือกเฉพาะเดือนของบิลที่ต้องกันไว้จากเงินก้อนนี้ โดยไม่เปลี่ยนวันครบกำหนดจริง' : food ? 'กันเงินไว้สำหรับอาหาร ไม่สร้างรายจ่ายก้อนใหม่ ระบบหักเฉพาะรายการที่เลือกใช้เงินจากงบอาหารในรอบนี้ รวมรายการเดิมที่ยังไม่ได้ยกเว้น' : 'ระบุเฉพาะเงินคงเหลือเดิมที่ยังไม่รวมในรายรับของรอบนี้ ไม่ใช่รายรับใหม่และไม่ยกยอดอัตโนมัติ';
    $('budget-opening').value = ((getBudget()?.[setting] || 0) / 100).toFixed(2);
    $('budget-opening-period').textContent = 'เงินต้นทาง ' + shortMonth.format(new Date(openingMonth + '-01T00:00:00Z'));
    $('budget-error').hidden = true; dialog.showModal(); $('budget-opening').focus();
  }
  form.addEventListener('change', event => { if (event.target.name === 'type' || event.target.name === 'paymentMethod' || event.target.id === 'entry-category') visible(); });
  return {
    visible,
    populate(entry) { $('entry-food-budget').checked = entry?.foodBudget == null || Number(entry.foodBudget) === 1; $('entry-budget-month').value = entry?.budgetMonth || entry?.date?.slice(0, 7) || getDefaultMonth(); visible(); },
    payload() { return { foodBudget: $('entry-food-budget').disabled ? null : $('entry-food-budget').checked, budgetMonth: $('entry-budget-month').disabled ? null : $('entry-budget-month').value }; },
    openOpening: () => openSetting(false),
    openFood: () => openSetting(true),
    openBills: () => openSetting(false, true),
    food(budget) {
      return '<section class="panel food-budget"><div class="panel-head"><div><h2>งบอาหารสำหรับ ' + shortMonth.format(new Date(budget.foodMonth + '-01T00:00:00Z')) + '</h2><p>หักเฉพาะรายการที่เลือกใช้เงินจากงบอาหาร</p></div><button type="button" class="button secondary" data-action="budget-food">' + (budget.foodAllowance ? 'แก้งบอาหาร' : 'ตั้งงบอาหาร') + '</button></div>' +
        (budget.foodAllowance ? '<div class="food-budget-values"><div><p>กันไว้ทั้งรอบ</p><strong>' + money(budget.foodAllowance) + '</strong></div><div><p>ใช้ไปแล้ว</p><strong>' + money(budget.foodSpent) + '</strong></div><div><p>อาหารที่ยังใช้ได้</p><strong>' + money(budget.foodRemaining) + '</strong></div></div><progress aria-label="ใช้จ่ายจากงบอาหาร" max="' + budget.foodAllowance + '" value="' + Math.min(budget.foodSpent, budget.foodAllowance) + '"></progress>' +
        (budget.foodSpent > budget.foodAllowance ? '<p class="form-error">เกินงบอาหาร ' + money(budget.foodSpent - budget.foodAllowance) + '</p>' : '') +
        renderFoodHistory(budget, foodView, bangkokDay(), money) : '<p class="item-note">กำหนดงบอาหาร เช่น 3,000 บาท ระบบจะกันเฉพาะส่วนที่ยังไม่ได้ใช้ โดยไม่หักอาหารที่จ่ายแล้วซ้ำ</p>') + '</section>';
    },
    summary(budget) {
      const line = (label, amount, style = '') => '<div class="' + style + '"><dt>' + label + '</dt><dd>' + money(amount) + '</dd></div>';
      return '<section class="panel budget-breakdown"><div class="panel-head"><div><h2>เงินก้อนนี้เหลือเท่าไร</h2><p>เงินเดือน / รายรับเดือน ' + shortMonth.format(new Date(budget.month + '-01T00:00:00Z')) + '</p></div><button class="button secondary" type="button" data-action="budget-opening">ตั้งเงินยกมา</button></div><dl>' +
        line('เงินที่จัดให้รอบนี้', budget.incomeAmount) + line('เงินยกมา', budget.openingAmount) + line('หัก จ่ายจริงแล้ว', -budget.spentAmount) + line('เงินที่ยังไม่จ่ายออก', budget.cashRemaining, 'budget-subtotal') +
        line('กันชำระหนี้ครบกำหนด ' + shortMonth.format(new Date(budget.billMonth + '-01T00:00:00Z')) + ' (' + budget.debtCount + ' รายการ)', -budget.debtReserved) + line('กันรายการรอชำระ (' + budget.plannedCount + ' รายการ)', -budget.plannedReserved) + line(budget.available < 0 ? 'เงินไม่พอกันบิล ขาดอีก' : 'เหลือหลังกันบิล', Math.abs(budget.available), 'budget-subtotal') +
        (budget.foodAllowance ? line('ในยอดนี้กันเป็นอาหารที่ยังใช้ได้', -budget.foodRemaining) : '') + line(budget.freeAvailable < 0 ? 'เงินสำหรับเรื่องอื่นขาดอีก' : 'ใช้เรื่องอื่นได้อีก', Math.abs(budget.freeAvailable), 'budget-result') +
        '</dl><button class="button secondary" type="button" data-action="budget-bills">เลือกเดือนบิลที่กันไว้</button><p class="item-note">อาหารที่ซื้อแล้วรวมอยู่ในยอดจ่ายจริงแล้ว กันเพิ่มเฉพาะงบอาหารที่ยังเหลือ เมื่อชำระบิลระบบนำยอดออกจากรอชำระ จึงไม่หักซ้ำ หนี้ร่วมยังไม่รวมในหน้านี้</p></section>';
    }
  };
}

function escapeBudgetText(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}


export function renderFoodHistory(budget, view, today, money) {
  const meals = budget.spending.filter(row => row.category === 'อาหารและเครื่องดื่ม' && (row.foodBudget == null || Number(row.foodBudget) === 1));
  const selected = meals.filter(row => view === 'all' || row.date === today);
  const groups = new Map();
  for (const row of selected) {
    if (!groups.has(row.date)) groups.set(row.date, []);
    groups.get(row.date).push(row);
  }
  const dateFormat = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' });
  const label = day => dateFormat.format(new Date(day + 'T00:00:00+07:00'));
  const sum = rows => rows.reduce((total, row) => total + Number(row.amount), 0);
  return '<div class="food-history"><div class="food-view-tabs" role="group" aria-label="ช่วงเวลารายการอาหาร">' +
    ['today', 'all'].map(value => '<button type="button" class="button secondary" data-food-view="' + value + '" aria-pressed="' + (view === value) + '">' + (value === 'today' ? 'วันนี้' : 'ทั้งหมดในรอบนี้') + '</button>').join('') + '</div>' +
    '<div class="food-history-total" role="status"><span>' + (view === 'today' ? 'วันนี้ · ' + label(today) : 'ทั้งหมดที่หักจากงบอาหารรอบนี้') + ' · ' + selected.length + ' รายการ</span><strong>' + money(sum(selected)) + '</strong></div>' +
    (groups.size ? [...groups.keys()].sort().reverse().map(day => {
      const rows = groups.get(day);
      return '<section class="food-day"><h3><span>' + label(day) + '</span><strong>' + money(sum(rows)) + '</strong></h3><ul>' + rows.map(row => '<li><span>' + escapeBudgetText(row.title) + '</span><strong>' + money(row.amount) + '</strong></li>').join('') + '</ul></section>';
    }).join('') : '<p class="item-note food-history-empty">' + (view === 'today' ? 'วันนี้ยังไม่มีรายการที่หักจากงบอาหารรอบนี้' : 'ยังไม่มีรายการที่หักจากงบอาหารรอบนี้') + '</p>') + '</div>';
}
