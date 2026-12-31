-- 序光金庫：全部是新表（treasury_ 開頭），不更動序光計畫任何既有資料
create table public.treasury_cats (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 12),
  daily int not null default 0 check (daily between 0 and 1000000),
  sort int not null default 0,
  archived boolean not null default false);
create table public.treasury_fixed (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  amount int not null check (amount between 1 and 10000000),
  due_day int check (due_day between 1 and 31),
  archived boolean not null default false);
create table public.treasury_months (
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null, start_on date not null,
  opening int not null default 0 check (opening between 0 and 100000000),
  has_allowance boolean not null default false,
  allowance int not null default 0 check (allowance between 0 and 100000000),
  due_on date, received_on date,
  save_amount int not null default 0 check (save_amount between 0 and 100000000),
  saved int not null default 0,
  primary key (user_id, month));
create table public.treasury_month_fixed (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null, fixed_id bigint not null references public.treasury_fixed(id) on delete cascade,
  name text not null, amount int not null, due_day int, paid boolean not null default false,
  unique (user_id, month, fixed_id));
create table public.treasury_income (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null, amount int not null check (amount between 1 and 100000000), note text,
  created_at timestamptz not null default now());
create table public.treasury_spend (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null, cat_id bigint references public.treasury_cats(id),
  amount int not null check (amount between 1 and 10000000),
  src text not null check (src in ('day','reserve')), note text,
  created_at timestamptz not null default now());
create table public.treasury_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null, budget int not null, spent int not null,
  short int not null default 0, skipped boolean not null default false,
  closed_at timestamptz not null default now(), primary key (user_id, day));
create table public.treasury_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  pot text not null check (pot in ('reserve','saving')),
  kind text not null, day date not null, amount int not null, note text,
  spend_id bigint references public.treasury_spend(id) on delete cascade,
  created_at timestamptz not null default now());
create index on public.treasury_cats (user_id);
create index on public.treasury_fixed (user_id);
create index on public.treasury_month_fixed (fixed_id);
create index on public.treasury_income (user_id, day);
create index on public.treasury_spend (user_id, day);
create index on public.treasury_spend (cat_id);
create index on public.treasury_ledger (user_id, pot, day);
create index on public.treasury_ledger (spend_id);

-- 只能讀自己的；寫入一律走下面的函式
do $$ declare t text; begin
  foreach t in array array['cats','fixed','months','month_fixed','income','spend','days','ledger'] loop
    execute format('alter table public.treasury_%s enable row level security', t);
    execute format('revoke all on public.treasury_%s from anon, authenticated', t);
    execute format('grant select on public.treasury_%s to authenticated', t);
    execute format('create policy treasury_%s_own on public.treasury_%s for select to authenticated using (user_id = (select auth.uid()))', t, t);
  end loop; end $$;

-- 凌晨 2 點換日
create function public.treasury_today() returns date language sql stable set search_path = '' as
$$ select ((now() at time zone 'Asia/Taipei') - interval '2 hours')::date $$;

create function public.treasury_user() returns uuid language plpgsql set search_path = '' as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception '尚未登入'; end if;
  perform pg_advisory_xact_lock(hashtextextended('treasury:' || u, 0));
  return u; end $$;

create function public.treasury_pot(u uuid, p text) returns int language sql stable set search_path = '' as
$$ select coalesce(sum(amount), 0)::int from public.treasury_ledger where user_id = u and pot = p $$;

-- 這個月可用的錢，扣到 d 前一天為止
create function public.treasury_avail(u uuid, m date, d date) returns int language sql stable set search_path = '' as $$
  select (x.opening + case when x.has_allowance and x.received_on is not null then x.allowance else 0 end - x.saved
    + coalesce((select sum(amount) from public.treasury_income where user_id = u and day >= m and day < m + interval '1 month'), 0)
    - coalesce((select sum(amount) from public.treasury_month_fixed where user_id = u and month = m), 0)
    - coalesce((select sum(amount) from public.treasury_spend where user_id = u and src = 'day' and day >= m and day < d), 0)
    - coalesce((select sum(amount) from public.treasury_ledger where user_id = u and pot = 'reserve' and kind = 'settle' and day >= m and day < d), 0))::int
  from public.treasury_months x where x.user_id = u and x.month = m $$;

-- 某一天的預算：類別總和 − 前面超支分攤，且不超過「剩下的錢 ÷ 剩下天數」
create function public.treasury_budget(u uuid, d date) returns int language plpgsql stable set search_path = '' as $$
declare m date := date_trunc('month', d)::date; e date := (date_trunc('month', d) + interval '1 month')::date - 1;
  base int; cut int; av int;
begin
  av := public.treasury_avail(u, m, d); if av is null then return null; end if;
  select coalesce(sum(daily), 0) into base from public.treasury_cats where user_id = u and not archived;
  select coalesce(sum(short / (e - day) + case when d - day <= short % (e - day) then 1 else 0 end), 0) into cut
    from public.treasury_days where user_id = u and day >= m and day < d and day < e and short > 0;
  return greatest(0, least(base - cut, floor(greatest(av, 0)::numeric / (e - d + 1))::int));
end $$;

create function public.treasury_pending(u uuid) returns date language sql stable set search_path = '' as $$
  select min(g)::date from public.treasury_months x,
    generate_series(x.start_on::timestamp, least(public.treasury_today() - 1, (x.month + interval '1 month')::date - 1)::timestamp, interval '1 day') g
  where x.user_id = u and not exists (select 1 from public.treasury_days t where t.user_id = u and t.day = g::date) $$;

create function public.treasury_state() returns json language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); t date := public.treasury_today(); m date := date_trunc('month', t)::date;
  e date := (date_trunc('month', t) + interval '1 month')::date - 1; p date; pm date; a date;
begin
  if u is null then raise exception '尚未登入'; end if;
  p := public.treasury_pending(u); a := coalesce(p, t);
  select max(month) into pm from public.treasury_months where user_id = u and month < m;
  return json_build_object('today', t, 'month_end', e, 'pending', p, 'active', a,
    'month', (select row_to_json(x) from public.treasury_months x where user_id = u and month = m),
    'prev', case when pm is null then null else json_build_object('month', pm,
      'left', public.treasury_avail(u, pm, (pm + interval '1 month')::date),
      'spent', (select coalesce(sum(amount), 0) from public.treasury_spend where user_id = u and day >= pm and day < pm + interval '1 month'),
      'to_reserve', (select coalesce(sum(amount), 0) from public.treasury_ledger where user_id = u and kind = 'settle' and day >= pm and day < pm + interval '1 month'),
      'cats', (select coalesce(json_agg(y order by y.total desc), '[]') from (select coalesce(c.name, '其他') as name, sum(s.amount) total from public.treasury_spend s left join public.treasury_cats c on c.id = s.cat_id where s.user_id = u and s.day >= pm and s.day < pm + interval '1 month' group by 1) y)) end,
    'budget', public.treasury_budget(u, a),
    'spent', (select coalesce(sum(amount), 0) from public.treasury_spend where user_id = u and day = a and src = 'day'),
    'closed', exists (select 1 from public.treasury_days where user_id = u and day = a),
    'closed_row', (select row_to_json(x) from public.treasury_days x where user_id = u and day = a),
    'last_closed', (select max(day) from public.treasury_days where user_id = u and day >= m),
    'avail', public.treasury_avail(u, m, t), 'avail_now', public.treasury_avail(u, m, t + 1),
    'reserve', public.treasury_pot(u, 'reserve'), 'saving', public.treasury_pot(u, 'saving'),
    'cats', (select coalesce(json_agg(x order by x.sort, x.id), '[]') from public.treasury_cats x where user_id = u),
    'fixed', (select coalesce(json_agg(x order by x.due_day nulls last, x.id), '[]') from public.treasury_fixed x where user_id = u and not archived),
    'month_fixed', (select coalesce(json_agg(x order by x.due_day nulls last, x.id), '[]') from public.treasury_month_fixed x where user_id = u and month = m),
    'income', (select coalesce(json_agg(x order by x.id desc), '[]') from public.treasury_income x where user_id = u and day >= m),
    'spends', (select coalesce(json_agg(x order by x.day desc, x.id desc), '[]') from public.treasury_spend x where user_id = u and day >= least(m, a)),
    'days', (select coalesce(json_agg(x order by x.day), '[]') from public.treasury_days x where user_id = u and day >= m),
    'ledger', (select coalesce(json_agg(x), '[]') from (select id, pot, kind, day, amount, note from public.treasury_ledger where user_id = u and amount <> 0 order by id desc limit 40) x));
end $$;

create function public.treasury_cat_save(p_id bigint, p_name text, p_daily int, p_archived boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  if p_id is null then
    insert into public.treasury_cats (user_id, name, daily, sort) values (u, btrim(p_name), p_daily, (select coalesce(max(sort), 0) + 1 from public.treasury_cats where user_id = u));
  else update public.treasury_cats set name = btrim(p_name), daily = p_daily, archived = p_archived where id = p_id and user_id = u; end if;
end $$;

-- 範本改了，同步本月還沒付的項目；第一次使用的月份不算已過扣款日的
create function public.treasury_sync_fixed(u uuid) returns void language plpgsql set search_path = '' as $$
declare x public.treasury_months; begin
  select * into x from public.treasury_months where user_id = u and month = date_trunc('month', public.treasury_today())::date;
  if not found then return; end if;
  delete from public.treasury_month_fixed where user_id = u and month = x.month and not paid;
  insert into public.treasury_month_fixed (user_id, month, fixed_id, name, amount, due_day)
    select u, x.month, f.id, f.name, f.amount, f.due_day from public.treasury_fixed f
    where f.user_id = u and not f.archived and (f.due_day is null or f.due_day >= extract(day from x.start_on))
    on conflict do nothing;
end $$;

create function public.treasury_fixed_save(p_id bigint, p_name text, p_amount int, p_due int, p_archived boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  if p_id is null then insert into public.treasury_fixed (user_id, name, amount, due_day) values (u, btrim(p_name), p_amount, p_due);
  else update public.treasury_fixed set name = btrim(p_name), amount = p_amount, due_day = p_due, archived = p_archived where id = p_id and user_id = u; end if;
  perform public.treasury_sync_fixed(u);
end $$;

create function public.treasury_fixed_paid(p_id bigint, p_paid boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  update public.treasury_month_fixed set paid = p_paid where id = p_id and user_id = u and month = date_trunc('month', public.treasury_today())::date;
end $$;

-- 開帳與修改本月共用。還沒拿到零用錢時先不存，拿到才存
create function public.treasury_month_save(p_opening int, p_has boolean, p_allowance int, p_due date, p_received boolean, p_save int,
  p_init_reserve int default 0, p_init_saving int default 0) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); t date := public.treasury_today(); m date := date_trunc('month', t)::date;
  p date := public.treasury_pending(u); first boolean; isnew boolean; target int; was int;
begin
  isnew := not exists (select 1 from public.treasury_months where user_id = u and month = m);
  first := not exists (select 1 from public.treasury_months where user_id = u);
  if isnew and p is not null then raise exception '先把 % 的帳記完，再開新的一個月', to_char(p, 'MM/DD'); end if;
  if least(p_init_reserve, p_init_saving) < 0 then raise exception '金額不能是負的'; end if;
  if isnew then
    insert into public.treasury_months (user_id, month, start_on) values (u, m, case when first then t else m end);
    if first then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note)
      select u, x.pot, 'init', t, x.a, '一開始就有的' from (values ('reserve', p_init_reserve), ('saving', p_init_saving)) x(pot, a) where x.a > 0; end if;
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

create function public.treasury_income_add(p_amount int, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); t date := public.treasury_today(); begin
  if not exists (select 1 from public.treasury_months where user_id = u and month = date_trunc('month', t)::date) then raise exception '這個月還沒開帳'; end if;
  insert into public.treasury_income (user_id, day, amount, note) values (u, t, p_amount, left(p_note, 60)); end $$;
create function public.treasury_income_del(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  delete from public.treasury_income where id = p_id and user_id = u and day >= date_trunc('month', public.treasury_today()); end $$;

create function public.treasury_spend_add(p_day date, p_cat bigint, p_amount int, p_note text, p_src text default 'day') returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); i bigint; begin
  if p_day > public.treasury_today() or not exists (select 1 from public.treasury_months where user_id = u and month = date_trunc('month', p_day)::date and start_on <= p_day) then raise exception '這天還沒開帳'; end if;
  if p_src = 'day' and exists (select 1 from public.treasury_days where user_id = u and day = p_day) then raise exception '這天已經記完了，要先重新打開'; end if;
  if p_cat is not null and not exists (select 1 from public.treasury_cats where id = p_cat and user_id = u) then raise exception '找不到這個類別'; end if;
  if p_src = 'reserve' and public.treasury_pot(u, 'reserve') < p_amount then raise exception '備用金只有 % 元，不夠付', public.treasury_pot(u, 'reserve'); end if;
  insert into public.treasury_spend (user_id, day, cat_id, amount, src, note) values (u, p_day, p_cat, p_amount, p_src, nullif(left(btrim(p_note), 60), '')) returning id into i;
  if p_src = 'reserve' then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note, spend_id) values (u, 'reserve', 'spend', p_day, -p_amount, nullif(left(btrim(p_note), 60), ''), i); end if;
end $$;
create function public.treasury_spend_del(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); s public.treasury_spend; begin
  select * into s from public.treasury_spend where id = p_id and user_id = u; if not found then return; end if;
  if s.src = 'day' and exists (select 1 from public.treasury_days where user_id = u and day = s.day) then raise exception '這天已經記完了，要先重新打開'; end if;
  delete from public.treasury_spend where id = p_id; end $$;

create function public.treasury_close(p_day date, p_skip boolean default false) returns json language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); b int; s int; diff int; cover int := 0; begin
  if p_day <> coalesce(public.treasury_pending(u), public.treasury_today()) then raise exception '要從最早沒記完的那天開始'; end if;
  if exists (select 1 from public.treasury_days where user_id = u and day = p_day) then raise exception '這天已經記完了'; end if;
  b := public.treasury_budget(u, p_day); if b is null then raise exception '這個月還沒開帳'; end if;
  select coalesce(sum(amount), 0) into s from public.treasury_spend where user_id = u and day = p_day and src = 'day';
  diff := b - s;
  if diff > 0 and p_skip then diff := 0; end if;
  if diff < 0 then cover := least(-diff, greatest(public.treasury_pot(u, 'reserve'), 0)); end if;
  insert into public.treasury_days (user_id, day, budget, spent, short, skipped) values (u, p_day, b, s, case when diff < 0 then -diff - cover else 0 end, p_skip);
  if diff > 0 or cover > 0 then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note)
    values (u, 'reserve', 'settle', p_day, case when diff > 0 then diff else -cover end, case when diff > 0 then '沒花完' else '補超支' end); end if;
  return json_build_object('budget', b, 'spent', s, 'to_reserve', greatest(diff, 0), 'cover', cover, 'short', case when diff < 0 then -diff - cover else 0 end);
end $$;

create function public.treasury_reopen(p_day date) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  if p_day < date_trunc('month', public.treasury_today()) or p_day is distinct from (select max(day) from public.treasury_days where user_id = u) then raise exception '只能重新打開這個月最後記完的那天'; end if;
  delete from public.treasury_ledger where user_id = u and kind = 'settle' and day = p_day;
  delete from public.treasury_days where user_id = u and day = p_day;
  if public.treasury_pot(u, 'reserve') < 0 then raise exception '那天進備用金的錢已經用掉了，不能重新打開'; end if;
end $$;

-- r2s 備用金→存款、s2r 存款→備用金、addr / adds 另外放錢進來
create function public.treasury_move(p_kind text, p_amount int) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); t date := public.treasury_today(); begin
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then raise exception '請輸入金額'; end if;
  if p_kind = 'r2s' then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note) values (u, 'reserve', 'move', t, -p_amount, '轉到存款'), (u, 'saving', 'move', t, p_amount, '從備用金轉入');
  elsif p_kind = 's2r' then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note) values (u, 'saving', 'move', t, -p_amount, '拿出來放備用金'), (u, 'reserve', 'move', t, p_amount, '從存款拿出');
  elsif p_kind in ('addr', 'adds') then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note) values (u, case p_kind when 'addr' then 'reserve' else 'saving' end, 'add', t, p_amount, '另外放進來');
  else raise exception '不支援的動作'; end if;
  if public.treasury_pot(u, 'reserve') < 0 then raise exception '備用金不夠'; end if;
  if public.treasury_pot(u, 'saving') < 0 then raise exception '存款不夠'; end if;
end $$;

-- 內部函式不開放；對外函式只給登入的人
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'treasury\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.n not in ('treasury_today','treasury_user','treasury_pot','treasury_avail','treasury_budget','treasury_pending','treasury_sync_fixed') then
      execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop; end $$;
