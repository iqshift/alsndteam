const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync(path.join(__dirname, '../public/order-transfer.js'), 'utf8');
const wait = () => new Promise(resolve => setTimeout(resolve, 20));

test('production overlay transfers an active order through the scoped admin API', async () => {
  const dom = new JSDOM(`<!doctype html><html><body><div class="page-header"><button>تحديث</button></div>
    <table class="table"><tbody><tr><td>123456</td><td>مطعم</td><td>منطقة</td><td>0770</td>
    <td><span class="badge">في الطريق</span><div>السائق: القديم</div></td><td>6000</td>
    <td><div><button>إلغاء الطلب</button></div></td></tr></tbody></table></body></html>`, {
    url: 'https://teamsanad.com/orders', runScripts: 'outside-only',
  });
  const { window } = dom;
  window.requestAnimationFrame = callback => setTimeout(callback, 0);
  window.localStorage.setItem('admin_user', JSON.stringify({ role: 'staff', permissions: { orders: { update: true } } }));
  window.localStorage.setItem('admin_token', 'token');
  const calls = [];
  let refreshed = false;
  window.document.querySelector('.page-header button').addEventListener('click', () => { refreshed = true; });
  window.confirm = () => true;
  window.alert = message => { throw new Error(message); };
  window.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    const data = url === '/api/orders/admin'
      ? [{ id: 'order-1', orderNumber: 123456, status: 'heading_to_customer', driverId: 'old', driver: { name: 'القديم' }, governorateId: 'gov-1' }]
      : url.startsWith('/api/drivers/admin/available')
        ? [{ id: 'new', name: 'الجديد', phone: '0771', walletBalance: 2000 }]
        : { id: 'order-1', driverId: 'new' };
    return { ok: true, status: 200, json: async () => data };
  };
  window.eval(script);
  await wait();
  const trigger = window.document.querySelector('[data-order-transfer="123456"]');
  assert.ok(trigger);
  trigger.click();
  await wait();
  const modal = window.document.querySelector('[role="dialog"]');
  assert.ok(modal);
  assert.match(modal.textContent, /في الطريق/);
  [...modal.querySelectorAll('button')].find(button => button.textContent === 'تحويل').click();
  await wait();
  const transfer = calls.find(call => call.url === '/api/orders/admin/transfer');
  assert.ok(transfer);
  assert.deepEqual(JSON.parse(transfer.options.body), { orderId: 'order-1', driverId: 'new' });
  assert.equal(refreshed, true);
  dom.window.dispatchEvent(new dom.window.Event('pagehide'));
  dom.window.close();
});

test('production overlay does not add transfer controls without order update permission', async () => {
  const dom = new JSDOM(`<!doctype html><html><body><table class="table"><tbody><tr><td>123456</td><td></td><td></td><td></td>
    <td><span class="badge">تم التعيين</span><div>السائق: القديم</div></td><td></td><td><div></div></td></tr></tbody></table></body></html>`, {
    url: 'https://teamsanad.com/orders', runScripts: 'outside-only',
  });
  dom.window.requestAnimationFrame = callback => setTimeout(callback, 0);
  dom.window.localStorage.setItem('admin_user', JSON.stringify({ role: 'staff', permissions: { orders: { read: true } } }));
  dom.window.eval(script);
  await wait();
  assert.equal(dom.window.document.querySelector('[data-order-transfer]'), null);
  dom.window.dispatchEvent(new dom.window.Event('pagehide'));
  dom.window.close();
});
