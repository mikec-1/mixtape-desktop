-- A shared playlist also says who saved it: a saved copy is marked made = "shared:<owner>/<playlist>"
-- (store.ts copyPlaylist), so its saves are everyone else's copies with that mark, newest first.
-- The owner's handle comes from public.handles, as in public_profile. "at" is its full id, however it was opened.
-- ponytail: scans the playlists for the mark; an index on data->>'made' if there are ever enough for it to matter.
create or replace function public.shared_playlist(owner uuid, list text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'playlist', p.data,
    'at', owner || '/' || list,
    'owner', (coalesce((select me.data from public.items me where me.user_id = owner and me.kind = 'profile' and me.id = 'me'), '{}') - 'handle')
      || coalesce((select jsonb_build_object('handle', h.handle) from public.handles h where h.user_id = owner), '{}'),
    'savers', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.user_id) || (coalesce(me.data, '{}') - 'handle') || coalesce(jsonb_build_object('handle', h.handle), '{}') order by s.at desc)
      from (select c.user_id, max(c.at) at from public.items c where c.kind = 'playlist' and c.data->>'made' = 'shared:' || owner || '/' || list and c.user_id <> owner group by c.user_id) s
      left join public.items me on me.user_id = s.user_id and me.kind = 'profile' and me.id = 'me'
      left join public.handles h on h.user_id = s.user_id), '[]'))
  from public.items p
  where p.user_id = owner and p.kind = 'playlist' and p.id = list and (p.data->>'public')::boolean
$$;
