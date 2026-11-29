-- 0.6.0 Friends: follows, live activity, and people search. Jam has an independent migration.
-- Run in Supabase SQL Editor (or `supabase db push`). All tables have RLS enabled.

-- 1. Follows: who follows whom.
create table if not exists public.follows (
  follower_id uuid not null references auth.users on delete cascade,
  following_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_by_following on public.follows (following_id);
alter table public.follows enable row level security;
drop policy if exists "read follows" on public.follows;
create policy "read follows" on public.follows for select to authenticated using (true);
drop policy if exists "follow" on public.follows;
create policy "follow" on public.follows for insert to authenticated with check (follower_id = (select auth.uid()));
drop policy if exists "unfollow" on public.follows;
create policy "unfollow" on public.follows for delete to authenticated using (follower_id = (select auth.uid()));
revoke all on public.follows from anon, authenticated;
grant select, insert, delete on public.follows to authenticated;

-- 2. Live listening presence: what you're playing now, visible only to you and people who follow you.
create table if not exists public.listening_now (
  user_id uuid primary key references auth.users on delete cascade,
  track jsonb,
  playing boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.listening_now enable row level security;
drop policy if exists "read own or followed activity" on public.listening_now;
create policy "read own or followed activity" on public.listening_now for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = user_id)
);
drop policy if exists "write own activity" on public.listening_now;
create policy "write own activity" on public.listening_now for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "update own activity" on public.listening_now;
create policy "update own activity" on public.listening_now for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "delete own activity" on public.listening_now;
create policy "delete own activity" on public.listening_now for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.listening_now from anon, authenticated;
grant select, insert, update, delete on public.listening_now to authenticated;

-- 3. Public profile: adds id, follower/following counts, and whether the caller follows them.
create or replace function public.public_profile(owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', owner,
    'profile', (coalesce((select me.data from public.items me where me.user_id = owner and me.kind = 'profile' and me.id = 'me'), '{}') - 'handle')
      || coalesce((select jsonb_build_object('handle', h.handle) from public.handles h where h.user_id = owner), '{}'),
    'followers', (select count(*) from public.follows f where f.following_id = owner),
    'following', (select count(*) from public.follows f where f.follower_id = owner),
    'is_following', coalesce((select exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = owner)), false),
    'playlists', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.data->'name', 'about', p.data->'about', 'cover', p.data->'cover',
        'count', jsonb_array_length(coalesce(p.data->'tracks', '[]')),
        'thumbs', (select coalesce(jsonb_agg(t->'thumb'), '[]') from (select t from jsonb_array_elements(coalesce(p.data->'tracks', '[]')) t limit 4) four)
      ) order by p.at desc)
      from public.items p where p.user_id = owner and p.kind = 'playlist' and (p.data->>'public')::boolean), '[]'))
  where exists (select from auth.users u where u.id = owner)
$$;

-- 4. Find People: search by @handle or display name (up to 20 matches).
create or replace function public.search_people(q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with needle as (select lower(ltrim(trim(coalesce(q, '')), '@')) as s)
  select coalesce(jsonb_agg(row_to_json(r) order by r.exact desc, r.handle), '[]')
  from (
    select
      h.user_id as id,
      h.handle,
      coalesce(me.data->>'name', h.handle) as name,
      me.data->>'avatar' as avatar,
      exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = h.user_id) as following,
      (h.handle = n.s) as exact
    from public.handles h
    cross join needle n
    left join public.items me on me.user_id = h.user_id and me.kind = 'profile' and me.id = 'me'
    where n.s <> ''
      and h.user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
      and (h.handle ilike '%' || n.s || '%' or coalesce(me.data->>'name', '') ilike '%' || n.s || '%')
    order by exact desc, h.handle
    limit 20
  ) r
$$;

-- 5. Friend Activity: everyone you follow, with what they're playing now.
create or replace function public.friend_activity() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.following_id,
    'handle', h.handle,
    'name', coalesce(me.data->>'name', h.handle, 'Mixtape Listener'),
    'avatar', me.data->>'avatar',
    'track', l.track,
    'playing', coalesce(l.playing, false),
    'updated_at', l.updated_at
  ) order by coalesce(l.playing, false) desc, l.updated_at desc nulls last, f.created_at desc), '[]')
  from public.follows f
  left join public.handles h on h.user_id = f.following_id
  left join public.items me on me.user_id = f.following_id and me.kind = 'profile' and me.id = 'me'
  left join public.listening_now l on l.user_id = f.following_id
  where f.follower_id = auth.uid()
$$;

-- 8. Grants for new RPCs.
revoke execute on function public.search_people(text), public.friend_activity() from public, anon;
grant execute on function public.search_people(text), public.friend_activity() to authenticated;

-- 9. Enable Realtime on live tables.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'listening_now') then
    alter publication supabase_realtime add table public.listening_now;
  end if;
end $$;
