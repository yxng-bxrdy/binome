-- Newer Supabase projects do not grant table access by default. Row level security still applies.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
revoke all on public.app_secret from authenticated;
revoke all on all tables in schema public from anon;
