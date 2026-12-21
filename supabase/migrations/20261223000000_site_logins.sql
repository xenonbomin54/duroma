-- Website logins the agent's browser may use, one row per account per site.
-- `secret` is the password encrypted by the agent Worker (AES-GCM with its TOKEN_KEY secret);
-- the key is only in the Worker, so this table never holds a readable password.
-- The app lists and deletes rows (site and username only); the Worker reads and writes them with
-- the user's own token, so row level security below covers both.

create table if not exists public.site_logins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  site text not null check (char_length(site) between 3 and 253),
  username text not null check (char_length(username) between 1 and 320),
  secret text not null check (char_length(secret) < 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, site, username)
);

alter table public.site_logins enable row level security;

drop policy if exists "Users read their own site logins" on public.site_logins;
create policy "Users read their own site logins" on public.site_logins
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users add their own site logins" on public.site_logins;
create policy "Users add their own site logins" on public.site_logins
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users update their own site logins" on public.site_logins;
create policy "Users update their own site logins" on public.site_logins
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete their own site logins" on public.site_logins;
create policy "Users delete their own site logins" on public.site_logins
  for delete to authenticated using ((select auth.uid()) = user_id);
