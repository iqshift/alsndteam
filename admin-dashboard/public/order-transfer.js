(() => {
  'use strict';

  const activeStatuses = new Set(['تم التعيين', 'وصل للمطعم', 'في الطريق']);
  const statusNames = {
    assigned: 'تم التعيين',
    arrived_at_restaurant: 'وصل للمطعم',
    heading_to_customer: 'في الطريق',
  };
  let overlay = null;
  let scanScheduled = false;
  let disposed = false;

  function canTransfer() {
    try {
      const user = JSON.parse(localStorage.getItem('admin_user') || sessionStorage.getItem('admin_user') || '{}');
      return user.role === 'admin' || user.permissions?.orders?.update === true;
    } catch { return false; }
  }

  async function request(url, options = {}, retry = true) {
    const token = localStorage.getItem('admin_token');
    const headers = { ...options.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    const selected = sessionStorage.getItem('selected_governorate_id');
    if (selected) headers['x-override-governorate-id'] = selected;
    const response = await fetch(`/api${url}`, { ...options, headers, credentials: 'same-origin' });
    if (response.status === 401 && retry) {
      const refreshToken = localStorage.getItem('admin_refresh_token');
      if (refreshToken) {
        const refresh = await fetch('/api/auth/refresh', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (refresh.ok) {
          const tokens = await refresh.json();
          if (tokens.accessToken) localStorage.setItem('admin_token', tokens.accessToken);
          if (tokens.refreshToken) localStorage.setItem('admin_refresh_token', tokens.refreshToken);
          return request(url, options, false);
        }
      }
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(Array.isArray(data.message) ? data.message.join('، ') : data.message || 'تعذر تنفيذ الطلب');
    }
    return response.json();
  }

  function node(tag, label, style = {}) {
    const result = document.createElement(tag);
    if (label != null) result.textContent = label;
    Object.assign(result.style, style);
    return result;
  }

  function close() {
    overlay?.remove();
    overlay = null;
  }

  function show(order, drivers) {
    close();
    overlay = node('div', null, {
      position: 'fixed', inset: '0', zIndex: '3200', background: 'rgba(15,23,42,.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
    });
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    const modal = node('div', null, {
      boxSizing: 'border-box', width: '480px', maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto',
      background: 'var(--bg-card, #fff)', color: 'var(--text-primary, #111827)',
      borderRadius: '16px', padding: '22px', boxShadow: '0 25px 60px rgba(0,0,0,.25)', direction: 'rtl',
    });
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'تحويل الطلب');
    modal.append(node('h2', `تحويل الطلب #${order.orderNumber || order.id.slice(0, 8)}`, { margin: '0 0 8px', fontSize: '20px' }));
    modal.append(node('p', `السائق الحالي: ${order.driver?.name || '-'} · الحالة: ${statusNames[order.status] || order.status}`, {
      margin: '0 0 8px', color: 'var(--text-muted, #6b7280)', fontSize: '13px',
    }));
    modal.append(node('p', 'ستبقى حالة الطلب وبيانات الزبون كما هي.', {
      margin: '0 0 16px', color: 'var(--text-muted, #6b7280)', fontSize: '13px',
    }));
    const message = node('p', '', { color: '#dc2626', fontSize: '13px', minHeight: '18px' });
    const list = node('div', null, { display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '46vh', overflowY: 'auto' });
    if (!drivers.length) list.append(node('p', 'لا يوجد سائقون متاحون للتحويل حالياً'));
    for (const driver of drivers) {
      const row = node('div', null, {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
        padding: '10px', border: '1px solid var(--border, #e5e7eb)', borderRadius: '9px',
      });
      const details = node('div');
      details.append(node('strong', driver.name, { display: 'block' }));
      details.append(node('small', `${driver.phone} · الرصيد: ${driver.walletBalance} د.ع`, {
        color: 'var(--text-muted, #6b7280)',
      }));
      const button = node('button', 'تحويل', {
        border: 0, borderRadius: '8px', padding: '7px 13px', background: '#6366f1',
        color: '#fff', fontWeight: 'bold', cursor: 'pointer',
      });
      button.type = 'button';
      button.addEventListener('click', async () => {
        if (!window.confirm(`تحويل الطلب #${order.orderNumber || order.id.slice(0, 8)} إلى ${driver.name} مع إبقاء حالته الحالية؟`)) return;
        for (const control of list.querySelectorAll('button')) control.disabled = true;
        message.textContent = 'جاري تحويل الطلب...';
        try {
          await request('/orders/admin/transfer', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: order.id, driverId: driver.id }),
          });
          close();
          const refresh = document.querySelector('.page-header button');
          if (refresh?.textContent?.includes('تحديث')) refresh.click();
        } catch (error) {
          message.textContent = error.message || 'فشل تحويل الطلب';
          for (const control of list.querySelectorAll('button')) control.disabled = false;
        }
      });
      row.append(details, button);
      list.append(row);
    }
    const actions = node('div', null, { display: 'flex', justifyContent: 'flex-end', marginTop: '16px' });
    const closeButton = node('button', 'إغلاق', {
      border: '1px solid var(--border, #e5e7eb)', borderRadius: '8px', padding: '7px 13px',
      background: 'transparent', color: 'inherit', cursor: 'pointer',
    });
    closeButton.type = 'button';
    closeButton.addEventListener('click', close);
    actions.append(closeButton);
    modal.append(message, list, actions);
    overlay.append(modal);
    document.body.append(overlay);
    closeButton.focus();
  }

  async function open(orderNumber, button) {
    button.disabled = true;
    const original = button.textContent;
    button.textContent = 'جاري التحميل...';
    try {
      const orders = await request('/orders/admin');
      const order = orders.find(item => String(item.orderNumber) === orderNumber);
      if (!order || !order.driverId || !statusNames[order.status]) throw new Error('حالة الطلب تغيرت؛ حدّث الصفحة');
      const governorateId = order.governorateId || order.restaurant?.governorateId || order.driver?.governorateId;
      const query = governorateId ? `?governorateId=${encodeURIComponent(governorateId)}` : '';
      const drivers = await request(`/drivers/admin/available${query}`);
      show(order, drivers.filter(driver => driver.id !== order.driverId));
    } catch (error) {
      window.alert(error.message || 'تعذر تحميل السائقين');
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  function appendButton(actions, number) {
    if (!actions || actions.querySelector('[data-order-transfer]') ||
        [...actions.querySelectorAll('button')].some(button => button.textContent.includes('تحويل'))) return;
    const button = node('button', 'تحويل الطلب', {
      border: '1px solid #6366f1', borderRadius: '8px', padding: '5px 10px',
      background: 'transparent', color: '#6366f1', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px',
    });
    button.type = 'button';
    button.dataset.orderTransfer = number;
    button.addEventListener('click', () => open(number, button));
    actions.append(button);
  }

  function scan() {
    if (location.pathname !== '/orders' || !canTransfer()) return;
    for (const row of document.querySelectorAll('table.table tbody tr')) {
      const cells = row.querySelectorAll('td');
      if (cells.length < 7 || !cells[4].textContent.includes('السائق:') ||
          !activeStatuses.has(cells[4].querySelector('.badge')?.textContent.trim())) continue;
      const number = cells[0].textContent.trim().replace(/[^0-9]/g, '');
      if (number) appendButton(cells[6].querySelector('div') || cells[6], number);
    }
    for (const card of document.querySelectorAll('.mobile-order-card')) {
      if (!card.textContent.includes('السائق') ||
          !activeStatuses.has(card.querySelector('.badge')?.textContent.trim())) continue;
      const number = card.querySelector('.mobile-order-card-num')?.textContent.trim().replace(/[^0-9]/g, '');
      if (number) appendButton(card.querySelector('.mobile-order-card-actions'), number);
    }
  }

  function scheduleScan() {
    if (scanScheduled || disposed) return;
    scanScheduled = true;
    requestAnimationFrame(() => { scanScheduled = false; if (!disposed) scan(); });
  }
  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('popstate', scheduleScan);
  window.addEventListener('pagehide', () => { disposed = true; observer.disconnect(); });
  scheduleScan();
})();
