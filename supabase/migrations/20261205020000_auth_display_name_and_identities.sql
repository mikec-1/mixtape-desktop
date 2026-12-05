-- Update auth.users Display name for OAuth users too (Supabase Studio reads full_name/name before display_name)
-- and rebuild private.user_directory with separate username, handle (@handle), and linked_identities columns.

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
      'display_name', label,
      'full_name', label,
      'name', label
    ))
  where id = uid;
end $$;
revoke all on function private.sync_auth_user_meta(uuid) from public, anon, authenticated;

do $$
declare
  r record;
begin
  for r in select id from auth.users loop
    perform private.sync_auth_user_meta(r.id);
  end loop;
end $$;

drop view if exists private.user_directory;
create view private.user_directory as
select
  case when jsonb_typeof(me.data) = 'object' then nullif(trim(me.data->>'name'), '') end as username,
  case when h.handle is not null then '@' || h.handle end as handle,
  u.email,
  coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb) as providers,
  coalesce((
    select jsonb_agg(
      jsonb_strip_nulls(jsonb_build_object(
        'provider', idt.provider,
        'email', idt.identity_data->>'email',
        'name', coalesce(
          idt.identity_data->'custom_claims'->>'global_name',
          idt.identity_data->>'full_name',
          idt.identity_data->>'name',
          idt.identity_data->>'preferred_username'
        )
      ))
      order by idt.created_at
    )
    from auth.identities idt
    where idt.user_id = u.id
  ), '[]'::jsonb) as linked_identities,
  case when jsonb_typeof(me.data) = 'object' then nullif(trim(me.data->>'bio'), '') end as bio,
  (select count(*) from public.items i where i.user_id = u.id and i.kind = 'liked' and i.data is not null) as liked_songs,
  (select count(*) from public.items i where i.user_id = u.id and i.kind = 'playlist' and i.data is not null) as playlists,
  (select count(*) from public.follows f where f.following_id = u.id) as followers,
  (select count(*) from public.follows f where f.follower_id = u.id) as following,
  u.created_at,
  u.last_sign_in_at,
  u.id
from auth.users u
left join public.handles h on h.user_id = u.id
left join public.items me on me.user_id = u.id and me.kind = 'profile' and me.id = 'me'
order by u.created_at desc;

revoke all on private.user_directory from public, anon, authenticated;
