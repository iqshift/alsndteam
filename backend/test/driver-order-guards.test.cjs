const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');
const { OrdersService } = require('../src/orders/orders.service');

function fixture(status = 'heading_to_customer', existingActiveOrders = 0) {
  const order = {
    id: 'order-1', driverId: status === 'searching_driver' ? null : 'driver-1',
    restaurantId: 'restaurant-1', orderNumber: 123456, status,
    driverDeduction: 200, restaurantCommission: 100,
  };
  const driver = {
    id: 'driver-1', status: 'active',
    availabilityStatus: status === 'searching_driver' ? 'available' : 'on_delivery',
    walletBalance: 1000,
  };
  const ledger = [];
  const assignedEvents = [];
  const otherOrders = Array.from({ length: existingActiveOrders }, (_, index) => ({
    id: `existing-${index}`, driverId: 'driver-1', status: 'assigned',
    driverDeduction: 200, restaurantCommission: 100,
  }));
  const tx = {
    order: {
      findUnique: async () => ({ ...order }),
      findFirst: async () => null,
      findMany: async ({ where }) => [...otherOrders, order]
        .filter((candidate) => candidate.driverId === where.driverId &&
          where.status.in.includes(candidate.status))
        .map((candidate) => ({
          driverDeduction: candidate.driverDeduction,
          restaurantCommission: candidate.restaurantCommission,
        })),
      updateMany: async ({ where, data }) => {
        if (order.id !== where.id ||
            (typeof where.status === 'string' && order.status !== where.status) ||
            (where.status?.in && !where.status.in.includes(order.status)) ||
            (where.driverId !== undefined && order.driverId !== where.driverId)) {
          return { count: 0 };
        }
        Object.assign(order, data);
        return { count: 1 };
      },
    },
    driver: {
      findUnique: async () => ({ ...driver }),
      updateMany: async ({ where, data }) => {
        if (driver.id !== where.id ||
            (where.status && driver.status !== where.status) ||
            (typeof where.availabilityStatus === 'string' && driver.availabilityStatus !== where.availabilityStatus) ||
            (where.availabilityStatus?.in && !where.availabilityStatus.in.includes(driver.availabilityStatus)) ||
            (where.walletBalance?.gte && driver.walletBalance < where.walletBalance.gte)) {
          return { count: 0 };
        }
        if (data.walletBalance?.decrement) {
          driver.walletBalance -= data.walletBalance.decrement;
        }
        if (data.availabilityStatus) driver.availabilityStatus = data.availabilityStatus;
        return { count: 1 };
      },
    },
    orderBroadcast: {
      findFirst: async () => ({ id: 'offer-1' }),
      updateMany: async () => ({ count: 1 }),
    },
    walletTransaction: { create: async ({ data }) => ledger.push(data) },
    auditLog: { create: async () => ({}) },
  };
  let transactionQueue = Promise.resolve();
  const prisma = {
    ...tx,
    $transaction: (callback) => {
      const operation = transactionQueue.then(async () => {
      const beforeOrder = { ...order };
      const beforeDriver = { ...driver };
      try { return await callback(tx); }
      catch (error) {
        Object.assign(order, beforeOrder);
        Object.assign(driver, beforeDriver);
        throw error;
      }
      });
      transactionQueue = operation.catch(() => {});
      return operation;
    },
  };
  const service = new OrdersService(
    prisma,
    { cancelBroadcastJob() {} },
    {
      notifyOrderAccepted() {},
      notifyDriverAssigned: (orderId, driverId, orderStatus) =>
        assignedEvents.push({ orderId, driverId, orderStatus }),
      broadcastOrderStatus() {},
    },
    { notifyRestaurantOrderStatus: async () => {} },
  );
  return { order, driver, ledger, assignedEvents, service };
}

test('two delivery requests create only one wallet deduction', async () => {
  const { order, driver, ledger, service } = fixture();
  const results = await Promise.allSettled([
    service.updateOrderStatus(order.id, driver.id, 'delivered'),
    service.updateOrderStatus(order.id, driver.id, 'delivered'),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(order.status, 'delivered');
  assert.equal(driver.walletBalance, 700);
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].balanceAfter, 700);
});

test('driver with one delivery can accept a second offer', async () => {
  const { order, driver, service } = fixture('searching_driver', 1);
  driver.availabilityStatus = 'on_delivery';
  await service.acceptOrder(driver.id, order.id);
  assert.equal(order.status, 'assigned');
  assert.equal(driver.availabilityStatus, 'on_delivery');
});

test('driver with two deliveries cannot accept a third offer', async () => {
  const { order, driver, service } = fixture('searching_driver', 2);
  driver.availabilityStatus = 'on_delivery';
  await assert.rejects(service.acceptOrder(driver.id, order.id), /الحد الأقصى/);
  assert.equal(order.status, 'searching_driver');
});

test('a second offer is rejected when the wallet cannot cover both orders', async () => {
  const { order, driver, service } = fixture('searching_driver', 1);
  driver.availabilityStatus = 'on_delivery';
  driver.walletBalance = 400;
  await assert.rejects(service.acceptOrder(driver.id, order.id), /رصيد المحفظة/);
  assert.equal(order.status, 'searching_driver');
});

test('manual assignment permits a third order but rejects a fourth', async () => {
  const third = fixture('searching_driver', 2);
  third.driver.availabilityStatus = 'on_delivery';
  await third.service.manuallyAssign(third.order.id, third.driver.id, 'admin-1');
  assert.equal(third.order.status, 'assigned');
  assert.deepEqual(third.assignedEvents, [{
    orderId: third.order.id, driverId: third.driver.id, orderStatus: 'assigned',
  }]);

  const fourth = fixture('searching_driver', 3);
  fourth.driver.availabilityStatus = 'on_delivery';
  await assert.rejects(
    fourth.service.manuallyAssign(fourth.order.id, fourth.driver.id, 'admin-1'),
    /الحد الأقصى/,
  );
  assert.equal(fourth.order.status, 'searching_driver');
});

test('accepting a valid offer keeps the existing assigned response', async () => {
  const { order, driver, ledger, service } = fixture('searching_driver');
  const result = await service.acceptOrder(driver.id, order.id);
  assert.equal(result.id, order.id);
  assert.equal(result.status, 'assigned');
  assert.equal(result.driverId, driver.id);
  assert.equal(driver.availabilityStatus, 'on_delivery');
  assert.equal(ledger.length, 0);
});

test('cancelling a driver journey releases the driver without a deduction', async () => {
  const { order, driver, ledger, service } = fixture('assigned');
  const result = await service.updateOrderStatus(order.id, driver.id, 'cancelled');
  assert.equal(result.status, 'cancelled');
  assert.equal(driver.availabilityStatus, 'available');
  assert.equal(driver.walletBalance, 1000);
  assert.equal(ledger.length, 0);
});
