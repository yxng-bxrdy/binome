-- Booking a slot for the other person is now a request they accept or refuse.
alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks add constraint tasks_status_check
  check (status in ('pending', 'requested', 'booked', 'done', 'dropped'));
