-- 序光金庫：每一步都能復原／重做，花費、收入、存取紀錄都能修改
-- 做法：每次操作把改到的每一列「改前、改後」記下來，復原就照反方向還原。保留最近 50 步
create table public.treasury_steps (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  tx bigint not null, fn text not null, tbl text not null, old jsonb, new jsonb,
  undone boolean not null default false, at timestamptz not null default now());
create index on public.treasury_steps (user_id, id);
alter table public.treasury_steps enable row level security;
revoke all on public.treasury_steps from anon, authenticated;
create policy treasury_steps_own on public.treasury_steps for select to authenticated using (user_id = (select auth.uid()));

create function public.treasury_log() returns trigger language plpgsql security definer set search_path = '' as $$
declare c text; f text; u uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end; begin
  if current_setting('treasury.undo', true) = 'on' then return null; end if;
  if tg_op = 'UPDATE' and to_jsonb(old) = to_jsonb(new) then return null; end if;
  if not exists (select 1 from auth.users where id = u) then return null; end if;  -- 刪除帳號時不留紀錄
  get diagnostics c = pg_context;
  select m[1] into f from regexp_matches(c, 'function (?:public\.)?treasury_(\w+)\(', 'g') with ordinality x(m, n) order by n desc limit 1;
  insert into public.treasury_steps (user_id, tx, fn, tbl, old, new)
    values (u, txid_current(), coalesce(f, ''), tg_table_name, case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null; end $$;
do $$ declare t text; begin
  foreach t in array array['cats','fixed','months','month_fixed','income','spend','days','ledger','cat_days'] loop
    execute format('create trigger treasury_zlog after insert or update or delete on public.treasury_%s for each row execute function public.treasury_log()', t);
  end loop; end $$;

-- 每個會改資料的函式開頭都會呼叫這個：上鎖、清掉可重做的步驟、只留最近 50 步
create or replace function public.treasury_user() returns uuid language plpgsql set search_path = '' as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception '尚未登入'; end if;
  perform pg_advisory_xact_lock(hashtextextended('treasury:' || u, 0));
  delete from public.treasury_steps where user_id = u and (undone or tx in (select tx from public.treasury_steps where user_id = u group by tx order by max(id) desc offset 50));
  return u; end $$;

alter table public.treasury_ledger alter constraint treasury_ledger_spend_id_fkey deferrable initially immediate;  -- 復原時兩張表的還原順序不固定
create function public.treasury_undo(p_tx bigint, p_redo boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); top bigint; r record; want jsonb; have jsonb; key jsonb; cols text; vals text; pk text[]; begin
  if u is null then raise exception '尚未登入'; end if;
  perform pg_advisory_xact_lock(hashtextextended('treasury:' || u, 0));
  if p_redo then select tx into top from public.treasury_steps where user_id = u and undone order by id limit 1;
  else select tx into top from public.treasury_steps where user_id = u and not undone order by id desc limit 1; end if;
  if top is null then raise exception '沒有可以%的步驟', case when p_redo then '重做' else '復原' end; end if;
  if top is distinct from p_tx then raise exception '資料剛剛有變動，請再按一次'; end if;
  perform set_config('treasury.undo', 'on', true);
  set constraints public.treasury_ledger_spend_id_fkey deferred;
  for r in select * from public.treasury_steps where user_id = u and tx = top order by case when p_redo then id else -id end loop
    want := case when p_redo then r.new else r.old end; have := case when p_redo then r.old else r.new end;
    pk := case r.tbl when 'treasury_months' then array['user_id','month'] when 'treasury_days' then array['user_id','day'] when 'treasury_cat_days' then array['cat_id','day'] else array['id'] end;
    select jsonb_object_agg(k, coalesce(have, want) -> k) into key from unnest(pk) k;
    select string_agg(quote_ident(attname), ', '), string_agg('r.' || quote_ident(attname), ', ') into cols, vals from pg_catalog.pg_attribute
      where attrelid = ('public.' || r.tbl)::regclass and attnum > 0 and not attisdropped and (want is null or have is null or attname <> 'id');
    if want is null then execute format('delete from public.%I x where x.user_id = $1 and to_jsonb(x) @> $2', r.tbl) using u, key;
    elsif have is null then execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_record(null::public.%I, $1) r', r.tbl, cols, vals, r.tbl) using want;
    else execute format('update public.%I x set (%s) = (select %s from jsonb_populate_record(null::public.%I, $3) r) where x.user_id = $1 and to_jsonb(x) @> $2', r.tbl, cols, vals, r.tbl) using u, key, want; end if;
  end loop;
  set constraints public.treasury_ledger_spend_id_fkey immediate;
  update public.treasury_steps set undone = not p_redo where user_id = u and tx = top;
  perform set_config('treasury.undo', 'off', true);
end $$;

create or replace function public.treasury_state() returns json language sql stable security definer set search_path = '' as $$
  select (public.treasury_state_of(auth.uid())::jsonb || jsonb_build_object(
    'steps', (select coalesce(jsonb_agg(jsonb_build_object('tx', g.tx, 'fn', g.fn, 'at', g.at, 'rows', g.rows) order by g.mid desc), '[]') from
      (select tx, max(id) mid, max(fn) fn, min(at) at, jsonb_agg(jsonb_build_object('t', tbl, 'old', old, 'new', new) order by id) rows from public.treasury_steps where user_id = auth.uid() and not undone group by tx order by max(id) desc limit 12) g),
    'redo', (select jsonb_build_object('tx', tx, 'fn', max(fn), 'rows', jsonb_agg(jsonb_build_object('t', tbl, 'old', old, 'new', new) order by id)) from public.treasury_steps where user_id = auth.uid() and undone group by tx order by min(id) limit 1)))::json $$;

-- 修改花費：日期、類別、金額、備註、從哪裡扣都能改，改完自動重算那天的結算
create function public.treasury_spend_edit(p_id bigint, p_day date, p_cat bigint, p_amount int, p_note text, p_reserve boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  if not exists (select 1 from public.treasury_spend where id = p_id and user_id = u) then raise exception '找不到這筆花費'; end if;
  perform public.treasury_spend_del(p_id);
  if p_reserve then perform public.treasury_spend_add(p_day, p_cat, p_amount, p_note, 'reserve'); else perform public.treasury_spend_back(p_day, p_cat, p_amount, p_note); end if;
end $$;
create function public.treasury_income_edit(p_id bigint, p_amount int, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  update public.treasury_income set amount = p_amount, note = left(p_note, 60) where id = p_id and user_id = u and day >= date_trunc('month', public.treasury_today()); end $$;

-- 修改存取紀錄（另外放錢、互轉、一開始就有的）；金額 0 代表刪除。每日結算、花費、月存款要從原本的地方改
create function public.treasury_ledger_edit(p_id bigint, p_amount int) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); x public.treasury_ledger; begin
  select * into x from public.treasury_ledger where id = p_id and user_id = u;
  if not found or x.kind not in ('add', 'init', 'move', 'fund') then raise exception '這筆不能在這裡改'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 100000000 then raise exception '請輸入金額'; end if;
  if x.kind = 'fund' and x.day < date_trunc('month', public.treasury_today()) then raise exception '以前月份的不能改'; end if;
  if p_amount = 0 then delete from public.treasury_ledger where user_id = u and (id = x.id or (x.kind = 'move' and kind = 'move' and created_at = x.created_at));
  else update public.treasury_ledger set amount = sign(amount)::int * p_amount where user_id = u and (id = x.id or (x.kind = 'move' and kind = 'move' and created_at = x.created_at)); end if;
  if public.treasury_pot(u, 'reserve') < 0 then raise exception '備用金會變成負的，不能這樣改'; end if;
  if public.treasury_pot(u, 'saving') < 0 then raise exception '存款會變成負的，不能這樣改'; end if;
end $$;

revoke all on function public.treasury_log(), public.treasury_undo(bigint, boolean), public.treasury_spend_edit(bigint, date, bigint, int, text, boolean), public.treasury_income_edit(bigint, int, text), public.treasury_ledger_edit(bigint, int) from public, anon, authenticated;
grant execute on function public.treasury_undo(bigint, boolean), public.treasury_spend_edit(bigint, date, bigint, int, text, boolean), public.treasury_income_edit(bigint, int, text), public.treasury_ledger_edit(bigint, int) to authenticated;
