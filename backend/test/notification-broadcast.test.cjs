const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');
const Module = require('node:module');
const originalLoad = Module._load;
const batches = [];
Module._load = function (id, ...args) {
  if (id === 'firebase-admin/messaging') return { getMessaging: () => ({
    sendEachForMulticast: async message => {
      batches.push(message.tokens);
      return { successCount: message.tokens.length, failureCount: 0, responses: [] };
    },
  }) };
  return originalLoad.call(this, id, ...args);
};
let NotificationsService;
try { ({ NotificationsService } = require('../src/notifications/notifications.service')); }
finally { Module._load = originalLoad; }
test('global notifications deliver all 1201 tokens in batches without changing mobile payload', async () => {
  const recipients = Array.from({ length: 1201 }, (_, i) => ({ id: String(i), fcmToken: `token-${i}` }));
  let emitted = 0;
  const service = new NotificationsService({ driver: { findMany: async () => recipients } }, {
    notifyCustomNotification: (room, payload) => { assert.deepEqual(payload, { title: 't', body: 'b' }); emitted++; },
  });
  service.firebaseInitialized = true;
  service.firebaseApp = {};
  await service.sendCustomNotification({ target: 'drivers', title: 't', body: 'b' }, []);
  assert.deepEqual(batches.map(batch => batch.length), [500, 500, 201]);
  assert.equal(new Set(batches.flat()).size, 1201);
  assert.equal(emitted, 1201);
});
