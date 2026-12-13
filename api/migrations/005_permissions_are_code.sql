-- migration 005 — a permission is a field of a role, not a row a shop creates.
--
-- The catalogue now lives in api/src/permissions.ts, next to the
-- requirePermission() calls that enforce it, so the API can never report a
-- permission that no route checks. Only the grants stay in the database:
-- app_role_permission names a key from the catalogue.

alter table app_role_permission
  drop constraint if exists app_role_permission_permission_key_fkey;

drop table if exists app_permission;
