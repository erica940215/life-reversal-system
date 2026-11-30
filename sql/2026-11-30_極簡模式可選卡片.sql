alter table public.user_settings add column if not exists mini_extra jsonb not null default '[]'::jsonb;
