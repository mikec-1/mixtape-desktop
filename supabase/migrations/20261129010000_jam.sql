-- Standalone Jam schema. Apply this file to either a clean Jam project or the main Mixtape project.
create table if not exists public.jams (
  code text primary key check (code ~ '^[A-Z0-9]{6}$'),
  host_id uuid not null references auth.users on delete cascade,
  state jsonb not null default '{}',
  heartbeat_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create table if not exists public.jam_members (
  code text not null references public.jams(code) on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  name text not null default '',
  handle text,
  avatar text,
  joined_at timestamptz not null default now(),
  primary key (code, user_id)
);
alter table public.jams enable row level security;
alter table public.jam_members enable row level security;
revoke all on public.jams, public.jam_members from public, anon, authenticated;
grant select on public.jams, public.jam_members to authenticated;
grant update (state, heartbeat_at, ended_at) on public.jams to authenticated;
grant delete on public.jam_members to authenticated;

create policy "read own membership" on public.jam_members for select to authenticated
using (user_id = (select auth.uid()));
create policy "leave own jam membership" on public.jam_members for delete to authenticated
using (user_id = (select auth.uid()));
create policy "read member jam" on public.jams for select to authenticated
using (host_id = (select auth.uid()) or exists (
  select 1 from public.jam_members m where m.code = jams.code and m.user_id = (select auth.uid())
));
create policy "host updates own jam" on public.jams for update to authenticated
using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));

create function public.start_jam(room text, initial_state jsonb, display_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.jams(code, host_id, state) values (room, auth.uid(), initial_state);
  insert into public.jam_members(code, user_id, name) values (room, auth.uid(), display_name);
end $$;

create function public.join_jam(room text, display_name text) returns public.jams
language plpgsql security definer set search_path = '' as $$
declare
  session public.jams;
begin
  select * into session from public.jams where code = room for update;
  if not found or session.ended_at is not null or session.heartbeat_at < now() - interval '90 seconds' then
    raise exception 'That Jam has ended or does not exist';
  end if;
  if session.host_id = auth.uid() then raise exception 'You are already the host of this Jam'; end if;
  insert into public.jam_members(code, user_id, name) values (room, auth.uid(), display_name)
    on conflict (code, user_id) do update set name = excluded.name, joined_at = now();
  return session;
end $$;
revoke all on function public.start_jam(text,jsonb,text), public.join_jam(text,text) from public, anon;
grant execute on function public.start_jam(text,jsonb,text), public.join_jam(text,text) to authenticated;

-- Broadcast and presence are available only after this user has started or joined the room.
create policy "Jam participants receive" on realtime.messages for select to authenticated
using (extension in ('broadcast','presence') and exists (
  select 1 from public.jam_members m join public.jams j using (code)
  where m.user_id = (select auth.uid()) and (select realtime.topic()) = 'jam:' || m.code and j.ended_at is null
));
create policy "Jam participants send" on realtime.messages for insert to authenticated
with check (extension in ('broadcast','presence') and exists (
  select 1 from public.jam_members m join public.jams j using (code)
  where m.user_id = (select auth.uid()) and (select realtime.topic()) = 'jam:' || m.code and j.ended_at is null
));

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jams') then
    alter publication supabase_realtime add table public.jams;
  end if;
end $$;
insert into storage.buckets (id,name,public) values ('jam-audio','jam-audio',false) on conflict (id) do nothing;
create policy "upload own Jam audio" on storage.objects for insert to authenticated
with check (bucket_id = 'jam-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "sign own Jam audio" on storage.objects for select to authenticated
using (bucket_id = 'jam-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);
notify pgrst, 'reload schema';
