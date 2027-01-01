-- 序光金庫：補記過去的花費、刪除已記完日子的花費、歷史花費
-- src = 'log'：開始使用金庫之前的日子，只做紀錄，不影響現在的錢
alter table public.treasury_spend drop constraint treasury_spend_src_check;
alter table public.treasury_spend add constraint treasury_spend_src_check check (src in ('day', 'reserve', 'log'));

-- 已記完的日子花費有變動時重新結算。多花：先扣備用金，不夠的算成那天的超支；少花：先抵超支，剩下的回備用金
-- 如果是以前的月份，那個月結餘的變化會一路帶到後面月份的「月初手上的錢」
create function public.treasury_resettle(u uuid, d date) returns json language plpgsql set search_path = '' as $$
declare r public.treasury_days; s int; l int; delta int; x int := 0; m date := date_trunc('month', d)::date; e date := (date_trunc('month', d) + interval '1 month')::date; a0 int; a1 int;
begin
  select * into r from public.treasury_days where user_id = u and day = d; if not found then return null; end if;
  select coalesce(sum(amount), 0) into s from public.treasury_spend where user_id = u and day = d and src = 'day';
  select coalesce(sum(amount), 0) into l from public.treasury_ledger where user_id = u and pot = 'reserve' and kind = 'settle' and day = d;
  a0 := public.treasury_avail(u, m, e) - r.spent + s;  -- 還原成花費變動前的月結餘
  delta := case when r.skipped then least(r.budget - s, 0) else r.budget - s end - (l - r.short);
  if delta < 0 then
    x := -least(-delta, greatest(public.treasury_pot(u, 'reserve'), 0));
    r.short := r.short - delta + x;
  elsif delta > 0 then
    x := greatest(delta - r.short, 0); r.short := greatest(r.short - delta, 0);
  end if;
  if x <> 0 then insert into public.treasury_ledger (user_id, pot, kind, day, amount, note) values (u, 'reserve', 'settle', d, x, case when x < 0 then '補記花費' else '刪除花費' end); end if;
  update public.treasury_days set spent = s, short = r.short where user_id = u and day = d;
  a1 := public.treasury_avail(u, m, e);
  if a1 <> a0 then update public.treasury_months set opening = greatest(0, opening + a1 - a0) where user_id = u and month > m; end if;
  return json_build_object('kind', 'closed', 'cover', greatest(-x, 0), 'back', greatest(x, 0), 'short', r.short);
end $$;

create function public.treasury_spend_back(p_day date, p_cat bigint, p_amount int, p_note text) returns json language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); t date := public.treasury_today(); used boolean; r json; begin
  if p_day is null or p_day > t then raise exception '只能選今天或以前的日期'; end if;
  if p_day < t - 1095 then raise exception '最多補記三年內的花費'; end if;
  if p_cat is not null and not exists (select 1 from public.treasury_cats where id = p_cat and user_id = u) then raise exception '找不到這個類別'; end if;
  used := exists (select 1 from public.treasury_months where user_id = u and month = date_trunc('month', p_day)::date and start_on <= p_day);
  insert into public.treasury_spend (user_id, day, cat_id, amount, src, note) values (u, p_day, p_cat, p_amount, case when used then 'day' else 'log' end, nullif(left(btrim(p_note), 60), ''));
  if not used then return json_build_object('kind', 'log'); end if;
  r := public.treasury_resettle(u, p_day);
  return coalesce(r, json_build_object('kind', 'open'));
end $$;

create or replace function public.treasury_spend_del(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); s public.treasury_spend; begin
  select * into s from public.treasury_spend where id = p_id and user_id = u; if not found then return; end if;
  delete from public.treasury_spend where id = p_id;
  if s.src = 'day' then perform public.treasury_resettle(u, s.day); end if; end $$;

-- 歷史：有花費的月份清單，加上某個月的每一筆。p_friend 有值時要正在互看
create function public.treasury_history(p_month date, p_friend uuid default null) returns json language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); m date := date_trunc('month', coalesce(p_month, public.treasury_today()))::date; begin
  if u is null then raise exception '尚未登入'; end if;
  if p_friend is not null and p_friend <> u then
    if not public.treasury_mutual(u, p_friend) then raise exception '目前沒有和這位好友互看'; end if;
    u := p_friend;
  end if;
  return json_build_object('month', m,
    'months', (select coalesce(json_agg(x order by x.month desc), '[]') from (select date_trunc('month', day)::date as month, sum(amount)::int as total, count(*)::int as n from public.treasury_spend where user_id = u group by 1) x),
    'rows', (select coalesce(json_agg(x order by x.day desc, x.id desc), '[]') from (select s.id, s.day, s.amount, s.src, s.note, s.cat_id, coalesce(c.name, '其他') as cat from public.treasury_spend s left join public.treasury_cats c on c.id = s.cat_id
      where s.user_id = u and s.day >= m and s.day < m + interval '1 month') x));
end $$;

revoke all on function public.treasury_resettle(uuid, date), public.treasury_spend_back(date, bigint, int, text), public.treasury_history(date, uuid) from public, anon, authenticated;
grant execute on function public.treasury_spend_back(date, bigint, int, text), public.treasury_history(date, uuid) to authenticated;

-- 固定開銷改了，這個月已付的項目也跟著更正（已付狀態保留）；移除時已付的先留著，取消「已付」後才會消失
create or replace function public.treasury_sync_fixed(u uuid) returns void language plpgsql set search_path = '' as $$
declare x public.treasury_months; begin
  select * into x from public.treasury_months where user_id = u and month = date_trunc('month', public.treasury_today())::date;
  if not found then return; end if;
  update public.treasury_month_fixed mf set name = f.name, amount = f.amount, due_day = f.due_day from public.treasury_fixed f
    where mf.user_id = u and mf.month = x.month and mf.paid and f.id = mf.fixed_id and not f.archived;
  delete from public.treasury_month_fixed where user_id = u and month = x.month and not paid;
  insert into public.treasury_month_fixed (user_id, month, fixed_id, name, amount, due_day)
    select u, x.month, f.id, f.name, f.amount, f.due_day from public.treasury_fixed f
    where f.user_id = u and not f.archived and (f.due_day is null or f.due_day >= extract(day from x.start_on))
    on conflict do nothing;
end $$;
create or replace function public.treasury_fixed_paid(p_id bigint, p_paid boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public.treasury_user(); begin
  update public.treasury_month_fixed set paid = p_paid where id = p_id and user_id = u and month = date_trunc('month', public.treasury_today())::date;
  if not p_paid then perform public.treasury_sync_fixed(u); end if;
end $$;
