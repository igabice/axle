-- migration 002 — identity, device enrolment and the deltas described in
-- "Axle QA — Solution Architecture & Feature Outline" section 7.

-- ---------------------------------------------------------------------------
-- Identity. A signature with no identity is a decoration.
-- ---------------------------------------------------------------------------

create table app_user (
  id            uuid primary key default gen_random_uuid(),
  badge         text unique,                          -- floor login
  email         text unique,                          -- office login
  display_name  text not null,
  pin_hash      text,                                 -- scrypt, floor
  password_hash text,                                 -- scrypt, office
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  constraint app_user_identifies check (badge is not null or email is not null)
);

create table app_user_role (
  user_id uuid not null references app_user(id) on delete cascade,
  role    text not null check (role in (
    'operator', 'supervisor', 'quality', 'quality_engineer', 'auditor', 'admin'
  )),
  primary key (user_id, role)
);

-- A shared tablet is identified, not anonymous: the PIN is bound to a device.
create table device (
  id           uuid primary key default gen_random_uuid(),
  device_uid   text not null unique,
  label        text,
  is_active    boolean not null default true,
  enrolled_at  timestamptz not null default now(),
  last_seen_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Session deltas
-- ---------------------------------------------------------------------------

alter table inspection_session add column opened_by uuid references app_user(id);
alter table inspection_session add column startup boolean not null default false;
alter table inspection_session add column record_hash text;

-- The resolved "what was due" set, frozen at entry — the same idea as
-- measurement.limits, one level up.
alter table session_unit add column due_snapshot jsonb;

alter table session_signature add column user_id uuid references app_user(id);
alter table session_signature add column meaning text
  check (meaning in ('recorded', 'reviewed', 'approved'));
alter table session_signature add column record_hash text;

-- Offline: when the reading was taken and when the server learned about it
-- are two different facts.
alter table measurement add column entered_at_device timestamptz;

alter table record_event add column request_id text;
alter table record_event add column before jsonb;
alter table record_event add column after jsonb;

-- Start-up, first-off, tool change and re-qualification sit outside the
-- ten-axle count, so they cannot be a session_unit.
create table check_event (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in (
    'startup', 'first_off', 'tool_change', 'requalification'
  )),
  session_id      uuid references inspection_session(id),
  session_unit_id uuid references session_unit(id),
  operator        text,
  axles_since     integer,
  note            text,
  occurred_at     timestamptz not null default now()
);

create index session_unit_session_idx on session_unit (session_id, column_no, position);
create index session_signature_session_idx on session_signature (session_id);
create index app_user_role_role_idx on app_user_role (role);
