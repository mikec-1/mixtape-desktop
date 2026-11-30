-- A Jam holds up to 25: the host and 24 more. Rejoining never counts twice. Someone the host blocked, or who
-- blocked the host, can't join either (run after 20261130020000_block_and_report.sql).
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
  if public.blocked(session.host_id, auth.uid()) then raise exception 'That Jam has ended or does not exist'; end if;
  if not exists (select 1 from public.jam_members where code = room and user_id = auth.uid())
    and (select count(*) from public.jam_members where code = room and user_id <> session.host_id) >= 24 then
    raise exception 'That Jam is full (25 people)';
  end if;
  insert into public.jam_members(code, user_id, name) values (room, auth.uid(), display_name)
    on conflict (code, user_id) do update set name = excluded.name, joined_at = now();
  return session;
end $$;
notify pgrst, 'reload schema';
