-- Binôme: shared planner for two people.
-- Only devices that joined with the shared code can read or write anything.

create extension if not exists pgcrypto with schema extensions;

create table public.members (
  slug text primary key check (slug in ('raphael', 'noan')),
  name text not null,
  ics_token text not null default encode(extensions.gen_random_bytes(18), 'hex')
);

-- Each device (iPhone, Mac…) signs in anonymously, then joins with the shared code.
create table public.devices (
  user_id uuid primary key references auth.users on delete cascade,
  member text not null references public.members(slug),
  created_at timestamptz not null default now()
);

-- The hashed "code du binôme". No policy: only the functions below can read it.
create table public.app_secret (
  id int primary key default 1 check (id = 1),
  code_hash text not null
);

create table public.school_blocks (
  id text primary key default gen_random_uuid()::text,
  member text not null references public.members(slug),
  weekday int not null check (weekday between 1 and 7),
  start_min int not null,
  end_min int not null check (end_min > start_min),
  parity text not null default 'all' check (parity in ('all', 'Q1', 'Q2')),
  label text not null default 'Cours'
);

create table public.exceptions (
  id text primary key default gen_random_uuid()::text,
  member text not null references public.members(slug),
  kind text not null check (kind in ('busy', 'free')),
  date date,
  weekday int check (weekday between 1 and 7),
  from_date date,
  start_min int not null,
  end_min int not null check (end_min > start_min),
  label text not null default '',
  created_at timestamptz not null default now(),
  check (date is not null or weekday is not null)
);

create table public.tasks (
  id text primary key default gen_random_uuid()::text,
  title text not null,
  kind text not null default 'appel' check (kind in ('appel', 'reunion', 'autre')),
  duration_min int not null default 15 check (duration_min between 5 and 600),
  deadline date,
  not_before timestamptz,
  priority int not null default 2 check (priority between 1 and 3),
  assignee text not null default 'any' check (assignee in ('raphael', 'noan', 'any', 'both')),
  phone text,
  link text,
  notes text,
  status text not null default 'pending' check (status in ('pending', 'booked', 'done', 'dropped')),
  slot_start timestamptz,
  slot_member text check (slot_member in ('raphael', 'noan', 'both')),
  level int check (level between 1 and 5),
  attempts int not null default 0,
  created_by text,
  booked_by text,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.activity (
  id text primary key default gen_random_uuid()::text,
  type text not null,
  actor text not null,
  task_id text references public.tasks(id) on delete set null,
  message text not null,
  target text not null default 'both' check (target in ('raphael', 'noan', 'both')),
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.settings (
  key text primary key,
  value jsonb not null
);

create table public.push_subs (
  endpoint text primary key,
  member text not null references public.members(slug),
  sub jsonb not null,
  created_at timestamptz not null default now()
);

create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger tasks_touch before update on public.tasks for each row execute function public.touch();

-- Who am I? null when this device has not joined.
create or replace function public.my_slug() returns text
language sql stable security definer set search_path = public as $$
  select member from public.devices where user_id = auth.uid()
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.devices where user_id = auth.uid())
$$;

-- Step 1 of joining: is the code right? Returns the two names, or nothing.
create or replace function public.check_code(p_code text) returns table (slug text, name text)
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from app_secret where code_hash = crypt(lower(trim(p_code)), code_hash)) then
    perform pg_sleep(1); -- slows down guessing
    return;
  end if;
  return query select m.slug, m.name from members m order by m.slug;
end $$;

-- Step 2: link this device to one of the two people.
create or replace function public.join_binome(p_code text, p_slug text) returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from app_secret where code_hash = crypt(lower(trim(p_code)), code_hash)) then
    perform pg_sleep(1);
    raise exception 'bad code';
  end if;
  insert into devices (user_id, member) values (auth.uid(), p_slug)
    on conflict (user_id) do update set member = excluded.member;
  return p_slug;
end $$;

alter table public.members enable row level security;
alter table public.devices enable row level security;
alter table public.app_secret enable row level security;
alter table public.school_blocks enable row level security;
alter table public.exceptions enable row level security;
alter table public.tasks enable row level security;
alter table public.activity enable row level security;
alter table public.settings enable row level security;
alter table public.push_subs enable row level security;

create policy members_read on public.members for select to authenticated using (public.is_member());
create policy devices_own on public.devices for select to authenticated using (user_id = auth.uid());
create policy blocks_all on public.school_blocks for all to authenticated using (public.is_member()) with check (public.is_member());
create policy exceptions_all on public.exceptions for all to authenticated using (public.is_member()) with check (public.is_member());
create policy tasks_all on public.tasks for all to authenticated using (public.is_member()) with check (public.is_member());
create policy activity_all on public.activity for all to authenticated using (public.is_member()) with check (public.is_member());
create policy settings_all on public.settings for all to authenticated using (public.is_member()) with check (public.is_member());
create policy push_own on public.push_subs for all to authenticated
  using (member = public.my_slug()) with check (member = public.my_slug());

revoke execute on function public.check_code(text) from anon, public;
revoke execute on function public.join_binome(text, text) from anon, public;
grant execute on function public.check_code(text) to authenticated;
grant execute on function public.join_binome(text, text) to authenticated;
grant execute on function public.my_slug() to authenticated;

alter publication supabase_realtime add table public.school_blocks, public.exceptions, public.tasks, public.activity, public.settings;

-- The two member rows and the timetables are loaded separately (tools/), not from this public file.
