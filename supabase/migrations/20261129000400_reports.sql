-- "Signaler un problème": what the two report, and how far Claude got in fixing it.
create table public.reports (
  id text primary key default gen_random_uuid()::text,
  member text not null references public.members(slug),
  kind text not null default 'bug' check (kind in ('bug', 'idee', 'autre')),
  text text not null,
  status text not null default 'recu' check (status in ('recu', 'en_cours', 'fait', 'question', 'impossible')),
  progress int not null default 0 check (progress between 0 and 100),
  step text,
  reply text,
  heartbeat_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger reports_touch before update on public.reports for each row execute function public.touch();
alter table public.reports enable row level security;
create policy reports_all on public.reports for all to authenticated using (public.is_member()) with check (public.is_member());
grant select, insert, update, delete on public.reports to authenticated, service_role;
alter publication supabase_realtime add table public.reports;
