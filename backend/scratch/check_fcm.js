const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const restaurants = await prisma.restaurant.findMany({
    select: {
      id: true,
      name: true,
      phone: true,
      fcmToken: true,
    },
    take: 5,
  });

  const drivers = await prisma.driver.findMany({
    select: {
      id: true,
      name: true,
      phone: true,
      fcmToken: true,
    },
    take: 5,
  });

  console.log('=== RESTAURANTS ===');
  console.log(JSON.stringify(restaurants, null, 2));

  console.log('=== DRIVERS ===');
  console.log(JSON.stringify(drivers, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
