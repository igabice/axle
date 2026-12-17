-- migration 007 — optional comment for each recorded axle.
alter table session_unit add column if not exists comment text;
