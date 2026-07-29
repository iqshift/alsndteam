const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function main() {
  const drivers = await p.driver.findMany({
    where: { fcmToken: { not: null } },
    select: { name: true, fcmToken: true },
    take: 5
  });
  const restaurants = await p.restaurant.findMany({
    where: { fcmToken: { not: null } },
    select: { name: true, fcmToken: true },
    take: 5
  });

  console.log('=== DRIVER TOKENS ===');
  drivers.forEach(d => console.log(d.name + ': ' + (d.fcmToken || '').slice(0, 30) + '...'));
  console.log('=== RESTAURANT TOKENS ===');
  restaurants.forEach(r => console.log(r.name + ': ' + (r.fcmToken || '').slice(0, 30) + '...'));
}

main().finally(() => p.$disconnect());
