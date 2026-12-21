/* 序光書閣 第二波：樓主好感、委託信、守夜、書架套組、盲盒 */
alter table public.toeic_lib add column if not exists bond jsonb not null default '{}', add column if not exists buddy text,
  add column if not exists letter_wk date, add column if not exists night_on date, add column if not exists night_ok date, add column if not exists box_wk date;
create or replace function public.tl_answer(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); t date := app_today(); good boolean := (p->>'ok')::boolean; a text := p->>'ab'; s text := p->>'src'; r text := left(p->>'ref', 80);
  w toeic_lib_words%rowtype; q toeic_review%rowtype; ns int; clr boolean := false; c int; got int := 0;
begin
  if good is null or r is null or a not in ('vocab','pos','verb','link','read','listen') or s not in ('daily','review','extra','week','level','fight','boss','letter','night','box') then raise exception '資料格式不對'; end if;
  insert into toeic_lib_log(user_id, day, ab, ok, src, ref, tag) values (u, t, a, good, s, r, left(p->>'mk', 20));
  if p->>'kind' = 'word' then
    select * into w from toeic_lib_words where user_id = u and word = r for update;
    if not found then
      insert into toeic_lib_words values (u, r, good::int, t + 1, good::int, (not good)::int, t);
    elsif w.due <= t or not good then
      ns := case when good then least(w.stage + 1, 5) else greatest(w.stage - 1, 0) end;
      clr := good and w.wrong_n > 0 and s = 'review';
      update toeic_lib_words set stage = ns, due = t + case when good then (array[1,1,3,7,14,30])[ns + 1] else 1 end,
        right_n = right_n + good::int, wrong_n = wrong_n + (not good)::int where user_id = u and word = r;
    end if;
  elsif s <> 'level' then
    insert into toeic_answers(user_id, qid, part, tag, correct, ms, mode, day) values (u, r, (p->>'part')::int, left(p->>'tag', 20), good, (p->>'ms')::int, 'lib', t);
    select * into q from toeic_review where user_id = u and qid = r for update;
    if not good then
      insert into toeic_review(user_id, qid, part, tag, stage, due) values (u, r, (p->>'part')::int, left(p->>'tag', 20), 0, t + 1)
        on conflict (user_id, qid) do update set stage = 0, due = t + 1;
    elsif q.qid is not null and q.due <= t then
      clr := s = 'review';
      if q.stage >= 3 then delete from toeic_review where user_id = u and qid = r;
      else update toeic_review set stage = q.stage + 1, due = t + (array[1,3,7,14])[q.stage + 2] where user_id = u and qid = r; end if;
    end if;
  end if;
  if clr then
    update toeic_lib set cleared = cleared + 1 where user_id = u returning cleared into c;
    if c % 5 = 0 then got := 1; update toeic_lib set tickets = tickets + 1 where user_id = u; end if;
  end if;
  if good and s in ('daily','review','extra','fight','boss','letter') then
    update toeic_lib set bond = jsonb_set(bond, array[buddy], to_jsonb(least(coalesce((bond->>buddy)::int, 0) + 1, 999))) where user_id = u and buddy is not null;
  end if;
  return json_build_object('ticket', got);
end $$;

create or replace function public.tl_finish() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); t date := app_today(); n int; k int; s int; tk int; sd boolean;
begin
  select count(*), count(*) filter (where ok) into n, k from toeic_lib_log where user_id = u and day = t and src in ('daily','review','exam');
  if n < 10 - (select coalesce(night_ok = t, false)::int from toeic_lib where user_id = u) then raise exception '今天還沒做完'; end if;
  insert into toeic_lib_days(user_id, day, ok, total) values (u, t, k, n) on conflict do nothing;
  if not found then return json_build_object('already', true); end if;
  s := tl_streak(u, t);
  tk := 1 + (s % 3 = 0)::int + 2 * (s % 7 = 0)::int;
  update toeic_lib set tickets = tickets + tk, ink = ink + 2 * (select count(*) from jsonb_each(topics) e where (e.value->>'set')::boolean) where user_id = u;
  sd := grant_item(u, 'stardust', 20, 'toeic-lib:' || t);
  return json_build_object('streak', s, 'tickets', tk, 'stardust', case when sd then 20 else 0 end);
end $$;

/* 帶一位收服過的樓主一起讀 */
create or replace function public.tl_buddy(p_t text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); begin
  if p_t is not null and not exists (select 1 from toeic_lib where user_id = u and (topics->p_t->>'pass')::boolean) then raise exception '先收服這位樓主'; end if;
  update toeic_lib set buddy = p_t where user_id = u; end $$;

/* 委託信：一週一封，題組全對才算完成 */
create or replace function public.tl_letter(p_t text, p_n int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; wk date := date_trunc('week', app_today())::date; k int; it text;
begin
  select * into st from toeic_lib where user_id = u for update;
  if not exists (select 1 from toeic_lib_topics where topic = p_t) or p_n is null or p_n not between 2 and 6 then raise exception '格式不對'; end if;
  if st.letter_wk = wk then raise exception '這週的信已經完成了'; end if;
  select count(*) filter (where ok) into k from (select ok from toeic_lib_log where user_id = u and src = 'letter' and day = app_today() order by id desc limit p_n) x;
  if k < p_n then return json_build_object('ok', false); end if;
  select x into it from unnest(array['d_'||p_t||'1','d_'||p_t||'2','d_'||p_t||'3']) x where not st.items ? x order by random() limit 1;
  update toeic_lib set letter_wk = wk, items = case when it is null then items else items || jsonb_build_object(it, 1) end, ink = ink + case when it is null then 60 else 0 end,
    bond = jsonb_set(bond, array[p_t], to_jsonb(least(coalesce((bond->>p_t)::int, 0) + 20, 999))) where user_id = u;
  return json_build_object('ok', true, 'item', it, 'ink', case when it is null then 60 else 0 end);
end $$;

/* 守夜：晚上 10 點到清晨 6 點一題，答對明天的文法少一題 */
create or replace function public.tl_night() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); h int := extract(hour from now() at time zone 'Asia/Taipei'); g boolean;
begin
  if h between 6 and 21 then raise exception '守夜要晚上 10 點以後'; end if;
  select ok into g from toeic_lib_log where user_id = u and src = 'night' and day = app_today() order by id desc limit 1;
  if g is null then raise exception '還沒作答'; end if;
  update toeic_lib set night_on = app_today(), night_ok = case when g then app_today() + 1 else night_ok end where user_id = u and night_on is distinct from app_today();
  if not found then raise exception '今晚已經守過夜了'; end if;
  return json_build_object('ok', g);
end $$;

/* 書架套組：5 個代表字都學會，上架金色套書；之後每天點燈墨水 +2 */
create or replace function public.tl_set(p_t text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); ws text[] := case p_t when 'office' then array['memo','attach','forward','reply','schedule'] when 'hr' then array['applicant','interview','hire','salary','promotion'] when 'meeting' then array['agenda','minutes','attend','proposal','presentation'] when 'finance' then array['invoice','receipt','refund','budget','audit'] when 'logistics' then array['order','shipment','warehouse','inventory','delivery'] when 'marketing' then array['campaign','launch','brand','survey','consumer'] when 'dining' then array['menu','reserve','banquet','cater','appetizer'] when 'travel' then array['itinerary','passport','luggage','departure','accommodation'] when 'customer' then array['complaint','apologize','warranty','inquiry','replacement'] when 'manufacturing' then array['assembly','inspection','defect','equipment','maintenance'] when 'facilities' then array['lease','tenant','landlord','renovation','utilities'] when 'legal' then array['contract','clause','signature','terms','terminate'] end; n int;
begin
  if ws is null then raise exception '沒有這組套書'; end if;
  select count(*) into n from toeic_lib_words where user_id = u and word = any(ws) and stage > 0;
  if n < 5 then raise exception '五個字還沒全學會'; end if;
  update toeic_lib set topics = topics || jsonb_build_object(p_t, coalesce(topics->p_t, '{}') || '{"set":true}'), tickets = tickets + 2 where user_id = u and not coalesce((topics->p_t->>'set')::boolean, false);
  if not found then raise exception '已經上架了'; end if;
  return json_build_object('ticket', 2);
end $$;

/* 多益盲盒：週末一次，答完才開，答對越多越容易開出好東西 */
create or replace function public.tl_box(p_n int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); wk date := date_trunc('week', app_today())::date; k int; x float8; r text; g jsonb;
begin
  if extract(isodow from app_today()) < 6 then raise exception '盲盒在週六、週日開放'; end if;
  if p_n is null or p_n not between 3 and 8 then raise exception '格式不對'; end if;
  select count(*), count(*) filter (where ok) into p_n, k from (select ok from toeic_lib_log where user_id = u and src = 'box' and day = app_today() order by id desc limit p_n) y;
  if p_n < 3 then raise exception '還沒作答'; end if;
  x := random() * (1 - 0.04 * k);
  if x < 0.01 then r := '仙'; g := '{"ticket":5,"theme":2}'; elsif x < 0.06 then r := '華'; g := '{"theme":2,"ink":50}'; elsif x < 0.25 then r := '珍'; g := '{"ticket":2}'; elsif x < 0.6 then r := '普'; g := '{"shard":2,"ink":10}'; else r := '凡'; g := '{"ink":25}'; end if;
  update toeic_lib set box_wk = wk, tickets = tickets + coalesce((g->>'ticket')::int, 0) + (shards + coalesce((g->>'shard')::int, 0)) / 5, shards = (shards + coalesce((g->>'shard')::int, 0)) % 5,
    theme = theme + coalesce((g->>'theme')::int, 0), ink = ink + coalesce((g->>'ink')::int, 0) where user_id = u and box_wk is distinct from wk;
  if not found then raise exception '這週的盲盒開過了'; end if;
  return json_build_object('r', r, 'ok', k, 'g', g);
end $$;

revoke execute on function public.tl_buddy(text), public.tl_letter(text, int), public.tl_night(), public.tl_set(text), public.tl_box(int) from public, anon, authenticated;
grant execute on function public.tl_buddy(text), public.tl_letter(text, int), public.tl_night(), public.tl_set(text), public.tl_box(int) to authenticated;
