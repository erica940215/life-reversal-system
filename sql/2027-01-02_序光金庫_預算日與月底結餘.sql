-- 序光金庫：每個類別可設哪幾天有預算（每週固定＋單日調整）、月底結餘進備用金、從備用金拿錢當本月預算
alter table public.treasury_cats add column dows int not null default 127 check (dows between 0 and 127);  -- 第 0 位是週日
create table public.treasury_cat_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  cat_id bigint not null references public.treasury_cats(id) on delete cascade,
  day date not null, has_budget boolean not null, primary key (cat_id, day));
create index on public.treasury_cat_days (user_id, day);
alter table public.treasury_cat_days enable row level security;
revoke all on public.treasury_cat_days from anon, authenticated;
grant select on public.treasury_cat_days to authenticated;
create policy treasury_cat_days_own on public.treasury_cat_days for select to authenticated using (user_id = (select auth.uid()));
create trigger treasury_touch after insert or update or delete on public.treasury_cat_days for each row execute function public.treasury_touch();

-- 以前的超支已經在哪天扣回多少：改成記在當天，之後才能依預算日分攤
alter table public.treasury_days add column cut int not null default 0;
update public.treasury_days d set cut = coalesce((select sum(p.short / (e.e - p.day) + case when d.day - p.day <= p.short % (e.e - p.day) then 1 else 0 end)
  from public.treasury_days p, lateral (select (date_trunc('month', d.day) + interval '1 month')::date - 1 as e) e
  where p.user_id = d.user_id and p.day >= date_trunc('month', d.day) and p.day < d.day and p.day < e.e and p.short > 0), 0);
alter table public.treasury_months drop constraint treasury_months_opening_check;
alter table public.treasury_months add constraint treasury_months_opening_check check (opening between -100000000 and 100000000);

-- 某一天所有類別的預算合計
create function public.treasury_base(u uuid, d date) returns int language sql stable set search_path = '' as $$
  select coalesce(sum(c.daily), 0)::int from public.treasury_cats c left join public.treasury_cat_days x on x.cat_id = c.id and x.day = d
  where c.user_id = u and not c.archived and coalesce(x.has_budget, (c.dows >> extract(dow from d)::int) & 1 = 1) $$;

-- kind：settle 每日結算、sweep 月底結餘進備用金、fund 從備用金拿來當本月預算（負數）
create or replace function public.treasury_avail(u uuid, m date, d date) returns int language sql stable set search_path = '' as $$
  select (x.opening + case when x.has_allowance and x.received_on is not null then x.allowance else 0 end - x.saved
    + coalesce((select sum(amount) from public.treasury_income where user_id = u and day >= m and day < m + interval '1 month'), 0)
    - coalesce((select sum(amount) from public.treasury_month_fixed where user_id = u and month = m), 0)
    - coalesce((select sum(amount) from public.treasury_spend where user_id = u and src = 'day' and day >= m and day < d), 0)
    - coalesce((select sum(amount) from public.treasury_ledger where user_id = u and pot = 'reserve' and day >= m and
        ((kind = 'settle' and day < d) or (kind in ('sweep', 'fund') and day < m + interval '1 month'))), 0))::int
  from public.treasury_months x where x.user_id = u and x.month = m $$;

-- 還沒扣回的超支，依「當天預算 ÷ 剩下各天預算合計」分攤；沒預算的日子不分攤
create function public.treasury_cut(u uuid, d date) returns int language plpgsql stable set search_path = '' as $$
declare b int := public.treasury_base(u, d); debt int; w bigint; begin
  select coalesce(sum(short) - sum(cut), 0) into debt from public.treasury_days where user_id = u and day >= date_trunc('month', d) and day < d;
  if b <= 0 or debt <= 0 then return 0; end if;
  select sum(public.treasury_base(u, g::date)) into w from generate_series(d::timestamp, date_trunc('month', d) + interval '1 month' - interval '1 day', interval '1 day') g;
  return least(b, ceil(debt::numeric * b / w)::int);
end $$;
create or replace function public.treasury_budget(u uuid, d date) returns int language plpgsql stable set search_path = '' as $$
declare av int := public.treasury_avail(u, date_trunc('month', d)::date, d); b int := public.treasury_base(u, d); w bigint; begin
  if av is null then return null; end if;
  if b <= 0 then return 0; end if;
  select sum(public.treasury_base(u, g::date)) into w from generate_series(d::timestamp, date_trunc('month', d) + interval '1 month' - interval '1 day', interval '1 day') g;
  return greatest(0, least(b - public.treasury_cut(u, d), floor(greatest(av, 0)::numeric * b / w)::int));
end $$;

create or replace function public.treasury_close(p_day date, p_skip boolean default false) returns json language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); b int; s int; diff int; cover int := 0; begin
  if p_day <> coalesce(public.treasury_pending(u), public.treasury_today()) then raise exception '要從最早沒記完的那天開始'; end if;
  if exists (select 1 from public.treasury_days where user_id = u and day = p_day) then raise exception '這天已經記完了'; end if;
  b := public.treasury_budget(u, p_day); if b is null then raise exception '這個月還沒開帳'; end if;
  select coalesce(sum(amount), 0) into s from public.treasury_spend where user_id = u and day = p_day and src = 'day';
  diff := b - s;
  if diff > 0 and p_skip then diff := 0; end if;
  if diff < 0 then cover := least(-diff, greatest(public.treasury_pot(u, 'reserve'), 0)); end if;
  insert into public.treasury_days (user_id, day, budget, spent, short, skipped, cut) values (u, p_day, b, s, case when diff < 0 then -diff - cover else 0 end, p_skip, public.treasury_cut(u, p_day));
  if diff > 0 or cover > 0 then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note)
    values (u, 'reserve', 'settle', p_day, case when diff > 0 then diff else -cover end, case when diff > 0 then '沒花完' else '補超支' end); end if;
  return json_build_object('budget', b, 'spent', s, 'to_reserve', greatest(diff, 0), 'cover', cover, 'short', case when diff < 0 then -diff - cover else 0 end);
end $$;

-- 補記以前月份時，結餘變化照實帶到後面月份（可以是負的，不再歸零）
do $$ declare d text := pg_get_functiondef('public.treasury_resettle(uuid,date)'::regprocedure); begin
  if d not like '%greatest(0, opening + a1 - a0)%' then raise exception 'resettle 內容和預期不同'; end if;
  execute replace(d, 'greatest(0, opening + a1 - a0)', 'opening + a1 - a0'); end $$;

drop function public.treasury_month_save(int, boolean, int, date, boolean, int, int, int);
create function public.treasury_month_save(p_opening int, p_has boolean, p_allowance int, p_due date, p_received boolean, p_save int,
  p_init_reserve int default 0, p_init_saving int default 0, p_fund int default 0) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); t date := public.treasury_today(); m date := date_trunc('month', t)::date;
  p date := public.treasury_pending(u); first boolean; isnew boolean; target int; was int; pm date; l int;
begin
  isnew := not exists (select 1 from public.treasury_months where user_id = u and month = m);
  select max(month) into pm from public.treasury_months where user_id = u and month < m;
  first := isnew and pm is null;
  if isnew and p is not null then raise exception '先把 % 的帳記完，再開新的一個月', to_char(p, 'MM/DD'); end if;
  if least(p_init_reserve, p_init_saving, p_fund) < 0 then raise exception '金額不能是負的'; end if;
  if isnew then
    if pm is not null then
      l := public.treasury_avail(u, pm, (pm + interval '1 month')::date);
      if l > 0 then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note) values (u, 'reserve', 'sweep', (pm + interval '1 month')::date - 1, l, to_char(pm, 'FMMM') || ' 月剩下的'); end if;
    end if;
    insert into public.treasury_months (user_id, month, start_on) values (u, m, case when first then t else m end);
    if first then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note)
      select u, x.pot, 'init', t, x.a, '一開始就有的' from (values ('reserve', p_init_reserve), ('saving', p_init_saving)) x(pot, a) where x.a > 0; end if;
    if p_fund > 0 then
      if public.treasury_pot(u, 'reserve') < p_fund then raise exception '備用金只有 % 元', public.treasury_pot(u, 'reserve'); end if;
      insert into public.treasury_ledger (user_id, pot, kind, day, amount, note) values (u, 'reserve', 'fund', t, -p_fund, '拿來當本月預算');
    end if;
  end if;
  select saved into was from public.treasury_months where user_id = u and month = m;
  target := case when p_has and not p_received then 0 else p_save end;
  update public.treasury_months set opening = p_opening, has_allowance = p_has, allowance = case when p_has then p_allowance else 0 end,
    due_on = case when p_has then p_due end, received_on = case when p_has and p_received then coalesce(received_on, t) end,
    save_amount = p_save, saved = target where user_id = u and month = m;
  if target <> was then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note) values (u, 'saving', 'monthly', t, target - was, to_char(m, 'FMMM') || ' 月存款'); end if;
  if public.treasury_pot(u, 'saving') < 0 then raise exception '存款已經被拿出來用了，沒辦法調這麼低'; end if;
  perform public.treasury_sync_fixed(u);
  if target > 0 and target <> was and public.treasury_avail(u, m, t + 1) < 0 then raise exception '扣掉固定開銷後不夠存這麼多，請調低存款'; end if;
end $$;

-- 備用金和本月預算互轉；其他轉法照舊
create function public.treasury_fund(p_amount int) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); t date := public.treasury_today(); m date := date_trunc('month', t)::date; begin
  if p_amount is null or p_amount = 0 or abs(p_amount) > 100000000 then raise exception '請輸入金額'; end if;
  if not exists (select 1 from public.treasury_months where user_id = u and month = m) then raise exception '這個月還沒開帳'; end if;
  if p_amount > 0 and public.treasury_pot(u, 'reserve') < p_amount then raise exception '備用金只有 % 元', public.treasury_pot(u, 'reserve'); end if;
  if p_amount < 0 and public.treasury_avail(u, m, t + 1) < -p_amount then raise exception '這個月只剩 % 元', public.treasury_avail(u, m, t + 1); end if;
  insert into public.treasury_ledger (user_id, pot, kind, day, amount, note) values (u, 'reserve', 'fund', t, -p_amount, case when p_amount > 0 then '拿來當本月預算' else '本月的錢放進來' end);
end $$;

create function public.treasury_cat_dows(p_id bigint, p_dows int) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  update public.treasury_cats set dows = p_dows where id = p_id and user_id = u;
  delete from public.treasury_cat_days where cat_id = p_id and user_id = u and has_budget = ((p_dows >> extract(dow from day)::int) & 1 = 1);
end $$;
create function public.treasury_cat_day(p_id bigint, p_day date, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); w int; begin
  select dows into w from public.treasury_cats where id = p_id and user_id = u; if not found then raise exception '找不到這個類別'; end if;
  if p_day < public.treasury_today() or p_day > public.treasury_today() + 400 then raise exception '只能改今天以後的日子'; end if;
  if exists (select 1 from public.treasury_days where user_id = u and day = p_day) then raise exception '這天已經記完了'; end if;
  delete from public.treasury_cat_days where cat_id = p_id and day = p_day;
  if p_on <> ((w >> extract(dow from p_day)::int) & 1 = 1) then insert into public.treasury_cat_days (user_id, cat_id, day, has_budget) values (u, p_id, p_day, p_on); end if;
end $$;
create function public.treasury_cat_days_clear(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  delete from public.treasury_cat_days where cat_id = p_id and user_id = u and day >= public.treasury_today(); end $$;

do $$ declare d text := pg_get_functiondef('public.treasury_state_of(uuid)'::regprocedure); n text; begin
  n := replace(d, 'kind = ''settle'' and day >= pm', 'kind in (''settle'', ''sweep'') and day >= pm');
  n := replace(n, '''income'', (select', '''cat_days'', (select coalesce(json_agg(json_build_object(''cat_id'', x.cat_id, ''day'', x.day, ''on'', x.has_budget)), ''[]'') from public.treasury_cat_days x where user_id = u and day >= least(m, a)),
    ''fund'', (select coalesce(-sum(amount), 0) from public.treasury_ledger where user_id = u and kind = ''fund'' and day >= m),
    ''income'', (select');
  if n not like '%''sweep'') and day >= pm%' or n not like '%''cat_days''%' then raise exception 'state_of 內容和預期不同'; end if;
  execute n; end $$;

revoke all on function public.treasury_base(uuid, date), public.treasury_cut(uuid, date), public.treasury_month_save(int, boolean, int, date, boolean, int, int, int, int),
  public.treasury_fund(int), public.treasury_cat_dows(bigint, int), public.treasury_cat_day(bigint, date, boolean), public.treasury_cat_days_clear(bigint) from public, anon, authenticated;
grant execute on function public.treasury_month_save(int, boolean, int, date, boolean, int, int, int, int), public.treasury_fund(int),
  public.treasury_cat_dows(bigint, int), public.treasury_cat_day(bigint, date, boolean), public.treasury_cat_days_clear(bigint) to authenticated;
