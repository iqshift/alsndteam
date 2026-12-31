const assert = require('node:assert/strict');
const { test } = require('node:test');
require('ts-node/register/transpile-only');
const { JwtAuthGuard } = require('../src/common/guards/jwt-auth.guard');
const { isSuperAdmin } = require('../src/common/guards/super-admin.guard');
test('governorate view restricts master requests without changing the original identity or mobile requests', async () => {
  const base = Object.getPrototypeOf(JwtAuthGuard.prototype);
  const original = base.canActivate;
  base.canActivate = async () => true;
  try {
    const guard = new JwtAuthGuard({ getAllAndOverride: () => false }, { governorate: { findUnique: async ({where}) => where.id === 'A' ? {id:'A'} : null } });
    const run = async (user, headers) => {
      const req = { user: {...user}, headers };
      await guard.canActivate({ getHandler:()=>{},getClass:()=>{},switchToHttp:()=>({getRequest:()=>req}) });
      return req.user;
    };
    const master = { userType:'admin', role:'admin', governorateId:null };
    const scoped = await run(master, {'x-governorate-view':'true','x-override-governorate-id':'A'});
    assert.equal(scoped.governorateId,'A');
    assert.equal(isSuperAdmin(scoped),false);
    assert.equal(isSuperAdmin(await run(master,{})),true);
    assert.equal(master.governorateId,null);
    for (const id of ['all','missing',undefined]) await assert.rejects(run(master,{'x-governorate-view':'true','x-override-governorate-id':id}),{status:400});
    const province={userType:'admin',role:'admin',governorateId:'B'};
    assert.equal((await run(province,{'x-governorate-view':'true','x-override-governorate-id':'A'})).governorateId,'B');
    const driver={userType:'driver',id:'driver'};
    assert.deepEqual(await run(driver,{}),driver);
  } finally { base.canActivate = original; }
});
