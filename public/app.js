import { setupHousehold } from '/household.js';
import { setupBudget } from '/budget-ui.js';
import { setupPending } from '/pending.js';
import { setupPlans } from '/plans.js';
import { setupDebtSettings } from '/debt-settings.js';

const $ = id => document.getElementById(id);
const appZone = 'Asia/Bangkok';
const moneyFormat = new Intl.NumberFormat('th-TH', {
  minimumFractionDigits: 2, maximumFractionDigits: 2
});
const shortMonth = new Intl.DateTimeFormat('th-TH', {
  month: 'short', year: 'numeric', timeZone: 'UTC'
});
const longMonth = new Intl.DateTimeFormat('th-TH', {
  month: 'long', year: 'numeric', timeZone: 'UTC'
});
const shortDate = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
});
const months = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const categories = {
  income: ['เงินเดือน', 'รายได้เสริม', 'เงินคืน', 'อื่น ๆ'],
  expense: ['อาหารและเครื่องดื่ม', 'เดินทาง', 'ที่พักและบิล', 'ของใช้', 'สุขภาพ', 'ช้อปปิ้ง', 'อื่น ๆ'],
  debt: ['บัตรเครดิต', 'ผ่อนสินค้า', 'ผ่อนรถ', 'สินเชื่อ', 'ยืมเงิน', 'อื่น ๆ']
};
const tabs = {
  overview: ['ภาพรวมการเงิน', 'สรุปรายรับ รายจ่าย และภาระหนี้สินที่ต้องชำระ'],
  pending: ['รายการรอชำระ', 'วางแผนค่าใช้จ่ายและบันทึกยอดจริงเมื่อชำระ'],
  transactions: ['รายรับรายจ่าย', 'ตรวจสอบและแก้ไขรายการรายรับรายจ่ายประจำเดือน'],
  debts: ['ภาระหนี้สิน', 'ตรวจสอบวันครบกำหนดและบันทึกการชำระหนี้'],
  household: ['ครัวเรือน', 'จัดการสมาชิก ค่าใช้จ่ายร่วม และวัสดุคงเหลือภายในบ้าน'],
  plans: ['หนี้สินร่วมและลูกหนี้', 'จัดสรรภาระหนี้ร่วมและติดตามยอดเงินที่ต้องได้รับคืน']
};

const icons = {
  brand: '<path d="m4 11 8-7 8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M8 15v-3l2 1h4l2-1v3a4 3 0 0 1-8 0Z"/><path d="M11 16h2"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1.4"/><rect x="14" y="4" width="6" height="6" rx="1.4"/><rect x="4" y="14" width="6" height="6" rx="1.4"/><rect x="14" y="14" width="6" height="6" rx="1.4"/>',
  list: '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
  calendar: '<rect x="4" y="6" width="16" height="14" rx="2.5"/><path d="M8 4v4m8-4v4M4 11h16m-11 4h2m3 0h2"/>',
  lock: '<rect x="6" y="10" width="12" height="10" rx="2"/><path d="M9 10V7a3 3 0 1 1 6 0v3m-3 4v2"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  home: '<path d="m3.5 11 8.5-7 8.5 7M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9m-9 10v-6h4v6"/>',
  stock: '<path d="M5 9h14v10a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM4 5h16v4H4zm6 8h4"/>',
  users: '<path d="M14 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-4-4"/><circle cx="8.5" cy="8" r="3"/><path d="M16 5a3 3 0 0 1 0 6"/>',
  minus: '<path d="M5 12h14"/>',
  refresh: '<path d="M20 7v5h-5m5 0a8 8 0 1 0-2.4 5.7"/>',
  wallet: '<path d="M20 9V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/><path d="M20 9h-4a3 3 0 0 0 0 6h4a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1Zm-4 3h.01"/>',
  income: '<path d="M7 7h10v10m0-10L7 17"/><path d="M5 19h14" stroke-opacity=".45"/>',
  expense: '<path d="M7 7v10h10M7 17 17 7"/><path d="M5 20h14" stroke-opacity=".45"/>',
  receipt: '<path d="M6 4l2 1.5L10 4l2 1.5L14 4l2 1.5L18 4v16l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 20z"/><path d="M9 9h6m-6 4h6"/>',
  edit: '<path d="m14 5 5 5M4 20l4.5-1 11-11a2 2 0 0 0-4.5-4.5l-11 11z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13m-8 4v5m4-5v5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  undo: '<path d="M8 4 4 8l4 4M4 8h10a5 5 0 0 1 0 10h-3"/>'
};

function categoryLabel(value) {
  const labels = { 'เดินทาง': 'การเดินทาง', 'ที่พักและบิล': 'ที่พักและค่าสาธารณูปโภค', 'ของใช้': 'ของใช้ส่วนบุคคล', 'ช้อปปิ้ง': 'การซื้อสินค้า', 'ผ่อนสินค้า': 'ค่างวดสินค้า', 'ผ่อนรถ': 'ค่างวดยานพาหนะ', 'ยืมเงิน': 'เงินยืม' };
  return Object.hasOwn(labels, value) ? labels[value] : value;
}

function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: appZone }).format(new Date());
}

function shiftMonth(value, step) {
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + step, 1)).toISOString().slice(0, 7);
}

function monthDate(value) {
  return new Date(value + '-01T00:00:00Z');
}

function money(value) {
  return (value < 0 ? '−' : '') + '฿' + moneyFormat.format(Math.abs(value) / 100);
}

function inputAmount(value) {
  const normalized = value.trim().replace(/^(\d{1,3}(?:,\d{3})+)(?=\.|$)/, digits => digits.replaceAll(',', ''));
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(normalized)) return 0;
  const [whole, fraction = ''] = normalized.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

const state = {
  tab: 'overview',
  activeBudgetMonth: today().slice(0, 7),
  initialBudgetChosen: false,
  month: today().slice(0, 7),
  dueMonth: shiftMonth(today().slice(0, 7), 1),
  filter: 'all',
  data: null,
  loading: false
};
const content = $('content');
const entryDialog = $('entry-dialog');
const entryForm = $('entry-form');
const actionDialog = $('action-dialog');
const actionForm = $('action-form');
const monthDialog = $('month-dialog');
let formEntry;
let formType;
let formAction;
let requestSequence = 0;
let toastTimer;

function total(entries) {
  return entries.reduce((sum, entry) => sum + entry.amount, 0);
}

function stat(name, title, amount, count) {
  return '<div class="stat"><div class="stat-icon ' + name + '">' + icon(name === 'balance' ? 'wallet' : name) +
    '</div><div class="stat-name">' + title + '</div><div class="stat-value">' + money(amount) + '</div>' +
    (count === undefined ? '' : '<small>' + count + ' รายการ</small>') + '</div>';
}

function empty(name, title, text, button) {
  return '<div class="empty"><div class="empty-icon">' + icon(name) + '</div><h3>' + title +
    '</h3>' + (text ? '<p>' + text + '</p>' : '') + (button || '') + '</div>';
}

function button(action, label, style = 'subtle', attrs = '') {
  return '<button class="button ' + style + '" type="button" data-action="' + action + '"' + attrs + '>' + label + '</button>';
}

function iconButton(action, name, title, id) {
  return '<button class="icon-button" type="button" data-action="' + action + '" data-id="' + escapeText(id) +
    '" title="' + title + '" aria-label="' + title + '">' + icon(name) + '</button>';
}

function renderRows(entries, debt, full = false) {
  return '<ul class="item-list">' + entries.map(entry => {
    const overdue = debt && !entry.paidOn && entry.date < today();
    const tone = debt ? '' : entry.kind;
    const dateLabel = shortDate.format(new Date(entry.date + 'T00:00:00Z'));
    const paidDate = entry.paidOn ? shortDate.format(new Date(entry.paidOn + 'T00:00:00Z')) : '';
    const status = debt
      ? '<span class="badge ' + (paidDate ? 'paid' : overdue ? 'overdue' : '') + '">' +
        (paidDate ? 'ชำระแล้ว ' + paidDate : overdue ? 'เกินกำหนดชำระ' : 'รอชำระ') + '</span>'
      : '';
    let actions = '';
    if (full && debt && paidDate) {
      actions = button('undo-debt', icon('undo') + 'ยกเลิกการชำระ', 'secondary', ' data-id="' + escapeText(entry.id) + '"');
    } else if (full && debt) {
      actions = button('pay-debt', icon('check') + 'ชำระแล้ว', 'subtle', ' data-id="' + escapeText(entry.id) + '"') +
        iconButton('edit-debt', 'edit', 'แก้ไขรายการหนี้', entry.id) +
        iconButton('delete-debt', 'trash', 'ลบรายการหนี้', entry.id);
    } else if (full && !entry.linked) {
      actions = iconButton('edit-transaction', 'edit', 'แก้ไขรายการ', entry.id) +
        iconButton('delete-transaction', 'trash', 'ลบรายการ', entry.id);
    } else if (full && entry.linked) {
      actions = button(Number(entry.linked) === 2 ? 'show-linked-pending' : 'show-linked-debt', Number(entry.linked) === 2 ? 'ดูแผนชำระ' : 'ดูรายการหนี้', 'secondary', ' data-id="' + escapeText(entry.id) + '"');
    }
    return '<li class="item' + (actions ? ' has-actions' : '') + '"><span class="row-icon ' + tone + '">' +
      icon(debt ? 'calendar' : entry.kind) + '</span><div><div class="item-title">' + escapeText(entry.title) +
      '</div><div class="item-meta">' + (debt ? 'ครบกำหนด ' : '') + dateLabel + ' · ' + escapeText(categoryLabel(entry.category)) + '</div>' +
      (entry.budgetMonth && (entry.kind === 'income' || entry.budgetMonth !== entry.date.slice(0, 7)) ? '<div class="item-meta">งบสำหรับ ' + shortMonth.format(monthDate(entry.budgetMonth)) + '</div>' : '') +
      (entry.card ? '<div class="item-meta">บัตร: ' + escapeText(entry.card) + '</div>' : '') +
      (entry.paymentMethod ? '<div class="item-meta">วิธีชำระ: ' + ({ cash: 'เงินสด', qr: 'สแกนชำระ', transfer: 'โอนเงิน', card: 'บัตรเครดิต' }[entry.paymentMethod] || '') + '</div>' : '') +
      (entry.purchasedOn ? '<div class="item-meta">วันที่ทำรายการ ' + shortDate.format(new Date(entry.purchasedOn + 'T00:00:00Z')) + '</div>' : '') +
      (debt && entry.scheduleType ? '<div class="item-meta">' + (entry.scheduleType === 'installment' ? 'ผ่อนชำระ งวดที่ ' + entry.installmentNo + '/' + entry.installmentTotal : 'รายการรายเดือน') + '</div>' : '') +
      status + (entry.note && full ? '<div class="item-note">' + escapeText(entry.note) + '</div>' : '') +
      '</div><div class="item-amount ' + tone + '">' +
      (entry.kind === 'income' ? '+' : entry.kind === 'expense' ? '−' : '') + money(entry.amount) +
      '</div><div class="item-actions">' + actions + '</div></li>';
  }).join('') + '</ul>';
}

function panelHeading(title, subtitle, action) {
  return '<div class="panel-head"><div><h2>' + title + '</h2>' + (subtitle ? '<p>' + subtitle + '</p>' : '') +
    '</div>' + (action || '') + '</div>';
}

function debtStrip(debts) {
  return '<div class="debt-strip"><div><span>ยอดคงค้างชำระ</span><strong>' + money(total(debts)) +
    '</strong><span>' + debts.length + ' รายการ</span></div><div class="strip-icon">' + icon('calendar') + '</div></div>';
}

function renderSpending(expenses, budgetView = false) {
  const sum = total(expenses);
  if (!sum) return '<section class="panel spending-panel">' + panelHeading('สัดส่วนรายจ่ายตามหมวดหมู่', longMonth.format(monthDate(state.month))) +
    empty('expense', 'ยังไม่มีรายจ่ายในเดือนที่เลือก', 'ระบบจะแสดงสัดส่วนแต่ละหมวดเมื่อมีการบันทึกรายจ่าย') + '</section>';
  const groups = new Map();
  for (const entry of expenses) {
    const group = groups.get(entry.category) || { category: entry.category, amount: 0, count: 0 };
    group.amount += entry.amount; group.count++; groups.set(entry.category, group);
  }
  const rows = [...groups.values()].sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category, 'th'));
  // Distribute rounding in tenths of a percent, so the displayed total is exactly 100.0%.
  const shares = rows.map((row, index) => ({ index, value: Math.floor(row.amount * 1000 / sum), remainder: (row.amount * 1000) % sum }));
  const remaining = 1000 - shares.reduce((n, s) => n + s.value, 0);
  [...shares].sort((a, b) => b.remainder - a.remainder || a.index - b.index).slice(0, remaining).forEach(s => s.value++);
  const percent = value => (value / 10).toLocaleString('th-TH', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  return '<section class="panel spending-panel">' + panelHeading('สัดส่วนรายจ่ายตามหมวดหมู่', longMonth.format(monthDate(state.month)) + ' · รายจ่ายรวม ' + money(sum)) +
    '<p class="spending-insight">หมวดรายจ่ายสูงสุด: <strong>' + escapeText(categoryLabel(rows[0].category)) + '</strong> คิดเป็น <strong>' + percent(shares[0].value) + '</strong></p>' +
    '<ol class="spending-list">' + rows.map((row, index) => '<li><div class="spending-heading"><span>' + escapeText(categoryLabel(row.category)) +
      '</span><strong>' + money(row.amount) + '</strong><b>' + percent(shares[index].value) + '</b></div><progress max="1000" value="' + shares[index].value +
      '" aria-label="' + escapeText(categoryLabel(row.category)) + ' ' + percent(shares[index].value) + '"></progress><small>' + row.count + ' รายการ</small></li>').join('') +
    '</ol><p class="item-note">' + (budgetView ? 'คำนวณจากยอดจ่ายจริงในงบเดือนที่เลือก แม้วันที่จ่ายจริงอยู่คนละเดือน ไม่รวมรายรับและยอดที่ยังรอชำระ' : 'คำนวณจากยอดจ่ายจริงตามวันที่ชำระในเดือนที่เลือก รวมการชำระหนี้ส่วนบุคคล ไม่รวมรายรับและหนี้ที่ยังไม่ชำระ') + ' โดยปรับเศษทศนิยมให้รวมเป็น 100%</p></section>';
}

function renderOverview(transactions, debts, income, expense, overdue) {
  const budget = state.data.budget;
  if (!budget) return '<section class="panel"><p>ไม่สามารถโหลดงบประมาณได้ กรุณาโหลดข้อมูลอีกครั้ง</p></section>';
  const unpaid = debts.filter(debt => !debt.paidOn);
  const activity = [...budget.incomes, ...budget.spending].sort((a, b) => b.date.localeCompare(a.date));
  const assigned = new Map();
  for (const entry of transactions.filter(e => e.kind === 'income' && e.budgetMonth !== state.month)) assigned.set(entry.budgetMonth, (assigned.get(entry.budgetMonth) || 0) + entry.amount);
  const allocationHint = assigned.size ? '<section class="budget-allocation-notice"><p>รายรับที่รับจริงในเดือนนี้ มีการจัดไว้ใช้อีกเดือนหนึ่ง</p><div>' + [...assigned].map(([month, amount]) => '<button type="button" class="button secondary" data-action="go-budget" data-id="' + month + '">ดูงบ ' + shortMonth.format(monthDate(month)) + ' · ' + money(amount) + '</button>').join('') + '</div></section>' : '';
  return allocationHint + '<div class="dashboard-top"><section class="hero"><span class="hero-icon">' + icon('wallet') +
    '</span><h2 class="hero-name">' + (budget.available < 0 ? 'เงินไม่พอกันบิล ขาดอีก' : 'เงินเหลือหลังกันบิล') + '</h2><div class="hero-value">' + money(Math.abs(budget.available)) +
    '</div><span class="period-label">' + icon('calendar') + 'เงินรอบเดือน ' + longMonth.format(monthDate(state.month)) +
    '</span><p class="budget-hero-note">' + (budget.foodAllowance ? 'ยอดนี้รวมงบอาหารที่เหลือ แยกจากเงินใช้เรื่องอื่นให้แล้ว' : 'หักเงินที่จ่ายแล้ว และกันบิลที่ยังรอชำระแล้ว') + '</p></section><div class="summary-pair">' + (budget.foodAllowance ? stat('income', 'ในยอดนี้ เป็นงบอาหารที่เหลือ', budget.foodRemaining) + stat('balance', budget.freeAvailable < 0 ? 'เงินเรื่องอื่นขาดอีก' : 'ใช้เรื่องอื่นได้อีก', Math.abs(budget.freeAvailable)) : stat('income', 'เงินที่ยังไม่จ่ายออก', budget.cashRemaining) + stat('expense', 'กันไว้รอชำระบิล', budget.debtReserved + budget.plannedReserved)) + '</div></div>' + budgetUI.food(budget) + budgetUI.summary(budget) +
    '<div class="dashboard-bottom"><section class="panel">' +
    panelHeading('รายการในงบเดือนนี้', 'วันที่แสดงคือวันที่รับหรือจ่ายเงินจริง', button('add-income', 'เพิ่มรายรับ', 'secondary')) +
    (activity.length ? renderRows(activity.slice(0, 8), false, true) :
      empty('receipt', 'ยังไม่มีรายรับรายจ่ายในงบเดือนนี้', 'เพิ่มรายรับ หรือแก้ไขรายรับเดิมเพื่อจัดเงินมาใช้เดือนนี้', button('go-transactions', 'ดูรายรับรายจ่ายตามวันที่จริง'))) +
    '</section><section class="panel debt-panel">' + panelHeading('บิลที่กันเงินรอบนี้ไว้ชำระ',
      longMonth.format(monthDate(budget.billMonth)), button('go-debts', 'ดูรายการหนี้', 'secondary')) +
    debtStrip(unpaid) + (debts.length ? renderRows(debts.slice(0, 4), true) :
      empty('calendar', 'ยังไม่มีหนี้ครบกำหนดในเดือนนี้', '', button('add-debt', 'เพิ่มรายการหนี้'))) +
    '<div class="list-tools"><button type="button" class="button secondary" data-action="go-pending-bills">ดูรายการรอชำระ</button>' +
    (overdue.length ? button('go-overdue', 'หนี้เกินกำหนด ' + overdue.length + ' รายการ', 'secondary') : '') + '</div></section></div>' +
    '<p class="item-note budget-report-note">หน้ารายรับรายจ่ายยังสรุปตามวันที่เงินจริงเข้าออก ส่วนหน้านี้สรุปตามเดือนงบประมาณที่จัดสรรไว้ รายการชำระหนี้และแผนรอชำระเลือกเงินก้อนที่ใช้จ่ายได้ โดยยังเก็บวันที่จริงและวันครบกำหนดไว้</p>' + renderSpending(budget.spending, true);
}

function financeTabs(active) {
  return '<nav class="finance-tabs" aria-label="เมนูการเงิน">' + [['transactions', 'รายรับรายจ่าย'], ['pending', 'รายการรอชำระ']].map(([key, label]) => '<a href="#' + key + '"' + (active === key ? ' aria-current="page"' : '') + '>' + label + '</a>').join('') + '</nav>';
}

function renderTransactions(transactions, income, expense) {
  const list = state.filter === 'all' ? transactions : transactions.filter(entry => entry.kind === state.filter);
  const filters = [['all', 'ทั้งหมด'], ['income', 'รายรับ'], ['expense', 'รายจ่าย']];
  return '<div class="single-stack"><div class="summary-pair three">' +
    stat('income', 'เงินเข้าตามวันที่จริง', total(income), income.length) + stat('expense', 'เงินออกตามวันที่จริง', total(expense), expense.length) +
    stat('balance', 'ส่วนต่าง ยังไม่กันบิล', total(income) - total(expense)) + '</div><div class="cash-report-note"><p>ส่วนต่างหน้านี้ยังไม่หักบิลรอชำระและงบอาหารที่กันไว้</p>' + button('go-active-budget', 'ดูเงินใช้ได้หลังกันบิล', 'secondary') + '</div>' + renderSpending(expense) + '<section class="panel">' +
    panelHeading('รายการประจำเดือน', longMonth.format(monthDate(state.month))) +
    '<div class="list-tools" aria-label="กรองตามประเภทรายการ">' + filters.map(([key, label]) =>
      '<button type="button" aria-pressed="' + (key === state.filter) + '" data-action="filter" data-id="' + key + '">' +
      label + '</button>').join('') + '</div>' +
    (list.length ? renderRows(list, false, true) :
      empty('receipt', 'ไม่พบรายการตามเงื่อนไขที่เลือก', '', button(state.filter === 'income' ? 'add-income' : 'add-transaction', 'เพิ่มรายการ'))) +
    '</section></div>';
}

function renderDebts(debts, overdue) {
  const unpaid = debts.filter(debt => !debt.paidOn);
  const paid = debts.filter(debt => debt.paidOn);
  const monthlyIds = new Set(debts.map(debt => debt.id));
  const otherOverdue = overdue.filter(debt => !monthlyIds.has(debt.id));
  return '<div class="single-stack">' + debtSettings.render() + '<section class="panel">' +
    panelHeading('หนี้ครบกำหนด', longMonth.format(monthDate(state.dueMonth))) +
    debtStrip(unpaid) +
    (paid.length ? '<p class="period-label">' + icon('check') + 'ชำระแล้ว ' + paid.length + ' รายการ · ' + money(total(paid)) + '</p>' : '') +
    (debts.length ? renderRows(debts, true, true) :
      empty('calendar', 'ยังไม่มีหนี้ครบกำหนดในเดือนที่เลือก', '', button('add-debt', 'เพิ่มรายการหนี้'))) + '</section>' +
    (otherOverdue.length ? '<section class="panel overdue-panel" id="overdue-panel">' +
      panelHeading('หนี้เกินกำหนดจากเดือนก่อนหน้า', 'ยอดค้าง ' + money(total(otherOverdue))) +
      renderRows(otherOverdue, true, true) + '</section>' : '') + '</div>';
}

function selectedMonth() {
  return state.tab === 'debts' ? state.dueMonth : state.month;
}

function updateHeader() {
  const tab = state.tab;
  const month = selectedMonth();
  $('page-title').textContent = tabs[tab][0];
  $('page-subtitle').textContent = tabs[tab][1];
  $('add-label').textContent = tab === 'pending' ? 'วางแผนชำระ' : tab === 'debts' ? 'เพิ่มรายการหนี้' : 'เพิ่มรายการ';
  document.querySelector('.month-picker').hidden = ['household', 'plans'].includes(tab);
  $('add-entry').hidden = ['household', 'plans'].includes(tab);
  $('month-label').textContent = (tab === 'overview' ? 'รอบ ' : '') + shortMonth.format(monthDate(month));
  $('month-field').setAttribute('aria-label', 'เลือกเดือน ' + longMonth.format(monthDate(month)));
  $('previous-month').disabled = month <= '2000-01';
  $('following-month').disabled = month >= '2099-12';
  for (const link of document.querySelectorAll('[data-tab]')) {
    if (link.dataset.tab === tab || (tab === 'pending' && link.dataset.tab === 'transactions')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function render() {
  updateHeader();
  content.setAttribute('aria-busy', String(state.loading));
  if (!state.data) {
    content.innerHTML = state.loading ? '<div class="loading"><span></span>กำลังโหลดข้อมูลการเงิน</div>' : '';
    return;
  }
  const { transactions, debts, overdue } = state.data;
  const income = transactions.filter(entry => entry.kind === 'income');
  const expense = transactions.filter(entry => entry.kind === 'expense');
  if (state.tab === 'debts') content.innerHTML = renderDebts(debts, overdue);
  else if (state.tab === 'transactions') content.innerHTML = financeTabs('transactions') + renderTransactions(transactions, income, expense);
  else content.innerHTML = renderOverview(transactions, debts, income, expense, overdue);
}

async function api(path, method = 'GET', data) {
  const options = { method, headers: { Accept: 'application/json' }, redirect: 'error' };
  Object.assign(options.headers, await window.banmeawAuth.headers());
  if (data) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error('ไม่สามารถเชื่อมต่อได้ กรุณาดำเนินการอีกครั้ง');
  }
  const result = await response.json().catch(() => null);
  if (response.status === 401) window.banmeawAuth.expired();
  if (!response.ok || !result) throw new Error(result?.error || 'ไม่สามารถโหลดข้อมูลการเงินได้ กรุณาโหลดหน้าใหม่');
  return result;
}

function showNotice(message) {
  $('notice-text').textContent = message;
  $('notice').hidden = !message;
}

async function refresh() {
  const sequence = ++requestSequence;
  if (state.tab === 'pending') {
    showNotice(''); updateHeader(); return pending.refresh();
  }
  if (state.tab === 'plans') {
    showNotice(''); updateHeader(); return plans.refresh();
  }
  if (state.tab === 'household') {
    showNotice('');
    updateHeader();
    return household.refresh();
  }
  state.loading = true;
  state.data = null;
  showNotice('');
  render();
  const due = state.tab === 'overview' ? state.month : state.dueMonth;
  try {
    const result = await api('/api/ledger?' + new URLSearchParams({ month: state.month, due, budget: state.tab === 'overview' ? '1' : '0' }));
    if (sequence === requestSequence) {
      state.activeBudgetMonth = result.activeBudgetMonth || state.month;
      if (state.tab === 'overview' && !state.initialBudgetChosen) {
        state.initialBudgetChosen = true;
        if (state.month === today().slice(0, 7) && state.activeBudgetMonth !== state.month) { state.month = state.activeBudgetMonth; return refresh(); }
      }
      state.data = result;
    }
  } catch (error) {
    if (sequence === requestSequence) showNotice(error.message);
  } finally {
    if (sequence === requestSequence) {
      state.loading = false;
      render();
    }
  }
}

function changeMonth(month) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return;
  if (state.tab === 'debts') state.dueMonth = month;
  else state.month = month;
  refresh();
}

function navigate(tab) {
  if (location.hash !== '#' + tab) {
    history.pushState(null, '', '#' + tab);
    window.scrollTo(0, 0);
  }
  if (tab === 'overview' && state.tab !== 'overview') state.month = state.activeBudgetMonth;
  state.tab = tab;
  return refresh();
}

function matchLocation() {
  const requested = location.hash.slice(1);
  const tab = Object.hasOwn(tabs, requested) ? requested : 'overview';
  return navigate(tab);
}

function showToast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200);
}

function showFormError(id, message = '') {
  $(id).textContent = message;
  $(id).hidden = !message;
}

function defaultDate(type) {
  const now = today();
  if (type === 'income' || (type === 'expense' && state.tab === 'overview')) return now;
  if (type === 'debt' && state.tab === 'overview') return (state.data?.budget?.billMonth || state.month) + '-01';
  if (type === 'debt') {
    return (state.tab === 'debts' ? state.dueMonth : shiftMonth(state.month, 1)) + '-01';
  }
  return state.month === now.slice(0, 7) ? now : state.month + '-01';
}

function refreshEntryFields(type, category) {
  const debt = type === 'debt';
  $('entry-card-field').hidden = !debt;
  $('entry-card').disabled = !debt;
  $('amount-label').textContent = debt ? 'ยอดชำระประจำงวด (฿)' : 'จำนวนเงิน (฿)';
  $('date-label').textContent = debt ? 'วันครบกำหนด' : 'วันที่ทำรายการ';
  $('entry-title').placeholder = debt ? 'เช่น ค่างวดยานพาหนะ' : type === 'income' ? 'เช่น เงินเดือน' : 'เช่น ค่าอาหาร';
  const select = $('entry-category');
  const available = categories[type].includes(category) || !category ? categories[type] : [...categories[type], category];
  select.replaceChildren(...available.map(label => new Option(categoryLabel(label), label)));
  if (category) select.value = category;
  debtSettings.setVisible(debt);
}

function openEntry(type, entry = null) {
  entryForm.reset();
  formEntry = entry;
  formType = type;
  showFormError('entry-error');
  $('dialog-title').textContent = entry ? (type === 'debt' ? 'แก้ไขรายการหนี้' : 'แก้ไขรายการ') :
    (type === 'debt' ? 'เพิ่มภาระหนี้สิน' : 'เพิ่มรายการ');
  $('entry-types').hidden = type === 'debt';
  entryForm.elements.type.value = type;
  $('entry-title').value = entry?.title || '';
  $('entry-amount').value = entry ? (entry.amount / 100).toFixed(2) : '';
  $('entry-date').value = entry?.date || defaultDate(type);
  $('entry-note').value = entry?.note || '';
  $('entry-card').value = entry?.card || '';
  const knownCards = [...new Set([...(state.data?.debts || []), ...(state.data?.overdue || []), ...(state.data?.transactions || [])].map(row => row.card).filter(Boolean))];
  $('known-cards').replaceChildren(...knownCards.map(card => new Option(card, card)));
  refreshEntryFields(type, entry?.category);
  debtSettings.populate(entry);
  budgetUI.populate(entry);
  entryDialog.showModal();
  if (type === 'expense' && !entry) entryForm.querySelector('[name="paymentMethod"]:checked')?.focus();
  else $('entry-title').focus();
}

function openAction(action, entry) {
  const text = {
    'pay-debt': ['บันทึกการชำระ', 'บันทึก “' + entry.title + '” ' + money(entry.amount) + ' เป็นรายจ่ายตามวันที่ชำระ', 'ยืนยันการชำระ'],
    'undo-debt': ['ยกเลิกการชำระ', 'ยอดหนี้ “' + entry.title + '” จะกลับสู่สถานะค้างชำระ และระบบจะยกเลิกรายจ่ายที่เกี่ยวข้อง', 'ยืนยันการยกเลิก'],
    'delete-debt': ['ลบรายการหนี้', 'ลบ “' + entry.title + '” ออกจากรายการหนี้หรือไม่', 'ลบรายการหนี้'],
    'delete-transaction': ['ลบรายการ', 'ลบ “' + entry.title + '” ออกจากรายรับรายจ่ายหรือไม่', 'ลบรายการ']
  }[action];
  formAction = { action, entry };
  $('action-title').textContent = text[0];
  $('action-text').textContent = text[1];
  $('action-submit').textContent = text[2];
  $('action-submit').className = 'button ' + (action.startsWith('delete') ? 'danger' : 'primary');
  const paying = action === 'pay-debt';
  $('payment-date-field').hidden = !paying;
  $('payment-date').required = paying;
  $('payment-date').value = paying ? today() : '';
  $('payment-date').max = today();
  $('payment-budget-field').hidden = !paying;
  $('payment-budget-month').disabled = !paying;
  $('payment-budget-month').required = paying;
  $('payment-budget-month').value = state.activeBudgetMonth;
  if (paying) $('action-text').textContent += ' · งวดครบกำหนด ' + shortDate.format(new Date(entry.date + 'T00:00:00Z'));
  showFormError('action-error');
  actionDialog.showModal();
  if (paying) $('payment-date').focus();
}

async function submitForm(form, errorId, perform) {
  if (form.dataset.busy) return;
  form.dataset.busy = 'true';
  const controls = [...form.querySelectorAll('button')];
  controls.forEach(control => { control.disabled = true; });
  showFormError(errorId);
  try {
    await perform();
  } catch (error) {
    showFormError(errorId, error.message);
  } finally {
    delete form.dataset.busy;
    controls.forEach(control => { control.disabled = false; });
  }
}

for (const node of document.querySelectorAll('[data-icon]')) node.innerHTML = icon(node.dataset.icon);
for (const node of document.querySelectorAll('.close-dialog')) {
  node.addEventListener('click', () => node.closest('dialog').close());
}
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('cancel', event => {
    if (dialog.querySelector('form')?.dataset.busy) event.preventDefault();
  });
}
$('add-entry').addEventListener('click', () => state.tab === 'pending' ? pending.add() : openEntry(state.tab === 'debts' ? 'debt' : 'expense'));
$('retry').addEventListener('click', refresh);
$('previous-month').addEventListener('click', () => changeMonth(shiftMonth(selectedMonth(), -1)));
$('following-month').addEventListener('click', () => changeMonth(shiftMonth(selectedMonth(), 1)));
$('choose-month').replaceChildren(...months.map((month, index) => new Option(month, String(index + 1).padStart(2, '0'))));
$('month-field').addEventListener('click', () => {
  const [year, month] = selectedMonth().split('-');
  $('choose-month').value = month;
  $('choose-year').value = Number(year) + 543;
  monthDialog.showModal();
});
$('month-form').addEventListener('submit', event => {
  event.preventDefault();
  changeMonth((Number($('choose-year').value) - 543) + '-' + $('choose-month').value);
  monthDialog.close();
});
$('jump-current').addEventListener('click', () => {
  changeMonth(today().slice(0, 7));
  monthDialog.close();
});
$('jump-next').addEventListener('click', () => {
  changeMonth(shiftMonth(today().slice(0, 7), 1));
  monthDialog.close();
});

entryForm.addEventListener('change', event => {
  if (event.target.name !== 'type') return;
  const nextType = event.target.value;
  const dateField = $('entry-date');
  if (!formEntry && ((formType === 'debt') !== (nextType === 'debt') || dateField.value === defaultDate(formType))) dateField.value = defaultDate(nextType);
  formType = nextType;
  refreshEntryFields(nextType, '');
  debtSettings.populate(formEntry);
  budgetUI.populate(formEntry);
});
entryForm.addEventListener('submit', event => {
  event.preventDefault();
  submitForm(entryForm, 'entry-error', async () => {
    const type = entryForm.elements.type.value;
    const collection = type === 'debt' ? 'debts' : 'transactions';
    const id = formEntry?.id;
    const date = $('entry-date').value;
    const payload = {
      kind: type,
      title: $('entry-title').value.trim(),
      amount: inputAmount($('entry-amount').value),
      category: $('entry-category').value,
      note: $('entry-note').value.trim(),
      card: type === 'debt' ? $('entry-card').value.trim() : '',
      date
    };
    if (type === 'debt' || type === 'expense') Object.assign(payload, debtSettings.payload());
    if (type !== 'debt') Object.assign(payload, budgetUI.payload());
    if (!payload.title) throw new Error('กรุณาระบุชื่อรายการ');
    if (!payload.amount) throw new Error('กรุณาระบุจำนวนเงินมากกว่า 0 และใช้ทศนิยมได้ไม่เกิน 2 ตำแหน่ง');

    const saved = await api('/api/' + collection + (id ? '/' + id : ''), id ? 'PUT' : 'POST', payload);
    entryDialog.close();
    if (saved.debt) {
      showToast('บันทึกเป็นหนี้บัตรสำเร็จ');
      state.dueMonth = saved.dueDate.slice(0, 7);
      await navigate('debts'); return;
    }
    showToast('บันทึกรายการสำเร็จ');
    const month = date.slice(0, 7);
    if (type === 'debt') {
      state.dueMonth = month;
      if (state.tab !== 'debts' && month !== (state.tab === 'overview' ? state.data?.budget?.billMonth || state.month : shiftMonth(state.month, 1))) {
        await navigate('debts');
        return;
      }
    } else {
      state.month = state.tab === 'overview' ? payload.budgetMonth || month : month;
      state.filter = 'all';
    }
    await refresh();
  });
});

actionForm.addEventListener('submit', event => {
  event.preventDefault();
  submitForm(actionForm, 'action-error', async () => {
    const { action, entry } = formAction;
    const debt = action.endsWith('-debt');
    const base = '/api/' + (debt ? 'debts' : 'transactions') + '/' + entry.id;
    if (action === 'pay-debt') await api(base + '/payment', 'PUT', { date: $('payment-date').value, budgetMonth: $('payment-budget-month').value });
    else if (action === 'undo-debt') await api(base + '/payment', 'DELETE');
    else await api(base, 'DELETE');
    actionDialog.close();
    showToast({
      'pay-debt': 'บันทึกการชำระหนี้และรายจ่ายสำเร็จ',
      'undo-debt': 'ยกเลิกการชำระสำเร็จ',
      'delete-debt': 'ลบรายการหนี้สำเร็จ',
      'delete-transaction': 'ลบรายการสำเร็จ'
    }[action]);
    await refresh();
  });
});

content.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const { action, id } = target.dataset;
  if (action === 'go-active-budget') { state.month = state.activeBudgetMonth; return navigate('overview'); }
  if (action === 'go-pending-bills') { state.month = state.data.budget.billMonth; return navigate('pending'); }
  if (action === 'budget-bills') return budgetUI.openBills();
  if (action === 'budget-food') return budgetUI.openFood();
  if (action === 'budget-opening') return budgetUI.openOpening();
  if (action === 'go-budget') return changeMonth(id);
  if (action === 'filter') {
    state.filter = id;
    render();
    content.querySelector('[data-action="filter"][data-id="' + id + '"]')?.focus();
    return;
  }
  if (action === 'go-transactions') {
    state.filter = 'all';
    return navigate('transactions');
  }
  if (action === 'go-debts' || action === 'go-overdue') {
    state.dueMonth = state.tab === 'overview' ? state.data.budget.billMonth : shiftMonth(state.month, 1);
    await navigate('debts');
    if (action === 'go-overdue') {
      const firstOverdue = content.querySelector('#overdue-panel, .badge.overdue');
      firstOverdue?.scrollIntoView({ block: 'nearest' });
    }
    return;
  }
  if (action === 'add-transaction') return openEntry('expense');
  if (action === 'add-income') return openEntry('income');
  if (action === 'add-debt') return openEntry('debt');
  const isDebt = action.endsWith('-debt') && action !== 'show-linked-debt';
  const entry = isDebt
    ? [...state.data.debts, ...state.data.overdue].find(record => record.id === id)
    : [...state.data.transactions, ...(state.data.budget?.incomes || []), ...(state.data.budget?.spending || [])].find(record => record.id === id);
  if (!entry) return;
  if (action === 'show-linked-pending') {
    pending.showPaid();
    state.month = entry.dueDate.slice(0, 7);
    return navigate('pending');
  }
  if (action === 'show-linked-debt') {
    state.dueMonth = entry.dueDate.slice(0, 7);
    return navigate('debts');
  }
  if (action.startsWith('edit-')) return openEntry(isDebt ? 'debt' : entry.kind, entry);
  openAction(action, entry);
});

for (const link of document.querySelectorAll('.brand, [data-tab]')) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(link.dataset.tab || 'overview');
  });
}
window.addEventListener('popstate', matchLocation);
window.addEventListener('hashchange', () => {
  if (location.hash.slice(1) !== state.tab) matchLocation();
});
const household = setupHousehold({
  content, isActive: () => state.tab === 'household',
  addShared: async scope => { await navigate('plans'); plans.addShared(scope); },
  api, escapeText, icon, money, inputAmount, today, shortDate, showToast, submitForm, showFormError
});
const plans = setupPlans({ content, isActive: () => state.tab === 'plans', api, escapeText, money, inputAmount, today, shortDate, showToast, submitForm, showFormError });
const pending = setupPending({ content, api, isActive: () => state.tab === 'pending', getMonth: () => state.month, financeTabs, escapeText, money, inputAmount, today, shortDate, categoryLabel, categories: categories.expense, submitForm, showToast });
$('payment-date-field').insertAdjacentHTML('afterend', '<div class="field" id="payment-budget-field" hidden><label for="payment-budget-month">หักจากเงินสำหรับเดือน</label><input id="payment-budget-month" type="month" min="2000-01" max="2099-12"><p class="item-note">เลือกเงินก้อนที่ใช้ชำระ วันครบกำหนดและวันที่จ่ายจริงไม่เปลี่ยน</p></div>');
const budgetUI = setupBudget({ api, getMonth: () => state.month, getBudget: () => state.data?.budget, refresh, money, inputAmount, submitForm, shortMonth, showToast, getDefaultMonth: () => entryForm.elements.type.value === 'income' && state.tab === 'overview' ? state.month : state.activeBudgetMonth });
const debtSettings = setupDebtSettings({ content, api, getData: () => state.data, refresh, escapeText, money, inputAmount, submitForm, showToast, showFormError });
matchLocation();
