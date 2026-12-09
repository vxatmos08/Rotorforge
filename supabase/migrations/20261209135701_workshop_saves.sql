-- Cloud copy of the workshop save log (src/workshop/save.ts), one row per signed-in user and airframe.
-- The browser keeps a local copy; this table lets a signed-in user continue on another device.

create table public.workshop_saves (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  build_id   text        not null check (build_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  log        jsonb       not null check (jsonb_typeof(log) = 'array' and jsonb_array_length(log) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, build_id)
);

comment on table public.workshop_saves is 'Per-user workshop progress: the accepted assembly action log, replayed client-side through the build rules.';

-- Row level security: a user can only ever see and change their own rows. Anonymous visitors get nothing.
alter table public.workshop_saves enable row level security;

revoke all on public.workshop_saves from anon;
grant select, insert, update, delete on public.workshop_saves to authenticated;

create policy "own saves: read" on public.workshop_saves
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "own saves: insert" on public.workshop_saves
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "own saves: update" on public.workshop_saves
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own saves: delete" on public.workshop_saves
  for delete to authenticated using ((select auth.uid()) = user_id);

-- The server, not the client clock, decides updated_at, so "latest wins" sync can't be gamed by a wrong device clock.
create function public.workshop_saves_touch() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger workshop_saves_touch before insert or update on public.workshop_saves
  for each row execute function public.workshop_saves_touch();
