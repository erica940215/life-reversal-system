/* 序光書閣 第三波：隔日禮物、一字千面 */
alter table public.toeic_lib add column if not exists gift_on date, add column if not exists trees jsonb not null default '{}';
create table if not exists public.toeic_lib_trees (word text primary key, root text not null);
alter table public.toeic_lib_trees enable row level security;
revoke all on public.toeic_lib_trees from anon, authenticated;
insert into public.toeic_lib_trees(root, word) select v.r, w from (values ('efficient',array['efficient','efficiency','efficiently']),('apply',array['apply','applicant','application','applicable']),('satisfy',array['satisfy','satisfied','satisfaction','satisfactory']),('employ',array['employ','employee','employer','employment']),('produce',array['produce','product','production','productive']),('reserve',array['reserve','reservation','reserved']),('promote',array['promote','promotion','promotional']),('confirm',array['confirm','confirmation','confirmed']),('register',array['register','registration','registered']),('compete',array['compete','competitor','competitive','competition']),('subscribe',array['subscribe','subscription','subscriber']),('inspect',array['inspect','inspection','inspector']),('operate',array['operate','operation','operator','operational']),('install',array['install','installation','installment']),('expire',array['expire','expiration','expired']),('renew',array['renew','renewal','renewable']),('negotiate',array['negotiate','negotiation','negotiator','negotiable']),('advertise',array['advertise','advertisement','advertiser']),('attend',array['attend','attendee','attendance']),('propose',array['propose','proposal','proposed']),('invest',array['invest','investment','investor']),('distribute',array['distribute','distribution','distributor']),('authorize',array['authorize','authorization','authorized']),('accommodate',array['accommodate','accommodation','accommodating'])) v(r, ws), unnest(v.ws) w on conflict do nothing;

/* 隔日禮物：上次點燈留下的，今天點燈後打開；昨天有點燈就拿雙份 */
create or replace function public.tl_gift() returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); t date := app_today(); p date; x float8 := random(); k text; n int;
begin
  if not exists (select 1 from toeic_lib_days where user_id = u and day = t and not lamp) then raise exception '先點亮今天的燈'; end if;
  select max(day) into p from toeic_lib_days where user_id = u and day < t and not lamp;
  if p is null then raise exception '明天點燈才有禮物'; end if;
  k := case when x < 0.45 then 'ink' when x < 0.70 then 'shard' when x < 0.82 then 'hint' when x < 0.92 then 'ticket' else 'theme' end;
  n := (case when k = 'ink' then 15 else 1 end) * (case when p = t - 1 then 2 else 1 end);
  update toeic_lib set gift_on = t, ink = ink + case when k = 'ink' then n else 0 end, hints = hints + case when k = 'hint' then n else 0 end, theme = theme + case when k = 'theme' then n else 0 end,
    tickets = tickets + case when k = 'ticket' then n else 0 end + (shards + case when k = 'shard' then n else 0 end) / 5, shards = (shards + case when k = 'shard' then n else 0 end) % 5
    where user_id = u and gift_on is distinct from t;
  if not found then raise exception '今天的禮物開過了'; end if;
  return json_build_object(k, n);
end $$;

/* 一字千面：整棵樹的字都學會，領一次獎勵 */
create or replace function public.tl_tree(p_r text) returns json language plpgsql security definer set search_path = public as $$
declare u uuid := tl_me(); n int; k int;
begin
  select count(*), count(*) filter (where w.stage > 0) into n, k from toeic_lib_trees t left join toeic_lib_words w on w.word = t.word and w.user_id = u where t.root = p_r;
  if n = 0 then raise exception '沒有這棵樹'; end if;
  if k < n then raise exception '還有葉子沒長出來'; end if;
  update toeic_lib set trees = trees || jsonb_build_object(p_r, 1), tickets = tickets + 1, ink = ink + 20 where user_id = u and not trees ? p_r;
  if not found then raise exception '這棵樹領過了'; end if;
  return json_build_object('ticket', 1, 'ink', 20);
end $$;
revoke execute on function public.tl_gift(), public.tl_tree(text) from public, anon, authenticated;
grant execute on function public.tl_gift(), public.tl_tree(text) to authenticated;
