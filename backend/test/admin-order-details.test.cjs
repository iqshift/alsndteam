const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');

const { OrdersService } = require('../src/orders/orders.service');

test('admin order details stay within the admin governorate and include the timeline', async () => {
  const queries = [];
  const order = {
    id: 'order-1',
    createdAt: new Date('2026-10-13T12:00:00Z'),
    assignedAt: new Date('2026-10-13T12:03:00Z'),
    restaurant: { name: 'Restaurant' },
  };
  const prisma = { order: { findFirst: async query => {
    queries.push(query);
    return query.where.governorateId === 'province-A' ? order : null;
  } } };
  const service = new OrdersService(prisma, {}, {}, {});

  assert.equal(await service.getAdminOrder('order-1', 'province-A'), order);
  assert.deepEqual(queries[0].where, { id: 'order-1', governorateId: 'province-A' });
  assert.equal(queries[0].include.restaurant.select.name, true);
  assert.equal(queries[0].include.driver.select.name, true);
  await assert.rejects(service.getAdminOrder('order-1', 'province-B'), { name: 'NotFoundException' });
});
