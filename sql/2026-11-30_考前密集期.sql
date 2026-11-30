-- 考前密集期：2027-01-10 以前，「今天學到什麼」和複習卡的下次複習最多隔 7 天（kb.js 的 schedule 也有同樣的上限）
-- learn_review 的完整內容見 Supabase（migration learn_review_cram_cap）
update public.learn_notes set due = least(due, public.app_today() + 7) where due > public.app_today() + 7 and public.app_today() < date '2027-01-10';
update public.kb_cards set due = least(due, public.app_today() + 7) where due > public.app_today() + 7 and public.app_today() < date '2027-01-10';
