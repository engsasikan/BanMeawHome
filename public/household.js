const unitsFormat = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 });
const byId = id => document.getElementById(id);
const stockMax = 999999;
const shortCode = code => code.toUpperCase().match(/.{5}/g).join('-');

function parseQuantity(value, optional = false) {
  const normalized = value.trim();
  if (!normalized && optional) return null;
  if (!/^\d{1,6}(?:\.\d{1,3})?$/.test(normalized)) {
    throw new Error('กรุณาระบุจำนวนด้วยตัวเลขและใช้ทศนิยมได้ไม่เกิน 3 ตำแหน่ง');
  }
  const [whole, fraction = ''] = normalized.split('.');
  const quantity = Number(whole) * 1000 + Number(fraction.padEnd(3, '0'));
  if (quantity > stockMax * 1000) throw new Error('จำนวนสูงสุดคือ 999,999');
  return quantity;
}

export function setupHousehold({
  content, isActive, api, escapeText, icon, money, inputAmount, today, shortDate,
  showToast, submitForm, showFormError
}) {
  const dialog = byId('house-dialog');
  const form = byId('house-form');
  let data;
  let view = 'splits';
  let search = '';
  let readId = 0;
  let perform;
  let invite;
  let actionBusy = false;

  const isLow = item => item.quantity === 0 || (item.lowAt !== null && item.quantity <= item.lowAt);
  const formatDate = date => shortDate.format(new Date(date + 'T00:00:00Z'));
  const formatUnits = value => unitsFormat.format(value / 1000);

  function button(action, label, style = 'subtle', item = null) {
    return '<button type="button" class="button ' + style + '" data-home-action="' + action + '"' +
      (item ? ' data-home-id="' + escapeText(item.id) + '"' : '') + '>' + label + '</button>';
  }

  function rowButton(action, name, label, item, disabled = false) {
    return '<button type="button" class="icon-button" data-home-action="' + action + '" data-home-id="' +
      escapeText(item.id) + '" title="' + label + '" aria-label="' + label + '"' +
      (disabled ? ' disabled' : '') + '>' + icon(name) + '</button>';
  }

  function blank(symbol, title, hint, action = '') {
    return '<div class="empty"><div class="empty-icon">' + icon(symbol) + '</div><h3>' + title +
      '</h3><p>' + hint + '</p>' + action + '</div>';
  }

  function renderSetup() {
    return '<section class="panel home-setup"><div class="home-setup-intro"><span class="home-setup-icon">' + icon('home') +
      '</span><h2>เริ่มต้นจัดการครัวเรือน</h2><p>จัดการภาระหนี้ร่วมและวัสดุคงเหลือร่วมกับสมาชิกในครัวเรือน</p></div>' +
      '<div class="home-setup-options"><div><h3>สร้างครัวเรือน</h3><p>ระบุชื่อครัวเรือนและสร้างรหัสเชิญสำหรับสมาชิก</p>' +
      button('create', 'สร้างครัวเรือน', 'primary') + '</div><div><h3>เข้าร่วมด้วยรหัสเชิญ</h3><p>ระบุรหัสเชิญที่ได้รับจากผู้ดูแลครัวเรือน</p>' +
      button('join', 'เข้าร่วมครัวเรือน', 'secondary') + '</div></div></section>';
  }

  function renderToolbar(home) {
    const partner = home.members.map(m => escapeText(m.name) + (m.id === home.userId ? ' (ตนเอง)' : '')).join(' · ');
    return '<section class="panel home-toolbar"><div class="home-identity"><span class="home-setup-icon">' + icon('home') +
      '</span><div><h2>' + escapeText(home.name) + '</h2><p>' + partner + '</p></div></div>' +
      '<div class="home-controls">' + button('refresh', icon('refresh') + 'ปรับปรุงข้อมูล', 'secondary') +
      (home.isOwner ? button('invite', 'เชิญสมาชิก') : '') + '<a class="button secondary" href="#plans">หนี้สินร่วม / ลูกหนี้</a></div></section>' +
      '<div class="home-tabs" role="group" aria-label="เมนูในบ้าน">' +
      ['splits', 'stock'].map(key => '<button type="button" data-home-action="tab" data-home-id="' + key +
      '" aria-pressed="' + (key === view) + '">' + (key === 'splits' ? icon('wallet') + 'แบ่งค่าใช้จ่าย' : icon('stock') + 'วัสดุคงเหลือภายในบ้าน') +
      '</button>').join('') + '</div>';
  }

  function renderSplits(home, splits) {
    if (home.members.length > 2) return '<section class="panel"><h2>จัดสรรภาระหนี้ร่วมสำหรับสมาชิก</h2><p>เลือกสมาชิก แบ่งยอดเท่ากันหรือกำหนดยอดรายบุคคล และระบุวันครบกำหนดในเมนูหนี้สินร่วม</p><a class="button primary" href="#plans">ดูหนี้สินร่วม</a>' + (splits.length ? '<p class="item-note">ระบบยังเก็บรักษารายการแบ่งค่าใช้จ่ายเดิมของสมาชิกสองคน</p>' : '') + '</section>';
    const partner = escapeText(home.otherName || '');
    const net = splits.reduce((sum, entry) =>
      entry.settledOn ? sum : sum + (entry.mine ? 1 : -1) * Math.floor(entry.amount / 2), 0);
    const summary = home.otherName ? '<div class="home-balance"><div><p>ยอดชำระคืนสุทธิ</p><strong>' +
      money(Math.abs(net)) + '</strong><p>' + (net > 0 ? partner + ' ต้องชำระคืนให้ท่าน' : net < 0 ? 'ท่านต้องชำระคืนให้ ' + partner : 'ไม่มียอดชำระคืนสุทธิ') +
      '</p></div><span class="home-balance-icon">' + icon('wallet') + '</span></div>' : '';

    const rows = splits.map(item => {
      const settled = Boolean(item.settledOn);
      const recipient = item.mine ? partner + ' ต้องชำระคืนให้ท่าน' : 'ท่านต้องชำระคืนให้ ' + partner;
      return '<li class="item has-actions home-row"><span class="row-icon">' + icon('receipt') + '</span><div>' +
        '<div class="item-title">' + escapeText(item.title) + '</div><div class="item-meta">' + formatDate(item.date) +
        ' · ' + (item.mine ? 'ชำระล่วงหน้าโดยท่าน' : partner + ' ชำระล่วงหน้า') + '</div><div class="item-meta">' +
        recipient + ' ' + money(Math.floor(item.amount / 2)) + '</div>' +
        (settled ? '<span class="badge paid">ชำระแล้ว ' + formatDate(item.settledOn) + '</span>' : '') +
        '</div><div class="item-amount">' + money(item.amount) + '</div><div class="item-actions">' +
        (settled ? button('reopen-split', 'คืนสถานะค้างชำระ', 'secondary', item) :
          button('settle-split', icon('check') + 'ชำระแล้ว', 'subtle', item) +
          rowButton('edit-split', 'edit', 'แก้ไขค่าใช้จ่ายร่วม', item) +
          rowButton('delete-split', 'trash', 'ลบค่าใช้จ่ายร่วม', item)) +
        '</div></li>';
    }).join('');

    const body = !home.otherName ? blank('users', 'รอสมาชิกเข้าร่วมครัวเรือน', 'เชิญสมาชิกเข้าร่วมครัวเรือนเพื่อเริ่มแบ่งค่าใช้จ่าย') :
      rows ? '<ul class="item-list">' + rows + '</ul>' :
        blank('receipt', 'ยังไม่มีค่าใช้จ่ายร่วม', 'เพิ่มรายการค่าใช้จ่ายร่วม เช่น ค่าเดินทางหรือค่าของใช้ภายในบ้าน');
    return '<section class="panel" id="house-panel"><div class="panel-head"><div><h2>แบ่งค่าใช้จ่าย</h2>' +
      '<p>แบ่งค่าใช้จ่ายเท่ากันระหว่างสมาชิกสองคน</p></div>' +
      (home.otherName ? button('add-split', icon('plus') + 'เพิ่มค่าใช้จ่าย', 'primary') : '') +
      '</div>' + summary + body + '</section>';
  }

  function stockRows(stock) {
    const query = search.trim().toLocaleLowerCase('th');
    const visible = query ? stock.filter(item =>
      (item.title + ' ' + (item.barcode || '')).toLocaleLowerCase('th').includes(query)) : stock;
    if (!visible.length) return stock.length
      ? blank('stock', 'ไม่พบวัสดุตามคำค้น', 'กรุณาค้นหาด้วยชื่อวัสดุหรือบาร์โค้ด')
      : blank('stock', 'ยังไม่มีรายการวัสดุคงเหลือ', 'เพิ่มรายการวัสดุ เช่น น้ำดื่ม อาหารสัตว์ หรือของใช้ภายในบ้าน');

    return '<ul class="item-list">' + visible.map(item => {
      const low = isLow(item);
      return '<li class="item has-actions home-row"><span class="row-icon">' + icon('stock') + '</span>' +
        '<div><div class="item-title">' + escapeText(item.title) + '</div>' +
        (item.barcode ? '<div class="item-meta">บาร์โค้ด ' + escapeText(item.barcode) + '</div>' : '') +
        (low ? '<span class="badge overdue">' + (item.quantity === 0 ? 'หมด' : 'ใกล้หมด') + '</span>' : '') +
        '</div><div class="item-amount stock-amount">' + formatUnits(item.quantity) + ' ' + escapeText(item.unit) +
        '</div><div class="item-actions stock-actions">' +
        rowButton('decrease-stock', 'minus', 'ลดวัสดุคงเหลือ 1 หน่วย', item, item.quantity < 1000) +
        rowButton('increase-stock', 'plus', 'เพิ่มวัสดุคงเหลือ 1 หน่วย', item, item.quantity > (stockMax - 1) * 1000) +
        rowButton('edit-stock', 'edit', 'แก้ไขวัสดุคงเหลือ', item) +
        rowButton('delete-stock', 'trash', 'ลบวัสดุคงเหลือ', item) +
        '</div></li>';
    }).join('') + '</ul>';
  }

  function renderStock(stock) {
    const low = stock.filter(isLow).length;
    return '<section class="panel" id="house-panel"><div class="panel-head"><div><h2>วัสดุคงเหลือภายในบ้าน</h2><p>' +
      stock.length + ' รายการ' + (low ? ' · ใกล้หมดหรือหมด ' + low + ' รายการ' : '') + '</p></div>' +
      button('add-stock', icon('plus') + 'เพิ่มวัสดุ', 'primary') + '</div>' +
      '<label class="sr-only" for="house-search">ค้นหาวัสดุคงเหลือ</label><input id="house-search" type="search" class="home-search" ' +
      'placeholder="ค้นหาชื่อหรือบาร์โค้ด" value="' + escapeText(search) + '">' +
      '<div id="house-stock-results">' + stockRows(stock) + '</div></section>';
  }

  function render() {
    if (!isActive() || !data) return;
    if (!data.home) {
      content.innerHTML = renderSetup();
      return;
    }
    const { home, splits, stock } = data;
    content.innerHTML = '<div class="single-stack">' + renderToolbar(home) +
      (view === 'stock' ? renderStock(stock) : renderSplits(home, splits)) + '</div>';
  }

  async function refresh({ quiet = false } = {}) {
    if (!isActive()) return;
    const read = ++readId;
    content.setAttribute('aria-busy', 'true');
    if (!quiet) content.innerHTML = '<div class="loading"><span></span>กำลังโหลดข้อมูลครัวเรือน</div>';
    try {
      const result = await api('/api/home');
      if (read !== readId) return;
      if (quiet && data && JSON.stringify(result) === JSON.stringify(data)) return;
      data = result;
      if (data.home?.otherName) invite = undefined;
      if (document.activeElement?.id === 'house-search') {
        byId('house-stock-results').innerHTML = stockRows(data.stock);
        return;
      }
      render();
    } catch (error) {
      if (read !== readId || !isActive()) return;
      if (quiet && data) showToast(error.message);
      else content.innerHTML = '<div class="notice" role="alert">' + escapeText(error.message) +
        button('refresh', 'ดำเนินการอีกครั้ง') + '</div>';
    } finally {
      if (read === readId && isActive()) content.setAttribute('aria-busy', 'false');
    }
  }

  function field(label, input, id) {
    return '<div class="field"><label for="' + id + '">' + label + '</label>' + input + '</div>';
  }

  function textField(id, label, value, placeholder, max, optional = false, inputmode = '') {
    return field(label, '<input id="' + id + '" value="' + escapeText(value) + '" placeholder="' +
      placeholder + '" maxlength="' + max + '"' + (optional ? '' : ' required') +
      (inputmode ? ' inputmode="' + inputmode + '"' : '') + '>', id);
  }

  function openDialog(title, fields, label, operation, danger = false) {
    byId('house-dialog-title').textContent = title;
    byId('house-fields').innerHTML = fields;
    byId('house-submit').textContent = label;
    byId('house-submit').hidden = !operation;
    byId('house-submit').className = 'button ' + (danger ? 'danger' : 'primary');
    showFormError('house-error');
    perform = operation;
    dialog.showModal();
    dialog.querySelector('input, select')?.focus();
  }

  function openSetup(join) {
    const fields = (join ? '' : textField('home-name', 'ชื่อครัวเรือน', 'ครัวเรือน', 'เช่น บ้านแมว', 60)) +
      textField('home-alias', 'ชื่อที่แสดงในครัวเรือน', '', 'ระบุชื่อที่ต้องการแสดง', 40) +
      (join ? textField('home-code', 'รหัสเชิญเข้าร่วม', '', 'วางรหัสที่ได้รับ', 40) : '');
    openDialog(join ? 'เข้าร่วมครัวเรือน' : 'สร้างครัวเรือน', fields, join ? 'เข้าร่วมครัวเรือน' : 'สร้างครัวเรือน', async () => {
      const alias = byId('home-alias').value;
      const payload = join ? { alias, code: byId('home-code').value } : { alias, name: byId('home-name').value };
      await api(join ? '/api/home/join' : '/api/home', 'POST', payload);
      return join ? 'เข้าร่วมครัวเรือนสำเร็จ' : 'สร้างครัวเรือนสำเร็จ';
    });
  }

  function showInvite() {
    const code = shortCode(invite.code);
    openDialog('รหัสเชิญเข้าร่วม',
      '<p class="action-text">แจ้งรหัสนี้แก่สมาชิกเพื่อเข้าร่วมผ่านเมนูครัวเรือน รหัสมีอายุ 3 วันและรองรับสมาชิกหลายคน การสร้างรหัสใหม่จะยกเลิกรหัสเดิม สมาชิกต้องสามารถเข้าสู่ระบบแอปพลิเคชันได้</p>' +
      field('รหัสเชิญเข้าร่วม', '<input id="active-invite" class="invite-code" readonly value="' + code + '">', 'active-invite') +
      '<div class="home-controls">' + button('copy-invite', 'คัดลอกรหัส') +
      button('rotate-invite', 'สร้างรหัสใหม่', 'secondary') + '</div>', '', null);
  }

  function openSplit(item) {
    const fields = textField('split-title', 'ชื่อรายการ', item?.title || '', 'เช่น ค่าน้ำมัน', 100) +
      '<div class="form-row">' +
      textField('split-amount', 'จำนวนเงินที่ชำระ (฿)', item ? (item.amount / 100).toFixed(2) : '', '0.00', 15, false, 'decimal') +
      field('วันที่ชำระเงิน', '<input id="split-date" type="date" min="2000-01-01" max="' + today() +
        '" value="' + (item?.date || today()) + '" required>', 'split-date') + '</div>' +
      field('ผู้ชำระเงินล่วงหน้า', '<select id="split-payer"><option value="me">ตนเอง</option><option value="other"' +
        (item && !item.mine ? ' selected' : '') + '>' + escapeText(data.home.otherName) + '</option></select>', 'split-payer');
    openDialog(item ? 'แก้ไขค่าใช้จ่ายร่วม' : 'เพิ่มค่าใช้จ่ายร่วม', fields, 'บันทึก', async () => {
      const amount = inputAmount(byId('split-amount').value);
      if (amount < 2) throw new Error('กรุณาระบุยอดตั้งแต่ 0.02 บาท ใช้ทศนิยมได้ไม่เกิน 2 ตำแหน่ง');
      await api('/api/home/splits' + (item ? '/' + item.id : ''), item ? 'PUT' : 'POST', {
        title: byId('split-title').value, amount, payer: byId('split-payer').value,
        date: byId('split-date').value, revision: item?.revision
      });
      return 'บันทึกค่าใช้จ่ายร่วมสำเร็จ';
    });
  }

  function openStock(item) {
    const fields = textField('stock-title', 'ชื่อวัสดุ', item?.title || '', 'เช่น น้ำดื่ม', 100) +
      '<div class="form-row">' +
      textField('stock-quantity', 'จำนวนคงเหลือ', item ? item.quantity / 1000 : '', '0', 10, false, 'decimal') +
      textField('stock-unit', 'หน่วย', item?.unit || '', 'เช่น ขวด', 30) + '</div>' +
      textField('stock-low', 'แจ้งเตือนเมื่อคงเหลือไม่เกิน (ไม่บังคับ)',
        item?.lowAt == null ? '' : item.lowAt / 1000, 'เช่น 2', 10, true, 'decimal') +
      textField('stock-barcode', 'บาร์โค้ด (ไม่บังคับ)', item?.barcode || '', 'พิมพ์หรือวางบาร์โค้ด', 40, true);
    openDialog(item ? 'แก้ไขวัสดุคงเหลือ' : 'เพิ่มรายการวัสดุ', fields, 'บันทึก', async () => {
      await api('/api/home/stock' + (item ? '/' + item.id : ''), item ? 'PUT' : 'POST', {
        title: byId('stock-title').value, unit: byId('stock-unit').value, barcode: byId('stock-barcode').value.trim(),
        quantity: parseQuantity(byId('stock-quantity').value),
        lowAt: parseQuantity(byId('stock-low').value, true), revision: item?.revision
      });
      if (!item) search = '';
      return 'บันทึกวัสดุคงเหลือสำเร็จ';
    });
  }

  function confirmChange(action, item) {
    const name = escapeText(item.title);
    const stock = action === 'delete-stock';
    const removing = action.startsWith('delete');
    const [title, description, label] = removing
      ? ['ลบรายการ', 'ลบ “' + name + '” ออกจาก' + (stock ? 'วัสดุคงเหลือภายในบ้าน' : 'ค่าใช้จ่ายร่วม') + 'หรือไม่', 'ลบ']
      : action === 'settle-split'
        ? ['บันทึกการชำระคืน', 'ยืนยันการชำระคืนค่าใช้จ่ายร่วมสำหรับ “' + name + '” แล้ว', 'ยืนยัน']
        : ['คืนสถานะค้างชำระ', 'คืน “' + name + '” เป็นยอดค้างชำระคืน', 'คืนสถานะ'];
    openDialog(title, '<p class="action-text">' + description + '</p>', label, async () => {
      const base = '/api/home/' + (stock ? 'stock' : 'splits') + '/' + item.id;
      const payload = { revision: item.revision };
      if (removing) await api(base, 'DELETE', payload);
      else if (action === 'settle-split') await api(base + '/settle', 'PUT', payload);
      else await api(base + '/reopen', 'POST', payload);
      return removing ? 'ลบรายการสำเร็จ' : 'ปรับปรุงสถานะสำเร็จ';
    }, removing);
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!perform) return;
    submitForm(form, 'house-error', async () => {
      const message = await perform();
      dialog.close();
      showToast(message);
      await refresh();
    });
  });

  async function makeInvite(control) {
    if (invite?.expires > Date.now() && !dialog.open) {
      showInvite();
      return;
    }
    control.disabled = true;
    try {
      invite = await api('/api/home/invite', 'POST', {});
      if (dialog.open) dialog.close();
      if (isActive()) showInvite();
    } catch (error) {
      if (dialog.open) showFormError('house-error', error.message);
      else showToast(error.message);
    } finally {
      control.disabled = false;
    }
  }

  dialog.addEventListener('click', async event => {
    const control = event.target.closest('[data-home-action]');
    if (!control) return;
    if (control.dataset.homeAction === 'rotate-invite') return makeInvite(control);
    if (control.dataset.homeAction === 'copy-invite') {
      const input = byId('active-invite');
      try {
        await navigator.clipboard.writeText(input.value);
        showToast('คัดลอกรหัสสำเร็จ');
      } catch {
        input.focus();
        input.select();
      }
    }
  });

  async function adjustStock(control, item, delta) {
    if (actionBusy) return;
    actionBusy = true;
    control.disabled = true;
    try {
      await api('/api/home/stock/' + item.id + '/adjust', 'POST', { delta });
      await refresh({ quiet: true });
    } catch (error) {
      showToast(error.message);
      await refresh({ quiet: true });
    } finally {
      actionBusy = false;
      control.disabled = false;
    }
  }

  content.addEventListener('click', event => {
    const control = event.target.closest('[data-home-action]');
    if (!control || !isActive()) return;
    const { homeAction: action, homeId: id } = control.dataset;
    if (action === 'refresh') return refresh();
    if (action === 'create' || action === 'join') return openSetup(action === 'join');
    if (action === 'invite') return makeInvite(control);
    if (action === 'tab') {
      view = id;
      render();
      content.querySelector('[data-home-action="tab"][data-home-id="' + id + '"]')?.focus();
      return;
    }
    if (action === 'add-stock') return openStock();
    if (action === 'add-split') return openSplit();
    const stock = action.endsWith('-stock');
    const item = (stock ? data?.stock : data?.splits)?.find(entry => entry.id === id);
    if (!item) return;
    if (action === 'edit-stock') return openStock(item);
    if (action === 'edit-split') return openSplit(item);
    if (action === 'increase-stock' || action === 'decrease-stock') {
      return adjustStock(control, item, action === 'increase-stock' ? 1000 : -1000);
    }
    confirmChange(action, item);
  });

  content.addEventListener('input', event => {
    if (event.target.id !== 'house-search') return;
    search = event.target.value;
    byId('house-stock-results').innerHTML = stockRows(data.stock);
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isActive()) refresh({ quiet: true });
  });
  const syncInterval = 20_000;
  setInterval(() => {
    if (!document.hidden && isActive() && data?.home) refresh({ quiet: true });
  }, syncInterval);

  return { refresh };
}
