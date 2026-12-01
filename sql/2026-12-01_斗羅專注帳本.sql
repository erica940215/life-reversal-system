-- 斗羅：專注魂力改用帳本（douluo_focus_ledger）計算，修改／刪除專注紀錄時魂力跟著調整
-- 今天的照差額；前兩天只扣不加；刪掉的扣回。完整 douluo_sync 見 Supabase migration douluo_focus_ledger（之後把迴圈變數 r 改名為 rr）
create table if not exists public.douluo_focus_ledger (session_id bigint primary key, user_id uuid not null references auth.users(id) on delete cascade, day date not null, minutes integer not null);
alter table public.douluo_focus_ledger enable row level security;
create policy "own read" on public.douluo_focus_ledger for select to authenticated using (user_id = auth.uid());
grant select on public.douluo_focus_ledger to authenticated;
grant all on public.douluo_focus_ledger to service_role;
