const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');
const { Reflector } = require('@nestjs/core');
const { AdminScopeGuard } = require('../src/common/guards/admin-scope.guard');
const { RolesGuard } = require('../src/common/guards/roles.guard');
const { PermissionsGuard } = require('../src/common/guards/permissions.guard');
const { RestaurantsController } = require('../src/restaurants/restaurants.controller');
const { OrdersController } = require('../src/orders/orders.controller');
const { ZonesController } = require('../src/zones/zones.controller');
const { BannersController } = require('../src/banners/banners.controller');
const { NotificationsController } = require('../src/notifications/notifications.controller');
const { AuthController } = require('../src/auth/auth.controller');
const { GovernoratesController } = require('../src/governorates/governorates.controller');
const { SettingsController } = require('../src/settings/settings.controller');

test('published restaurant routes do not acquire admin-only guards', async () => {
  const reflector = new Reflector();
  const prisma = new Proxy({}, { get: () => { throw new Error('Mobile request reached an admin database scope check'); } });
  const user = { id: 'restaurant-a', userType: 'restaurant', role: 'restaurant', governorateId: 'gov-a' };
  const endpoints = [
    [AuthController, ['registerRestaurant', 'uploadLogo', 'login', 'refresh', 'getProfile']],
    [GovernoratesController, ['findPublicList']],
    [SettingsController, ['getPublicSettings']],
    [RestaurantsController, ['getProfile', 'getZones', 'getSettings', 'updateLocation']],
    [OrdersController, ['createOrder', 'getRestaurantOrders', 'cancelOrder']],
    [ZonesController, ['findAllRestaurantZones']],
    [BannersController, ['getBannersForRestaurant']],
    [NotificationsController, ['registerToken', 'unregisterToken']],
  ];
  for (const [Controller, methods] of endpoints) {
    for (const method of methods) {
      const context = {
        getClass: () => Controller,
        getHandler: () => Controller.prototype[method],
        switchToHttp: () => ({ getRequest: () => ({ user, params: {}, body: {}, headers: {} }) }),
      };
      assert.equal(new RolesGuard(reflector).canActivate(context), true, `${Controller.name}.${method}: role`);
      assert.equal(new PermissionsGuard(reflector).canActivate(context), true, `${Controller.name}.${method}: permission`);
      assert.equal(await new AdminScopeGuard(reflector, prisma).canActivate(context), true, `${Controller.name}.${method}: scope`);
    }
  }
});
