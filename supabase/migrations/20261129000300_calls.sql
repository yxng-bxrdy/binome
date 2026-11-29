-- What happened on a call: the answers to the guide, and how it ended.
alter table public.tasks add column if not exists answers jsonb;
alter table public.tasks add column if not exists outcome text
  check (outcome in ('joint', 'refus', 'injoignable', 'fait'));
