-- migration 009 — optional comment on a signature (the reviewer's note).
alter table session_signature add column comment text;
