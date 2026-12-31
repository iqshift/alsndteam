const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');
const { DispatchService } = require('../src/dispatch/dispatch.service');

test('automatic dispatch offers to drivers with spare capacity only', async () => {
  const offered = [];
  const order = {
    id: 'new-order', status: 'searching_driver', createdAt: new Date(),
    driverDeduction: 200, restaurantCommission: 100,
    deliveryPrice: 1000, customerAddress: 'test',
    restaurant: { name: 'test restaurant', lat: 0, lng: 0 },
  };
  const active = () => ({ driverDeduction: 200, restaurantCommission: 100 });
  const drivers = [
    { id: 'free', availabilityStatus: 'available', walletBalance: 1000, lat: 0, lng: 0, orders: [] },
    { id: 'one-order', availabilityStatus: 'on_delivery', walletBalance: 1000, lat: 0, lng: 0, orders: [active()] },
    { id: 'two-orders', availabilityStatus: 'on_delivery', walletBalance: 1000, lat: 0, lng: 0, orders: [active(), active()] },
    { id: 'low-balance', availabilityStatus: 'on_delivery', walletBalance: 400, lat: 0, lng: 0, orders: [active()] },
  ];
  const prisma = {
    order: { findUnique: async () => order },
    adminSettings: { findUnique: async () => ({ settings: {} }) },
    driver: { findMany: async () => drivers },
    orderBroadcast: {
      findMany: async () => [],
      create: async ({ data }) => offered.push(data.driverId),
    },
  };
  const service = new DispatchService(
    prisma,
    { notifyDriverNewOrder() {} },
    { get: (_key, fallback) => fallback },
    { notifyDriverNewOrder: async () => {} },
  );
  service.scheduleBroadcast = () => {};
  await service.broadcastOrder(order.id);
  assert.deepEqual(offered, ['free', 'one-order']);
});
