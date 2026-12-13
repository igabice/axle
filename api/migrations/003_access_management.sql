-- migration 003 — invitations, so an account can be created by someone other
-- than the person who will use it, without a shared password ever existing.

alter table app_user add column last_login_at timestamptz;

-- An invitation is a one-time grant: a role set, an address, and a token whose
-- hash is the only copy kept. The link is shown once, at creation.
create table user_invitation (
  id           uuid primary key default gen_random_uuid(),
  email        text not null,
  display_name text not null,
  badge        text,
  roles        jsonb not null,
  token_hash   text not null unique,
  invited_by   uuid references app_user(id),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  accepted_at  timestamptz,
  revoked_at   timestamptz,
  constraint user_invitation_roles_present check (jsonb_array_length(roles) > 0)
);

-- One live invitation per address: a second one would strand the first link.
create unique index user_invitation_pending_email_idx
  on user_invitation (lower(email))
  where accepted_at is null and revoked_at is null;

create index user_invitation_email_idx on user_invitation (lower(email));
