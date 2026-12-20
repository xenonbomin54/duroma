-- duroma: chat history per account. The dashboard is computed from these rows.
-- Run once in Supabase Dashboard → SQL Editor (or `supabase db push` with the CLI).
-- Row level security: every user reads and writes only their own rows; the publishable key alone gets nothing.

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'agent')),
  text text not null check (char_length(text) <= 20000),
  -- Web pages the agent searched: [{ "title": "...", "url": "..." }]
  sources jsonb,
  -- Services the agent asked the user to connect: [{ "service": "slack", "reason": "..." }]
  connect jsonb,
  -- An error notice shown in the chat, not something the agent said.
  failed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists conversations_user_updated on public.conversations (user_id, updated_at desc);
create index if not exists messages_conversation_created on public.messages (conversation_id, created_at);
create index if not exists messages_user_created on public.messages (user_id, created_at desc);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

drop policy if exists "own conversations" on public.conversations;
create policy "own conversations" on public.conversations
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- A message must belong to the caller and sit in one of the caller's conversations.
drop policy if exists "own messages" on public.messages;
create policy "own messages" on public.messages
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
  );
