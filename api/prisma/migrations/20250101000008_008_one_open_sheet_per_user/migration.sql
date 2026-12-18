-- migration 008 — a user can have only one open sheet at a time.
-- A partial unique index lets a user keep many submitted, signed or void sheets
-- but only one row with status = 'open'. Concurrent open requests race on this
-- index, so only one can succeed.
--
-- If a database already holds two or more open sheets for one user, this index
-- cannot be created: submit or void the extra sheets first, then run migrate.
create unique index inspection_session_one_open_per_user
  on inspection_session (opened_by)
  where status = 'open' and opened_by is not null;
