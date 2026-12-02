-- Social improvements: mutual followers, bidirectional block filtering, fresh listening status,
-- combined social inbox RPC (follows + live Jam invites), and blocked-users management RPC.
-- Idempotent; every function sets search_path = ''.

-- 1. public_profile: compute mutual followers server-side (RLS hides follows rows from direct client reads)
-- and also filter blocked users consistently via private.blocked().
create or replace function public.public_profile(owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mutual as (
    select
      coalesce(
        case when jsonb_typeof(me.data) = 'object' then nullif(me.data->>'name', '') end,
        nullif(h.handle, ''),
        'Mixtape Listener'
      ) as display_name,
      f2.created_at as followed_at
    from public.follows f1
    join public.follows f2 on f2.follower_id = f1.following_id and f2.following_id = owner
    left join public.handles h on h.user_id = f1.following_id
    left join public.items me on me.user_id = f1.following_id and me.kind = 'profile' and me.id = 'me'
    where auth.uid() is not null
      and auth.uid() <> owner
      and public.cleared()
      and f1.follower_id = auth.uid()
      and f1.following_id <> owner
      and not private.blocked(auth.uid(), f1.following_id)
      and not private.blocked(owner, f1.following_id)
  )
  select jsonb_build_object(
    'id', owner,
    'profile', private.public_profile_json(owner),
    'followers', (select count(*) from public.follows f where f.following_id = owner),
    'following', (select count(*) from public.follows f where f.follower_id = owner),
    'is_following', coalesce((select exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = owner)), false),
    'blocked', coalesce((select exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = owner)), false),
    'mutuals', (
      select case when count(*) > 0 then jsonb_build_object(
        'count', count(*),
        'names', coalesce((select jsonb_agg(m2.display_name order by m2.followed_at desc) from (select display_name, followed_at from mutual order by followed_at desc limit 2) m2), '[]'::jsonb)
      ) end
      from mutual
    ),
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

-- 2. friend_activity: gate 'playing' on freshness so stale rows never appear Live indefinitely.
create or replace function public.friend_activity() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.following_id,
    'handle', h.handle,
    'name', coalesce(case when jsonb_typeof(me.data) = 'object' then me.data->>'name' end, h.handle, 'Mixtape Listener'),
    'avatar', case when jsonb_typeof(me.data) = 'object' then me.data->>'avatar' end,
    'track', l.track,
    'playing', (coalesce(l.playing, false) and l.updated_at > now() - interval '3 minutes'),
    'updated_at', l.updated_at
  ) order by (coalesce(l.playing, false) and l.updated_at > now() - interval '3 minutes') desc, l.updated_at desc nulls last, f.created_at desc), '[]'::jsonb)
  from public.follows f
  left join public.handles h on h.user_id = f.following_id
  left join public.items me on me.user_id = f.following_id and me.kind = 'profile' and me.id = 'me'
  left join public.listening_now l on l.user_id = f.following_id
  where f.follower_id = auth.uid() and public.cleared()
$$;

-- 3. search_people & follow_list: exclude users you blocked as well as users who blocked you.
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
      and not private.blocked(h.user_id, auth.uid())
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
          and not private.blocked(p.id, auth.uid())
        order by f.created_at desc
        limit 500
      ) r
    ), '[]'::jsonb)
  end
$$;

-- 4. Combined social inbox RPC (follows + live Jam invites with embedded sender/follower display info).
create or replace function public.social_inbox(project_url text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null or not public.cleared() then jsonb_build_object('follows', '[]'::jsonb, 'invites', '[]'::jsonb)
    else jsonb_build_object(
      'follows', coalesce((
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id', r.id,
          'at', r.at,
          'handle', r.handle,
          'name', r.name,
          'avatar', r.avatar
        )) order by r.at desc)
        from (
          select
            f.follower_id as id,
            f.created_at as at,
            h.handle,
            coalesce(case when jsonb_typeof(me.data) = 'object' then nullif(me.data->>'name', '') end, h.handle, 'Mixtape Listener') as name,
            case when jsonb_typeof(me.data) = 'object' then me.data->>'avatar' end as avatar
          from public.follows f
          left join public.handles h on h.user_id = f.follower_id
          left join public.items me on me.user_id = f.follower_id and me.kind = 'profile' and me.id = 'me'
          where f.following_id = auth.uid()
            and f.created_at > now() - interval '30 days'
            and not private.blocked(f.follower_id, auth.uid())
          order by f.created_at desc
          limit 30
        ) r
      ), '[]'::jsonb),
      'invites', coalesce((
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id', r.id,
          'sender', r.sender,
          'code', r.code,
          'created_at', r.created_at,
          'handle', r.handle,
          'name', r.name,
          'avatar', r.avatar
        )) order by r.created_at desc)
        from (
          select
            i.id,
            i.sender,
            i.code,
            i.created_at,
            h.handle,
            coalesce(case when jsonb_typeof(me.data) = 'object' then nullif(me.data->>'name', '') end, h.handle, 'Mixtape Listener') as name,
            case when jsonb_typeof(me.data) = 'object' then me.data->>'avatar' end as avatar
          from public.friend_jam_invites i
          join public.jams j on j.code = i.code
          left join public.handles h on h.user_id = i.sender
          left join public.items me on me.user_id = i.sender and me.kind = 'profile' and me.id = 'me'
          where i.recipient = auth.uid()
            and (project_url is null or i.project = project_url)
            and i.created_at > now() - interval '30 minutes'
            and j.ended_at is null
            and j.heartbeat_at >= now() - interval '2 minutes'
            and not private.blocked(i.sender, auth.uid())
          order by i.created_at desc
          limit 50
        ) r
      ), '[]'::jsonb)
    )
  end
$$;
revoke all on function public.social_inbox(text) from public, anon;
grant execute on function public.social_inbox(text) to authenticated;

-- 5. Blocked users list for Settings -> Privacy -> Blocked Users.
create or replace function public.blocked_users() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null or not public.cleared() then '[]'::jsonb
    else coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', r.id,
        'handle', r.handle,
        'name', r.name,
        'avatar', r.avatar
      )) order by r.at desc)
      from (
        select
          b.blocked_id as id,
          b.created_at as at,
          h.handle,
          coalesce(case when jsonb_typeof(me.data) = 'object' then nullif(me.data->>'name', '') end, h.handle, 'Mixtape Listener') as name,
          case when jsonb_typeof(me.data) = 'object' then me.data->>'avatar' end as avatar
        from public.blocks b
        left join public.handles h on h.user_id = b.blocked_id
        left join public.items me on me.user_id = b.blocked_id and me.kind = 'profile' and me.id = 'me'
        where b.blocker_id = auth.uid()
        order by b.created_at desc
        limit 200
      ) r
    ), '[]'::jsonb)
  end
$$;
revoke all on function public.blocked_users() from public, anon;
grant execute on function public.blocked_users() to authenticated;

notify pgrst, 'reload schema';
