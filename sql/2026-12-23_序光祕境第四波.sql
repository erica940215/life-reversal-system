/* 序光祕境第四波：先答再抽、答對掉寶、三題一刮、固定時間提醒 */
alter table public.realm add column if not exists remind text[] not null default '{14:20}', add column if not exists remind_sent jsonb not null default '{}',
  add column if not exists scratch_on date, add column if not exists scratch_n int not null default 0;

/* 答對掉寶：連對越多機率越高（10%～28%），多半是碎晶，偶爾直接掉券 */
create or replace function public.realm_drop(u uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare t date := app_today(); k int; x float8 := random(); tk int := 0; begin
  select count(*) into k from realm_log where user_id = u and day = t and ok and src not in ('essay','exam')
    and id > coalesce((select max(id) from realm_log where user_id = u and day = t and not ok and src not in ('essay','exam')), 0);
  if x >= least(.28, .08 + .02 * k) then return jsonb_build_object('combo', k); end if;
  if random() < .08 then tk := 1; end if;
  perform realm_give(u, 1 - tk, tk); return jsonb_build_object('combo', k, 'shard', 1 - tk, 'ticket', tk); end $$;

create or replace function public.realm_answer(p_q bigint, p_ok boolean, p_sure boolean, p_src text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); q realm_qs%rowtype; p realm_points%rowtype; old jsonb; got boolean := false; amt int := 0; dr jsonb;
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
  if p_ok and p_src in ('daily','free','foe','boss') then dr := realm_drop(u); end if;
  return json_build_object('stage', p.stage, 'due', p.due, 'foe', p.foe, 'foe_ok', p.foe_ok, 'caught', got, 'shard', amt, 'drop', dr);
end $$;

drop function if exists public.realm_calc(text, boolean);
create function public.realm_calc(p_kind text, p_ok boolean) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  if p_ok is null or p_kind is null or p_kind !~ '^[a-z]{2,8}$' then raise exception '計算題資料不完整'; end if;
  insert into realm_log(user_id, day, ok, src, ref) values (u, app_today(), p_ok, 'calc', p_kind);
  return json_build_object('drop', case when p_ok then realm_drop(u) end); end $$;

/* 每日一抽：當天先答 1 題（對錯都可以） */
create or replace function public.realm_free() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); begin
  if not exists (select 1 from realm_log where user_id = u and day = app_today()) then raise exception '先答 1 題，再來抽'; end if;
  update realm set free_on = app_today(), tickets = tickets + 1 where user_id = u and free_on is distinct from app_today();
  if not found then raise exception '今天的免費抽已經用過了'; end if;
  return realm_draw(1, 'z'); end $$;

/* 三題一刮：當天每答 3 題刮一張，一天最多 10 張 */
create or replace function public.realm_scratch() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); t date := app_today(); n int; c int; x float8 := random(); s int := 0; tk int := 0; it text; its jsonb; dup boolean := false; begin
  select case when scratch_on = t then scratch_n else 0 end, items into c, its from realm where user_id = u for update;
  select count(*) into n from realm_log where user_id = u and day = t and src <> 'essay';
  if c >= 10 then raise exception '今天的刮刮卡刮完了'; end if;
  if n / 3 <= c then raise exception '再答 % 題就能刮', 3 * (c + 1) - n; end if;
  if x < .30 then null; elsif x < .68 then s := 1; elsif x < .84 then s := 2; elsif x < .93 then tk := 1; elsif x < .96 then tk := 2;
  else select k into it from realm_pool() where r = case when x < .995 then '珍' else '華' end order by (its ? k), random() limit 1; dup := its ? it; if dup then s := case when x < .995 then 2 else 5 end; end if; end if;
  update realm set scratch_on = t, scratch_n = c + 1, items = case when it is null then items else items || jsonb_build_object(it, coalesce((items->>it)::int, 0) + 1) end where user_id = u;
  if s + tk > 0 then perform realm_give(u, s, tk); end if;
  return json_build_object('shard', s, 'ticket', tk, 'item', it, 'dup', dup, 'left', least(10, n / 3) - c - 1); end $$;

create or replace function public.realm_remind(p_times text[]) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := realm_me(); c text[]; begin
  select coalesce(array_agg(distinct x order by x), '{}') into c from unnest(coalesce(p_times, '{}')) x where x ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$';
  if cardinality(c) > 3 then raise exception '提醒最多 3 個時間'; end if;
  update realm set remind = c where user_id = u;
  return json_build_object('times', c, 'devices', (select count(*) from push_subs where user_id = u)); end $$;

/* 到時間要送的祕境提醒；當天已完成複習、或沒有到期而且答過 3 題，就不吵 */
create or replace function public.realm_push_due() returns jsonb language plpgsql security definer set search_path = public as $$
declare out jsonb := '[]'; r record; x text; nw timestamp := now() at time zone 'Asia/Taipei'; t date := app_today(); d int; n int; nm text; begin
  for r in select * from realm m where cardinality(m.remind) > 0 and exists (select 1 from push_subs s where s.user_id = m.user_id) loop
    foreach x in array r.remind loop
      continue when nw < nw::date + x::time or nw >= nw::date + x::time + interval '20 minutes' or r.remind_sent->>x = nw::date::text;
      update realm set remind_sent = remind_sent || jsonb_build_object(x, nw::date::text) where user_id = r.user_id;
      continue when exists (select 1 from realm_days where user_id = r.user_id and day = t);
      select count(*), (array_agg(p.name order by p.foe desc, p.importance desc, p.due))[1] into d, nm from realm_points p where p.user_id = r.user_id and p.due <= t and exists (select 1 from realm_qs q where q.point_id = p.id and not q.off and q.kind <> 'essay');
      select count(*) into n from realm_log where user_id = r.user_id and day = t and src <> 'essay';
      continue when d = 0 and n >= 3;
      out := out || jsonb_build_object('msg', jsonb_build_object('title', case when n > 0 then '⛩️ 再 3 題，刮一張' else '⛩️ 答 1 題，換一抽' end,
        'body', case when d > 1 then '「' || nm || '」等 ' || d || ' 個重點今天到期。' when d = 1 then '「' || nm || '」今天到期。' else '今天沒有到期的重點，練 1 題就好。' end || '點開直接開始，大約 1 分鐘。',
        'url', './realm.html?go=1', 'tag', 'realm'), 'subs', push_subs_of(r.user_id));
    end loop; end loop;
  return out; end $$;

/* 搭每 30 秒的倒數推播一起送；祕境那段出錯也不影響倒數 */
create or replace function public.push_timers_due() returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare out jsonb := '[]'::jsonb; t record;
begin
  for t in update public.push_timers set sent = true where not sent and fire_at <= now() + interval '5 seconds' returning * loop
    out := out || jsonb_build_object('msg', jsonb_build_object('title', t.title, 'body', '倒數結束，休息一下或開始下一件事吧。', 'url', './#focus'),
      'subs', public.push_subs_of(t.user_id));
  end loop;
  delete from public.push_timers where sent and fire_at < now() - interval '1 day';
  begin out := out || public.realm_push_due(); exception when others then raise warning 'realm_push_due: %', sqlerrm; end;
  return out;
end; $$;

do $$ declare f record; begin
  for f in select oid::regprocedure s, proname from pg_proc where pronamespace = 'public'::regnamespace and proname ~ '^realm_' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.s);
    if f.proname not in ('realm_me','realm_streak','realm_pool','realm_give','realm_drop','realm_push_due') then execute format('grant execute on function %s to authenticated', f.s); end if;
  end loop; end $$;
