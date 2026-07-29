import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const drivers = await prisma.driver.findMany({
    where: { name: { contains: 'احمد' } },
  });

  console.log('Drivers found:', drivers.length);
  for (const d of drivers) {
    console.log(`Driver ID: ${d.id}, Name: ${d.name}, Phone: ${d.phone}, Balance: ${d.walletBalance}, Status: ${d.status}, Avail: ${d.availabilityStatus}`);
    
    const broadcasts = await prisma.orderBroadcast.findMany({
      where: { driverId: d.id },
      include: { order: true }
    });
    console.log(`Broadcasts count: ${broadcasts.length}`);
    for (const b of broadcasts) {
      console.log(`  -> Broadcast Order #${b.order.orderNumber} - Order Value: ${b.order.orderValue}, driverDeduction: ${b.order.driverDeduction}, restaurantCommission: ${b.order.restaurantCommission}`);
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
