/* 序光祕境第三波：每個選項的講解、錯因標記、無限計算題紀錄 */
alter table public.realm_qs add column if not exists whys jsonb;
alter table public.realm_log add column if not exists reason text check (reason in ('不會','搞混','算錯','看錯題')), add column if not exists ref text;
create index if not exists realm_log_ref on public.realm_log (user_id, ref) where ref is not null;

create or replace function public.realm_calc(p_kind text, p_ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  if p_ok is null or p_kind is null or p_kind !~ '^[a-z]{2,8}$' then raise exception '計算題資料不完整'; end if;
  insert into realm_log(user_id, day, ok, src, ref) values (u, app_today(), p_ok, 'calc', p_kind); end $$;

/* 標記最近一次答錯的原因：題目給 p_q，計算題給 p_ref */
create or replace function public.realm_reason(p_q bigint, p_ref text, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  if p_reason is null or p_reason not in ('不會','搞混','算錯','看錯題') then raise exception '沒有這個原因'; end if;
  update realm_log set reason = p_reason where id = (select max(id) from realm_log where user_id = u and not ok and day = app_today() and ((p_q is not null and q_id = p_q) or (p_q is null and ref = p_ref))); end $$;

create or replace function public.realm_load() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  return json_build_object('today', app_today(),
    'st', (select to_json(s) from realm s where user_id = u),
    'points', coalesce((select json_agg(p order by p.id) from (select id, chapter, name, importance, note, analogy, stage, due, seen, wrong, foe, foe_ok, last_on from realm_points where user_id = u) p), '[]'),
    'qs', coalesce((select json_agg(q order by q.id) from (select id, point_id, kind, tag, question, options, answer, explain, whys, term_en, term_zh, off, n, last_on from realm_qs where user_id = u and not (off and tag like '舊・%')) q), '[]'),
    'days', coalesce((select json_agg(d order by d.day) from (select day, ok, total from realm_days where user_id = u) d), '[]'),
    'log', coalesce((select json_agg(l order by l.day) from (select day, src, count(*) n, count(*) filter (where ok) ok from realm_log where user_id = u and day > app_today() - 30 group by day, src) l), '[]'),
    'calc', coalesce((select json_agg(c) from (select ref, count(*) n, count(*) filter (where ok) ok, max(day) last from realm_log where user_id = u and ref is not null group by ref) c), '[]'),
    'why', coalesce((select json_agg(w) from (select reason, count(*) n from realm_log where user_id = u and reason is not null and day > app_today() - 14 group by reason) w), '[]'),
    'exams', coalesce((select json_agg(e) from (select day, ok, total, secs, by_subject from realm_exams where user_id = u order by id desc limit 10) e), '[]'));
end $$;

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
    insert into realm_qs(user_id, point_id, kind, tag, question, options, answer, explain, whys, term_en, term_zh)
    values (u, pid, kd, left(x->>'tag', 20), left(x->>'question', 3000), case when kd = 'recall' then null else x->'options' end, (x->>'answer')::int, left(x->>'explain', 3000),
      case when kd = 'mc' and jsonb_typeof(x->'whys') = 'array' and jsonb_array_length(x->'whys') = jsonb_array_length(x->'options') and length((x->'whys')::text) < 4000 then x->'whys' end, left(x->>'term_en', 120), left(x->>'term_zh', 120))
    on conflict do nothing;
    if found then added := added + 1; else dup := dup + 1; end if;
  end loop;
  if added >= 5 then
    update realm set tickets = tickets + 1, import_on = t where user_id = u and import_on is distinct from t; bonus := found;
  end if;
  return json_build_object('added', added, 'dup', dup, 'points', np, 'ticket', bonus);
end $$;

do $$ declare f text; begin
  foreach f in array array['realm_calc(text,boolean)','realm_reason(bigint,text,text)','realm_load()','realm_import(text,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop; end $$;
