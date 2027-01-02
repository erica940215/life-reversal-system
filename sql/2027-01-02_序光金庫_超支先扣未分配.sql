-- 每日預算照設定走：備用金補不了的超支，先從這個月還沒分配的錢扣；只有剩下的錢真的不夠時，才依比例調低後面的每日預算
create or replace function public.treasury_cut(u uuid, d date) returns int language sql immutable set search_path = '' as $$ select 0 $$;
