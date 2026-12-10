-- IronLog: одна таблица документов пользователя (ключ → JSON).
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.

create table if not exists public.docs (
  user_id    uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  key        text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index if not exists docs_user_updated on public.docs (user_id, updated_at);

alter table public.docs enable row level security;

drop policy if exists "own docs select" on public.docs;
drop policy if exists "own docs insert" on public.docs;
drop policy if exists "own docs update" on public.docs;
drop policy if exists "own docs delete" on public.docs;

create policy "own docs select" on public.docs for select to authenticated using (user_id = auth.uid());
create policy "own docs insert" on public.docs for insert to authenticated with check (user_id = auth.uid());
create policy "own docs update" on public.docs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own docs delete" on public.docs for delete to authenticated using (user_id = auth.uid());

-- Время изменения ставит сервер (чтобы синхронизация не зависела от часов телефона).
create or replace function public.docs_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs
  for each row execute function public.docs_touch();

-- Права для вошедших пользователей (строки всё равно ограничены политиками RLS выше).
grant select, insert, update, delete on table public.docs to authenticated;
