const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');

const { EventsGateway } = require('../src/events/events.gateway');

function socket() {
  const rooms = new Set();
  return {
    id: 'test-socket',
    data: {},
    rooms,
    join: async room => rooms.add(room),
    leave: async room => rooms.delete(room),
    emit: () => {},
  };
}

test('only an authorized province admin joins that province order room', async () => {
  let admin = {
    role: 'staff', governorateId: 'province-A', permissions: { orders: { read: true } },
  };
  const gateway = new EventsGateway(
    { admin: { findUnique: async () => admin } },
    { verify: token => {
      if (token !== 'valid') throw new Error('Invalid token');
      return { sub: 'admin-id', userType: 'admin', exp: Math.floor(Date.now() / 1000) + 60 };
    } },
  );
  const client = socket();
  assert.deepEqual(await gateway.handleJoinAdminOrders(client, { token: 'valid' }), { ok: true });
  assert.equal(client.rooms.has('admin_orders:province-A'), true);
  assert.equal(client.rooms.has('admin_orders:all'), false);

  admin = { ...admin, permissions: { orders: { read: false } } };
  assert.deepEqual(await gateway.handleJoinAdminOrders(client, { token: 'valid' }), { ok: false });
  assert.equal(client.rooms.size, 0);
  assert.deepEqual(await gateway.handleJoinAdminOrders(client, { token: 'invalid' }), { ok: false });
  gateway.handleDisconnect(client);
});

test('a super admin receives the signal but no order details are broadcast', async () => {
  const gateway = new EventsGateway(
    { admin: { findUnique: async () => ({ role: 'admin', governorateId: null }) } },
    { verify: () => ({ sub: 'super-id', userType: 'admin', exp: Math.floor(Date.now() / 1000) + 60 }) },
  );
  const client = socket();
  assert.deepEqual(await gateway.handleJoinAdminOrders(client, { token: 'valid' }), { ok: true });
  assert.equal(client.rooms.has('admin_orders:all'), true);

  const emissions = [];
  gateway.server = { to: room => ({ emit: (...args) => emissions.push([room, ...args]) }) };
  gateway.notifyAdminOrderCreated('province-A');
  assert.deepEqual(emissions, [
    ['admin_orders:all', 'admin_order_created'],
    ['admin_orders:province-A', 'admin_order_created'],
  ]);
  gateway.handleDisconnect(client);
});

test('assignment and status changes notify only admins in the order governorate', async () => {
  const gateway = new EventsGateway(
    { order: { findUnique: async () => ({ governorateId: 'province-A' }) } },
    { verify: () => { throw new Error('Unused'); } },
  );
  const emissions = [];
  gateway.server = {
    to: room => ({ emit: (...args) => emissions.push([room, ...args]) }),
    emit: (...args) => emissions.push(['global', ...args]),
  };

  gateway.notifyOrderAccepted('order-1', 'driver-1');
  gateway.broadcastOrderStatus('order-1', 'delivered');
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(emissions.some(([room, event]) => room === 'order:order-1' && event === 'order_accepted'), true);
  assert.equal(emissions.some(([room, event]) => room === 'order:order-1' && event === 'order_status_update'), true);
  assert.deepEqual(emissions.filter(([, event]) => event === 'admin_order_changed'), [
    ['admin_orders:all', 'admin_order_changed'],
    ['admin_orders:province-A', 'admin_order_changed'],
    ['admin_orders:all', 'admin_order_changed'],
    ['admin_orders:province-A', 'admin_order_changed'],
  ]);
  assert.equal(emissions.some(([room]) => room === 'admin_orders:province-B'), false);
});
