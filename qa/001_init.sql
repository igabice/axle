-- Axle QA — initial schema
-- Shaped by QAF 7.1-A31: the unit of record is a sampling SESSION (one printed sheet),
-- not a single axle.
--
-- Sampling rule: 1 in 10. Within each group of ten consecutive axles the first axle is
-- checked in full on the front page. Axles 2 to 10 are recorded on the verso by serial
-- number with a single summary verdict (ACC = summarised accuracy, or REJ).
-- A sheet holds up to three groups = 30 axles, and may hold fewer if a shift ends
-- mid-group, so a partially filled group is a legal state.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Master data
-- ---------------------------------------------------------------------------

create table axle (
  id              uuid primary key default gen_random_uuid(),
  serial          text not null unique,
  axle_class      text not null,                          -- 'K'
  axle_size       text not null,                          -- '6.5x9'
  part_number     text,                                   -- 'RON-A002'
  drawing_number  text,                                   -- 'RON-A002'
  wheelset_size   text check (wheelset_size in ('R','OS')),
  status          text not null default 'awaiting_qa'
                  check (status in ('awaiting_qa','passed','failed','rework','scrapped')),
  created_at      timestamptz not null default now()
);

create index axle_status_idx on axle (status);

-- One row per issued revision of a controlled form. Never updated in place:
-- a new revision is a new row, so historical sessions keep their definition.
create table inspection_template (
  id                uuid primary key default gen_random_uuid(),
  template_key      text not null,                        -- 'ronsco.qaf-7.1-a31'
  document_number   text not null,                        -- 'QAF 7.1-A31'
  document_revision text not null,                        -- '2025-11-25'
  reference_doc     text,                                 -- 'QWI 7.1-05A'
  title             text not null,
  axle_class        text not null,
  axle_size         text not null,
  part_number       text,
  definition        jsonb not null,                       -- the template file
  revision_history  jsonb not null default '[]'::jsonb,   -- changes carried on the sheet itself
  prepared_by       text,
  approved_by       text,
  effective_from    timestamptz not null,
  retired_at        timestamptz,
  unique (document_number, document_revision)
);

-- ---------------------------------------------------------------------------
-- The record
-- ---------------------------------------------------------------------------

-- One printed sheet = one session.
create table inspection_session (
  id               uuid primary key default gen_random_uuid(),
  template_id      uuid not null references inspection_template(id),
  session_date     date not null,
  shift            text check (shift in ('day','afternoon')),
  operator_initial text not null,
  wheelset_size    text check (wheelset_size in ('R','OS')),
  column_count     smallint not null default 3,
  status           text not null default 'open'
                   check (status in ('open','submitted','signed','void')),
  started_at       timestamptz not null default now(),
  submitted_at     timestamptz,
  signed_at        timestamptz,
  -- generated on the device, so an offline sync retry is idempotent
  client_uid       uuid not null unique,
  -- amendments create a new session that supersedes the old one; rows are never edited
  supersedes_id    uuid references inspection_session(id)
);

create index inspection_session_date_idx on inspection_session (session_date desc);

-- One axle slot within a session: either the fully checked axle or one of the followers.
create table session_unit (
  id                 uuid primary key default gen_random_uuid(),
  session_id         uuid not null references inspection_session(id) on delete cascade,
  column_no          smallint not null check (column_no between 1 and 3),
  position           smallint not null check (position between 1 and 10),
  role               text not null check (role in ('full_check','follower')),
  axle_id            uuid references axle(id),
  serial             text,
  serial_recorded_on text check (serial_recorded_on in ('front','verso')),
  -- followers carry one summary verdict; a full-check axle's per-row, per-end
  -- verdicts live on the measurement rows instead
  verdict            text check (verdict in ('acc','rej')),
  unique (session_id, column_no, position)
);

create index session_unit_axle_idx on session_unit (axle_id);

-- One reading. `limits` snapshots the bounds in force at entry time so a later
-- tolerance change cannot silently re-judge a historical record.
create table measurement (
  id              uuid primary key default gen_random_uuid(),
  session_unit_id uuid not null references session_unit(id) on delete cascade,
  characteristic_no smallint not null,
  measure_id      text not null,
  end_side        text not null check (end_side in ('ST','NST')),
  reading_index   smallint not null default 1,            -- 1 = value, 2 = low reading
  value           numeric(12,5),
  text_value      text,
  passed          boolean,
  limits          jsonb not null default '{}'::jsonb,     -- {"lsl":..,"usl":..,"rule":..}
  instrument      text,
  entered_at      timestamptz not null default now(),
  unique (session_unit_id, characteristic_no, measure_id, end_side, reading_index)
);

create index measurement_characteristic_idx on measurement (characteristic_no, passed);

-- ---------------------------------------------------------------------------
-- Supporting records
-- ---------------------------------------------------------------------------

create table session_signature (
  id            uuid primary key default gen_random_uuid(),
  session_id    uuid not null references inspection_session(id) on delete cascade,
  role          text not null check (role in ('operator','supervisor','quality')),
  signer_name   text not null,
  signed_at     timestamptz not null default now(),
  method        text not null default 'stamp'             -- stamp | pin | sso
);

create table session_attachment (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references inspection_session(id) on delete cascade,
  kind         text not null,                             -- photo | sheet_scan | label_photo
  storage_key  text not null,
  created_at   timestamptz not null default now()
);

-- Nonconformance raised from a session unit. Mirrors the AAR Chapter 7 forms.
create table nonconformance (
  id               uuid primary key default gen_random_uuid(),
  session_unit_id  uuid not null references session_unit(id),
  axle_id          uuid references axle(id),
  description      text not null,
  disposition      text check (disposition in ('rework','scrap','concession','return')),
  dispositioned_by text,
  dispositioned_at timestamptz,
  rework_session_id uuid references inspection_session(id),
  created_at       timestamptz not null default now()
);

-- "Tool change every 4 axles" is a process control step that the paper sheet does
-- not record. Captured here so the rule can be evidenced.
create table tool_change (
  id           uuid primary key default gen_random_uuid(),
  occurred_at  timestamptz not null default now(),
  session_id   uuid references inspection_session(id),
  operator     text,
  axles_since  integer,
  note         text
);

-- Append-only trail of who touched what.
create table record_event (
  id          bigserial primary key,
  entity      text not null,
  entity_id   uuid not null,
  action      text not null,
  actor       text,
  payload     jsonb,
  occurred_at timestamptz not null default now()
);
