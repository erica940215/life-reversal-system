/* 序光祕境第二波：每日免費抽、答題寶箱、三選一翻牌、七日金匣、守關者來信、雙怪合體、四境聯軍、錯題怪分級獎勵 */
alter table public.realm add column if not exists free_on date, add column if not exists flip_on date, add column if not exists chest_on date, add column if not exists chest_n int not null default 0,
  add column if not exists gold_on date, add column if not exists letter_on date, add column if not exists ally_on date, add column if not exists ally_win int not null default 0, add column if not exists fuse jsonb not null default '{}';

create or replace function public.realm_give(u uuid, p_shards int, p_tickets int) returns void language sql security definer set search_path = public as $$
  update realm set tickets = tickets + p_tickets + (shards + p_shards) / 5, shards = (shards + p_shards) % 5 where user_id = u $$;

create or replace function public.realm_free() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  update realm set free_on = app_today(), tickets = tickets + 1 where user_id = u and free_on is distinct from app_today();
  if not found then raise exception '今天的免費抽已經用過了'; end if;
  return realm_draw(1, 'z'); end $$;

create or replace function public.realm_chest(p_n int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); n int; c int; need int[] := array[10,25,40]; sh int[] := array[1,2,0]; tk int[] := array[0,0,1]; begin
  if p_n is null or p_n not between 1 and 3 then raise exception '沒有這個寶箱'; end if;
  select case when chest_on = t then chest_n else 0 end into c from realm where user_id = u for update;
  if p_n <> c + 1 then raise exception '寶箱要照順序開'; end if;
  select count(*) into n from realm_log where user_id = u and day = t and src <> 'essay';
  if n < need[p_n] then raise exception '還差 % 題', need[p_n] - n; end if;
  update realm set chest_on = t, chest_n = p_n where user_id = u; perform realm_give(u, sh[p_n], tk[p_n]);
  return json_build_object('shard', sh[p_n], 'ticket', tk[p_n]); end $$;

/* 三張牌的獎品先抽好，再看你翻哪一張 */
create or replace function public.realm_flip(p_i int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); r jsonb := '[]'; x float8; i int; begin
  if p_i is null or p_i not between 0 and 2 then raise exception '選一張牌'; end if;
  if not exists (select 1 from realm_days where user_id = u and day = t) then raise exception '先完成今天的複習'; end if;
  update realm set flip_on = t where user_id = u and flip_on is distinct from t; if not found then raise exception '今天翻過了'; end if;
  for i in 0..2 loop x := random();
    r := r || case when x < .45 then '{"shard":1,"ticket":0}' when x < .7 then '{"shard":2,"ticket":0}' when x < .9 then '{"shard":0,"ticket":1}' when x < .98 then '{"shard":0,"ticket":2}' else '{"shard":0,"ticket":5}' end::jsonb; end loop;
  perform realm_give(u, (r->p_i->>'shard')::int, (r->p_i->>'ticket')::int);
  return r::json; end $$;

create or replace function public.realm_gold() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); g date; its jsonb; it text; rr text; dup boolean; begin
  if realm_streak(u, t) < 7 then raise exception '連續 7 天完成複習才能開'; end if;
  select gold_on, items into g, its from realm where user_id = u for update;
  if g is not null and g > t - 7 then raise exception '金匣還在休息'; end if;
  rr := case when random() < .15 then '仙' else '華' end;
  select k into it from realm_pool() where r = rr order by (its ? k), random() limit 1; dup := its ? it;
  update realm set gold_on = t, items = items || jsonb_build_object(it, coalesce((items->>it)::int, 0) + 1) where user_id = u;
  if dup then perform realm_give(u, case rr when '仙' then 15 else 5 end, 0); end if;
  return json_build_array(json_build_object('k', it, 'r', rr, 'dup', dup, 'shard', case when dup then case rr when '仙' then 15 else 5 end else 0 end)); end $$;

/* 來信：一天一封，答完就收下 1 個碎晶（題目作答另外走 realm_answer） */
create or replace function public.realm_letter() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); got boolean; begin
  update realm set letter_on = app_today() where user_id = u and letter_on is distinct from app_today(); got := found;
  if got then perform realm_give(u, 1, 0); end if; return json_build_object('shard', got::int); end $$;

create or replace function public.realm_fuse(p_k text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); got boolean; begin
  if p_k is null or p_k !~ '^f[0-9]{2}$' then raise exception '沒有這隻合體怪'; end if;
  update realm set fuse = fuse || jsonb_build_object(p_k, app_today()) where user_id = u and not fuse ? p_k; got := found;
  if got then perform realm_give(u, 2, 0); end if; return json_build_object('shard', case when got then 2 else 0 end); end $$;

create or replace function public.realm_ally(p_ok int, p_total int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); win boolean; tk int := 0; begin
  if extract(dow from t) <> 0 then raise exception '四境聯軍只在週日集結'; end if;
  if p_total is null or p_ok is null or p_total not between 8 and 12 or p_ok not between 0 and p_total then raise exception '戰績不對'; end if;
  win := p_ok >= p_total * 0.75;
  update realm set ally_on = t, ally_win = ally_win + 1 where user_id = u and win and ally_on is distinct from t; if found then tk := 3; perform realm_give(u, 0, 3); end if;
  return json_build_object('win', win, 'tickets', tk); end $$;

/* 收服獎勵依錯的次數：1 次 1 個、2–3 次 2 個、4 次以上 4 個碎晶 */
create or replace function public.realm_answer(p_q bigint, p_ok boolean, p_sure boolean, p_src text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); q realm_qs%rowtype; p realm_points%rowtype; old jsonb; got boolean := false; amt int := 0;
  gap int[] := array[2,4,7,14,30];
begin
  if p_ok is null or p_src is null or p_src not in ('daily','free','foe','boss','rush','exam','essay') then raise exception '作答資料不完整'; end if;
  select * into q from realm_qs where id = p_q and user_id = u; if not found then raise exception '找不到這一題'; end if;
  select * into p from realm_points where id = q.point_id for update;
  update realm_qs set n = n + 1, last_on = t where id = q.id;
  insert into realm_log(user_id, day, point_id, q_id, ok, sure, src) values (u, t, p.id, q.id, p_ok, coalesce(p_sure, true), p_src);
  if q.kind = 'essay' then return json_build_object('stage', p.stage, 'due', p.due, 'caught', false); end if;
  old := jsonb_build_object('stage', p.stage, 'due', p.due, 'foe', p.foe, 'foe_ok', p.foe_ok, 'last_on', p.last_on, 'q', q.id);
  if p_ok then
    if p.due <= t and p_src <> 'rush' then
      p.stage := case when p.stage = 0 then case when p_sure then 2 else 1 end when p_sure then least(5, p.stage + 1) else p.stage end;
      if p.foe then p.stage := least(p.stage, p.foe_ok + 1); end if;
      p.due := t + gap[p.stage];
    end if;
    if p.foe and p_src <> 'rush' then
      p.foe_ok := p.foe_ok + 1;
      if p.foe_ok >= 3 then p.foe := false; p.foe_ok := 0; got := true; amt := case when p.wrong >= 4 then 4 when p.wrong >= 2 then 2 else 1 end; end if;
    end if;
  else p.stage := 0; p.due := t + 1; p.foe := true; p.foe_ok := 0; end if;
  update realm_points set stage = p.stage, due = p.due, foe = p.foe, foe_ok = p.foe_ok, seen = seen + 1, wrong = wrong + (not p_ok)::int, last_on = t, prev = old where id = p.id;
  if got then update realm set caught = caught + 1 where user_id = u; perform realm_give(u, amt, 0); end if;
  return json_build_object('stage', p.stage, 'due', p.due, 'foe', p.foe, 'foe_ok', p.foe_ok, 'caught', got, 'shard', amt);
end $$;

do $$ declare f record; begin
  for f in select oid::regprocedure s, proname from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^realm_' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.proname not in ('realm_me','realm_streak','realm_pool','realm_give') then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop; end $$;
