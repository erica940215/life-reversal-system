/* 🏔 序光祕境（realm.html）：計概、網路、資料庫、AI 的間隔複習
   只新增 realm 開頭的表和函式；另外把「完成每日複習」的星時加進序光鎖的 applock_wallet_earned。
   資料表只能讀自己的，所有寫入都走函式，抽獎在伺服器上算。換日用全站的 app_today()。
   章節代號：a01–a30 計概、n01–n11 網路、d01–d07 資料庫、i01–i13 AI（名稱在 realm-data.js） */
create table if not exists public.realm (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tickets int not null default 3 check (tickets >= 0), shards int not null default 0 check (shards >= 0),
  pity int not null default 0, mpity int not null default 0, pulls int not null default 0,
  items jsonb not null default '{}', gates jsonb not null default '{}', buddy text, caught int not null default 0,
  rush_best int not null default 0, rush_on date, import_on date, exam_wk date, created_at timestamptz not null default now());
create table if not exists public.realm_points (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
  chapter text not null check (chapter ~ '^[andi][0-9]{2}$'), name text not null, importance int not null default 2 check (importance between 1 and 3),
  note text, analogy text, stage int not null default 0, due date not null, seen int not null default 0, wrong int not null default 0,
  foe boolean not null default false, foe_ok int not null default 0, last_on date, prev jsonb, created_at timestamptz not null default now(),
  unique (user_id, chapter, name));
create table if not exists public.realm_qs (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
  point_id bigint not null references public.realm_points(id) on delete cascade,
  kind text not null check (kind in ('mc','recall','essay')), tag text, question text not null, options jsonb, answer int, explain text,
  term_en text, term_zh text, off boolean not null default false, n int not null default 0, last_on date, created_at timestamptz not null default now(),
  check (kind <> 'mc' or (jsonb_array_length(options) between 2 and 6 and answer >= 0 and answer < jsonb_array_length(options))));
create unique index if not exists realm_qs_one on public.realm_qs (point_id, md5(question));
create index if not exists realm_qs_u on public.realm_qs (user_id);
create table if not exists public.realm_log (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
  day date not null, point_id bigint references public.realm_points(id) on delete cascade, q_id bigint references public.realm_qs(id) on delete cascade,
  ok boolean not null, sure boolean not null default true, src text not null, created_at timestamptz not null default now());
create index if not exists realm_log_u on public.realm_log (user_id, day);
create index if not exists realm_log_p on public.realm_log (point_id);
create index if not exists realm_log_q on public.realm_log (q_id);
create table if not exists public.realm_days (
  user_id uuid not null references auth.users(id) on delete cascade, day date not null,
  ok int not null, total int not null, stars int not null default 10, primary key (user_id, day));
create table if not exists public.realm_exams (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
  day date not null, ok int not null, total int not null, secs int not null, by_subject jsonb not null default '{}');
create index if not exists realm_exams_u on public.realm_exams (user_id);

do $$ declare t text; begin
  foreach t in array array['realm','realm_points','realm_qs','realm_log','realm_days','realm_exams'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own select" on public.%I', t);
    execute format('create policy "own select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop; end $$;

create or replace function public.realm_me() returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception '尚未登入'; end if;
  insert into realm(user_id) values (u) on conflict do nothing; return u; end $$;

create or replace function public.realm_load() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  return json_build_object('today', app_today(),
    'st', (select to_json(s) from realm s where user_id = u),
    'points', coalesce((select json_agg(p order by p.id) from (select id, chapter, name, importance, note, analogy, stage, due, seen, wrong, foe, foe_ok, last_on from realm_points where user_id = u) p), '[]'),
    'qs', coalesce((select json_agg(q order by q.id) from (select id, point_id, kind, tag, question, options, answer, explain, term_en, term_zh, off, n, last_on from realm_qs where user_id = u) q), '[]'),
    'days', coalesce((select json_agg(d order by d.day) from (select day, ok, total from realm_days where user_id = u) d), '[]'),
    'log', coalesce((select json_agg(l order by l.day) from (select day, src, count(*) n, count(*) filter (where ok) ok from realm_log where user_id = u and day > app_today() - 30 group by day, src) l), '[]'),
    'exams', coalesce((select json_agg(e) from (select day, ok, total, secs, by_subject from realm_exams where user_id = u order by id desc limit 10) e), '[]'));
end $$;

/* 匯入一章的題目：同一重點同一題不會重複；新重點隔天開始複習 */
create or replace function public.realm_import(p_chapter text, p_items jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); x jsonb; pid bigint; nm text; kd text; added int := 0; dup int := 0; np int := 0; bonus boolean := false;
begin
  if p_chapter is null or p_chapter !~ '^[andi][0-9]{2}$' then raise exception '請先選章節'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception '沒有題目'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception '一次最多匯入 200 題'; end if;
  for x in select * from jsonb_array_elements(p_items) loop
    nm := left(btrim(x->>'point'), 80); kd := x->>'kind';
    if coalesce(nm, '') = '' or coalesce(btrim(x->>'question'), '') = '' then continue; end if;
    select id into pid from realm_points where user_id = u and chapter = p_chapter and name = nm;
    if pid is null then
      insert into realm_points(user_id, chapter, name, importance, due) values (u, p_chapter, nm, least(3, greatest(1, coalesce((x->>'importance')::int, 2))), t + 1) returning id into pid;
      np := np + 1;
    end if;
    insert into realm_qs(user_id, point_id, kind, tag, question, options, answer, explain, term_en, term_zh)
    values (u, pid, kd, left(x->>'tag', 20), left(x->>'question', 3000), case when kd = 'recall' then null else x->'options' end, (x->>'answer')::int, left(x->>'explain', 3000), left(x->>'term_en', 120), left(x->>'term_zh', 120))
    on conflict do nothing;
    if found then added := added + 1; else dup := dup + 1; end if;
  end loop;
  if added >= 5 then
    update realm set tickets = tickets + 1, import_on = t where user_id = u and import_on is distinct from t; bonus := found;
  end if;
  return json_build_object('added', added, 'dup', dup, 'points', np, 'ticket', bonus);
end $$;

/* 作答：到期且答對才往後排；答錯一律隔天重來並變成錯題怪；連對 3 次收服 */
create or replace function public.realm_answer(p_q bigint, p_ok boolean, p_sure boolean, p_src text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); q realm_qs%rowtype; p realm_points%rowtype; old jsonb; got boolean := false;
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
      if p.foe_ok >= 3 then p.foe := false; p.foe_ok := 0; got := true; end if;
    end if;
  else p.stage := 0; p.due := t + 1; p.foe := true; p.foe_ok := 0; end if;
  update realm_points set stage = p.stage, due = p.due, foe = p.foe, foe_ok = p.foe_ok, seen = seen + 1, wrong = wrong + (not p_ok)::int, last_on = t, prev = old where id = p.id;
  if got then
    update realm set caught = caught + 1, tickets = tickets + (shards + 1) / 5, shards = (shards + 1) % 5 where user_id = u;
  end if;
  return json_build_object('stage', p.stage, 'due', p.due, 'foe', p.foe, 'foe_ok', p.foe_ok, 'caught', got);
end $$;

/* 「這題怪怪的」：停用題目；如果剛剛才作答，把那次的影響還原 */
create or replace function public.realm_flag(p_q bigint) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); pid bigint; v jsonb; begin
  update realm_qs set off = true where id = p_q and user_id = u returning point_id into pid;
  if pid is null then raise exception '找不到這一題'; end if;
  select prev into v from realm_points where id = pid;
  if v is not null and (v->>'q')::bigint = p_q then
    update realm_points p set stage = (v->>'stage')::int, due = (v->>'due')::date, foe = (v->>'foe')::boolean, foe_ok = (v->>'foe_ok')::int, seen = greatest(0, seen - 1),
      wrong = greatest(0, wrong - (select (not ok)::int from realm_log where q_id = p_q order by id desc limit 1)), last_on = (v->>'last_on')::date, prev = null where id = pid;
    delete from realm_log where id = (select max(id) from realm_log where q_id = p_q);
  end if; end $$;

/* 修好再啟用，或改答案／詳解 */
create or replace function public.realm_fix(p_q bigint, p_answer int, p_explain text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  update realm_qs set off = false, answer = case when kind = 'mc' then coalesce(p_answer, answer) else answer end, explain = coalesce(left(p_explain, 3000), explain) where id = p_q and user_id = u;
  if not found then raise exception '找不到這一題'; end if; end $$;
create or replace function public.realm_drop_q(p_q bigint) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  delete from realm_qs where id = p_q and user_id = u and off; end $$;
create or replace function public.realm_drop_chapter(p_chapter text) returns int language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); n int; begin
  delete from realm_points where user_id = u and chapter = p_chapter; get diagnostics n = row_count; return n; end $$;

create or replace function public.realm_streak(u uuid, d date) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from (select day, row_number() over (order by day desc) r from realm_days where user_id = u and day <= d) x where day = d - (r - 1)::int $$;

/* 今日複習完成：到期的都做完，或今天已經做滿 40 題；沒有到期的就練習 10 題 */
create or replace function public.realm_finish() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); n int; k int; dn int; lft int; s int; tk int; sd boolean; begin
  select count(*), count(*) filter (where ok), count(*) filter (where src = 'daily') into n, k, dn from realm_log where user_id = u and day = t and src <> 'essay';
  select count(*) into lft from realm_points p where user_id = u and due <= t and exists (select 1 from realm_qs q where q.point_id = p.id and not q.off and q.kind <> 'essay');
  if not (dn >= 40 or (lft = 0 and (dn > 0 or n >= 10))) then raise exception '今天的複習還沒做完'; end if;
  insert into realm_days(user_id, day, ok, total) values (u, t, k, n) on conflict do nothing;
  if not found then return json_build_object('already', true); end if;
  s := realm_streak(u, t); tk := 1 + (s % 3 = 0)::int + 2 * (s % 7 = 0)::int;
  update realm set tickets = tickets + tk where user_id = u;
  sd := grant_item(u, 'stardust', 20, 'realm:' || t);
  return json_build_object('streak', s, 'tickets', tk, 'stardust', case when sd then 20 else 0 end, 'stars', 10);
end $$;

create or replace function public.realm_boss(p_chapter text, p_ok int, p_total int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); n int; r int; g int; had jsonb; gold boolean; tk int := 0; begin
  select count(*), count(*) filter (where stage >= 2), count(*) filter (where stage >= 4) into n, r, g from realm_points where user_id = u and chapter = p_chapter;
  if n < 5 or r < n * 0.6 then raise exception '這一章還不夠熟，先多複習幾次'; end if;
  if p_total not between 5 and 10 or p_ok > p_total or p_ok < p_total * 0.8 then return json_build_object('win', false); end if;
  gold := g = n; select gates->p_chapter into had from realm where user_id = u;
  if had is null then tk := 3; elsif gold and not (had->>'gold')::boolean then tk := 2; end if;
  update realm set tickets = tickets + tk, gates = gates || jsonb_build_object(p_chapter, jsonb_build_object('on', coalesce(had->>'on', app_today()::text), 'gold', gold or coalesce((had->>'gold')::boolean, false))) where user_id = u;
  return json_build_object('win', true, 'gold', gold, 'tickets', tk);
end $$;

create or replace function public.realm_rush(p_score int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); b int; got boolean := false; begin
  if p_score is null or p_score not between 0 and 60 then raise exception '分數不對'; end if;
  select rush_best into b from realm where user_id = u;
  update realm set rush_best = greatest(rush_best, p_score) where user_id = u;
  if p_score >= 5 then
    update realm set rush_on = t, tickets = tickets + (shards + 1) / 5, shards = (shards + 1) % 5 where user_id = u and rush_on is distinct from t; got := found; end if;
  return json_build_object('best', p_score > b, 'shard', got); end $$;

create or replace function public.realm_exam(p_ans jsonb, p_total int, p_secs int, p_by jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); w date := date_trunc('week', app_today())::date; x jsonb; k int := 0; got boolean := false; begin
  if p_total not between 5 and 60 or jsonb_array_length(p_ans) > p_total then raise exception '考卷資料不對'; end if;
  for x in select * from jsonb_array_elements(p_ans) loop
    perform realm_answer((x->>'q')::bigint, (x->>'ok')::boolean, true, 'exam'); k := k + (x->>'ok')::boolean::int; end loop;
  insert into realm_exams(user_id, day, ok, total, secs, by_subject) values (u, t, k, p_total, greatest(0, p_secs), coalesce(p_by, '{}'));
  if p_total >= 20 and jsonb_array_length(p_ans) >= p_total * 0.7 then
    update realm set exam_wk = w, tickets = tickets + 2 where user_id = u and exam_wk is distinct from w; got := found; end if;
  return json_build_object('ok', k, 'tickets', case when got then 2 else 0 end); end $$;

create or replace function public.realm_buddy(p_k text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  update realm set buddy = p_k where user_id = u and (p_k is null or items ? p_k); end $$;

/* 收藏池：代號第一個字是池子（z 普通、a/n/d/i 四個祕境、m 每月限定） */
create or replace function public.realm_pool() returns table(k text, r text) language sql immutable set search_path = public as $$
  values ('z1','普'),('z2','普'),('z3','普'),('z4','普'),('z5','普'),('z6','普'),('z7','珍'),('z8','珍'),('z9','珍'),('z10','珍'),('z11','華'),('z12','華'),('z13','華'),('z14','仙'),('z15','仙'),
  ('a1','普'),('a2','普'),('a3','珍'),('a4','珍'),('a5','華'),('a6','仙'),('n1','普'),('n2','普'),('n3','珍'),('n4','珍'),('n5','華'),('n6','仙'),
  ('d1','普'),('d2','普'),('d3','珍'),('d4','珍'),('d5','華'),('d6','仙'),('i1','普'),('i2','普'),('i3','珍'),('i4','珍'),('i5','華'),('i6','仙') $$;

create or replace function public.realm_draw(p_n int, p_pool text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); st realm%rowtype; i int; x float8; rr text; it text; dup boolean; amt int; res jsonb := '[]'; mo text := 'm' || extract(month from app_today())::int; src text;
begin
  if p_n is null or p_n not in (1, 10) then raise exception '只能抽 1 次或 10 次'; end if;
  if p_pool is null or p_pool not in ('z','a','n','d','i','m') then raise exception '沒有這個池子'; end if;
  select * into st from realm where user_id = u for update;
  if st.tickets < p_n then raise exception '抽獎券不夠'; end if;
  st.tickets := st.tickets - p_n; src := case when p_pool = 'm' then 'z' else p_pool end;
  for i in 1..p_n loop
    st.pulls := st.pulls + 1; st.pity := st.pity + 1;
    x := random() * case when st.pity >= 10 then 25 else 100 end;
    rr := case when x < 1 then '仙' when x < 8 then '華' when x < 25 then '珍' when x < 60 then '普' else '凡' end;
    if p_pool = 'm' then st.mpity := st.mpity + 1; if st.mpity >= 60 then rr := '仙'; end if; end if;
    if rr in ('珍','華','仙') then st.pity := 0; end if;
    dup := false; amt := 0;
    if rr = '凡' then it := 'shard'; amt := 1;
    else
      if p_pool = 'm' and rr = '仙' then it := mo || 'a'; st.mpity := 0;
      elsif p_pool = 'm' and rr = '華' then it := mo || 'b';
      else select k into it from realm_pool() where r = rr and left(k, 1) = src order by random() limit 1; end if;
      if st.items ? it then dup := true; amt := case rr when '普' then 1 when '珍' then 2 when '華' then 5 else 15 end; end if;
      st.items := st.items || jsonb_build_object(it, coalesce((st.items->>it)::int, 0) + 1);
    end if;
    st.shards := st.shards + amt;
    res := res || jsonb_build_object('k', it, 'r', rr, 'dup', dup, 'shard', amt);
  end loop;
  st.tickets := st.tickets + st.shards / 5; st.shards := st.shards % 5;
  update realm set tickets = st.tickets, shards = st.shards, pity = st.pity, mpity = st.mpity, pulls = st.pulls, items = st.items where user_id = u;
  return res::json;
end $$;

/* 序光鎖的星時錢包：加上每天完成祕境複習的 10 分 */
create or replace function public.applock_wallet_earned() returns integer language sql stable security definer set search_path to 'public' as $$
  select (coalesce((select sum(applock_task_reward(t.difficulty)) from tasks t, applock_state st
  where st.id = 1 and t.user_id = st.isle_owner and t.completed
    and (t.completed_at >= st.isle_start or t.task_date >= applock_day_of(st.isle_start))), 0)
  + coalesce((select sum(d.stars) from realm_days d, applock_state st where st.id = 1 and d.user_id = st.isle_owner), 0))::int
$$;

do $$ declare f record; begin
  for f in select oid::regprocedure s, proname from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^realm_' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.proname not in ('realm_me','realm_streak','realm_pool') then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop; end $$;
