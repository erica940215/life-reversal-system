-- 序光金庫：好友互看（兩個人都開啟才看得到，任何一方可隨時關閉）＋ 即時更新
create table public.treasury_shares (
  owner uuid not null references auth.users(id) on delete cascade,
  viewer uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner, viewer), check (owner <> viewer));
create index on public.treasury_shares (viewer);
-- 只記「有變動」，不放任何金額；前端收到後再去讀資料
create table public.treasury_pulse (user_id uuid primary key references auth.users(id) on delete cascade, n bigint not null default 1);

-- 要同時成立：仍是好友、我開給他、他開給我；刪好友後重加，舊的開啟不算數
create function public.treasury_mutual(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) = 2 from public.treasury_shares s join public.friendships f
    on f.user_a = least(a, b) and f.user_b = greatest(a, b) and f.status = 'accepted' and s.created_at >= coalesce(f.accepted_at, f.created_at)
  where (s.owner = a and s.viewer = b) or (s.owner = b and s.viewer = a) $$;
create function public.treasury_can_view(p_owner uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (p_owner = auth.uid() or public.treasury_mutual(auth.uid(), p_owner)) $$;

alter table public.treasury_shares enable row level security;
alter table public.treasury_pulse enable row level security;
revoke all on public.treasury_shares, public.treasury_pulse from anon, authenticated;
grant select on public.treasury_pulse to authenticated;
create policy treasury_pulse_view on public.treasury_pulse for select to authenticated using (public.treasury_can_view(user_id));

create function public.treasury_bump(u uuid) returns void language sql security definer set search_path = '' as $$
  insert into public.treasury_pulse (user_id) values (u) on conflict (user_id) do update set n = public.treasury_pulse.n + 1 $$;
create function public.treasury_touch() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then update public.treasury_pulse set n = n + 1 where user_id = old.user_id;
  else perform public.treasury_bump(new.user_id); end if;
  return null; end $$;
do $$ declare t text; begin
  foreach t in array array['cats','fixed','months','month_fixed','income','spend','days','ledger'] loop
    execute format('create trigger treasury_touch after insert or update or delete on public.treasury_%s for each row execute function public.treasury_touch()', t);
  end loop; end $$;

-- 把原本的 treasury_state 改成可指定對象的內部版，再包兩個對外入口
do $$ declare d text := pg_get_functiondef('public.treasury_state()'::regprocedure); n text; begin
  n := replace(replace(d, 'public.treasury_state()', 'public.treasury_state_of(p_user uuid)'), 'u uuid := auth.uid()', 'u uuid := p_user');
  if n not like '%treasury_state_of(p_user uuid)%' or n not like '%u uuid := p_user%' then raise exception 'treasury_state 內容和預期不同'; end if;
  execute n; end $$;
create or replace function public.treasury_state() returns json language sql stable security definer set search_path = '' as
$$ select public.treasury_state_of(auth.uid()) $$;
create function public.treasury_friend_state(p_friend uuid) returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_friend is null or p_friend = auth.uid() or not public.treasury_mutual(auth.uid(), p_friend) then raise exception '目前沒有和這位好友互看'; end if;
  return public.treasury_state_of(p_friend); end $$;

create function public.treasury_friends() returns json language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception '尚未登入'; end if;
  return (select coalesce(json_agg(x order by x.both_on desc, x.name), '[]') from (
    select o.id, coalesce(nullif(btrim(p.username), ''), '好友') as name, public.treasury_mutual(u, o.id) as both_on,
      exists (select 1 from public.treasury_shares s where s.owner = u and s.viewer = o.id and s.created_at >= o.since) as mine,
      exists (select 1 from public.treasury_shares s where s.owner = o.id and s.viewer = u and s.created_at >= o.since) as theirs
    from (select case when user_a = u then user_b else user_a end as id, coalesce(accepted_at, created_at) as since
      from public.friendships where status = 'accepted' and u in (user_a, user_b)) o left join public.profiles p on p.id = o.id) x);
end $$;

create function public.treasury_share_set(p_friend uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); begin
  if u is null then raise exception '尚未登入'; end if;
  if p_on and not exists (select 1 from public.friendships where status = 'accepted' and user_a = least(u, p_friend) and user_b = greatest(u, p_friend)) then raise exception '你們還不是好友'; end if;
  delete from public.treasury_shares where owner = u and viewer = p_friend;
  if not p_on and not found then return; end if;
  if p_on then insert into public.treasury_shares (owner, viewer) values (u, p_friend); end if;
  perform public.treasury_bump(x) from unnest(array[least(u, p_friend), greatest(u, p_friend)]) x;
end $$;

revoke all on function public.treasury_mutual(uuid, uuid), public.treasury_can_view(uuid), public.treasury_bump(uuid), public.treasury_touch(), public.treasury_state_of(uuid),
  public.treasury_state(), public.treasury_friend_state(uuid), public.treasury_friends(), public.treasury_share_set(uuid, boolean) from public, anon, authenticated;
grant execute on function public.treasury_can_view(uuid), public.treasury_state(), public.treasury_friend_state(uuid), public.treasury_friends(), public.treasury_share_set(uuid, boolean) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
  alter publication supabase_realtime add table public.treasury_pulse; end $$;
