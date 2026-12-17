import { hashSecret } from './auth.ts';
import { closeDb, db } from './db.ts';
import { migrate } from './migrate.ts';
import { loadTemplateFiles, upsertTemplate } from './templates/loader.ts';
import type { UserRole } from './templates/types.ts';

await migrate();

interface SeedUser {
  badge?: string;
  email?: string;
  name: string;
  secret: string;
  roles: UserRole[];
  kind: 'pin' | 'password';
}

const users: SeedUser[] = [
  { badge: 'OP-101', name: 'Dana Whitfield', secret: '1234', roles: ['operator'], kind: 'pin' },
  { badge: 'SUP-201', name: 'Marcus Bell', secret: '4321', roles: ['supervisor'], kind: 'pin' },
  { badge: 'QA-301', name: 'Priya Raman', secret: '1111', roles: ['quality'], kind: 'pin' },
  { email: 'manager@ronsco.local', name: 'Priya Raman', secret: 'quality123', roles: ['quality'], kind: 'password' },
  { email: 'supervisor@ronsco.local', name: 'Marcus Bell', secret: 'supervisor123', roles: ['supervisor'], kind: 'password' },
  { email: 'auditor@customer.example', name: 'Customer Auditor', secret: 'auditor123', roles: ['auditor'], kind: 'password' },
  { email: 'admin@ronsco.local', name: 'System Admin', secret: 'admin123', roles: ['admin'], kind: 'password' },
];

for (const user of users) {
  const existing = await db().appUser.findFirst({
    where: user.badge ? { badge: user.badge } : { email: user.email },
    select: { id: true },
  });
  const id =
    existing?.id ??
    (
      await db().appUser.create({
        data: {
          badge: user.badge ?? null,
          email: user.email ?? null,
          displayName: user.name,
          pinHash: user.kind === 'pin' ? hashSecret(user.secret) : null,
          passwordHash: user.kind === 'password' ? hashSecret(user.secret) : null,
        },
        select: { id: true },
      })
    ).id;
  for (const role of user.roles) {
    await db().appUserRole.createMany({
      data: [{ userId: id, role }],
      skipDuplicates: true,
    });
  }
}

await db().device.upsert({
  where: { deviceUid: 'DEV-TABLET-01' },
  create: { deviceUid: 'DEV-TABLET-01', label: 'QA station tablet 1' },
  update: {},
});

for (const def of await loadTemplateFiles()) {
  const row = await upsertTemplate(db(), def);
  console.log(`template ${row.document_number} rev ${row.document_revision} -> ${row.id}`);
}

console.log('seeded users:');
console.log('  floor    OP-101  / 1234      (operator, device DEV-TABLET-01)');
console.log('  floor    SUP-201 / 4321      (supervisor, device DEV-TABLET-01)');
console.log('  floor    QA-301  / 1111      (quality, device DEV-TABLET-01)');
console.log('  web      supervisor@ronsco.local / supervisor123');
console.log('  web      manager@ronsco.local    / quality123');
console.log('  web      auditor@customer.example / auditor123');
console.log('  web      admin@ronsco.local      / admin123');

await closeDb();
