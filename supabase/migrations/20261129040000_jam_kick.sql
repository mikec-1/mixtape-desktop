-- Only the host removes people from a Jam, and someone removed can't rejoin it.
create table if not exists public.jam_kicks (
  code text not null references public.jams(code) on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (code, user_id)
);
alter table public.jam_kicks enable row level security;
revoke all on public.jam_kicks from public, anon, authenticated;

create function public.kick_jam_member(room text, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.jams where code = room and host_id = auth.uid() and ended_at is null) then
    raise exception 'Only the host can remove people' using errcode = '42501';
  end if;
  if member = auth.uid() then raise exception 'The host can''t remove themselves'; end if;
  insert into public.jam_kicks(code, user_id) values (room, member) on conflict do nothing;
  delete from public.jam_members where code = room and user_id = member;
end $$;

create or replace function public.join_jam(room text, display_name text) returns public.jams
language plpgsql security definer set search_path = '' as $$
declare
  session public.jams;
begin
  select * into session from public.jams where code = room for update;
  if not found or session.ended_at is not null or session.heartbeat_at < now() - interval '90 seconds' then
    raise exception 'That Jam has ended or does not exist';
  end if;
  if session.host_id = auth.uid() then raise exception 'You are already the host of this Jam'; end if;
  if exists (select 1 from public.jam_kicks where code = room and user_id = auth.uid()) then
    raise exception 'You were removed from that Jam' using errcode = '42501';
  end if;
  insert into public.jam_members(code, user_id, name) values (room, auth.uid(), display_name)
    on conflict (code, user_id) do update set name = excluded.name, joined_at = now();
  return session;
end $$;
revoke all on function public.kick_jam_member(text,uuid) from public, anon;
grant execute on function public.kick_jam_member(text,uuid) to authenticated;
notify pgrst, 'reload schema';
