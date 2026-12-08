// Emergency reset when the owner forgets their password.
// Run: pnpm --filter @vidya/db run reset-password 9999999999 "new-password"
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const [phone, password] = process.argv.slice(2);
if (!phone || !password || password.length < 8) {
  console.error('Usage: pnpm --filter @vidya/db run reset-password <10-digit phone> <new password, 8+ chars>');
  process.exit(1);
}
const prisma = new PrismaClient();
(async () => {
  const user = await prisma.user.findFirst({ where: { phone } });
  if (!user) throw new Error('No user with phone ' + phone);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 10), active: true } });
  await prisma.auditLog.create({
    data: { schoolId: user.schoolId, action: 'auth.password_reset_cli', entity: 'User', entityId: user.id, summary: `Password of ${user.name} reset from the server command line` },
  });
  console.log(`Password changed for ${user.name} (${user.role}).`);
})()
  .catch((e) => { console.error(e.message); process.exit(1); })
  .finally(() => prisma.$disconnect());
