const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

async function main() {
  const prisma = new PrismaClient();
  const hash = await bcrypt.hash('123456', 12);
  
  await prisma.admin.update({
    where: { phone: '07766898208' },
    data: { name: 'مصطفى', passwordHash: hash },
  });
  
  console.log('Admin name updated to مصطفى with password 123456');
  await prisma.$disconnect();
}

main().catch(console.error);
