-- Keep Mixtape's @handle and display name synced into auth.users.raw_user_meta_data
-- and provide a private admin view (private.user_directory) for inspecting accounts in the Supabase SQL Editor.

create schema if not exists private;

create or replace function private.sync_auth_user_meta(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h text;
  n text;
  label text;
begin
  select handle into h from public.handles where user_id = uid;
  select case when jsonb_typeof(data) = 'object' then nullif(trim(data->>'name'), '') end
    into n
    from public.items
    where user_id = uid and kind = 'profile' and id = 'me';

  if n is not null and h is not null then
    label := n || ' (@' || h || ')';
  elsif h is not null then
    label := '@' || h;
  elsif n is not null then
    label := n;
  else
    label := null;
  end if;

  update auth.users
  set raw_user_meta_data = (coalesce(raw_user_meta_data, '{}'::jsonb) - 'handle' - 'mixtape_name' - 'display_name')
    || jsonb_strip_nulls(jsonb_build_object(
      'handle', h,
      'mixtape_name', n,
      'display_name', label
    ))
  where id = uid;
end $$;
revoke all on function private.sync_auth_user_meta(uuid) from public, anon, authenticated;

create or replace function private.on_profile_or_handle_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.sync_auth_user_meta(new.user_id);
  return new;
end $$;
revoke all on function private.on_profile_or_handle_change() from public, anon, authenticated;

drop trigger if exists sync_handle_to_auth_meta on public.handles;
create trigger sync_handle_to_auth_meta
  after insert or update on public.handles
  for each row execute function private.on_profile_or_handle_change();

drop trigger if exists sync_profile_to_auth_meta on public.items;
create trigger sync_profile_to_auth_meta
  after insert or update on public.items
  for each row when (new.kind = 'profile' and new.id = 'me')
  execute function private.on_profile_or_handle_change();

do $$
declare
  r record;
begin
  for r in select id from auth.users loop
    perform private.sync_auth_user_meta(r.id);
  end loop;
end $$;

create or replace view private.user_directory as
select
  u.id,
  h.handle,
  case when jsonb_typeof(me.data) = 'object' then nullif(trim(me.data->>'name'), '') end as display_name,
  u.email,
  coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb) as providers,
  case when jsonb_typeof(me.data) = 'object' then nullif(trim(me.data->>'bio'), '') end as bio,
  (select count(*) from public.items i where i.user_id = u.id and i.kind = 'liked' and i.data is not null) as liked_songs,
  (select count(*) from public.items i where i.user_id = u.id and i.kind = 'playlist' and i.data is not null) as playlists,
  (select count(*) from public.follows f where f.following_id = u.id) as followers,
  (select count(*) from public.follows f where f.follower_id = u.id) as following,
  u.created_at,
  u.last_sign_in_at
from auth.users u
left join public.handles h on h.user_id = u.id
left join public.items me on me.user_id = u.id and me.kind = 'profile' and me.id = 'me'
order by u.created_at desc;

revoke all on private.user_directory from public, anon, authenticated;
