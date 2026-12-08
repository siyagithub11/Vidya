// Add a new school with its owner. The owner then logs in and finishes the setup wizard.
// Run: pnpm --filter @vidya/db run create-school "School name" "Owner name" 9876543210 "owner-password"
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const [name, ownerName, phone, password] = process.argv.slice(2);
if (!name || !ownerName || !/^[6-9]\d{9}$/.test(phone ?? '') || (password ?? '').length < 8) {
  console.error('Usage: pnpm --filter @vidya/db run create-school "<school name>" "<owner name>" <10-digit phone> "<password, 8+ chars>"');
  process.exit(1);
}
const prisma = new PrismaClient();
(async () => {
  if (await prisma.user.findFirst({ where: { phone } })) throw new Error('This phone already has a Vidya account');
  const school = await prisma.school.create({ data: { name } });
  const owner = await prisma.user.create({
    data: { schoolId: school.id, name: ownerName, phone, role: 'OWNER', passwordHash: await bcrypt.hash(password, 10) },
  });
  await prisma.auditLog.create({
    data: { schoolId: school.id, actorId: owner.id, action: 'school.create', entity: 'School', entityId: school.id, summary: `School "${name}" created with owner ${ownerName}` },
  });
  console.log(`Created "${name}". ${ownerName} can log in with ${phone} and will see the setup wizard.`);
})()
  .catch((e) => { console.error(e.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
