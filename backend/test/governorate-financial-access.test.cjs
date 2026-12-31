const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');

const { Reflector } = require('@nestjs/core');
const { PermissionsGuard } = require('../src/common/guards/permissions.guard');
const { AdminScopeGuard } = require('../src/common/guards/admin-scope.guard');
const { ReportsController } = require('../src/reports/reports.controller');
const { RestaurantsService } = require('../src/restaurants/restaurants.service');
const { EmployeesController } = require('../src/employees/employees.controller');
const { EmployeesService } = require('../src/employees/employees.service');
const { WalletController } = require('../src/wallet/wallet.controller');
const { WalletService } = require('../src/wallet/wallet.service');
const {
  resolveGovernorateManagerPermissions,
} = require('../src/auth/governorate-manager-permissions');

const fullAccess = { read: true, create: true, update: true, delete: true };
const legacyPermissions = Object.fromEntries(
  ['orders', 'drivers', 'restaurants', 'zones', 'settings', 'support'].map(
    (resource) => [resource, { ...fullAccess }],
  ),
);

test('legacy governorate managers can read financial reports without broadening ordinary staff permissions', () => {
  const manager = {
    userType: 'admin',
    role: 'staff',
    governorateId: 'A',
    permissions: legacyPermissions,
  };
  const resolved = resolveGovernorateManagerPermissions(manager);
  assert.equal(resolved.reports.read, true);
  assert.equal(resolved.subscriptions.read, true);
  assert.equal(resolved.reports.update, undefined);
  assert.equal(legacyPermissions.reports, undefined);

  const reflector = new Reflector();
  const guard = new PermissionsGuard(reflector);
  const context = {
    getHandler: () => ReportsController.prototype.getPlatformRevenue,
    getClass: () => ReportsController,
    switchToHttp: () => ({ getRequest: () => ({ user: { ...manager, permissions: resolved } }) }),
  };
  assert.equal(guard.canActivate(context), true);

  const limitedStaff = { ...manager, permissions: { ...legacyPermissions, support: { read: true } } };
  assert.equal(resolveGovernorateManagerPermissions(limitedStaff), limitedStaff.permissions);
  const revoked = { ...manager, permissions: { ...legacyPermissions, reports: { read: false } } };
  assert.equal(resolveGovernorateManagerPermissions(revoked).reports.read, false);
  assert.equal(resolveGovernorateManagerPermissions({ ...manager, governorateId: null }), legacyPermissions);
});

test('restaurant list used by subscriptions remains within the manager governorate', async () => {
  let requestedWhere;
  const service = new RestaurantsService({
    governorate: { findFirst: async () => null },
    restaurant: {
      findMany: async ({ where }) => {
        requestedWhere = where;
        return [];
      },
    },
  });
  await service.findAll('A');
  assert.deepEqual(requestedWhere, { governorateId: 'A' });
});

test('platform revenue ignores a governorate override from a scoped manager', () => {
  const controller = new ReportsController({
    getPlatformRevenue: (_from, _to, governorateId) => governorateId,
  });
  assert.equal(
    controller.getPlatformRevenue({ user: { governorateId: 'A' } }, undefined, undefined, 'B'),
    'A',
  );
});

test('legacy governorate manager can manage only province recharge agents', async () => {
  const manager = {
    userType: 'admin', role: 'staff', governorateId: 'A', permissions: legacyPermissions,
  };
  const permissions = resolveGovernorateManagerPermissions(manager);
  assert.deepEqual(permissions.rechargeAgents, {
    read: true, create: true, update: true, delete: false,
  });
  assert.equal(legacyPermissions.rechargeAgents, undefined);
  const guard = new PermissionsGuard(new Reflector());
  for (const handler of [
    EmployeesController.prototype.createEmployee,
    EmployeesController.prototype.getAllEmployees,
    EmployeesController.prototype.updateStatus,
  ]) {
    assert.equal(guard.canActivate({
      getHandler: () => handler,
      getClass: () => EmployeesController,
      switchToHttp: () => ({ getRequest: () => ({ user: { ...manager, permissions } }) }),
    }), true);
  }
  const controller = new EmployeesController({
    createEmployee: data => data,
    getAllEmployees: governorateId => governorateId,
  });
  assert.equal(controller.createEmployee({ user: manager }, {
    name: 'Agent', phone: '123', password: 'secret', governorateId: 'B',
  }).governorateId, 'A');
  assert.equal(controller.getAllEmployees({ user: manager }), 'A');

  let requestedWhere;
  const service = new EmployeesService({
    employee: { findMany: async ({ where }) => { requestedWhere = where; return []; } },
  });
  await service.getAllEmployees('A');
  assert.deepEqual(requestedWhere, { governorateId: 'A' });

  const limitedStaff = { ...manager, permissions: { ...legacyPermissions, support: { read: true } } };
  assert.equal(resolveGovernorateManagerPermissions(limitedStaff), limitedStaff.permissions);
  const revoked = { ...manager, permissions: { ...legacyPermissions, rechargeAgents: { read: false } } };
  assert.equal(resolveGovernorateManagerPermissions(revoked).rechargeAgents.read, false);
});

test('governorate managers can reward local drivers without wallet read access', () => {
  const manager = {
    userType: 'admin', role: 'staff', governorateId: 'A', permissions: legacyPermissions,
  };
  const resolved = resolveGovernorateManagerPermissions(manager);
  assert.equal(resolved.wallet.update, true);
  assert.equal(resolved.wallet.read, false);
  assert.equal(legacyPermissions.wallet, undefined);

  const guard = new PermissionsGuard(new Reflector());
  const context = {
    getHandler: () => WalletController.prototype.rewardDriver,
    getClass: () => WalletController,
    switchToHttp: () => ({ getRequest: () => ({ user: { ...manager, permissions: resolved } }) }),
  };
  assert.equal(guard.canActivate(context), true);
  const revoked = resolveGovernorateManagerPermissions({
    ...manager, permissions: { ...legacyPermissions, wallet: { update: false } },
  });
  assert.equal(revoked.wallet.update, false);
  assert.throws(() => guard.canActivate({
    ...context,
    switchToHttp: () => ({ getRequest: () => ({ user: { ...manager, permissions: revoked } }) }),
  }));
});

test('reward rejects invalid amounts and drivers outside the manager governorate before writing', async () => {
  let writes = 0;
  const transaction = async (callback) => callback({
    driver: {
      findUnique: async () => ({ id: 'driver-b', governorateId: 'B' }),
      update: async () => { writes++; },
    },
    admin: { findUnique: async () => ({ id: 'manager-a', governorateId: 'A' }) },
  });
  const service = new WalletService({ $transaction: transaction }, {});
  await assert.rejects(service.rewardDriver('manager-a', {
    driverId: 'driver-b', amount: 1000, message: 'reward',
  }), { status: 403 });
  await assert.rejects(service.rewardDriver('manager-a', {
    driverId: 'driver-b', amount: -1000, message: 'reward',
  }), { status: 400 });
  assert.equal(writes, 0);
});

test('reward endpoint scopes the target driver to the manager governorate', async () => {
  const guard = new AdminScopeGuard(new Reflector(), {
    driver: {
      count: async ({ where }) =>
        where.id.in.filter((id) => id === 'driver-a' && where.governorateId === 'A').length,
    },
  });
  const context = (driverId) => ({
    getHandler: () => WalletController.prototype.rewardDriver,
    getClass: () => WalletController,
    switchToHttp: () => ({
      getRequest: () => ({
        user: { userType: 'admin', role: 'staff', governorateId: 'A' },
        body: { driverId },
      }),
    }),
  });
  assert.equal(await guard.canActivate(context('driver-a')), true);
  await assert.rejects(guard.canActivate(context('driver-b')), { status: 404 });
});
