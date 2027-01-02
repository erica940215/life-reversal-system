-- 每日預算一律照使用者設定，不看零用錢到了沒、也不自動調低；整個月不夠時由畫面提醒，讓使用者自己決定
create or replace function public.treasury_budget(u uuid, d date) returns int language sql stable set search_path = '' as $$
  select public.treasury_base(u, d) from public.treasury_months where user_id = u and month = date_trunc('month', d)::date $$;

-- 一次調整多個類別的每日金額（算成一步，可以一次復原）
create function public.treasury_cats_daily(p_items jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  update public.treasury_cats c set daily = (x ->> 'daily')::int from jsonb_array_elements(p_items) x where c.id = (x ->> 'id')::bigint and c.user_id = u and not c.archived;
end $$;
revoke all on function public.treasury_cats_daily(jsonb) from public, anon, authenticated;
grant execute on function public.treasury_cats_daily(jsonb) to authenticated;

-- 開新月份時，上個月如果是負的，先從備用金補回來
do $$ declare d text := pg_get_functiondef('public.treasury_month_save(integer,boolean,integer,date,boolean,integer,integer,integer,integer)'::regprocedure); n text; begin
  n := replace(d, 'if l > 0 then insert', 'if l < 0 then l := -least(-l, greatest(public.treasury_pot(u, ''reserve''), 0)); end if;
      if l <> 0 then insert');
  n := replace(n, 'to_char(pm, ''FMMM'') || '' 月剩下的''', 'to_char(pm, ''FMMM'') || case when l > 0 then '' 月剩下的'' else '' 月不夠，從備用金補'' end');
  if n not like '%if l <> 0 then insert%' or n not like '%月不夠%' then raise exception 'month_save 內容和預期不同'; end if;
  execute n; end $$;
