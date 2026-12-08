-- Stop overwriting the Google/Discord name in full_name and name: Mixtape's label only goes in display_name.
-- Then put each user's provider name back from their first sign-in identity.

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

  label := case
    when n is not null and h is not null then n || ' (@' || h || ')'
    when h is not null then '@' || h
    else n
  end;

  update auth.users
  set raw_user_meta_data = (coalesce(raw_user_meta_data, '{}'::jsonb) - 'handle' - 'mixtape_name' - 'display_name')
    || jsonb_strip_nulls(jsonb_build_object('handle', h, 'mixtape_name', n, 'display_name', label))
  where id = uid;
end $$;
revoke all on function private.sync_auth_user_meta(uuid) from public, anon, authenticated;

update auth.users u
set raw_user_meta_data = (coalesce(u.raw_user_meta_data, '{}'::jsonb) - 'full_name' - 'name')
  || jsonb_strip_nulls(jsonb_build_object('full_name', idt.full_name, 'name', idt.name))
from (
  select distinct on (user_id) user_id, identity_data->>'full_name' as full_name, identity_data->>'name' as name
  from auth.identities
  order by user_id, created_at
) idt
where idt.user_id = u.id;
