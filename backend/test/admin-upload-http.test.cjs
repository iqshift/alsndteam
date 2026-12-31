const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
require('ts-node/register/transpile-only');
const { Module } = require('@nestjs/common');
const { NestFactory, Reflector } = require('@nestjs/core');
const { AppVersionController } = require('../src/app-version/app-version.controller');
const { AppVersionService } = require('../src/app-version/app-version.service');
const { RolesGuard } = require('../src/common/guards/roles.guard');

test('HTTP rejects a governorate APK upload before any file is written; public version contract still works', async () => {
  const version = { currentVersion: '1.0.0', minRequiredVersion: '1.0.0', downloadUrl: '', forceUpdate: false };
  class UploadTestModule {}
  Module({ controllers: [AppVersionController], providers: [
    { provide: AppVersionService, useValue: { getVersion: async () => version } },
  ] })(UploadTestModule);
  const app = await NestFactory.create(UploadTestModule, { logger: false });
  // Isolate HTTP guard/interceptor ordering from real auth, DB, Redis and Firebase.
  app.useGlobalGuards({ canActivate(ctx) {
    const req = ctx.switchToHttp().getRequest();
    if (req.headers['x-test-admin']) req.user = {
      id: 'province-admin', userType: 'admin', role: 'admin', governorateId: 'A', isSuperAdmin: false,
    };
    return true;
  } }, new RolesGuard(new Reflector()));
  const filename = `permission-test-${randomUUID()}.apk`;
  const output = path.join(process.cwd(), 'uploads', 'apk', filename);
  assert.equal(fs.existsSync(output), false);
  try {
    await app.listen(0, '127.0.0.1');
    const url = await app.getUrl();
    const publicResponse = await fetch(`${url}/app-version/restaurant`);
    assert.equal(publicResponse.status, 200);
    assert.deepEqual(await publicResponse.json(), version);
    const form = new FormData();
    form.append('apk', new Blob(['test'], { type: 'application/vnd.android.package-archive' }), filename);
    const response = await fetch(`${url}/app-version/upload/driver`, {
      method: 'POST', headers: { 'x-test-admin': 'true' }, body: form,
    });
    assert.equal(response.status, 403);
    assert.equal(fs.existsSync(output), false, 'Unauthorized upload must not create a file');
  } finally {
    await app.close();
    // Clean up only our unique test file if a regression caused it to be written.
    if (fs.existsSync(output)) fs.unlinkSync(output);
  }
});
