-- Pre-release security hardening across items, short links, blocks, checkups, social, Jam, and Storage.
-- Idempotent; every function sets search_path = ''.

-- 1. Private schema for internal helpers (kept off PostgREST RPC exposure).
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;
revoke all on function private.blocked(uuid, uuid) from public, anon;
grant execute on function private.blocked(uuid, uuid) to authenticated;

create or replace function private.public_profile_json(owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_strip_nulls(jsonb_build_object(
      'name', case when jsonb_typeof(me.data->'name') = 'string' then me.data->'name' end,
      'avatar', case when jsonb_typeof(me.data->'avatar') = 'string' then me.data->'avatar' end,
      'bio', case when jsonb_typeof(me.data->'bio') = 'string' then me.data->'bio' end,
      'banner', case when jsonb_typeof(me.data->'banner') = 'string' then me.data->'banner' end,
      'colors', case when jsonb_typeof(me.data->'colors') = 'array' then me.data->'colors' end,
      'ink', case when jsonb_typeof(me.data->'ink') = 'string' then me.data->'ink' end,
      'place', case when jsonb_typeof(me.data->'place') = 'string' then me.data->'place' end,
      'pronouns', case when jsonb_typeof(me.data->'pronouns') = 'string' then me.data->'pronouns' end,
      'status', case when jsonb_typeof(me.data->'status') = 'string' then me.data->'status' end,
      'tz', case when jsonb_typeof(me.data->'tz') = 'string' then me.data->'tz' end,
      'font', case when jsonb_typeof(me.data->'font') = 'string' then me.data->'font' end,
      'frame', case when jsonb_typeof(me.data->'frame') = 'string' then me.data->'frame' end,
      'song', case when jsonb_typeof(me.data->'song') = 'object' then me.data->'song' end,
      'snap', case when jsonb_typeof(me.data->'snap') = 'object' then me.data->'snap' end,
      'widgets', case when jsonb_typeof(me.data->'widgets') = 'array' then me.data->'widgets' end,
      'flair', case when jsonb_typeof(me.data->'flair') = 'array' then me.data->'flair' end,
      'pinned', case when jsonb_typeof(me.data->'pinned') = 'array' then me.data->'pinned' end,
      'since', case when jsonb_typeof(me.data->'since') = 'number' then me.data->'since' end,
      'welcomed', case when jsonb_typeof(me.data->'welcomed') = 'boolean' then me.data->'welcomed' end
    ))
    from public.items me
    where me.user_id = owner and me.kind = 'profile' and me.id = 'me' and jsonb_typeof(me.data) = 'object'
  ), '{}'::jsonb) || coalesce((select jsonb_build_object('handle', h.handle) from public.handles h where h.user_id = owner), '{}'::jsonb)
$$;
revoke all on function private.public_profile_json(uuid) from public, anon, authenticated;

create or replace function private.saver_json(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', uid,
    'name', (select me.data->>'name' from public.items me where me.user_id = uid and me.kind = 'profile' and me.id = 'me' and jsonb_typeof(me.data) = 'object'),
    'avatar', (select me.data->>'avatar' from public.items me where me.user_id = uid and me.kind = 'profile' and me.id = 'me' and jsonb_typeof(me.data) = 'object'),
    'handle', (select h.handle from public.handles h where h.user_id = uid)
  ))
$$;
revoke all on function private.saver_json(uuid) from public, anon, authenticated;

-- 2. Slur filter: NFKD diacritic/zero-width normalization, underscore-safe spaced-letter matching, fewer false positives.
create or replace function public.rude(text text) returns boolean
language sql immutable set search_path = '' as $$
  with plain as (
    select translate(
      lower(regexp_replace(normalize(coalesce(text, ''), NFKD), E'[\u0300-\u036f\u200b-\u200f\u2060\ufeff\u00ad]', '', 'g')),
      '01!|34@57+89$',
      'oiiieaasttbgs'
    ) p
  ),
  words as (
    select w from plain, regexp_split_to_table(p, '[^a-z*]+') w where w not like '%*%'
    union all select replace(w, '*', v) from plain, regexp_split_to_table(p, '[^a-z*]+') w, unnest(array['a','e','i','o','u']) v where w like '%*%'
    union all select regexp_replace(m[1], '[^a-z]', '', 'g') from plain, regexp_matches(p, '(?:^|[^a-z])([a-z](?:[\s.*_-]+[a-z])+)(?=$|[^a-z])', 'g') m
  )
  select exists (
    select from words where w <> '' and (
      w ~ '^(?:a+s+s+|a+r+s+e+|d+i+c+k+|f+a+g+|c+o+o+n+|s+p+i+c+k+|p+a+k+i+|t+w+a+t+|c+h+i+n+k+|g+o+o+k+|k+i+k+e+|d+y+k+e+|c+u+m+|p+i+s+s+|j+i+z+z+|n+o+n+c+e+|s+k+a+n+k+|p+u+s+s+y+|p+u+s+s+i+e+s+)(?:s|es|ed|er|ers|ing|head|heads|hole|holes|face|faces|sucker|suckers|bag|bags|wad|wads)?$'
      or w ~ '^(?:c+o+c+k+|s+p+i+c+|t+i+t+|p+r+i+c+k+)(?:s|head|heads|hole|holes|face|faces|sucker|suckers|bag|bags|wad|wads)?$'
      or (w ~ '^(?:f+u+c+k+|f+u+k+|f+c+k+|p+h+u+c+k+|s+h+i+t+|c+u+n+t+|b+i+t+c+h+|b+a+s+t+a+r+d+|b+o+l+l+o+c+k+|w+a+n+k+|w+h+o+r+e+|s+l+u+t+|a+s+s+h+o+l+e+|a+r+s+e+h+o+l+e+|m+o+t+h+e+r+f+u+c+k+|n+i+g+g+e+r+|n+i+g+g+a+|n+i+g+g+u+h+|f+a+g+o+t+|r+e+t+a+r+d+|t+r+a+n+n+y+|t+r+a+n+n+i+e+|w+e+t+b+a+c+k+|b+e+a+n+e+r+|t+o+w+e+l+h+e+a+d+|r+a+g+h+e+a+d+|s+a+n+d+n+i+g+g+e+r+|p+o+r+c+h+m+o+n+k+e+y+|j+i+g+a+b+o+o+|c+h+i+n+g+c+h+o+n+g+|s+p+a+s+t+i+c+)'
        and w !~ '^(?:shiitake|fukuoka|fukushima|retardant)')
    )
  )
$$;

create or replace function public.keep_it_clean() returns trigger
language plpgsql set search_path = '' as $$
declare f text;
begin
  if new.data is null or jsonb_typeof(new.data) <> 'object' then return new; end if;
  if new.kind = 'profile' then
    foreach f in array array['name', 'handle', 'bio', 'status', 'pronouns', 'place'] loop
      if jsonb_typeof(new.data->f) = 'string' and public.rude(new.data->>f) then new.data := new.data - f; end if;
    end loop;
  elsif new.kind = 'playlist' and (new.data->'public' = 'true'::jsonb) and (
    (jsonb_typeof(new.data->'name') = 'string' and public.rude(new.data->>'name'))
    or (jsonb_typeof(new.data->'about') = 'string' and public.rude(new.data->>'about'))
  ) then
    new.data := jsonb_set(new.data, '{public}', 'false'::jsonb);
  end if;
  return new;
end $$;

-- 3. Immutable short-link registry so /p/<code> links cannot be hijacked by duplicate prefixes.
alter table public.items add column if not exists created_at timestamptz not null default now();

drop index if exists public.items_public_playlists;
create index if not exists items_public_playlists on public.items (id text_pattern_ops)
  where kind = 'playlist' and jsonb_typeof(data) = 'object' and data->'public' = 'true'::jsonb;

create table if not exists public.playlist_short_links (
  prefix text primary key check (prefix ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}$'),
  user_id uuid not null references auth.users on delete cascade,
  playlist_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, playlist_id)
);
alter table public.playlist_short_links enable row level security;
revoke all on public.playlist_short_links from public, anon, authenticated;

insert into public.playlist_short_links (prefix, user_id, playlist_id, created_at)
select left(p.id, 18), p.user_id, p.id, p.created_at
from public.items p
where p.kind = 'playlist'
  and jsonb_typeof(p.data) = 'object'
  and p.data->'public' = 'true'::jsonb
  and p.id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-'
order by p.at asc, p.created_at asc, p.user_id asc
on conflict do nothing;

create or replace function private.maintain_short_link() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.kind = 'playlist' then
      delete from public.playlist_short_links where user_id = old.user_id and playlist_id = old.id;
    end if;
    return old;
  end if;
  if new.kind = 'playlist' then
    if new.data is null or jsonb_typeof(new.data) <> 'object' or new.data->'public' is distinct from 'true'::jsonb then
      delete from public.playlist_short_links where user_id = new.user_id and playlist_id = new.id;
    elsif new.id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-' then
      insert into public.playlist_short_links (prefix, user_id, playlist_id)
      values (left(new.id, 18), new.user_id, new.id)
      on conflict do nothing;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists maintain_short_link on public.items;
create trigger maintain_short_link after insert or update or delete on public.items
  for each row execute function private.maintain_short_link();

-- 4. Merge sync / sync_unchecked and enforce JSON object shape + batch/item size caps.
create or replace function public.sync(changes jsonb, since bigint, bulk boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cursor_in bigint := coalesce(since, 0);
  arr jsonb := coalesce(changes, '[]'::jsonb);
  c jsonb;
  v jsonb;
  r bigint;
  took jsonb := '[]'::jsonb;
  rows jsonb;
  top bigint;
  more boolean;
begin
  if uid is null then raise exception 'Sign in to sync' using errcode = '28000'; end if;
  if not public.cleared() then raise exception 'Confirm it’s you first' using errcode = 'SV003'; end if;
  if not exists (select from auth.users where id = uid) then raise exception 'This account was deleted' using errcode = 'SV001'; end if;
  if jsonb_typeof(arr) <> 'array' then raise exception 'Invalid sync payload' using errcode = '22023'; end if;
  if jsonb_array_length(arr) > 1000 then raise exception 'Sync batch too large' using errcode = '54000'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if not bulk and (select count(*) from jsonb_array_elements(arr) x
                   join public.items i on i.user_id = uid and i.kind = x.value->>'kind' and i.id = x.value->>'id'
                   where nullif(x.value->'data', 'null'::jsonb) is null and i.data is not null) > 50 then
    raise exception 'Too many removed at once' using errcode = 'SV002';
  end if;
  for c in select value from jsonb_array_elements(arr) loop
    if jsonb_typeof(c) <> 'object' or nullif(c->>'kind', '') is null or nullif(c->>'id', '') is null then
      raise exception 'Invalid sync item' using errcode = '22023';
    end if;
    v := nullif(c->'data', 'null'::jsonb);
    if v is not null and jsonb_typeof(v) <> 'object' then
      raise exception 'Sync item data must be an object' using errcode = '22023';
    end if;
    if v is not null and pg_column_size(v) > 524288 then
      raise exception 'Sync item too large' using errcode = '54000';
    end if;
    r := null;
    insert into public.items as i (user_id, kind, id, data, at, rev)
    values (uid, c->>'kind', c->>'id', v, coalesce((c->>'at')::bigint, 0), nextval('public.items_rev'))
    on conflict (user_id, kind, id) do update set data = excluded.data, at = excluded.at, rev = excluded.rev where i.rev <= cursor_in
    returning i.rev into r;
    took := took || coalesce(to_jsonb(r), 'null'::jsonb);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'id', id, 'data', data, 'at', at, 'rev', rev) order by rev), '[]'::jsonb), max(rev), count(*) = 1000
    into rows, top, more
    from (select * from public.items where user_id = uid and rev > cursor_in order by rev limit 1000) page;
  return jsonb_build_object('items', rows, 'cursor', coalesce(top, cursor_in), 'more', more, 'took', took);
end $$;
drop function if exists public.sync_unchecked(jsonb, bigint, boolean);

-- 5. Hardened shared_playlist, shared_by_prefix, public_profile, search_people, follow_list, friend_activity.
create or replace function public.shared_playlist(owner uuid, list text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'playlist', p.data,
    'at', owner || '/' || list,
    'owner', private.public_profile_json(owner),
    'savers', coalesce((
      select jsonb_agg(private.saver_json(s.user_id) order by s.at desc)
      from (
        select c.user_id, max(c.at) as at
        from public.items c
        where c.kind = 'playlist'
          and jsonb_typeof(c.data) = 'object'
          and c.data->'saved'->>'at' = owner || '/' || list
          and c.user_id <> owner
          and not exists (select from public.blocks b where b.blocker_id = c.user_id and b.blocked_id = auth.uid())
        group by c.user_id
        order by max(c.at) desc
        limit 200
      ) s
    ), '[]'::jsonb)
  )
  from public.items p
  where p.user_id = owner
    and p.kind = 'playlist'
    and p.id = list
    and jsonb_typeof(p.data) = 'object'
    and p.data->'public' = 'true'::jsonb
    and not exists (select from public.blocks b where b.blocker_id = owner and b.blocked_id = auth.uid())
$$;

create or replace function public.shared_by_prefix(prefix text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.shared_playlist(l.user_id, l.playlist_id)
  from public.playlist_short_links l
  join public.items p on p.user_id = l.user_id and p.kind = 'playlist' and p.id = l.playlist_id
  where prefix ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}$'
    and l.prefix = prefix
    and jsonb_typeof(p.data) = 'object'
    and p.data->'public' = 'true'::jsonb
  limit 1
$$;

create or replace function public.public_profile(owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', owner,
    'profile', private.public_profile_json(owner),
    'followers', (select count(*) from public.follows f where f.following_id = owner),
    'following', (select count(*) from public.follows f where f.follower_id = owner),
    'is_following', coalesce((select exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = owner)), false),
    'blocked', coalesce((select exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = owner)), false),
    'playlists', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pl.id, 'name', pl.data->'name', 'about', pl.data->'about', 'cover', pl.data->'cover',
        'count', case when jsonb_typeof(pl.data->'tracks') = 'array' then jsonb_array_length(pl.data->'tracks') else 0 end,
        'thumbs', case when jsonb_typeof(pl.data->'tracks') = 'array' then (
          select coalesce(jsonb_agg(t->'thumb'), '[]'::jsonb) from (select t from jsonb_array_elements(pl.data->'tracks') t limit 4) four
        ) else '[]'::jsonb end
      ) order by pl.at desc)
      from (
        select p.id, p.data, p.at
        from public.items p
        where p.user_id = owner
          and p.kind = 'playlist'
          and jsonb_typeof(p.data) = 'object'
          and p.data->'public' = 'true'::jsonb
        order by p.at desc
        limit 200
      ) pl
    ), '[]'::jsonb)
  )
  where exists (select from auth.users u where u.id = owner)
    and not exists (select from public.blocks b where b.blocker_id = owner and b.blocked_id = auth.uid())
$$;

create or replace function public.search_people(q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with needle as (
    select replace(replace(replace(lower(ltrim(trim(coalesce(q, '')), '@')), '\', '\\'), '%', '\%'), '_', '\_') as s,
           lower(ltrim(trim(coalesce(q, '')), '@')) as raw_s
  )
  select coalesce(jsonb_agg(row_to_json(r) order by r.exact desc, r.handle), '[]'::jsonb)
  from (
    select
      h.user_id as id,
      h.handle,
      coalesce(case when jsonb_typeof(me.data) = 'object' then me.data->>'name' end, h.handle) as name,
      case when jsonb_typeof(me.data) = 'object' then me.data->>'avatar' end as avatar,
      exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = h.user_id) as following,
      (h.handle = n.raw_s) as exact
    from public.handles h
    cross join needle n
    left join public.items me on me.user_id = h.user_id and me.kind = 'profile' and me.id = 'me'
    where n.raw_s <> ''
      and h.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
      and not exists (select from public.blocks b where b.blocker_id = h.user_id and b.blocked_id = auth.uid())
      and (h.handle ilike '%' || n.s || '%' escape '\' or (jsonb_typeof(me.data) = 'object' and coalesce(me.data->>'name', '') ilike '%' || n.s || '%' escape '\'))
    order by exact desc, h.handle
    limit 20
  ) r
$$;

create or replace function public.follow_list(owner uuid, which text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when which not in ('followers', 'following') then '[]'::jsonb
    when exists (select from public.blocks b where b.blocker_id = owner and b.blocked_id = auth.uid()) then '[]'::jsonb
    else coalesce((
      select jsonb_agg(row_to_json(r) order by r.at desc)
      from (
        select
          p.id,
          h.handle,
          coalesce(case when jsonb_typeof(me.data) = 'object' then me.data->>'name' end, h.handle, 'Mixtape Listener') as name,
          case when jsonb_typeof(me.data) = 'object' then me.data->>'avatar' end as avatar,
          exists (select 1 from public.follows x where x.follower_id = auth.uid() and x.following_id = p.id) as following,
          f.created_at as at
        from public.follows f
        cross join lateral (select case when which = 'followers' then f.follower_id else f.following_id end as id) p
        left join public.handles h on h.user_id = p.id
        left join public.items me on me.user_id = p.id and me.kind = 'profile' and me.id = 'me'
        where (case when which = 'followers' then f.following_id else f.follower_id end) = owner
          and not exists (select from public.blocks b where b.blocker_id = p.id and b.blocked_id = auth.uid())
        order by f.created_at desc
        limit 500
      ) r
    ), '[]'::jsonb)
  end
$$;

create or replace function public.friend_activity() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.following_id,
    'handle', h.handle,
    'name', coalesce(case when jsonb_typeof(me.data) = 'object' then me.data->>'name' end, h.handle, 'Mixtape Listener'),
    'avatar', case when jsonb_typeof(me.data) = 'object' then me.data->>'avatar' end,
    'track', l.track,
    'playing', coalesce(l.playing, false),
    'updated_at', l.updated_at
  ) order by coalesce(l.playing, false) desc, l.updated_at desc nulls last, f.created_at desc), '[]'::jsonb)
  from public.follows f
  left join public.handles h on h.user_id = f.following_id
  left join public.items me on me.user_id = f.following_id and me.kind = 'profile' and me.id = 'me'
  left join public.listening_now l on l.user_id = f.following_id
  where f.follower_id = auth.uid() and public.cleared()
$$;

-- 6. Checkups, owner gate, privilege tightening, and cleared() enforcement across social/Jam.
create or replace function public.am_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.owners where user_id = (select auth.uid())) and public.cleared()
$$;

revoke all on public.spotify_connections, public.spotify_plays, public.handles, public.owners from public, anon, authenticated;
grant select on public.handles to anon, authenticated;
grant insert, update on public.handles to authenticated;
grant select, insert, update, delete on public.spotify_connections to authenticated;
grant select, delete on public.spotify_plays to authenticated;
grant select, insert, update, delete on public.spotify_plays, public.spotify_connections to service_role;

drop policy if exists "Pick your own" on public.handles;
create policy "Pick your own" on public.handles for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.cleared()));
drop policy if exists "Change your own" on public.handles;
create policy "Change your own" on public.handles for update to authenticated
  using (user_id = (select auth.uid()) and (select public.cleared()))
  with check (user_id = (select auth.uid()) and (select public.cleared()));

drop policy if exists "read follows" on public.follows;
create policy "read follows" on public.follows for select to authenticated
  using ((follower_id = (select auth.uid()) or following_id = (select auth.uid())) and (select public.cleared()));
drop policy if exists "follow" on public.follows;
create policy "follow" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and (select public.cleared()) and not private.blocked(follower_id, following_id));
drop policy if exists "unfollow" on public.follows;
create policy "unfollow" on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()) and (select public.cleared()));

drop policy if exists "read own or followed activity" on public.listening_now;
create policy "read own or followed activity" on public.listening_now for select to authenticated using (
  (select public.cleared()) and (
    user_id = (select auth.uid())
    or exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = user_id)
  )
);
drop policy if exists "write own activity" on public.listening_now;
create policy "write own activity" on public.listening_now for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.cleared()));
drop policy if exists "update own activity" on public.listening_now;
create policy "update own activity" on public.listening_now for update to authenticated
  using (user_id = (select auth.uid()) and (select public.cleared()))
  with check (user_id = (select auth.uid()) and (select public.cleared()));
drop policy if exists "delete own activity" on public.listening_now;
create policy "delete own activity" on public.listening_now for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.cleared()));

drop policy if exists "block" on public.blocks;
create policy "block" on public.blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()) and (select public.cleared()));
drop policy if exists "unblock" on public.blocks;
create policy "unblock" on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()) and (select public.cleared()));

drop policy if exists "report" on public.reports;
create policy "report" on public.reports for insert to authenticated with check (
  reporter = (select auth.uid())
  and (select public.cleared())
  and not exists (select 1 from public.reports r where r.reporter = (select auth.uid()) and r.reported = reports.reported and r.created_at > now() - interval '1 day')
  and (select count(*) from public.reports r where r.reporter = (select auth.uid()) and r.created_at > now() - interval '1 day') < 10
);

-- Kick blocked users from each other's active Jams as well as dropping follows/invites.
create or replace function public.end_follows_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows where (follower_id = new.blocker_id and following_id = new.blocked_id) or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.friend_jam_invites where (sender = new.blocker_id and recipient = new.blocked_id) or (sender = new.blocked_id and recipient = new.blocker_id);
  insert into public.jam_kicks (code, user_id)
  select j.code, new.blocked_id from public.jams j where j.host_id = new.blocker_id and j.ended_at is null
  union all
  select j.code, new.blocker_id from public.jams j where j.host_id = new.blocked_id and j.ended_at is null
  on conflict do nothing;
  delete from public.jam_members m using public.jams j
  where m.code = j.code and j.ended_at is null
    and ((j.host_id = new.blocker_id and m.user_id = new.blocked_id) or (j.host_id = new.blocked_id and m.user_id = new.blocker_id));
  return new;
end $$;

-- 7. Jam invites & Jam room hardening.
drop policy if exists "read own sent invites" on public.friend_jam_invites;
create policy "read own sent invites" on public.friend_jam_invites for select to authenticated
  using (sender = (select auth.uid()));
drop policy if exists "invite followed friends" on public.friend_jam_invites;
create policy "invite followed friends" on public.friend_jam_invites for insert to authenticated with check (
  sender = (select auth.uid())
  and (select public.cleared())
  and not private.blocked(sender, recipient)
  and exists (select 1 from public.follows where follower_id = (select auth.uid()) and following_id = recipient)
  and (select count(*) from public.friend_jam_invites i where i.sender = (select auth.uid()) and i.recipient = friend_jam_invites.recipient and i.created_at > now() - interval '1 minute') < 3
);
drop policy if exists "dismiss received invites" on public.friend_jam_invites;
create policy "dismiss received invites" on public.friend_jam_invites for delete to authenticated
  using (recipient = (select auth.uid()) and (select public.cleared()));
drop policy if exists "withdraw sent invites" on public.friend_jam_invites;
create policy "withdraw sent invites" on public.friend_jam_invites for delete to authenticated
  using (sender = (select auth.uid()) and (select public.cleared()));

drop policy if exists "leave own jam membership" on public.jam_members;
create policy "leave own jam membership" on public.jam_members for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.cleared()));
drop policy if exists "host updates own jam" on public.jams;
create policy "host updates own jam" on public.jams for update to authenticated
  using (host_id = (select auth.uid()) and (select public.cleared()))
  with check (host_id = (select auth.uid()) and (select public.cleared()));

create or replace function private.guard_jam_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.ended_at is not null then raise exception 'That Jam has already ended'; end if;
  if pg_column_size(new.state) > 524288 then raise exception 'Jam state too large' using errcode = '54000'; end if;
  new.heartbeat_at := now();
  return new;
end $$;
drop trigger if exists guard_jam_update on public.jams;
create trigger guard_jam_update before update on public.jams
  for each row execute function private.guard_jam_update();

create or replace function public.start_jam(room text, initial_state jsonb, display_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare safe_name text := left(trim(coalesce(display_name, '')), 80);
begin
  if not public.cleared() then raise exception 'Confirm it’s you first' using errcode = 'SV003'; end if;
  if pg_column_size(initial_state) > 524288 then raise exception 'Jam state too large' using errcode = '54000'; end if;
  if safe_name = '' or public.rude(safe_name) then safe_name := 'Mixtape Listener'; end if;
  insert into public.jams(code, host_id, state) values (room, auth.uid(), initial_state);
  insert into public.jam_members(code, user_id, name) values (room, auth.uid(), safe_name);
end $$;

create or replace function public.join_jam(room text, display_name text) returns public.jams
language plpgsql security definer set search_path = '' as $$
declare
  session public.jams;
  safe_name text := left(trim(coalesce(display_name, '')), 80);
begin
  if not public.cleared() then raise exception 'Confirm it’s you first' using errcode = 'SV003'; end if;
  if safe_name = '' or public.rude(safe_name) then safe_name := 'Mixtape Listener'; end if;
  select * into session from public.jams where code = room for update;
  if not found or session.ended_at is not null or session.heartbeat_at < now() - interval '90 seconds' then
    raise exception 'That Jam has ended or does not exist';
  end if;
  if session.host_id = auth.uid() then raise exception 'You are already the host of this Jam'; end if;
  if exists (select 1 from public.jam_kicks where code = room and user_id = auth.uid()) then
    raise exception 'You were removed from that Jam' using errcode = '42501';
  end if;
  if private.blocked(session.host_id, auth.uid()) then raise exception 'That Jam has ended or does not exist'; end if;
  if not exists (select 1 from public.jam_members where code = room and user_id = auth.uid())
    and (select count(*) from public.jam_members where code = room and user_id <> session.host_id) >= 24 then
    raise exception 'That Jam is full (25 people)';
  end if;
  insert into public.jam_members(code, user_id, name) values (room, auth.uid(), safe_name)
    on conflict (code, user_id) do update set name = excluded.name, joined_at = now();
  return session;
end $$;

create or replace function public.kick_jam_member(room text, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cleared() then raise exception 'Confirm it’s you first' using errcode = 'SV003'; end if;
  if not exists (select 1 from public.jams where code = room and host_id = auth.uid() and ended_at is null) then
    raise exception 'Only the host can remove people' using errcode = '42501';
  end if;
  if member = auth.uid() then raise exception 'The host can''t remove themselves'; end if;
  insert into public.jam_kicks(code, user_id) values (room, member) on conflict do nothing;
  delete from public.jam_members where code = room and user_id = member;
end $$;

create or replace function public.end_jam(room text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cleared() then raise exception 'Confirm it’s you first' using errcode = 'SV003'; end if;
  update public.jams set ended_at = coalesce(ended_at, now()) where code = room and host_id = auth.uid();
  if not found then return; end if;
  delete from public.friend_jam_invites where code = room;
end $$;
revoke all on function public.end_jam(text) from public, anon;
grant execute on function public.end_jam(text) to authenticated;

drop function if exists public.blocked(uuid, uuid);

drop policy if exists "Jam participants receive" on realtime.messages;
create policy "Jam participants receive" on realtime.messages for select to authenticated
using (extension in ('broadcast','presence') and exists (
  select 1 from public.jam_members m join public.jams j using (code)
  where m.user_id = (select auth.uid()) and (select realtime.topic()) = 'jam:' || m.code
    and j.ended_at is null and j.heartbeat_at >= now() - interval '2 minutes'
));
drop policy if exists "Jam participants send" on realtime.messages;
create policy "Jam participants send" on realtime.messages for insert to authenticated
with check (extension in ('broadcast','presence') and exists (
  select 1 from public.jam_members m join public.jams j using (code)
  where m.user_id = (select auth.uid()) and (select realtime.topic()) = 'jam:' || m.code
    and j.ended_at is null and j.heartbeat_at >= now() - interval '2 minutes'
));

update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['audio/mp4','audio/mpeg','audio/webm','audio/ogg','audio/aac','audio/flac','audio/wav','audio/x-m4a']
where id = 'jam-audio';

drop policy if exists "upload own Jam audio" on storage.objects;
create policy "upload own Jam audio" on storage.objects for insert to authenticated
with check (bucket_id = 'jam-audio' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.cleared()));
drop policy if exists "sign own Jam audio" on storage.objects;
create policy "sign own Jam audio" on storage.objects for select to authenticated
using (bucket_id = 'jam-audio' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.cleared()));
drop policy if exists "delete own Jam audio" on storage.objects;
create policy "delete own Jam audio" on storage.objects for delete to authenticated
using (bucket_id = 'jam-audio' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.cleared()));

-- 8. Checkup insert race fix & sign_in_failed hardening.
create or replace function public.checkup(device text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := nullif(auth.jwt()->>'session_id', '')::uuid;
  h json := coalesce(current_setting('request.headers', true), '{}')::json;
  from_ip text := coalesce(h->>'cf-connecting-ip', nullif(trim(split_part(h->>'x-forwarded-for', ',', 1)), ''));
  from_country text := nullif(h->>'cf-ipcountry', 'XX');
  addr text;
  why text;
  ok boolean;
  seen timestamptz;
begin
  if uid is null or sid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select s.reason, s.cleared into why, ok from public.sign_ins s where s.session_id = sid;
  if found then return case when ok then null else why end; end if;
  delete from public.failed_sign_ins f where f.at < now() - interval '30 days';
  select u.email into addr from auth.users u where u.id = uid;
  select max(s.at) into seen from public.sign_ins s where s.user_id = uid and s.cleared;
  why := case
    when addr is null or seen is null then null
    when exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]')) m where m->>'method' in ('otp', 'magiclink', 'email/signup', 'recovery')) then null
    when not exists (select 1 from public.sign_ins s where s.user_id = uid and s.cleared and s.device = checkup.device) then 'device'
    when from_country is not null and not exists (select 1 from public.sign_ins s where s.user_id = uid and s.cleared and s.country = from_country) then 'country'
    when (select count(*) from public.failed_sign_ins f where f.email = lower(addr) and f.at > seen) >= 3 then 'attempts'
    when seen < now() - interval '90 days' then 'gap'
  end;
  insert into public.sign_ins (session_id, user_id, device, ip, country, reason, cleared)
  values (sid, uid, left(coalesce(checkup.device, ''), 128), from_ip, from_country, why, why is null)
  on conflict (session_id) do nothing;
  if not found then
    select s.reason, s.cleared into why, ok from public.sign_ins s where s.session_id = sid;
    return case when ok then null else why end;
  end if;
  return why;
end $$;

create or replace function public.sign_in_failed(addr text) returns void
language sql security definer set search_path = '' as $$
  insert into public.failed_sign_ins (email)
  select lower(addr)
  where addr is not null
    and length(addr) <= 320
    and position('@' in addr) > 1
    and exists (select 1 from auth.users u where lower(u.email) = lower(addr))
    and (select count(*) from public.failed_sign_ins f where f.email = lower(addr) and f.at > now() - interval '1 day') < 20
$$;

-- 9. One-time PKCE browser-to-app handoff codes (replaces posting raw tokens to 127.0.0.1).
create table if not exists public.app_handoffs (
  code_hash text primary key,
  user_id uuid not null references auth.users on delete cascade,
  challenge text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table public.app_handoffs enable row level security;
revoke all on public.app_handoffs from public, anon, authenticated;
grant select, insert, update, delete on public.app_handoffs to service_role;

-- 10. Missing indexes on hot paths and cascade deletes.
create index if not exists failed_sign_ins_at on public.failed_sign_ins (at);
create index if not exists reports_by_reported on public.reports (reported);
create index if not exists reports_by_created on public.reports (created_at desc);
create index if not exists jam_members_by_user on public.jam_members (user_id);
create index if not exists jams_by_host on public.jams (host_id);
create index if not exists jam_kicks_by_user on public.jam_kicks (user_id);

notify pgrst, 'reload schema';
