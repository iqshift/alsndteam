const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');
const { Reflector } = require('@nestjs/core');
const { SuperAdminGuard, isSuperAdmin } = require('../src/common/guards/super-admin.guard');
const { AdminScopeGuard } = require('../src/common/guards/admin-scope.guard');
const { PermissionsGuard } = require('../src/common/guards/permissions.guard');
const { RolesGuard } = require('../src/common/guards/roles.guard');
const { DriversController } = require('../src/drivers/drivers.controller');
const { RestaurantsController } = require('../src/restaurants/restaurants.controller');
const { OrdersController } = require('../src/orders/orders.controller');
const { WalletController } = require('../src/wallet/wallet.controller');
const { SupportController } = require('../src/support/support.controller');
const { BannersService } = require('../src/banners/banners.service');
const { BannersController } = require('../src/banners/banners.controller');
const { NotificationsService } = require('../src/notifications/notifications.service');
const { AppVersionController } = require('../src/app-version/app-version.controller');
const { GovernoratesController } = require('../src/governorates/governorates.controller');
const { AuthController } = require('../src/auth/auth.controller');
const { SettingsController } = require('../src/settings/settings.controller');
const { GUARDS_METADATA } = require('@nestjs/common/constants');
const reflector = new Reflector();
const admin = { id: 'admin-a', userType: 'admin', role: 'admin', governorateId: 'A', isSuperAdmin: false };
test('governorate admin can list, upload and create banners restricted to their own governorate', async () => {
  for (const method of ['getBannersForAdmin', 'uploadBannerImage', 'createBanner']) {
    const ctx = context(BannersController, method);
    assert.equal(new RolesGuard(reflector).canActivate(ctx), true);
    assert.equal(new PermissionsGuard(reflector).canActivate(ctx), true);
    assert.equal((Reflect.getMetadata(GUARDS_METADATA, ctx.getHandler()) || []).includes(SuperAdminGuard), false);
  }
  const service = new BannersService({ banner: { create: async args => args.data } });
  for (const governorateIds of [[], ['B'], ['A', 'B']]) {
    const result = await service.createBanner(admin, { imageUrl: '/uploads/banners/test.png', governorateIds });
    assert.equal(result.governorateId, 'A');
    assert.deepEqual(result.governorates.create, [{ governorate: { connect: { id: 'A' } } }]);
  }
});
function context(Controller, method, user = admin, params = {}, body = {}) {
  return { getHandler: () => Controller.prototype[method], getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => ({ user, params, body }) }) };
}
function scopeGuard() {
  const records = { 'driver-a': 'A', 'driver-b': 'B', 'restaurant-a': 'A', 'restaurant-b': 'B',
    'order-a': 'A', 'order-b': 'B', 'zone-a': 'A', 'zone-b': 'B', 'origin-a': 'A', 'origin-b': 'B' };
  const count = async ({ where }) => where.id.in.filter(id => id in records &&
    (!where.governorateId || records[id] === where.governorateId)).length;
  return new AdminScopeGuard(reflector, Object.fromEntries(
    ['driver','restaurant','order','zone','restaurantZone'].map(model => [model, { count }])));
}

test('only a real master admin is super admin, including while viewing a governorate', () => {
  for (const user of [admin, { ...admin, role: 'staff', governorateId: null },
    { ...admin, role: 'staff', isSuperAdmin: true }, { userType: 'restaurant', role: 'admin', isSuperAdmin: true }]) {
    assert.equal(isSuperAdmin(user), false);
    assert.throws(() => new SuperAdminGuard().canActivate(context(AuthController, 'getAllStaff', user)));
  }
  assert.equal(isSuperAdmin({ ...admin, governorateId: null, isSuperAdmin: true }), true);
  assert.equal(isSuperAdmin({ ...admin, isSuperAdmin: true }), true);
});

test('privileged operations have pre-handler guards, especially APK uploads', () => {
  for (const [Controller, methods] of [
    [AppVersionController, ['uploadApk', 'upsertVersion', 'listFiles', 'deleteFile']],
    [GovernoratesController, ['create','migrateExisting','migrateAllToBaghdad','assignAdmin','exportBackup','delete']],
    [AuthController, ['getAllStaff','createStaff','updateStaff','deleteStaff']],
    [SettingsController, ['updateSettings','uploadOnboardingImage']],
  ]) for (const method of methods) {
    assert.ok(Reflect.getMetadata(GUARDS_METADATA, Controller.prototype[method]).includes(SuperAdminGuard), method);
  }
});

test('staff with no wallet permission cannot reward, while explicitly permitted staff can', () => {
  const staff = { ...admin, role: 'staff', permissions: {} };
  const ctx = context(WalletController, 'rewardDriver', staff);
  assert.equal(new RolesGuard(reflector).canActivate(ctx), true);
  assert.throws(() => new PermissionsGuard(reflector).canActivate(ctx));
  staff.permissions = { wallet: { update: true } };
  assert.equal(new PermissionsGuard(reflector).canActivate(ctx), true);
});

test('driver, restaurant, support and order administrative IDs stay inside the selected governorate', async () => {
  const guard = scopeGuard();
  for (const [Controller, method, key, id] of [
    [DriversController, 'updateStatus', 'id', 'driver'],
    [DriversController, 'uploadPhotoByAdmin', 'id', 'driver'],
    [DriversController, 'getDriverDetails', 'id', 'driver'],
    [DriversController, 'deleteDriverByAdmin', 'id', 'driver'],
    [RestaurantsController, 'getById', 'id', 'restaurant'],
    [RestaurantsController, 'activatePlan', 'id', 'restaurant'],
    [RestaurantsController, 'delete', 'id', 'restaurant'],
    [SupportController, 'getAdminChatMessages', 'driverId', 'driver'],
    [SupportController, 'clearChat', 'driverId', 'driver'],
  ]) {
    assert.equal(await guard.canActivate(context(Controller, method, admin, { [key]: id + '-a' })), true);
    await assert.rejects(guard.canActivate(context(Controller, method, admin, { [key]: id + '-b' })), { status: 404 });
  }
  await assert.rejects(guard.canActivate(context(OrdersController, 'manuallyAssign', admin, {},
    { orderId: 'order-a', driverId: 'driver-b' })), { status: 404 });
  await assert.rejects(guard.canActivate(context(OrdersController, 'adminCancelOrder', admin, {},
    { orderId: 'order-b' })), { status: 404 });
});

test('bulk prices and restaurant-zone relationships cannot reference another governorate', async () => {
  const guard = scopeGuard();
  const body = { targetRestaurantZoneId: 'origin-a', items: [{ deliveryZoneId: 'zone-a' }, { deliveryZoneId: 'zone-b' }] };
  await assert.rejects(guard.canActivate(context(RestaurantsController, 'importZonePrices', admin, {}, body)), { status: 404 });
  body.items.pop();
  assert.equal(await guard.canActivate(context(RestaurantsController, 'importZonePrices', admin, {}, body)), true);
  await assert.rejects(guard.canActivate(context(RestaurantsController, 'update', admin,
    { id: 'restaurant-a' }, { restaurantZoneId: 'origin-b' })), { status: 404 });
});

test('scope guard leaves phone endpoints and their request payloads untouched', async () => {
  const guard = new AdminScopeGuard(reflector, new Proxy({}, { get() { throw Error('Unexpected DB access'); } }));
  for (const [Controller, method, userType] of [
    [DriversController, 'getProfile','driver'], [DriversController,'updateAvailability','driver'],
    [WalletController,'recharge','driver'], [RestaurantsController,'getZones','restaurant'],
    [RestaurantsController,'getProfile','restaurant'], [OrdersController,'createOrder','restaurant'],
    [OrdersController,'acceptOrder','driver'], [OrdersController,'updateStatus','driver'],
    [AppVersionController,'getVersion',undefined], [GovernoratesController,'findPublicList',undefined],
  ]) assert.equal(await guard.canActivate(context(Controller, method, { userType })), true);
});

test('banner writes deny global/shared/foreign targets but allow exclusively owned banners', async () => {
  let writes = 0;
  for (const target of [[], ['B'], ['A','B'], ['A']]) {
    const service = new BannersService({ banner: {
      findUnique: async () => ({ governorateId: null, governorates: target.map(governorateId => ({ governorateId })) }),
      update: async () => { writes++; return {}; }, delete: async () => { writes++; },
    } });
    for (const op of [() => service.updateBanner(admin,'banner',{title:'new'}), () => service.deleteBanner(admin,'banner')]) {
      if (target.length === 1 && target[0] === 'A') await op();
      else await assert.rejects(op(), { status: 403 });
    }
  }
  assert.equal(writes,2);
});

test('admin custom notifications target only accounts in the governorate before emitting', async () => {
  const rooms = [];
  const service = new NotificationsService({ driver: { findMany: async ({ where }) => {
    assert.equal(where.governorateId,'A');
    return [{ id:'driver-a', fcmToken:null }];
  } } }, { notifyCustomNotification: (room, payload) => rooms.push({ room, payload }) });
  await service.sendCustomNotification({target:'drivers', title:'t',body:'b'},'A');
  assert.deepEqual(rooms,[{room:'driver:driver-a',payload:{title:'t',body:'b'}}]);
  rooms.length=0;
  await assert.rejects(service.sendCustomNotification({target:'drivers',ids:['driver-a','driver-b'],title:'t',body:'b'},'A'),{status:404});
  assert.equal(rooms.length,0);
});

test('admin restaurant creation preserves the acting governorate instead of accepting another one', async () => {
  let data;
  const controller = new RestaurantsController({create: async value => { data=value; }}, {}, {}, {});
  await controller.create(admin,{name:'test',governorateId:'B'});
  assert.equal(data.governorateId,'A');
});

const { NotificationsController } = require('../src/notifications/notifications.controller');
const { resolveGovernorateManagerPermissions } = require('../src/auth/governorate-manager-permissions');
test('governorate manager can send notifications only within their province', async () => {
  const full = { read: true, create: true, update: true, delete: true };
  const legacy = Object.fromEntries(
    ['orders', 'drivers', 'restaurants', 'zones', 'settings', 'support'].map(resource => [resource, { ...full }]),
  );
  const manager = {
    userType: 'admin', role: 'staff', governorateId: 'A',
    permissions: resolveGovernorateManagerPermissions({ role: 'staff', governorateId: 'A', permissions: legacy }),
  };
  const guard = new PermissionsGuard(reflector);
  assert.equal(guard.canActivate(context(NotificationsController, 'sendNotification', manager)), true);
  assert.equal(guard.canActivate(context(NotificationsController, 'uploadImage', manager)), true);
  const scopes = [];
  const controller = new NotificationsController({ sendCustomNotification: async (_payload, scope) => scopes.push(scope) });
  const payload = { target: 'drivers', title: 'title', body: 'body' };
  await controller.sendNotification({ user: manager }, payload);
  assert.deepEqual(scopes, ['A']);
  await assert.rejects(controller.sendNotification({ user: manager }, { ...payload, governorateIds: ['B'] }), { status: 403 });
  await assert.rejects(controller.getTemplates({ user: manager }), { status: 403 });
  assert.equal(controller.uploadImage({ user: manager }, { filename: 'test.png' }).url, '/uploads/notifications/test.png');

  const revoked = { ...manager, permissions: { ...manager.permissions, notifications: { read: true, create: false } } };
  assert.throws(() => guard.canActivate(context(NotificationsController, 'sendNotification', revoked)), { status: 403 });
  await assert.rejects(controller.sendNotification({ user: revoked }, payload), { status: 403 });
  await assert.rejects(controller.sendNotification({ user: { ...manager, governorateId: null } }, payload), { status: 403 });
  assert.deepEqual(scopes, ['A']);
});
test('notification controller prevents province override and allows explicit master scopes', async () => {
  const calls = [];
  const controller = new NotificationsController({ sendCustomNotification: async (payload, scope) => calls.push(scope) });
  const payload = { target: 'drivers', title: 't', body: 'b' };
  await controller.sendNotification({ user: admin }, payload);
  assert.deepEqual(calls, ['A']);
  for (const governorateIds of [[], ['B'], ['A']]) {
    await assert.rejects(controller.sendNotification({ user: admin }, { ...payload, governorateIds }), { status: 403 });
  }
  const master = { ...admin, isSuperAdmin: true };
  await controller.sendNotification({ user: master }, { ...payload, governorateIds: [] });
  await controller.sendNotification({ user: master }, { ...payload, governorateIds: ['A', 'B'] });
  assert.deepEqual(calls, ['A', [], ['A', 'B']]);
  await assert.rejects(controller.sendNotification({ user: master }, { ...payload, governorateIds: null }), { status: 400 });
});

test('notification recipients use selected provinces or explicit all, rejecting invalid scopes before sending', async () => {
  const selections = [], rooms = [];
  const service = new NotificationsService({
    governorate: { count: async ({ where }) => where.id.in.filter(id => ['A', 'B'].includes(id)).length },
    restaurant: { findMany: async ({ where }) => { selections.push(where); return [{ id: 'r', fcmToken: null }]; } },
  }, { notifyCustomNotification: room => rooms.push(room) });
  const payload = { target: 'restaurants', title: 't', body: 'b' };
  await service.sendCustomNotification(payload, ['A', 'B']);
  await service.sendCustomNotification(payload, []);
  assert.deepEqual(selections, [{ governorateId: { in: ['A', 'B'] } }, {}]);
  await assert.rejects(service.sendCustomNotification(payload, ['missing']), { status: 404 });
  await assert.rejects(service.sendCustomNotification(payload, [null]), { status: 400 });
  assert.equal(rooms.length, 2);
});
