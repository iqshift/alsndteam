(() => {
  'use strict';

  if (window.__multiOrderManualAssignmentInstalled) return;
  window.__multiOrderManualAssignmentInstalled = true;

  let overlay = null;
  let scanScheduled = false;

  async function request(route, options = {}, retry = true) {
    const token = localStorage.getItem('admin_token');
    const headers = { ...options.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    const governorate = sessionStorage.getItem('selected_governorate_id');
    if (governorate) headers['x-override-governorate-id'] = governorate;
    const response = await fetch(`/api${route}`, { ...options, headers, credentials: 'same-origin' });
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
          return request(route, options, false);
        }
      }
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(Array.isArray(data.message) ? data.message.join('، ') : data.message || 'تعذر تنفيذ الطلب');
    }
    return response.json();
  }

  function node(tag, content, style = {}) {
    const element = document.createElement(tag);
    if (content != null) element.textContent = String(content);
    Object.assign(element.style, style);
    return element;
  }

  function close() {
    overlay?.remove();
    overlay = null;
  }

  function visibleOrderNumber(order) {
    if (order.orderNumber) return String(order.orderNumber).slice(0, 6);
    return String(parseInt(String(order.id).replace(/-/g, '').slice(0, 8), 16)).slice(0, 6);
  }

  function show(order, drivers) {
    close();
    overlay = node('div', null, {
      position: 'fixed', inset: '0', zIndex: '3300', background: 'rgba(15,23,42,.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
    });
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    const modal = node('div', null, {
      boxSizing: 'border-box', width: '500px', maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto',
      background: 'var(--bg-card, #fff)', color: 'var(--text-primary, #111827)',
      borderRadius: '16px', padding: '22px', boxShadow: '0 25px 60px rgba(0,0,0,.25)', direction: 'rtl',
    });
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'تعيين سائق يدوياً');
    modal.append(node('h2', `تعيين سائق للطلب #${visibleOrderNumber(order)}`, { margin: '0 0 8px', fontSize: '20px' }));
    modal.append(node('p', 'يمكن للسائق قبول طلبين تلقائياً، وتعيين طلب ثالث يدوياً فقط.', {
      margin: '0 0 16px', color: 'var(--text-muted, #6b7280)', fontSize: '13px',
    }));
    const message = node('p', '', { color: '#dc2626', minHeight: '18px', fontSize: '13px' });
    const list = node('div', null, { display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '48vh', overflowY: 'auto' });
    if (!drivers.length) list.append(node('p', 'لا يوجد سائقون مؤهلون للتعيين حالياً'));
    const required = Number(order.driverDeduction || 0) + Number(order.restaurantCommission || 0);
    for (const driver of drivers.sort((a, b) => Number(a.activeOrdersCount || 0) - Number(b.activeOrdersCount || 0))) {
      const count = Number(driver.activeOrdersCount || 0);
      const underfunded = Number(driver.walletBalance || 0) < Number(driver.committedBalance || 0) + required;
      const row = node('div', null, {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
        padding: '10px', border: '1px solid var(--border, #e5e7eb)', borderRadius: '9px',
      });
      const details = node('div');
      details.append(node('strong', driver.name, { display: 'block' }));
      details.append(node('small', `${driver.phone} · الرصيد: ${driver.walletBalance} د.ع · طلبات نشطة: ${count} من 3`, {
        display: 'block', color: 'var(--text-muted, #6b7280)',
      }));
      if (count === 2) details.append(node('small', 'تعيين استثنائي لطلب ثالث', { display: 'block', color: '#b45309' }));
      if (underfunded) details.append(node('small', 'الرصيد لا يكفي للطلبات النشطة وهذا الطلب', { display: 'block', color: '#dc2626' }));
      const button = node('button', 'تعيين', {
        border: 0, borderRadius: '8px', padding: '7px 13px', background: '#10b981',
        color: '#fff', fontWeight: 'bold', cursor: underfunded ? 'not-allowed' : 'pointer',
      });
      button.type = 'button';
      button.disabled = underfunded;
      button.addEventListener('click', async () => {
        if (count === 2 && !window.confirm(`السائق ${driver.name} يحمل طلبين نشطين. هل تعيّن له الطلب الثالث؟`)) return;
        for (const control of list.querySelectorAll('button')) control.disabled = true;
        message.textContent = 'جاري التعيين...';
        try {
          await request('/orders/admin/assign', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: order.id, driverId: driver.id }),
          });
          close();
          const refresh = document.querySelector('.page-header button');
          if (refresh?.textContent?.includes('تحديث')) refresh.click();
        } catch (error) {
          message.textContent = error.message || 'فشل التعيين';
          for (const control of list.querySelectorAll('button')) {
            control.disabled = control.dataset.underfunded === 'true';
          }
        }
      });
      button.dataset.underfunded = String(underfunded);
      row.append(details, button);
      list.append(row);
    }
    const closeButton = node('button', 'إغلاق', {
      border: '1px solid var(--border, #e5e7eb)', borderRadius: '8px',
      padding: '7px 13px', background: 'transparent', color: 'inherit', cursor: 'pointer',
    });
    closeButton.type = 'button';
    closeButton.addEventListener('click', close);
    const actions = node('div', null, { display: 'flex', justifyContent: 'flex-end', marginTop: '16px' });
    actions.append(closeButton);
    modal.append(message, list, actions);
    overlay.append(modal);
    document.body.append(overlay);
    closeButton.focus();
  }

  async function open(orderNumber, button) {
    button.disabled = true;
    try {
      const orders = await request('/orders/admin');
      const order = orders.find(item => visibleOrderNumber(item) === orderNumber);
      if (!order || !['searching_driver', 'no_drivers_available'].includes(order.status)) {
        throw new Error('تغيرت حالة الطلب؛ حدّث الصفحة');
      }
      const governorateId = order.governorateId || order.restaurant?.governorateId;
      const query = new URLSearchParams({ includeBusy: 'true' });
      if (governorateId) query.set('governorateId', governorateId);
      const drivers = await request(`/drivers/admin/available?${query}`);
      show(order, drivers);
    } catch (error) {
      window.alert(error.message || 'تعذر تحميل السائقين');
    } finally {
      button.disabled = false;
    }
  }

  function attach(button, number) {
    if (!button || !number || button.dataset.multiOrderManual) return;
    button.dataset.multiOrderManual = 'true';
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      open(number, button);
    }, true);
  }

  function scan() {
    if (location.pathname !== '/orders') return;
    for (const row of document.querySelectorAll('table.table tbody tr')) {
      const cells = row.querySelectorAll('td');
      if (cells.length < 7) continue;
      const button = [...cells[6].querySelectorAll('button')].find(item => item.textContent.trim() === 'تعيين يدوي');
      const number = cells[0].textContent.trim().replace(/[^0-9]/g, '');
      attach(button, number);
    }
    for (const card of document.querySelectorAll('.mobile-order-card')) {
      const button = [...card.querySelectorAll('button')].find(item => item.textContent.trim() === 'تعيين يدوي');
      const number = card.querySelector('.mobile-order-card-num')?.textContent.trim().replace(/[^0-9]/g, '');
      attach(button, number);
    }
  }

  new MutationObserver(() => {
    if (scanScheduled) return;
    scanScheduled = true;
    requestAnimationFrame(() => { scanScheduled = false; scan(); });
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('popstate', scan);
  scan();
})();
