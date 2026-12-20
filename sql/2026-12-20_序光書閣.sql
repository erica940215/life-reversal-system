/* 📖 序光書閣（toeic.html）：每日一關、單字圖鑑、抽獎、週測
   只新增 toeic_lib 開頭的表和 tl_ 開頭的函式；題目作答另外寫進原本的 toeic_answers／toeic_review。
   資料表只能讀自己的，所有寫入都走函式，抽獎在伺服器上算。換日用全站的 app_today()。 */
create table if not exists public.toeic_lib (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tickets int not null default 3 check (tickets >= 0), shards int not null default 0, ink int not null default 0 check (ink >= 0),
  pity int not null default 0, pulls int not null default 0, lamps int not null default 0 check (lamps >= 0),
  hints int not null default 1 check (hints >= 0), cleared int not null default 0,
  items jsonb not null default '{}', layout jsonb not null default '{}', exam jsonb, exam_paid date, mons jsonb not null default '{}', rush_best int not null default 0, rush_on date,
  theme int not null default 1 check (theme >= 0), tpity int not null default 0, mpity int not null default 0, topics jsonb not null default '{}', cards jsonb, card_on date,
  chest_on date, chest_n int not null default 0, omen_on date, omen_i int, created_at timestamptz not null default now());
create table if not exists public.toeic_lib_days (
  user_id uuid not null references auth.users(id) on delete cascade, day date not null,
  ok int not null default 0, total int not null default 0, lamp boolean not null default false, primary key (user_id, day));
create table if not exists public.toeic_lib_words (
  user_id uuid not null references auth.users(id) on delete cascade, word text not null,
  stage int not null default 0, due date not null, right_n int not null default 0, wrong_n int not null default 0,
  learned_on date not null, primary key (user_id, word));
create table if not exists public.toeic_lib_log (
  id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
  day date not null, ab text not null, ok boolean not null, src text not null, ref text, tag text, created_at timestamptz not null default now());
create index if not exists toeic_lib_log_u on public.toeic_lib_log (user_id, id desc);
create table if not exists public.toeic_lib_weeks (
  user_id uuid not null references auth.users(id) on delete cascade, week date not null,
  ok int not null, total int not null, primary key (user_id, week));

do $$ declare t text; begin
  foreach t in array array['toeic_lib','toeic_lib_days','toeic_lib_words','toeic_lib_log','toeic_lib_weeks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own select" on public.%I', t);
    execute format('create policy "own select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop; end $$;

create or replace function public.tl_me() returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception '尚未登入'; end if;
  insert into toeic_lib(user_id) values (u) on conflict do nothing; return u; end $$;

/* 一次讀完所有狀態 */
create or replace function public.tl_load() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); begin
  return json_build_object('today', app_today(),
    'st', (select to_json(s) from toeic_lib s where user_id = u),
    'days', coalesce((select json_agg(d order by d.day) from (select day, ok, total, lamp from toeic_lib_days where user_id = u) d), '[]'),
    'words', coalesce((select json_agg(w) from (select word, stage, due, right_n, wrong_n, learned_on from toeic_lib_words where user_id = u) w), '[]'),
    'log', coalesce((select json_agg(l) from (select id, day, ab, ok, src, ref, tag from toeic_lib_log where user_id = u order by id desc limit 1500) l), '[]'),
    'story', coalesce((select json_agg(distinct ref) from toeic_lib_log where user_id = u and ref like 'st-%'), '[]'),
    'mine', coalesce((select json_agg(v) from (select word, pos, meaning, example, example_zh from vocab_words where user_id = u and word is not null and meaning is not null order by position, id limit 400) v), '[]'),
    'weeks', coalesce((select json_agg(k order by k.week) from (select week, ok, total from toeic_lib_weeks where user_id = u) k), '[]'),
    'review', coalesce((select json_agg(r) from (select qid, part, tag, stage, due from toeic_review where user_id = u) r), '[]'),
    'mock', (select est from toeic_mocks where user_id = u and l_acc is not null and r_acc is not null order by created_at desc limit 1),
    'mocks', coalesce((select json_agg(m) from (select (created_at at time zone 'Asia/Taipei')::date as day, est, case when r_acc is null then 'L' when l_acc is null then 'R' else 'all' end as sec from toeic_mocks where user_id = u and est is not null order by created_at desc limit 8) m), '[]'));
end $$;

/* 記一題。p = {kind:'word'|'q', ok, src, ab, ref, part, tag, ms} */
create or replace function public.tl_answer(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); t date := app_today(); good boolean := (p->>'ok')::boolean; a text := p->>'ab'; s text := p->>'src'; r text := left(p->>'ref', 80);
  w toeic_lib_words%rowtype; q toeic_review%rowtype; ns int; clr boolean := false; c int; got int := 0;
begin
  if good is null or r is null or a not in ('vocab','pos','verb','link','read','listen') or s not in ('daily','review','extra','week','level','fight','boss') then raise exception '資料格式不對'; end if;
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
  return json_build_object('ticket', got);
end $$;

/* 從某天往回數的連續天數 */
create or replace function public.tl_streak(u uuid, d date) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from (select day, (d - day) - (row_number() over (order by day desc) - 1) g from toeic_lib_days where user_id = u and day <= d) x where g = 0 $$;

/* 點燈打卡：今天至少答 10 題，一天一次 */
create or replace function public.tl_finish() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); t date := app_today(); n int; k int; s int; tk int; sd boolean;
begin
  select count(*), count(*) filter (where ok) into n, k from toeic_lib_log where user_id = u and day = t and src in ('daily','review','exam');
  if n < 10 then raise exception '今天還沒做完'; end if;
  insert into toeic_lib_days(user_id, day, ok, total) values (u, t, k, n) on conflict do nothing;
  if not found then return json_build_object('already', true); end if;
  s := tl_streak(u, t);
  tk := 1 + (s % 3 = 0)::int + 2 * (s % 7 = 0)::int;
  update toeic_lib set tickets = tickets + tk where user_id = u;
  sd := grant_item(u, 'stardust', 20, 'toeic-lib:' || t);
  return json_build_object('streak', s, 'tickets', tk, 'stardust', case when sd then 20 else 0 end);
end $$;

create or replace function public.tl_pool() returns table(k text, r text) language sql immutable set search_path = public as $$
  values ('f_globe','普'),('f_oil','普'),('f_cup','普'),('f_plant','普'),('f_chair','普'),('f_gramo','普'),
  ('s_cat','珍'),('s_owl','珍'),('s_fox','珍'),('s_bunny','珍'),('s_bear','珍'),('s_worm','珍'),
  ('s_deer','華'),('s_whale','華'),('s_phoenix','華'),('s_turtle','華'),('r_star','華'),('r_green','華'),('r_sea','華'),
  ('s_dragon','仙'),('s_baize','仙'),('r_aurora','仙'),('r_dawn','仙') $$;

/* 抽獎：凡45 普30 珍17 華7 仙1，每 10 抽保底珍以上 */
drop function if exists public.tl_draw(int);
create or replace function public.tl_draw(p_n int, p_month boolean default false) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; i int; x float8; rr text; it text; dup boolean; amt int; res jsonb := '[]'; mo text := 'm_' || extract(month from app_today())::int;
begin
  if p_n is null or p_n not in (1, 10) then raise exception '只能抽 1 次或 10 次'; end if;
  select * into st from toeic_lib where user_id = u for update;
  if st.tickets < p_n then raise exception '書籤券不夠'; end if;
  st.tickets := st.tickets - p_n;
  for i in 1..p_n loop
    st.pulls := st.pulls + 1; st.pity := st.pity + 1;
    x := random() * case when st.pity >= 10 then 25 else 100 end;
    rr := case when x < 1 then '仙' when x < 8 then '華' when x < 25 then '珍' when x < 55 then '普' else '凡' end;
    if p_month then st.mpity := st.mpity + 1; if st.mpity >= 60 then rr := '仙'; end if; end if;
    if rr in ('珍','華','仙') then st.pity := 0; end if;
    dup := false; amt := 0; x := random();
    if rr = '凡' then
      if x < 0.7 then it := 'ink'; amt := 10; st.ink := st.ink + 10; else it := 'shard'; st.shards := st.shards + 1; end if;
    elsif rr = '普' and x < 0.35 then it := 'hint'; st.hints := st.hints + 1;
    elsif rr = '珍' and x < 0.25 then it := 'lamp'; st.lamps := st.lamps + 1;
    else
      if p_month and rr = '仙' then it := mo || 'a'; st.mpity := 0;
      elsif p_month and rr = '華' and random() < 0.5 then it := mo || 'b';
      else select k into it from tl_pool() where r = rr order by random() limit 1; end if;
      if st.items ? it then dup := true; amt := case rr when '普' then 5 when '珍' then 20 when '華' then 60 else 200 end; st.ink := st.ink + amt;
      else st.items := st.items || jsonb_build_object(it, 1); end if;
    end if;
    res := res || jsonb_build_object('k', it, 'r', rr, 'dup', dup, 'ink', amt);
  end loop;
  st.tickets := st.tickets + st.shards / 5; st.shards := st.shards % 5;
  update toeic_lib set tickets = st.tickets, shards = st.shards, ink = st.ink, pity = st.pity, mpity = st.mpity, pulls = st.pulls, lamps = st.lamps, hints = st.hints, items = st.items where user_id = u;
  return res::json;
end $$;

/* 主題單字對照（給里程碑和挑戰計算用，前端讀不到） */
create table if not exists public.toeic_lib_topics (topic text not null, word text primary key);
alter table public.toeic_lib_topics enable row level security;
revoke all on public.toeic_lib_topics from anon, authenticated;
insert into public.toeic_lib_topics(topic, word) select v.t, w from (values
('hr', array['applicant','candidate','résumé','qualified','qualification','experience','recruit','hire','interview','position','opening','vacancy','employee','employer','personnel','staff','supervisor','colleague','promote','promotion','transfer','resign','retire','retirement','salary','wage','benefit','bonus','raise','compensation','payroll','training','orientation','workshop','evaluation','performance','reference','recommendation','internship','full-time','part-time','shift','overtime','leave','absence','deadline','apply','eligible','expertise','dedicated']),
('office', array['document','file','folder','copy','photocopier','printer','supplies','stationery','desk','cabinet','drawer','memo','notice','announcement','schedule','reschedule','postpone','cancel','appointment','reminder','attach','attachment','forward','reply','extension','receptionist','assistant','assignment','task','responsible','handle','submit','review','approve','approval','complete','update','confirm','inform','directory','password','access','log in','technician','malfunction','headquarters','branch','department','division','workstation']),
('meeting', array['meeting','conference','agenda','minutes','attend','attendee','participant','presentation','present','presenter','slide','handout','projector','chair','discuss','discussion','propose','proposal','suggestion','opinion','agree','decision','vote','board','committee','executive','summarize','brief','outline','objective','goal','priority','issue','address','progress','conference call','feedback','input','consensus','collaborate','cooperation','teleconference','videoconference','convene','adjourn','unanimous','reach','clarify','in charge of','quorum']),
('finance', array['budget','expense','reimburse','reimbursement','receipt','invoice','bill','payment','pay','account','accountant','accounting','audit','balance','revenue','profit','profitable','loss','cost','estimate','quote','fee','charge','discount','tax','deposit','withdraw','transaction','financial','fiscal year','quarter','quarterly','annual','figure','statement','investment','investor','fund','loan','interest','asset','debt','increase','decrease','decline','expenditure','overdue','refund','economical','affordable']),
('marketing', array['market','marketing','advertise','advertisement','campaign','launch','advertising agency','brand','logo','slogan','target','consumer','customer','client','survey','research','demand','competitor','competitive','sales','representative','commission','retail','retailer','wholesale','merchandise','product','feature','sample','catalog','brochure','flyer','coupon','special offer','sale','expand','expansion','growth','trend','strategy','analysis','potential','reputation','endorse','publicity','press release','exhibition','booth','negotiate','market share']),
('logistics', array['order','purchase','supplier','vendor','inventory','stock','warehouse','shipment','ship','shipping','deliver','delivery','package','parcel','courier','track','tracking number','delay','backorder','quantity','bulk','supply','procurement','requisition','distribution','distribute','logistics','freight','cargo','container','load','unload','forklift','pallet','label','fragile','damaged','replace','return','exchange','dispatch','express','estimated','arrival','on hand','in stock','sold out','customs','import','export']),
('manufacturing', array['factory','plant','manufacture','manufacturer','produce','production','assembly','assemble','equipment','machinery','maintenance','operate','operation','inspect','inspection','quality','quality control','defect','defective','safety','regulation','comply','standard','capacity','output','efficiency','efficient','material','component','part','device','install','installation','repair','breakdown','upgrade','automated','procedure','process','specification','prototype','design','engineer','facility','protective','hazard','shut down','supervise','recycle','environmentally friendly']),
('travel', array['flight','aboard','boarding pass','gate','departure','excursion','depart','delayed','itinerary','reservation','book','accommodation','check in','check out','luggage','baggage claim','carry-on','passport','visa','destination','round-trip','one-way','fare','aisle seat','connecting flight','layover','terminal','shuttle','transportation','commute','rent','tour','tourist','sightseeing','landmark','souvenir','currency','exchange rate','business trip','travel agency','travel expenses','amenities','complimentary','suite','cruise','lobby','concierge','jet lag','route','platform']),
('dining', array['restaurant','menu','specialty','dish','appetizer','dessert','beverage','cuisine','chef','server','waiter','table for two','reserve','cater','catering','banquet','reception','refreshments','buffet','vegetarian','ingredient','recipe','dine','takeout','tip','event','venue','host','organize','organizer','celebrate','anniversary','ceremony','award','guest','invitation','RSVP','register','registration','admission','ticket','entertainment','audience','volunteer','fundraiser','sponsor','festival','exhibit','gallery','seating']),
('customer', array['customer service','complaint','complain','apologize','inconvenience','resolve','solution','satisfied','satisfaction','inquiry','inquire','assist','assistance','warranty','guarantee','policy','membership','loyal','loyalty program','testimonial','hotline','technical support','hold','courtesy','valid','expire','renew','subscription','subscribe','newsletter','personal information','accommodate','confirmation','available','unavailable','patience','courteous','prompt','promptly','appreciate','grateful','regret','replacement','compensate','voucher','in-store','refund policy','ensure','reliable','convenient']),
('legal', array['contract','agreement','sign','signature','terms','condition','clause','renewal','expiration','effective','binding','negotiation','party','legal','lawyer','attorney','law firm','legislation','intellectual property','violate','penalty','fine','permit','license','authorize','authorization','confidential','disclose','liability','insurance','claim','dispute','settle','merger','merge','acquisition','acquire','partnership','contractual','bid','amend','draft','revise','legally','compliance','obligation','entitled','terminate','void','witness']),
('facilities', array['property','real estate','lease','tenant','landlord','mortgage','utilities','apartment','residential','commercial','office space','renovate','renovation','construction','contractor','architect','blueprint','floor plan','spacious','furnished','furniture','appliance','property manager','fixture','plumber','leak','heating','air conditioning','elevator','stairs','entrance','exit','parking lot','parking space','security','access card','premises','lounge','storage','basement','relocate','relocation','move','neighborhood','located','vacant','occupy','ventilation','landscaping','janitor'])) v(t, ws), unnest(v.ws) w on conflict do nothing;

/* 主題珍藏池：普 55、珍 30、華 15，每 10 抽保底華 */
create or replace function public.tl_draw_theme(p_t text, p_n int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; i int; x float8; rr text; it text; dup boolean; amt int; res jsonb := '[]';
begin
  if p_n is null or p_n not in (1, 10) then raise exception '只能抽 1 次或 10 次'; end if;
  if p_t is null or not exists (select 1 from toeic_lib_topics where topic = p_t) then raise exception '沒有這個主題'; end if;
  select * into st from toeic_lib where user_id = u for update;
  if st.theme < p_n then raise exception '主題券不夠'; end if;
  st.theme := st.theme - p_n;
  for i in 1..p_n loop
    st.tpity := st.tpity + 1; x := random();
    if st.tpity >= 10 or x < 0.15 then rr := '華'; it := '4'; st.tpity := 0; elsif x < 0.45 then rr := '珍'; it := '3'; else rr := '普'; it := case when random() < 0.5 then '1' else '2' end; end if;
    it := 'd_' || p_t || it; dup := st.items ? it; amt := 0;
    if dup then amt := case rr when '普' then 5 when '珍' then 20 else 60 end; st.ink := st.ink + amt; else st.items := st.items || jsonb_build_object(it, 1); end if;
    res := res || jsonb_build_object('k', it, 'r', rr, 'dup', dup, 'ink', amt);
  end loop;
  update toeic_lib set theme = st.theme, tpity = st.tpity, ink = st.ink, items = st.items where user_id = u;
  return res::json;
end $$;

/* 樓閣里程碑：每學會 10 字一格，加上 50 字全到珍階的金章 */
create or replace function public.tl_mile(p_t text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); tt jsonb; n int; hi int; m int; i int; tk int := 0; th int := 0; sh int := 0; gold boolean := false;
begin
  select topics into tt from toeic_lib where user_id = u for update;
  select count(*) filter (where w.stage > 0), count(*) filter (where w.stage >= 3) into n, hi from toeic_lib_topics t join toeic_lib_words w on w.word = t.word and w.user_id = u where t.topic = p_t;
  m := coalesce((tt->p_t->>'m')::int, 0);
  for i in m + 1 .. least(n / 10, 5) loop
    if i in (1, 3) then th := th + 1; elsif i = 2 then sh := sh + 3; elsif i = 4 then tk := tk + 1; else tk := tk + 2; end if;
  end loop;
  if hi >= 50 and not coalesce((tt->p_t->>'gold')::boolean, false) then gold := true; tk := tk + 3; end if;
  if tk + th + sh = 0 then raise exception '還沒有可以領的獎勵'; end if;
  update toeic_lib set topics = tt || jsonb_build_object(p_t, coalesce(tt->p_t, '{}') || jsonb_build_object('m', greatest(m, least(n / 10, 5))) || case when gold then '{"gold":true}'::jsonb else '{}'::jsonb end),
    theme = theme + th, tickets = tickets + tk + (shards + sh) / 5, shards = (shards + sh) % 5 where user_id = u;
  return json_build_object('ticket', tk, 'theme', th, 'shard', sh, 'gold', gold);
end $$;

/* 挑戰樓主：最近 10 題都是這層的挑戰，而且至少對 8 題；翻牌一天一次，三張牌先洗好 */
create or replace function public.tl_pass(p_t text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; n int; k int; a bigint; first boolean; chap boolean := false; g text[]; cd jsonb; deal boolean;
begin
  select * into st from toeic_lib where user_id = u for update;
  if p_t is null or not exists (select 1 from toeic_lib_topics where topic = p_t) then raise exception '沒有這個主題'; end if;
  select count(*) into n from toeic_lib_topics t join toeic_lib_words w on w.word = t.word and w.user_id = u where t.topic = p_t and (w.stage > 0 or w.right_n > 0);
  if n < 30 then raise exception '先學會 30 個字'; end if;
  select count(*) filter (where tag = p_t), count(*) filter (where tag = p_t and ok), max(id) into n, k, a from (select id, tag, ok from toeic_lib_log where user_id = u and src = 'boss' and day = app_today() and id > coalesce((st.topics->p_t->>'at')::bigint, 0) order by id desc limit 10) x;
  if n < 10 or k < 8 then raise exception '這次沒有過關'; end if;
  first := not coalesce((st.topics->p_t->>'pass')::boolean, false);
  st.topics := st.topics || jsonb_build_object(p_t, coalesce(st.topics->p_t, '{}') || jsonb_build_object('pass', true, 'at', a));
  if first then
    st.theme := st.theme + 2; st.items := st.items || jsonb_build_object('k_' || p_t, 1);
    foreach g slice 1 in array array[['office','hr','meeting'],['finance','logistics','marketing'],['dining','travel','customer'],['manufacturing','facilities','legal']] loop
      if p_t = any(g) then chap := (select bool_and(coalesce((st.topics->x->>'pass')::boolean, false)) from unnest(g) x); end if;
    end loop;
    if chap then st.tickets := st.tickets + 5; end if;
  end if;
  deal := first or st.card_on is distinct from app_today();
  if deal then
    select jsonb_agg(c) into cd from (select c from unnest(array['ink30','ink80','shard2','ticket1','ticket2','theme1','hint2','lamp1']) c order by random() limit 3) x;
    st.cards := cd; st.card_on := app_today();
  end if;
  update toeic_lib set topics = st.topics, theme = st.theme, items = st.items, tickets = st.tickets, cards = st.cards, card_on = st.card_on where user_id = u;
  return json_build_object('first', first, 'chapter', chap, 'cards', deal);
end $$;

create or replace function public.tl_pick(p_i int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); c jsonb; g text;
begin
  select cards into c from toeic_lib where user_id = u for update;
  if c is null then raise exception '現在沒有牌可以翻'; end if;
  if p_i is null or p_i not between 0 and 2 then raise exception '請選一張牌'; end if;
  g := c->>p_i;
  update toeic_lib set cards = null, ink = ink + case g when 'ink30' then 30 when 'ink80' then 80 else 0 end, tickets = tickets + case g when 'ticket1' then 1 when 'ticket2' then 2 else 0 end + (shards + case g when 'shard2' then 2 else 0 end) / 5,
    shards = (shards + case g when 'shard2' then 2 else 0 end) % 5, theme = theme + (g = 'theme1')::int, hints = hints + 2 * (g = 'hint2')::int, lamps = lamps + (g = 'lamp1')::int where user_id = u;
  return json_build_object('got', g, 'cards', c);
end $$;

/* 加練寶箱：今天每日一關以外答對 10／25／50 題 */
create or replace function public.tl_chest() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; n int; c int;
begin
  select * into st from toeic_lib where user_id = u for update;
  c := case when st.chest_on = app_today() then st.chest_n else 0 end;
  select count(*) into n from toeic_lib_log where user_id = u and day = app_today() and ok and src in ('extra','fight','boss');
  if c >= 3 or n < (array[10,25,50])[c + 1] then raise exception '還不能開寶箱'; end if;
  update toeic_lib set chest_on = app_today(), chest_n = c + 1, ink = ink + 15 * (c = 0)::int, tickets = tickets + (shards + 2 * (c = 1)::int) / 5, shards = (shards + 2 * (c = 1)::int) % 5, theme = theme + (c = 2)::int where user_id = u;
  return json_build_object('ink', 15 * (c = 0)::int, 'shard', 2 * (c = 1)::int, 'theme', (c = 2)::int);
end $$;

/* 今日籤：點燈後一天一次 */
create or replace function public.tl_omen() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); x float8 := random(); k text; n int; i int := floor(random() * 16);
begin
  if not exists (select 1 from toeic_lib_days where user_id = u and day = app_today() and not lamp) then raise exception '先點亮今天的燈'; end if;
  k := case when x < 0.55 then 'ink' when x < 0.8 then 'shard' when x < 0.92 then 'hint' else 'theme' end;
  n := case when k = 'ink' then 5 + floor(random() * 4)::int * 5 else 1 end;
  update toeic_lib set omen_on = app_today(), omen_i = i, ink = ink + case when k = 'ink' then n else 0 end, tickets = tickets + (shards + (k = 'shard')::int) / 5, shards = (shards + (k = 'shard')::int) % 5,
    hints = hints + (k = 'hint')::int, theme = theme + (k = 'theme')::int where user_id = u and omen_on is distinct from app_today();
  if not found then raise exception '今天抽過了'; end if;
  return json_build_object('i', i, 'k', k, 'n', n);
end $$;

/* 用墨水換還沒有的收藏 */
create or replace function public.tl_buy(p_k text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); c int;
begin
  select case r when '普' then 60 when '珍' then 150 when '華' then 400 else 1200 end into c from tl_pool() where k = p_k;
  if c is null then raise exception '沒有這個收藏'; end if;
  update toeic_lib set ink = ink - c, items = items || jsonb_build_object(p_k, 1) where user_id = u and ink >= c and not items ? p_k;
  if not found then raise exception '墨水不夠，或已經有了'; end if;
end $$;

/* 補燈卡：補昨天的燈（只救斷簽，不發獎勵） */
create or replace function public.tl_lamp() returns void language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); y date := app_today() - 1;
begin
  if exists (select 1 from toeic_lib_days where user_id = u and day = y) then raise exception '昨天已經點燈了'; end if;
  update toeic_lib set lamps = lamps - 1 where user_id = u and lamps > 0;
  if not found then raise exception '沒有補燈卡'; end if;
  insert into toeic_lib_days(user_id, day, lamp) values (u, y, true);
end $$;

create or replace function public.tl_hint() returns void language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); begin
  update toeic_lib set hints = hints - 1 where user_id = u and hints > 0;
  if not found then raise exception '沒有提示卡'; end if; end $$;

create or replace function public.tl_layout(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); begin
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 500 then raise exception '格式不對'; end if;
  update toeic_lib set layout = p where user_id = u; end $$;

/* 週測（六、日開放，一週一次）：分數用當天 week 紀錄的前 10 題計算 */
create or replace function public.tl_week() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); t date := app_today(); wk date := date_trunc('week', t)::date; n int; k int; pr float8; up boolean;
begin
  if extract(isodow from t) < 6 then raise exception '週測在週六、週日開放'; end if;
  select count(*), count(*) filter (where ok) into n, k from (select ok from toeic_lib_log where user_id = u and day = t and src = 'week' order by id desc limit 10) x;
  if n < 10 then raise exception '週測還沒做完'; end if;
  select ok::float8 / total into pr from toeic_lib_weeks where user_id = u and week < wk order by week desc limit 1;
  insert into toeic_lib_weeks values (u, wk, k, n) on conflict do nothing;
  if not found then return json_build_object('already', true); end if;
  up := pr is null or k::float8 / n > pr;
  if up then update toeic_lib set tickets = tickets + 2 where user_id = u; end if;
  return json_build_object('ok', k, 'total', n, 'tickets', case when up then 2 else 0 end);
end $$;

/* 模擬考存檔：換手機也能接著考 */
create or replace function public.tl_exam_save(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); begin
  if p is not null and (jsonb_typeof(p) <> 'object' or length(p::text) > 30000) then raise exception '格式不對'; end if;
  update toeic_lib set exam = p where user_id = u; end $$;

/* 交卷：rows 只含有作答的題目。成績寫進 toeic_mocks，錯題最多排 20 題進複習，免得塞爆每日一關 */
create or replace function public.tl_exam_finish(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); t date := app_today(); sc text := p->>'sec'; n int; nq int; tk int := 0;
begin
  if sc is null or sc not in ('all','L','R','mini') or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') > 200 then raise exception '格式不對'; end if;
  n := jsonb_array_length(p->'rows');
  insert into toeic_lib_log(user_id, day, ab, ok, src, ref, tag) select u, t, x->>'ab', (x->>'ok')::boolean, 'exam', left(x->>'ref', 80), left(x->>'mk', 20) from jsonb_array_elements(p->'rows') x where x->>'ab' in ('vocab','pos','verb','link','read','listen');
  insert into toeic_answers(user_id, qid, part, tag, correct, mode, day) select u, left(x->>'ref', 80), (x->>'part')::int, left(x->>'tag', 20), (x->>'ok')::boolean, 'test', t from jsonb_array_elements(p->'rows') x;
  insert into toeic_review(user_id, qid, part, tag, stage, due)
    select u, left(x->>'ref', 80), (x->>'part')::int, left(x->>'tag', 20), 0, t + 1 from jsonb_array_elements(p->'rows') x where not (x->>'ok')::boolean order by random() limit 20
    on conflict (user_id, qid) do update set stage = 0, due = t + 1;
  get diagnostics nq = row_count;
  if sc <> 'mini' then
    insert into toeic_mocks(user_id, l_acc, r_acc, est, detail) values (u, (p->>'l_acc')::numeric, (p->>'r_acc')::numeric, (p->>'est')::int, jsonb_build_object('test_id', p->'t', 'by', p->'by', 'mode', 'lib', 'sec', sc));
    if n >= (case when sc = 'all' then 160 else 80 end) then
      update toeic_lib set exam_paid = t, tickets = tickets + case when sc = 'all' then 3 else 1 end where user_id = u and exam_paid is distinct from t;
      if found then tk := case when sc = 'all' then 3 else 1 end; end if;
    end if;
  end if;
  update toeic_lib set exam = null where user_id = u;
  return json_build_object('tickets', tk, 'queued', nq);
end $$;

/* 收服錯題怪：最近 3 題對戰都是這個題型、而且全對 */
create or replace function public.tl_capture(p_k text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); m jsonb; n int; a bigint; c int;
begin
  if p_k is null or p_k not in ('prep','pos','tense','voice','conj','pron','rel','comp','part','vocab','word','L2','L3','R') then raise exception '沒有這隻怪物'; end if;
  select mons into m from toeic_lib where user_id = u for update;
  select count(*) filter (where ok and tag = p_k), max(id) into c, a from (select id, ok, tag from toeic_lib_log where user_id = u and src = 'fight' and id > coalesce((m->p_k->>'at')::bigint, 0) order by id desc limit 3) x;
  if c < 3 then raise exception '還沒連續答對 3 題'; end if;
  n := coalesce((m->p_k->>'n')::int, 0) + 1;
  update toeic_lib set mons = m || jsonb_build_object(p_k, jsonb_build_object('n', n, 'at', a)), tickets = tickets + (n = 1)::int, ink = ink + 10 * (n > 1)::int where user_id = u;
  return json_build_object('n', n, 'first', n = 1);
end $$;

/* 限時搶書：每天第一次、破紀錄各給 1 片券碎片 */
create or replace function public.tl_rush(p_score int) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); st toeic_lib%rowtype; g int; b boolean;
begin
  if p_score is null or p_score not between 0 and 200 then raise exception '分數不對'; end if;
  select * into st from toeic_lib where user_id = u for update;
  b := p_score > st.rush_best; g := (st.rush_on is distinct from app_today())::int + b::int;
  update toeic_lib set rush_best = greatest(rush_best, p_score), rush_on = app_today(), tickets = tickets + (shards + g) / 5, shards = (shards + g) % 5 where user_id = u;
  return json_build_object('best', b, 'shards', g);
end $$;

revoke execute on function public.tl_draw_theme(text, int), public.tl_mile(text), public.tl_pass(text), public.tl_pick(int), public.tl_chest(), public.tl_omen(), public.tl_capture(text), public.tl_rush(int), public.tl_exam_save(jsonb), public.tl_exam_finish(jsonb), public.tl_me(), public.tl_load(), public.tl_answer(jsonb), public.tl_streak(uuid, date), public.tl_finish(), public.tl_pool(), public.tl_draw(int, boolean), public.tl_buy(text), public.tl_lamp(), public.tl_hint(), public.tl_layout(jsonb), public.tl_week() from public, anon, authenticated;
grant execute on function public.tl_draw_theme(text, int), public.tl_mile(text), public.tl_pass(text), public.tl_pick(int), public.tl_chest(), public.tl_omen(), public.tl_capture(text), public.tl_rush(int), public.tl_exam_save(jsonb), public.tl_exam_finish(jsonb), public.tl_load(), public.tl_answer(jsonb), public.tl_finish(), public.tl_draw(int, boolean), public.tl_buy(text), public.tl_lamp(), public.tl_hint(), public.tl_layout(jsonb), public.tl_week() to authenticated;
