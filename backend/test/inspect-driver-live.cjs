const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Client } = require('ssh2');

const source = fs.readFileSync(path.join(__dirname, '..', 'deploy-safe.js'), 'utf8');
const match = source.match(/const config = (\{[\s\S]*?\n\});/);
if (!match) throw new Error('Existing SSH configuration was not found');
const config = vm.runInNewContext(`(${match[1]})`);
const outputDir = path.join(__dirname, '..', 'deploy-backups', 'driver-order-inspection');
fs.mkdirSync(outputDir, { recursive: true });
const connection = new Client();

function remote(command) {
  return new Promise((resolve, reject) => {
    connection.exec(command, (error, stream) => {
      if (error) return reject(error);
      let output = '';
      stream.on('data', data => { output += data; });
      stream.stderr.on('data', data => { output += data; });
      stream.on('close', code => code === 0 ? resolve(output) : reject(new Error(output)));
    });
  });
}

connection.on('ready', async () => {
  try {
    const root = '/var/www/alsnd-backend';
    console.log(await remote(`sha256sum ${root}/src/orders/orders.service.ts ${root}/dist/src/orders/orders.service.js && command -v pg_dump || true; df -h /var/www; pm2 list`));
    await new Promise((resolve, reject) => connection.sftp((error, sftp) => {
      if (error) return reject(error);
      Promise.all([
        ['src/orders/orders.service.ts', 'orders.service.ts'],
        ['prisma/schema.prisma', 'schema.prisma'],
      ].map(([remotePath, localName]) => new Promise((done, fail) => {
        sftp.fastGet(`${root}/${remotePath}`, path.join(outputDir, localName), error => error ? fail(error) : done());
      }))).then(resolve, reject);
    }));
    console.log(`Copied live service to ${outputDir}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    connection.end();
  }
}).on('error', error => {
  console.error(error.message);
  process.exitCode = 1;
}).connect(config);
