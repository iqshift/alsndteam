const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');

const { OrdersService } = require('../src/orders/orders.service');
const { OrdersController } = require('../src/orders/orders.controller');
const { EventsGateway } = require('../src/events/events.gateway');
const { Reflector } = require('@nestjs/core');
const { RolesGuard } = require('../src/common/guards/roles.guard');
const { PermissionsGuard } = require('../src/common/guards/permissions.guard');
const { AdminScopeGuard } = require('../src/common/guards/admin-scope.guard');

function fixture(overrides = {}) {
  const state = {
    order: {
      id: 'order-1', orderNumber: 123456, driverId: 'driver-old',
      status: 'heading_to_customer', governorateId: 'gov-1',
      restaurant: { governorateId: 'gov-1' },
      driverDeduction: 500, restaurantCommission: 500,
      customerPhone: '07700000000', customerAddress: 'الزبون',
      assignedAt: 'initial-assignment', pickedUpAt: 'pickup-time',
      ...overrides.order,
    },
    drivers: {
      'driver-old': { id: 'driver-old', status: 'active', availabilityStatus: 'on_delivery', governorateId: 'gov-1', walletBalance: 2000 },
      'driver-new': { id: 'driver-new', status: 'active', availabilityStatus: 'available', governorateId: 'gov-1', walletBalance: 2000, fcmToken: 'token' },
    },
    audit: [],
  };
  Object.assign(state.drivers['driver-new'], overrides.target || {});
  const events = [];
  const notifications = [];
  let failClaim = false;
  const prisma = {
    $transaction: async callback => {
      const before = structuredClone(state);
      const tx = {
        order: {
          findUnique: async () => ({ ...state.order }),
          findFirst: async ({ where }) => {
            if (where.driverId === 'driver-new' && overrides.targetHasOrder) return { id: 'other-order' };
            return null;
          },
          updateMany: async ({ where, data }) => {
            if (failClaim || state.order.driverId !== where.driverId || state.order.status !== where.status) return { count: 0 };
            Object.assign(state.order, data);
            return { count: 1 };
          },
        },
        driver: {
          findUnique: async ({ where }) => state.drivers[where.id] || null,
          updateMany: async ({ where, data }) => {
            const driver = state.drivers[where.id];
            if (!driver || driver.availabilityStatus !== where.availabilityStatus ||
                (where.status && driver.status !== where.status) ||
                (where.walletBalance && driver.walletBalance < where.walletBalance.gte)) return { count: 0 };
            Object.assign(driver, data);
            return { count: 1 };
          },
        },
        auditLog: { create: async ({ data }) => state.audit.push(data) },
      };
      try { return await callback(tx); }
      catch (error) {
        state.order = before.order;
        state.drivers = before.drivers;
        state.audit = before.audit;
        throw error;
      }
    },
    driver: { findUnique: async ({ where }) => state.drivers[where.id] },
    order: { findUnique: async () => state.order },
  };
  const service = new OrdersService(prisma, {}, {
    notifyOrderTransferred: (...args) => events.push(args),
  }, {
    sendToToken: async (...args) => notifications.push(args),
  });
  return { state, service, events, notifications, failClaim: () => { failClaim = true; } };
}

test('transfer preserves the live order and customer data while changing its sole driver', async () => {
  const { state, service, events, notifications } = fixture();
  const result = await service.transferOrder('order-1', 'driver-new', 'admin-1');
  assert.equal(result.driverId, 'driver-new');
  assert.equal(result.status, 'heading_to_customer');
  assert.equal(result.customerPhone, '07700000000');
  assert.equal(result.assignedAt, 'initial-assignment');
  assert.equal(result.pickedUpAt, 'pickup-time');
  assert.equal(state.drivers['driver-old'].availabilityStatus, 'available');
  assert.equal(state.drivers['driver-new'].availabilityStatus, 'on_delivery');
  assert.deepEqual(events, [['order-1', 'driver-old', 'driver-new', 'heading_to_customer']]);
  assert.equal(state.audit[0].action, 'order.transferred');
  assert.equal(notifications[0][4].type, 'order_transferred');
  await assert.rejects(service.updateOrderStatus('order-1', 'driver-old', 'delivered'), /Not your order/);
});

test('transfer route requires order update permission and scopes both order and target driver', async () => {
  const reflector = new Reflector();
  const user = { userType: 'admin', governorateId: 'gov-1', permissions: { orders: { update: true } } };
  const context = {
    getHandler: () => OrdersController.prototype.transferOrder,
    getClass: () => OrdersController,
    switchToHttp: () => ({ getRequest: () => ({ user, body: { orderId: 'order-1', driverId: 'driver-new' } }) }),
  };
  assert.equal(new RolesGuard(reflector).canActivate(context), true);
  assert.equal(new PermissionsGuard(reflector).canActivate(context), true);
  const scopes = [];
  const prisma = {
    order: { count: async ({ where }) => { scopes.push(['order', where]); return 1; } },
    driver: { count: async ({ where }) => { scopes.push(['driver', where]); return 1; } },
  };
  assert.equal(await new AdminScopeGuard(reflector, prisma).canActivate(context), true);
  assert.deepEqual(scopes.map(([model, where]) => [model, where.governorateId]), [
    ['order', 'gov-1'], ['driver', 'gov-1'],
  ]);
  user.permissions.orders.update = false;
  assert.throws(() => new PermissionsGuard(reflector).canActivate(context));
});

test('transfer rejects an unavailable, busy, out-of-province or underfunded target', async () => {
  for (const overrides of [
    { target: { availabilityStatus: 'offline' } },
    { targetHasOrder: true },
    { target: { governorateId: 'gov-2' } },
    { target: { walletBalance: 100 } },
  ]) {
    const { state, service, events } = fixture(overrides);
    await assert.rejects(service.transferOrder('order-1', 'driver-new', 'admin-1'));
    assert.equal(state.order.driverId, 'driver-old');
    assert.equal(state.drivers['driver-old'].availabilityStatus, 'on_delivery');
    assert.equal(events.length, 0);
  }
});

test('a concurrent order change or completed order cannot be transferred', async () => {
  const race = fixture();
  race.failClaim();
  await assert.rejects(race.service.transferOrder('order-1', 'driver-new', 'admin-1'));
  assert.equal(race.state.order.driverId, 'driver-old');
  assert.equal(race.state.drivers['driver-new'].availabilityStatus, 'available');
  for (const status of ['delivered', 'cancelled']) {
    const completed = fixture({ order: { status } });
    await assert.rejects(completed.service.transferOrder('order-1', 'driver-new', 'admin-1'));
  }
});

test('a socket outage after commit does not report a completed transfer as failed', async () => {
  const { state, service } = fixture();
  service.events.notifyOrderTransferred = () => { throw new Error('socket offline'); };
  const result = await service.transferOrder('order-1', 'driver-new', 'admin-1');
  assert.equal(result.driverId, 'driver-new');
  assert.equal(state.audit.length, 1);
});

test('transfer broadcasts existing events understood by both released apps', async () => {
  const emitted = [];
  const gateway = new EventsGateway({ order: { findUnique: async () => ({ governorateId: 'gov-1' }) } }, {});
  gateway.server = {
    to: room => ({ emit: (name, payload) => emitted.push({ room, name, payload }) }),
  };
  gateway.notifyOrderTransferred('order-1', 'driver-old', 'driver-new', 'arrived_at_restaurant');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(emitted.map(({ room, name }) => [room, name]), [
    ['driver:driver-old', 'order_status_update'],
    ['driver:driver-new', 'order_status_update'],
    ['order:order-1', 'order_accepted'],
    ['admin_orders:all', 'admin_order_changed'],
    ['admin_orders:gov-1', 'admin_order_changed'],
  ]);
  assert.equal(emitted[2].payload.driverId, 'driver-new');
});
