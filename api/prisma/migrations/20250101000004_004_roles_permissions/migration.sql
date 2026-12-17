-- migration 004 — roles and permissions become rows a shop can shape, instead
-- of a TypeScript union that needed a release to change.
--
-- The permission keys below are the ones routes actually check with
-- requirePermission(). A key that no route checks grants nothing, however
-- plausible it looks, so the API marks the difference in its responses.

-- The six fixed roles are now seed data. Drop the closed set first.
alter table app_user_role drop constraint app_user_role_role_check;

-- Roles, permissions and invitations are named by key, not by UUID, and the
-- trail has to carry those keys just as it carries row ids.
alter table record_event alter column entity_id type text;

create table app_role (
  key        text primary key,
  label      text not null,
  summary    text not null default '',
  is_system  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_role_key_format check (key ~ '^[a-z][a-z0-9_]{1,39}$')
);

create table app_permission (
  key         text primary key,
  label       text not null,
  description text not null default '',
  group_label text not null default 'General',
  is_system   boolean not null default false,
  sort_order  integer not null default 100,
  created_at  timestamptz not null default now(),
  constraint app_permission_key_format check (key ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$')
);

create table app_role_permission (
  role_key       text not null references app_role(key) on delete cascade,
  permission_key text not null references app_permission(key) on delete cascade,
  granted_at     timestamptz not null default now(),
  primary key (role_key, permission_key)
);

create index app_role_permission_permission_idx on app_role_permission (permission_key);

insert into app_role (key, label, summary, is_system) values
  ('operator', 'Operator', 'Runs the sheet at the machine. Badge and PIN on an enrolled tablet.', true),
  ('supervisor', 'Supervisor', 'Owns the shift: records, reviews and voids, but cannot rewrite the audit trail.', true),
  ('quality', 'Quality', 'The QA department. Signs off records, voids, and reads the audit trail.', true),
  ('quality_engineer', 'Quality engineer', 'Reads process data and records; does not enter or sign sheets.', true),
  ('auditor', 'Customer auditor', 'Read-only access for a customer or registrar visiting the shop.', true),
  ('admin', 'Administrator', 'Manages people, roles and the template library.', true);

insert into app_permission (key, label, description, group_label, is_system, sort_order) values
  ('sheets.open', 'Open a sheet', 'Start a new QAF 7.1-A31 sheet for a date and shift.', 'Sheets', true, 10),
  ('sheets.enter', 'Scan and record readings', 'Scan axle serials, enter readings, submit and record tool changes.', 'Sheets', true, 20),
  ('sheets.sign', 'Sign a sheet', 'Sign a submitted sheet as reviewed or approved.', 'Sheets', true, 30),
  ('sheets.void', 'Void a sheet', 'Void a sheet with a reason. The void itself stays in the audit trail.', 'Sheets', true, 40),
  ('records.read', 'Read records', 'Review queue, record lookup by axle serial, and sheet detail.', 'Records', true, 50),
  ('records.export', 'Export PDF/A copies', 'Download the signed record as a PDF/A copy of both form pages.', 'Records', true, 60),
  ('audit.read', 'Read the audit trail', 'See every event recorded against a sheet.', 'Records', true, 70),
  ('insights.read', 'View insights', 'Record volume and reject-rate dashboard.', 'Records', true, 80),
  ('templates.manage', 'Reload the template library', 'Re-read the controlled form definitions from disk.', 'Administration', true, 90),
  ('users.manage', 'Manage people', 'Invite people, assign roles, set floor PINs, enable and disable accounts.', 'Administration', true, 100),
  ('roles.manage', 'Manage roles and permissions', 'Create and edit roles, and decide what each one grants.', 'Administration', true, 110);

insert into app_role_permission (role_key, permission_key)
select 'operator', key from app_permission where key in ('sheets.open', 'sheets.enter')
union all
select 'supervisor', key from app_permission
 where key in ('sheets.open', 'sheets.enter', 'sheets.sign', 'sheets.void',
               'records.read', 'records.export', 'insights.read')
union all
select 'quality', key from app_permission
 where key in ('sheets.open', 'sheets.sign', 'sheets.void',
               'records.read', 'records.export', 'audit.read', 'insights.read')
union all
select 'quality_engineer', key from app_permission
 where key in ('records.read', 'records.export', 'insights.read')
union all
select 'auditor', key from app_permission
 where key in ('records.read', 'records.export', 'audit.read', 'insights.read')
union all
select 'admin', key from app_permission;

-- A role assignment can only name a role that exists. Deleting a role is
-- refused by the API while anyone holds it, so the cascade is a backstop.
alter table app_user_role
  add constraint app_user_role_role_fkey
  foreign key (role) references app_role(key) on update cascade on delete cascade;
