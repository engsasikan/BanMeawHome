export function setupBudget({ api, getMonth, getBudget, refresh, money, inputAmount, submitForm, shortMonth, showToast }) {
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
  dialog.innerHTML = '<form id="budget-form"><div class="dialog-head"><h2 id="budget-dialog-title">เงินยกมาต้นเดือน</h2><button type="button" class="icon-button" data-close-budget aria-label="ปิด">×</button></div><p id="budget-opening-period" class="item-note"></p><div class="field"><label for="budget-opening">ยอดเงินยกมา (฿)</label><input id="budget-opening" inputmode="decimal" maxlength="15" required></div><p class="item-note">ระบุเฉพาะเงินคงเหลือเดิมที่นำมาใช้เดือนนี้ และยังไม่รวมอยู่ในรายรับที่จัดให้เดือนนี้ ระบบไม่ยกยอดอัตโนมัติและไม่นับยอดนี้เป็นรายรับใหม่</p><p class="form-error" id="budget-error" role="alert" hidden></p><div class="dialog-actions"><button type="button" class="button secondary" data-close-budget>ยกเลิก</button><button type="submit" class="button primary">บันทึก</button></div></form>';
  document.body.append(dialog);
  const openingForm = $('budget-form');
  let openingMonth;
  dialog.querySelectorAll('[data-close-budget]').forEach(button => button.addEventListener('click', () => { if (!openingForm.dataset.busy) dialog.close(); }));
  dialog.addEventListener('cancel', event => { if (openingForm.dataset.busy) event.preventDefault(); });
  openingForm.addEventListener('submit', event => { event.preventDefault(); submitForm(openingForm, 'budget-error', async () => {
    const value = $('budget-opening').value.trim();
    const amount = inputAmount(value);
    if (!amount && !/^0(?:\.0{1,2})?$/.test(value)) throw new Error('กรุณาระบุจำนวนเงินตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง');
    await api('/api/budget', 'PUT', { month: openingMonth, openingAmount: amount });
    dialog.close(); showToast('บันทึกเงินยกมาแล้ว'); await refresh();
  }); });
  form.addEventListener('change', event => { if (event.target.name === 'type' || event.target.name === 'paymentMethod') visible(); });
  return {
    visible,
    populate(entry) { $('entry-budget-month').value = entry?.budgetMonth || entry?.date?.slice(0, 7) || getMonth(); visible(); },
    payload() { return { budgetMonth: $('entry-budget-month').disabled ? null : $('entry-budget-month').value }; },
    openOpening() {
      openingMonth = getMonth(); $('budget-opening').value = ((getBudget()?.openingAmount || 0) / 100).toFixed(2);
      $('budget-opening-period').textContent = shortMonth.format(new Date(openingMonth + '-01T00:00:00Z'));
      $('budget-error').hidden = true; dialog.showModal(); $('budget-opening').focus();
    },
    summary(budget) {
      return '<section class="panel budget-breakdown"><div class="panel-head"><div><h2>เงินสำหรับใช้ในเดือนนี้</h2><p>เงินที่จัดสรรสำหรับเดือน ' + shortMonth.format(new Date(budget.month + '-01T00:00:00Z')) + '</p></div><button class="button secondary" type="button" data-action="budget-opening">ตั้งเงินยกมา</button></div><dl>' +
        [['เงินยกมาต้นเดือน', budget.openingAmount], ['รายรับที่จัดให้เดือนนี้', budget.incomeAmount], ['จ่ายจริงแล้วในงบเดือนนี้', -budget.spentAmount], ['กันไว้ชำระหนี้ส่วนตัว (' + budget.debtCount + ' รายการ)', -budget.debtReserved], ['กันไว้ตามแผนรอชำระ (' + budget.plannedCount + ' รายการ)', -budget.plannedReserved]].map(([label, amount]) => '<div><dt>' + label + '</dt><dd>' + money(amount) + '</dd></div>').join('') +
        '<div class="budget-result"><dt>' + (budget.available < 0 ? 'งบขาดอีก' : 'เงินที่ยังใช้เพิ่มได้') + '</dt><dd>' + money(Math.abs(budget.available)) + '</dd></div></dl><p class="item-note">เมื่อชำระ ระบบนำยอดออกจากเงินที่กันไว้ และนับยอดจ่ายจริงเพียงครั้งเดียว หนี้ร่วมยังไม่รวมในงบนี้ ตัวเลขนี้เป็นงบประมาณ ไม่ใช่ยอดเงินในบัญชีธนาคาร</p></section>';
    }
  };
}
