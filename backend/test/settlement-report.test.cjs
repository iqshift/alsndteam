const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');
const { Reflector } = require('@nestjs/core');
const { GUARDS_METADATA } = require('@nestjs/common/constants');
const { RolesGuard } = require('../src/common/guards/roles.guard');
const { SuperAdminGuard } = require('../src/common/guards/super-admin.guard');
const { SettlementReportController } = require('../src/settlements/settlement-report.controller');
const { SettlementReportService } = require('../src/settlements/settlement-report.service');

const context = (user, method) => ({
  getClass: () => SettlementReportController,
  getHandler: () => SettlementReportController.prototype[method],
  switchToHttp: () => ({ getRequest: () => ({ user }) }),
});

test('settlement reports require a real super admin', () => {
  const reflector = new Reflector();
  const guards = Reflect.getMetadata(GUARDS_METADATA, SettlementReportController) || [];
  assert.ok(guards.includes(SuperAdminGuard));
  const master = { userType: 'admin', role: 'admin', isSuperAdmin: true, governorateId: null };
  assert.equal(new RolesGuard(reflector).canActivate(context(master, 'summary')), true);
  assert.equal(new SuperAdminGuard().canActivate(context(master, 'summary')), true);
  for (const user of [
    { ...master, isSuperAdmin: false, governorateId: 'gov-a' },
    { ...master, userType: 'restaurant' },
    { ...master, userType: 'driver' },
  ]) {
    assert.throws(() => new SuperAdminGuard().canActivate(context(user, 'summary')));
  }
});

test('reports only read bounded historical records and enforce archive export cap', async () => {
  const calls = [];
  const prisma = {
    $queryRaw: async query => { calls.push({ type: 'raw', query }); return []; },
    governorateSettlement: {
      findMany: async args => { calls.push({ type: 'archive', args }); return []; },
    },
  };
  const service = new SettlementReportService(prisma);
  await service.summary({ year: '2026', month: '10', governorateId: 'gov-a' });
  await service.ledger({ year: '2026', month: '10', page: '2' });
  await service.ledger({ year: '2026', month: '10' }, true);
  await service.archive({ year: '2026', month: '10', page: '2' });
  await service.archive({ year: '2026', month: '10' }, true);
  assert.equal(calls.length, 5);
  assert.ok(calls[0].query.sql.includes('WITH movements AS'));
  assert.ok(calls[0].query.sql.includes('wallet_transactions'));
  assert.ok(calls[0].query.sql.includes('restaurant_subscriptions'));
  assert.ok(calls[0].query.sql.includes('governorate_settlements'));
  assert.ok(calls[2].query.values.includes(5001));
  assert.equal(calls[3].args.skip, 50);
  assert.equal(calls[3].args.take, 51);
  assert.equal(calls[4].args.take, 5001);
  assert.equal(calls[0].query.values.filter(v => v instanceof Date).length, 6);
  await assert.rejects(service.summary({ year: '2026', month: '13' }));
  await assert.rejects(service.ledger({ year: '2026', page: '-1' }));
  prisma.governorateSettlement.findMany = async () => Array(5001).fill({ id: 'x' });
  await assert.rejects(service.archive({ year: '2026' }, true), /5000/);
  prisma.$queryRaw = async () => Array(5001).fill({ id: 'x' });
  await assert.rejects(service.ledger({ year: '2026' }, true), /5000/);
});

test('ledger CSV exports every selected row and protects spreadsheet cells', async () => {
  const calls = [];
  const controller = new SettlementReportController({
    ledger: async (filter, exportAll) => {
      calls.push({ filter, exportAll });
      return { rows: [{ kind: 'recharge', reference: '=unsafe', occurredAt: new Date('2026-10-01T00:00:00Z'),
        governorateName: 'بغداد', sourceName: 'وكيل', amount: '1000.00' }] };
    },
  });
  const headers = {};
  let body = '';
  await controller.exportLedger({ year: '2026' }, {
    setHeader: (name, value) => { headers[name] = value; },
    send: value => { body = value; },
  });
  assert.deepEqual(calls, [{ filter: { year: '2026' }, exportAll: true }]);
  assert.match(headers['Content-Disposition'], /settlement-ledger\.csv/);
  assert.match(body, /"'=unsafe"/);
  assert.match(body, /2026-10-01T00:00:00\.000Z/);
});
