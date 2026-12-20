-- duroma: emails and calendar events the agent prepared for the user to approve, kept with the reply
-- so the card (and whether it was sent) survives a reload.
-- [{ "id": "...", "kind": "send_email" | "create_event", ..., "status": "pending" | "done" | "cancelled" | "failed" }]
-- Run once in Supabase Dashboard → SQL Editor, after 20261220000000_conversations.sql.
alter table public.messages add column if not exists actions jsonb;
