-- Short playlist links (mixtaped.tech/p/<code>): the code is the start of the playlist's id, so a public
-- playlist is found by that alone, with its full "<owner>/<playlist>" id as "at".
-- ponytail: scans the playlists; an index on (kind, id) if there are ever enough for it to matter.
create function public.shared_by_prefix(prefix text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.shared_playlist(p.user_id, p.id) || jsonb_build_object('at', p.user_id || '/' || p.id)
  from public.items p
  where prefix ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}$' and p.kind = 'playlist' and p.id like prefix || '-%' and (p.data->>'public')::boolean
  limit 1
$$;
grant execute on function public.shared_by_prefix(text) to anon, authenticated;
