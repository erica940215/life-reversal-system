create table if not exists public.quiz_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null default public.app_today(),
  kind text not null check (kind in ('kb','learn')),
  item_id bigint not null, subject text, question text,
  grade smallint not null check (grade between 0 and 2), how text,
  created_at timestamptz not null default now());
create index if not exists quiz_log_user_day on public.quiz_log(user_id, day desc);
alter table public.quiz_log enable row level security;
create policy "own all" on public.quiz_log for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.quiz_log to authenticated;
grant all on public.quiz_log to service_role;
