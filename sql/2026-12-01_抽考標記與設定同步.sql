alter table public.quiz_log add column if not exists tag text;
alter table public.user_settings add column if not exists quiz_cfg jsonb;
