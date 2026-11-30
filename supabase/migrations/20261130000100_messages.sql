-- Chat between the two members. Each can only write as themselves; nobody else can read anything.
create table public.messages (
  id text primary key default gen_random_uuid()::text,
  author text not null references public.members(slug),
  text text not null check (char_length(btrim(text)) between 1 and 1000),
  reply_to text references public.activity(id) on delete set null, -- answers an event of the feed
  task_id text references public.tasks(id) on delete set null,      -- about a call or an event
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_created on public.messages (created_at desc);

alter table public.messages enable row level security;
create policy messages_read on public.messages for select to authenticated using (public.is_member());
-- write only as yourself, now
create policy messages_write on public.messages for insert to authenticated
  with check (author = public.my_slug() and read_at is null);
-- only the other person marks a message as read
create policy messages_seen on public.messages for update to authenticated
  using (public.is_member() and author <> public.my_slug())
  with check (author <> public.my_slug());
-- delete only your own messages
create policy messages_delete on public.messages for delete to authenticated using (author = public.my_slug());

grant select, insert, delete on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant all on public.messages to service_role;
alter publication supabase_realtime add table public.messages;
