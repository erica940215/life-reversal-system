-- 斗羅沉靜感：晨修／夜修心念、世界痕跡（上次來學院的時間、昨晚熬夜）
alter table public.douluo_state add column if not exists last_open timestamptz;

create table if not exists public.douluo_vows (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  vow text,
  eve text,
  reply text,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.douluo_vows enable row level security;
drop policy if exists "own all" on public.douluo_vows;
create policy "own all" on public.douluo_vows for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.douluo_vows to authenticated;

-- 回到學院：回傳上次來的時間（並更新成現在）、昨晚 00:30–06:00 最晚的活動時間
create or replace function public.douluo_world()
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); prev timestamptz; d date := public.app_today(); late timestamptz; w0 timestamptz; w1 timestamptz;
begin
  if u is null then raise exception 'not signed in'; end if;
  select last_open into prev from douluo_state where user_id = u;
  update douluo_state set last_open = now() where user_id = u and (last_open is null or last_open < now() - interval '10 minutes');
  w0 := (d::timestamp + interval '30 minutes') at time zone 'Asia/Taipei';
  w1 := (d::timestamp + interval '6 hours') at time zone 'Asia/Taipei';
  select max(t) into late from (
    select ended_at t from focus_sessions where user_id = u and ended_at >= w0 and ended_at < w1
    union all select completed_at from tasks where user_id = u and completed_at >= w0 and completed_at < w1) x;
  return jsonb_build_object('prev_open', prev, 'late_at', late, 'today', d);
end $$;
revoke all on function public.douluo_world() from public, anon;
grant execute on function public.douluo_world() to authenticated;

-- 2026-12-08：前兩天的專注修改改成多退少補（sync_focus_reward、douluo_sync 的帳本）
-- sync_focus_reward：p_date 在前兩天內 → set_reward(全額照新時數)
-- douluo_sync：session_date >= 今天-2 的新增／修改都照差額調整
