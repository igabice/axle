-- migration 006 — managers can manage people too.
-- The quality role already signs and voids sheets; grant the people screen so
-- a quality manager can invite users and assign roles without an admin login.
insert into app_role_permission (role_key, permission_key)
select r.key, 'users.manage'
  from app_role r
 where r.key = 'quality'
on conflict do nothing;
