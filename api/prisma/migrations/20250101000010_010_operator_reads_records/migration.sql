-- migration 010 — every seeded role can view submitted sheets and look up
-- records. Recording, signing and voiding stay limited by the sheet permissions.
insert into app_role_permission (role_key, permission_key)
select 'operator', 'records.read'
where exists (select 1 from app_role where key = 'operator')
on conflict do nothing;
