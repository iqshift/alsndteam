(() => {
  'use strict';

  const statusNames = {
    searching_driver: 'جاري البحث عن سائق',
    assigned: 'قبله السائق',
    arrived_at_restaurant: 'وصل إلى المطعم',
    heading_to_customer: 'في الطريق إلى العميل',
    delivered: 'تم التوصيل',
    cancelled: 'ملغي',
    no_drivers_available: 'لا يوجد سائقون متاحون',
  };
  const time = value => value
    ? new Date(value).toLocaleString('ar-IQ', { dateStyle: 'medium', timeStyle: 'short' })
    : 'لم يحدث بعد';
  const money = value => `${Number(value || 0).toLocaleString('ar-IQ')} د.ع`;
  const whatsappUrl = phone => {
    let digits = String(phone).replace(/\D/g, '');
    if (digits.startsWith('0')) digits = digits.slice(1);
    if (!digits.startsWith('964')) digits = `964${digits}`;
    return `https://wa.me/${digits}`;
  };
  let overlay = null;

  async function request(url, options = {}, retry = true) {
    const token = localStorage.getItem('admin_token');
    const headers = { ...options.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    const selectedGovernorate = sessionStorage.getItem('selected_governorate_id');
    if (selectedGovernorate) headers['x-override-governorate-id'] = selectedGovernorate;
    const response = await fetch(`/api${url}`, { ...options, headers, credentials: 'same-origin' });
    if (response.status === 401 && retry) {
      const refreshToken = localStorage.getItem('admin_refresh_token');
      if (refreshToken) {
        const refresh = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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

  function element(tag, text, style = {}) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = String(text);
    Object.assign(node.style, style);
    return node;
  }

  function close() {
    if (overlay) overlay.remove();
    overlay = null;
    document.removeEventListener('keydown', escape);
  }

  function escape(event) {
    if (event.key === 'Escape') close();
  }

  function canCancel() {
    try {
      const user = JSON.parse(localStorage.getItem('admin_user') || sessionStorage.getItem('admin_user') || '{}');
      return user.role === 'admin' || user.permissions?.orders?.update === true;
    } catch { return false; }
  }

  function show(orderId) {
    close();
    overlay = element('div', null, {
      position: 'fixed', inset: '0', zIndex: '3000', background: 'rgba(15,23,42,.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
    });
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    const modal = element('div', null, {
      boxSizing: 'border-box', width: '620px', maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto',
      background: 'var(--bg-card, white)', color: 'var(--text-primary, #111827)',
      borderRadius: '16px', padding: '24px', boxShadow: '0 25px 60px rgba(0,0,0,.25)',
      fontFamily: 'Cairo, sans-serif', direction: 'rtl',
    });
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'تفاصيل الطلب');
    const heading = element('h2', 'تفاصيل الطلب', { margin: '0 0 16px', fontSize: '20px' });
    const closeButton = element('button', 'إغلاق', {
      float: 'left', border: '1px solid var(--border, #e5e7eb)', borderRadius: '8px',
      padding: '6px 12px', background: 'transparent', color: 'inherit', cursor: 'pointer',
    });
    closeButton.type = 'button';
    closeButton.addEventListener('click', close);
    modal.append(closeButton, heading);
    const content = element('div', 'جاري تحميل تفاصيل الطلب...');
    modal.append(content);
    overlay.append(modal);
    document.body.append(overlay);
    closeButton.focus();

    const showError = error => {
      if (!overlay) return;
      content.replaceChildren(element('p', error.message || 'تعذر تحميل الطلب', { color: 'var(--danger, #dc2626)' }));
    };
    const render = order => {
      if (!overlay) return;
      heading.textContent = `تفاصيل الطلب #${order.orderNumber || order.id.slice(0, 8)}`;
      content.replaceChildren();
      const grid = element('div', null, {
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px',
      });
      const fields = [
        ['المطعم', order.restaurant?.name], ['هاتف المطعم', order.restaurant?.phone],
        ['الحالة', statusNames[order.status] || order.status], ['السائق', order.driver?.name || 'لم يُعيّن بعد'],
        ['هاتف السائق', order.driver?.phone], ['هاتف العميل', order.customerPhone],
        ['عنوان العميل', order.customerAddress], ['النقطة الدالة', order.nearestLandmark],
        ['المنطقة', order.zone?.name], ['أجرة التوصيل', money(order.deliveryPrice)],
        ['قيمة الطلب', money(order.orderValue)], ['خصم السائق', money(order.driverDeduction)],
        ['عمولة المطعم', money(order.restaurantCommission)], ['توصيل مجاني', order.isFreeDelivery ? 'نعم' : 'لا'],
      ];
      for (const [label, value] of fields) {
        const cell = element('div', null, { border: '1px solid var(--border, #e5e7eb)', borderRadius: '10px', padding: '9px 11px', overflowWrap: 'anywhere' });
        cell.append(element('div', label, { color: 'var(--text-muted, #6b7280)', fontSize: '11px' }));
        if (label === 'هاتف المطعم' && order.restaurant?.phone) {
          const contact = element('div', null, { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' });
          contact.append(element('strong', value, { fontSize: '13px', direction: 'ltr' }));
          const whatsapp = element('a', 'واتساب', {
            display: 'inline-flex', alignItems: 'center', gap: '5px', background: '#25d366',
            color: '#fff', borderRadius: '7px', padding: '4px 8px', fontSize: '11px',
            fontWeight: 'bold', textDecoration: 'none',
          });
          whatsapp.href = whatsappUrl(order.restaurant.phone);
          whatsapp.target = '_blank';
          whatsapp.rel = 'noopener noreferrer';
          whatsapp.setAttribute('aria-label', `مراسلة المطعم على واتساب ${order.restaurant.phone}`);
          const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          icon.setAttribute('width', '14');
          icon.setAttribute('height', '14');
          icon.setAttribute('viewBox', '0 0 24 24');
          icon.setAttribute('fill', 'none');
          icon.setAttribute('stroke', 'currentColor');
          icon.setAttribute('stroke-width', '2.2');
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z');
          icon.append(path);
          whatsapp.prepend(icon);
          contact.append(whatsapp);
          cell.append(contact);
        } else {
          cell.append(element('strong', value || '—', { fontSize: '13px' }));
        }
        grid.append(cell);
      }
      content.append(grid, element('h3', 'التسلسل الزمني', { margin: '20px 0 8px', fontSize: '15px' }));
      const events = [
        ['إنشاء الطلب', order.createdAt],
        [order.assignedManually ? 'تعيين السائق يدويًا' : 'قبول السائق للطلب', order.assignedAt],
        ['وصول السائق إلى المطعم', order.arrivedRestaurantAt],
        ['استلام الطلب من المطعم', order.pickedUpAt],
        ['تسليم الطلب', order.deliveredAt],
        ['إلغاء الطلب', order.cancelledAt],
      ];
      for (const [label, value] of events) {
        const row = element('div', null, { display: 'flex', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid var(--border, #e5e7eb)', padding: '7px 0', fontSize: '13px' });
        row.append(element('span', label), element('strong', time(value)));
        content.append(row);
      }
      if (canCancel() && !['delivered', 'cancelled'].includes(order.status)) {
        const cancel = element('button', 'إلغاء الطلب', {
          marginTop: '20px', border: 0, borderRadius: '9px', padding: '10px 18px',
          background: '#dc2626', color: 'white', fontWeight: 'bold', cursor: 'pointer',
        });
        cancel.type = 'button';
        cancel.addEventListener('click', async () => {
          if (!window.confirm(`هل تريد إلغاء الطلب #${order.orderNumber || order.id.slice(0, 8)}؟`)) return;
          cancel.disabled = true;
          cancel.textContent = 'جاري إلغاء الطلب...';
          try {
            await request('/orders/admin/cancel', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: order.id }),
            });
            render(await request(`/orders/admin/${encodeURIComponent(order.id)}`));
            content.prepend(element('p', 'تم إلغاء الطلب بنجاح. سيتم تحديث المحادثة.', { color: '#059669', fontWeight: 'bold' }));
            setTimeout(() => window.location.reload(), 1200);
          } catch (error) {
            cancel.disabled = false;
            cancel.textContent = 'إلغاء الطلب';
            content.prepend(element('p', error.message || 'تعذر إلغاء الطلب', { color: 'var(--danger, #dc2626)' }));
          }
        });
        content.append(cancel);
      }
    };
    request(`/orders/admin/${encodeURIComponent(orderId)}`).then(render).catch(showError);
    document.addEventListener('keydown', escape);
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest?.('[data-support-order-id]');
    if (trigger) show(trigger.getAttribute('data-support-order-id'));
  });
})();
