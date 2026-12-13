import { hashSecret } from './auth.ts';
import { db } from './db.ts';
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
  const existing = await db().query<{ id: string }>(
    user.badge ? 'select id from app_user where badge = $1' : 'select id from app_user where email = $1',
    [user.badge ?? user.email],
  );
  let id = existing.rows[0]?.id;
  if (!id) {
    const inserted = await db().query<{ id: string }>(
      `insert into app_user (badge, email, display_name, pin_hash, password_hash)
       values ($1, $2, $3, $4, $5) returning id`,
      [
        user.badge ?? null,
        user.email ?? null,
        user.name,
        user.kind === 'pin' ? hashSecret(user.secret) : null,
        user.kind === 'password' ? hashSecret(user.secret) : null,
      ],
    );
    id = inserted.rows[0]!.id;
  }
  for (const role of user.roles) {
    await db().query(
      'insert into app_user_role (user_id, role) values ($1, $2) on conflict do nothing',
      [id, role],
    );
  }
}

await db().query(
  `insert into device (device_uid, label)
   values ('DEV-TABLET-01', 'QA station tablet 1')
   on conflict (device_uid) do nothing`,
);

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
