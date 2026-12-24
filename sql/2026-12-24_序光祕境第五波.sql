/* 序光祕境第五波：心智圖。重點多兩個欄位：隸屬哪一群、負責什麼 */
alter table public.realm_points add column if not exists branch text, add column if not exists role text;

do $$ declare s text; a text; b text; begin
  /* 匯入時一起存；已有的重點只補空的，不覆蓋 */
  s := pg_get_functiondef('public.realm_import(text,jsonb)'::regprocedure);
  a := E'      np := np + 1;\n    end if;\n';
  b := a || E'    update realm_points set branch = coalesce(branch, nullif(left(btrim(x->>''branch''), 40), '''')), role = coalesce(role, nullif(left(btrim(x->>''role''), 120), '''')) where id = pid and (branch is null or role is null);\n';
  if position('set branch' in s) = 0 then
    if position(a in s) = 0 then raise exception 'realm_import 和預期不同，停止'; end if;
    execute replace(s, a, b);
  end if;
  s := pg_get_functiondef('public.realm_load()'::regprocedure);
  a := 'foe, foe_ok, last_on from realm_points'; b := 'foe, foe_ok, last_on, branch, role from realm_points';
  if position(b in s) = 0 then
    if position(a in s) = 0 then raise exception 'realm_load 和預期不同，停止'; end if;
    execute replace(s, a, b);
  end if;
end $$;
