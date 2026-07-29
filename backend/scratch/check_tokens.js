const { Client } = require('ssh2');
const conn = new Client();
conn.on('ready', () => {
  const script = `
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
Promise.all([
  p.driver.findMany({ where: { fcmToken: { not: null } }, select: { name: true, fcmToken: true }, take: 3 }),
  p.restaurant.findMany({ where: { fcmToken: { not: null } }, select: { name: true, fcmToken: true }, take: 3 }),
]).then(([drivers, restaurants]) => {
  console.log('=== DRIVER TOKENS ===');
  drivers.forEach(d => console.log(d.name + ': ' + (d.fcmToken || '').slice(0, 25) + '...'));
  console.log('=== RESTAURANT TOKENS ===');
  restaurants.forEach(r => console.log(r.name + ': ' + (r.fcmToken || '').slice(0, 25) + '...'));
}).finally(() => p.$disconnect());
`;
  conn.exec(`cd /var/www/alsnd-backend && node -e "${script.replace(/\n/g, ' ').replace(/"/g, '\\"')}" 2>&1`, (err, stream) => {
    stream.on('data', d => process.stdout.write(d));
    stream.stderr.on('data', d => process.stdout.write(d));
    stream.on('close', () => conn.end());
  });
}).connect({ host: '169.58.32.137', port: 22, username: 'root', password: 't1E8UI2RYpjBpyC2C' });
