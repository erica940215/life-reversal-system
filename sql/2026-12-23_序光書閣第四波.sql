/* 序光書閣 第四波：答題扭蛋、樓主降臨、升星、收藏羈絆、藏書票卡包 */
alter table public.toeic_lib add column if not exists cap_on date, add column if not exists dpity int not null default 0, add column if not exists bonds jsonb not null default '{}',
  add column if not exists packs int not null default 2 check (packs >= 0), add column if not exists album jsonb not null default '{}', add column if not exists album_got jsonb not null default '{}', add column if not exists offer jsonb;

/* 小改現有函式：找不到要改的字就整份取消 */
do $do$ declare f text; g text; begin
  f := pg_get_functiondef('public.tl_answer(jsonb)'::regprocedure); g := replace(f, '''night'',''box'')', '''night'',''box'',''capsule'')');
  if f = g and position('capsule' in f) = 0 then raise exception 'tl_answer 對不上'; end if; execute g;
  f := pg_get_functiondef('public.tl_finish()'::regprocedure);
  if position('packs' in f) = 0 then
    g := replace(f, 'set tickets = tickets + tk, ink = ink + 2 *', 'set tickets = tickets + tk, packs = packs + 1, ink = ink + 3 * (select count(*) from jsonb_object_keys(bonds)) + 2 *');
    if f = g then raise exception 'tl_finish 對不上'; end if; execute g;
  end if;
  f := pg_get_functiondef('public.tl_draw_theme(text,int)'::regprocedure);
  if position('least(' in f) = 0 then
    g := replace(f, 'st.ink := st.ink + amt; else', 'st.ink := st.ink + amt; st.items := st.items || jsonb_build_object(it, least((st.items->>it)::int + 1, 5)); else');
    g := replace(g, '''ink'', amt)', '''ink'', amt, ''star'', (st.items->>it)::int)');
    if f = g then raise exception 'tl_draw_theme 對不上'; end if; execute g;
  end if;
end $do$;

/* 降臨樓主：兩週一位，2026-12-21 從玄璃開始 */
create or replace function public.tl_desc_topic() returns text language sql stable security definer set search_path = public as $$
  select (array['office','hr','meeting','finance','logistics','marketing','dining','travel','customer','manufacturing','facilities','legal'])[((app_today() - date '2026-12-21') / 14) % 12 + 1] $$;

/* 抽獎：std 常駐、month 每月限定、desc 樓主降臨（仙 2%，40 抽必得造型）、quiz 答題扭蛋（一天一次，答對升一級，最高到華） */
create or replace function public.tl_draw2(p_n int, p_pool text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; i int; x float8; rr text; it text; dup boolean; amt int; star int; good boolean := false; res jsonb := '[]'; mo text := 'm_' || extract(month from app_today())::int;
begin
  if p_n is null or p_n not in (1, 10) or p_pool is null or p_pool not in ('std','month','desc','quiz') then raise exception '格式不對'; end if;
  select * into st from toeic_lib where user_id = u for update;
  if p_pool = 'quiz' then
    if p_n <> 1 or st.cap_on is not distinct from app_today() then raise exception '今天的答題扭蛋轉過了'; end if;
    select ok into good from toeic_lib_log where user_id = u and src = 'capsule' and day = app_today() order by id desc limit 1;
    if good is null then raise exception '先回答扭蛋裡的題目'; end if;
    st.cap_on := app_today();
  end if;
  if st.tickets < p_n then raise exception '書籤券不夠'; end if;
  st.tickets := st.tickets - p_n;
  for i in 1..p_n loop
    st.pulls := st.pulls + 1; st.pity := st.pity + 1;
    x := random() * case when st.pity >= 10 then 25 else 100 end;
    rr := case when x < 1 or (p_pool = 'desc' and x < 2) then '仙' when x < 8 then '華' when x < 25 then '珍' when x < 55 then '普' else '凡' end;
    if p_pool = 'month' then st.mpity := st.mpity + 1; if st.mpity >= 60 then rr := '仙'; end if; end if;
    if p_pool = 'desc' then st.dpity := st.dpity + 1; if st.dpity >= 40 then rr := '仙'; end if; end if;
    if good then rr := case rr when '凡' then '普' when '普' then '珍' when '珍' then '華' else rr end; end if;
    if rr in ('珍','華','仙') then st.pity := 0; end if;
    dup := false; amt := 0; star := 0; x := random();
    if rr = '凡' then
      if x < 0.7 then it := 'ink'; amt := 10; st.ink := st.ink + 10; else it := 'shard'; st.shards := st.shards + 1; end if;
    elsif rr = '普' and x < 0.35 then it := 'hint'; st.hints := st.hints + 1;
    elsif rr = '珍' and x < 0.25 then it := 'lamp'; st.lamps := st.lamps + 1;
    else
      if p_pool = 'month' and rr = '仙' then it := mo || 'a'; st.mpity := 0;
      elsif p_pool = 'desc' and rr = '仙' then it := 'n_' || tl_desc_topic(); st.dpity := 0;
      elsif p_pool = 'month' and rr = '華' and random() < 0.5 then it := mo || 'b';
      else select k into it from tl_pool() where r = rr order by random() limit 1; end if;
      dup := st.items ? it;
      if dup then amt := case rr when '普' then 5 when '珍' then 20 when '華' then 60 else 200 end; st.ink := st.ink + amt; end if;
      star := least(coalesce((st.items->>it)::int, 0) + 1, 5); st.items := st.items || jsonb_build_object(it, star);
    end if;
    res := res || jsonb_build_object('k', it, 'r', rr, 'dup', dup, 'ink', amt, 'star', star);
  end loop;
  st.tickets := st.tickets + st.shards / 5; st.shards := st.shards % 5;
  update toeic_lib set tickets = st.tickets, shards = st.shards, ink = st.ink, pity = st.pity, mpity = st.mpity, dpity = st.dpity, pulls = st.pulls, lamps = st.lamps, hints = st.hints, items = st.items, cap_on = st.cap_on where user_id = u;
  return res::json;
end $$;
create or replace function public.tl_draw(p_n int, p_month boolean default false) returns json language sql security definer set search_path = public as $$ select tl_draw2(p_n, case when p_month then 'month' else 'std' end) $$;

/* 收藏羈絆：湊齊組合，領 1 張書籤券，之後每天點燈墨水 +3 */
create or replace function public.tl_bond(p_id text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); ks text[] := case p_id when 'ink' then array['s_cat','d_office2'] when 'radio' then array['s_owl','d_meeting2'] when 'paper' then array['s_fox','d_finance2'] when 'warm' then array['s_bunny','f_oil'] when 'sweet' then array['s_bear','d_dining3']
  when 'sprout' then array['s_worm','d_facilities3'] when 'moon' then array['s_deer','d_facilities2'] when 'sky' then array['s_whale','d_travel2'] when 'comma' then array['s_phoenix','d_legal3'] when 'sand' then array['s_turtle','d_meeting1'] when 'gold' then array['s_dragon','d_finance4'] when 'trip' then array['d_travel1','d_travel3','d_logistics2'] when 'friday' then array['d_office4','d_hr4'] end;
begin
  if ks is null then raise exception '沒有這組羈絆'; end if;
  if not exists (select 1 from toeic_lib where user_id = u and items ?& ks) then raise exception '還沒湊齊'; end if;
  update toeic_lib set bonds = bonds || jsonb_build_object(p_id, 1), tickets = tickets + 1 where user_id = u and not bonds ? p_id;
  if not found then raise exception '這組已經觸發了'; end if;
  return json_build_object('ticket', 1);
end $$;

/* 藏書票：24 張單字、14 張怪物、12 張樓主 */
create or replace function public.tl_cardlist() returns table(c text) language sql stable security definer set search_path = public as $$
  select distinct 'w_' || root from toeic_lib_trees union all select 'x_' || k from unnest(array['prep','pos','tense','voice','conj','pron','rel','comp','part','vocab','word','L2','L3','R']) k union all select distinct 'k_' || topic from toeic_lib_topics $$;

create or replace function public.tl_pack(p_buy boolean) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; i int; x float8; it text; res jsonb := '[]';
begin
  select * into st from toeic_lib where user_id = u for update;
  if p_buy then if st.ink < 40 then raise exception '墨水不夠'; end if; st.ink := st.ink - 40;
  else if st.packs < 1 then raise exception '沒有卡包了'; end if; st.packs := st.packs - 1; end if;
  for i in 1..3 loop
    x := random(); x := case when x < 0.68 then 1 when x < 0.92 then 2 else 3 end;
    select c into it from tl_cardlist() where left(c, 1) = (array['w','x','k'])[x::int] order by random() limit 1;
    res := res || jsonb_build_object('c', it, 'new', not st.album ? it);
    st.album := st.album || jsonb_build_object(it, coalesce((st.album->>it)::int, 0) + 1);
  end loop;
  update toeic_lib set ink = st.ink, packs = st.packs, album = st.album where user_id = u;
  return res::json;
end $$;

create or replace function public.tl_album(p_s text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); a jsonb; tk int := case p_s when 'x' then 3 when 'k' then 5 else 0 end; th int := case p_s when 'w' then 3 else 0 end;
begin
  if p_s is null or p_s not in ('w','x','k') then raise exception '沒有這一冊'; end if;
  select album into a from toeic_lib where user_id = u for update;
  if exists (select 1 from tl_cardlist() where left(c, 1) = p_s and not a ? c) then raise exception '這一冊還沒集滿'; end if;
  update toeic_lib set album_got = album_got || jsonb_build_object(p_s, 1), tickets = tickets + tk, theme = theme + th where user_id = u and not album_got ? p_s;
  if not found then raise exception '這一冊領過了'; end if;
  return json_build_object('ticket', tk, 'theme', th);
end $$;

/* 交換：只能拿重複的換。開單時先扣下要給的那張，取消會還回來 */
create or replace function public.tl_offer(p_give text, p_want text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; code text := upper(substr(md5(gen_random_uuid()::text), 1, 8));
begin
  select * into st from toeic_lib where user_id = u for update;
  if p_give is null then
    if st.offer is null then raise exception '沒有進行中的交換'; end if;
    update toeic_lib set offer = null, album = album || jsonb_build_object(offer->>'give', coalesce((album->>(offer->>'give'))::int, 0) + 1) where user_id = u; return null;
  end if;
  if st.offer is not null then raise exception '已經有一張交換單了'; end if;
  if p_want is null or p_give = p_want or not exists (select 1 from tl_cardlist() where c = p_want) then raise exception '選一張想換到的卡'; end if;
  if coalesce((st.album->>p_give)::int, 0) < 2 then raise exception '只能拿重複的卡來換'; end if;
  update toeic_lib set album = album || jsonb_build_object(p_give, (album->>p_give)::int - 1), offer = jsonb_build_object('code', code, 'give', p_give, 'want', p_want) where user_id = u;
  return json_build_object('code', code);
end $$;

create or replace function public.tl_trade(p_code text, p_do boolean) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); o uuid; f jsonb; n int;
begin
  select user_id, offer into o, f from toeic_lib where offer->>'code' = upper(trim(p_code)) for update;
  if o is null then raise exception '找不到這張交換單'; end if;
  if o = u then raise exception '這是你自己的交換單'; end if;
  select coalesce((album->>(f->>'want'))::int, 0) into n from toeic_lib where user_id = u for update;
  if not coalesce(p_do, false) then return json_build_object('get', f->>'give', 'pay', f->>'want', 'have', n); end if;
  if n < 2 then raise exception '你沒有重複的那張卡'; end if;
  update toeic_lib set album = album || jsonb_build_object(f->>'want', coalesce((album->>(f->>'want'))::int, 0) + 1), offer = null where user_id = o;
  update toeic_lib set album = album || jsonb_build_object(f->>'want', n - 1, f->>'give', coalesce((album->>(f->>'give'))::int, 0) + 1) where user_id = u;
  return json_build_object('get', f->>'give');
end $$;

revoke execute on function public.tl_desc_topic(), public.tl_cardlist(), public.tl_draw2(int, text), public.tl_draw(int, boolean), public.tl_bond(text), public.tl_pack(boolean), public.tl_album(text), public.tl_offer(text, text), public.tl_trade(text, boolean) from public, anon, authenticated;
grant execute on function public.tl_draw2(int, text), public.tl_draw(int, boolean), public.tl_bond(text), public.tl_pack(boolean), public.tl_album(text), public.tl_offer(text, text), public.tl_trade(text, boolean) to authenticated;
