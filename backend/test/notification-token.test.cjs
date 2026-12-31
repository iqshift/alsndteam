const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');
const { NotificationsService } = require('../src/notifications/notifications.service');
const { NotificationsController } = require('../src/notifications/notifications.controller');
test('unregister is scoped to both authenticated account and device token', async () => {
  const writes = [];
  const service = new NotificationsService({
    restaurant: { updateMany: async value => writes.push(value) },
  }, {});
  await service.unregisterToken('account-1', 'restaurant', 'device-1');
  assert.deepEqual(writes, [{where: {id: 'account-1', fcmToken: 'device-1'}, data: {fcmToken: null}}]);
});
test('unregister ignores any supplied account id and uses authenticated identity', async () => {
  let args;
  const controller = new NotificationsController({ unregisterToken: async (...value) => { args = value; } });
  await controller.unregisterToken({user: {id: 'real', userType: 'restaurant'}}, {token: 'device', userId: 'other'});
  assert.deepEqual(args, ['real', 'restaurant', 'device']);
});
test('unregister rejects invalid roles and empty tokens', async () => {
  const controller = new NotificationsController({});
  await assert.rejects(() => controller.unregisterToken({user: {id:'a', userType:'admin'}}, {token:'device'}));
  await assert.rejects(() => controller.unregisterToken({user: {id:'a', userType:'restaurant'}}, {token:''}));
});
