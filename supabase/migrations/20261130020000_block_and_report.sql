-- Block and Report. Blocking someone ends follows both ways and stops new ones, and follows are what gate
-- Friend Activity, live presence and Jam invites, so that covers those. Search leaves out people who blocked
-- you, and their profile looks gone to you. Reports land in a table only the owner reads (Supabase dashboard).

create table if not exists public.blocks (
  blocker_id uuid not null references auth.users on delete cascade,
  blocked_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_by_blocked on public.blocks (blocked_id);
alter table public.blocks enable row level security;
revoke all on public.blocks from public, anon, authenticated;
grant select, insert, delete on public.blocks to authenticated;
create policy "read own blocks" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "block" on public.blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "unblock" on public.blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- Either way round counts.
create or replace function public.blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;
revoke execute on function public.blocked(uuid, uuid) from public, anon;
grant execute on function public.blocked(uuid, uuid) to authenticated;

create or replace function public.end_follows_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows where (follower_id = new.blocker_id and following_id = new.blocked_id) or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.friend_jam_invites where (sender = new.blocker_id and recipient = new.blocked_id) or (sender = new.blocked_id and recipient = new.blocker_id);
  return new;
end $$;
drop trigger if exists end_follows_on_block on public.blocks;
create trigger end_follows_on_block after insert on public.blocks for each row execute function public.end_follows_on_block();

drop policy if exists "follow" on public.follows;
create policy "follow" on public.follows for insert to authenticated with check (follower_id = (select auth.uid()) and not public.blocked(follower_id, following_id));

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null default auth.uid() references auth.users on delete cascade,
  reported uuid not null references auth.users on delete cascade,
  reason text not null check (length(reason) between 1 and 80),
  created_at timestamptz not null default now(),
  check (reporter <> reported)
);
alter table public.reports enable row level security;
revoke all on public.reports from public, anon, authenticated;
grant insert (reported, reason) on public.reports to authenticated;
create policy "report" on public.reports for insert to authenticated with check (reporter = (select auth.uid()));

-- Same as before, plus: nothing if they blocked you, and 'blocked' when you blocked them.
create or replace function public.public_profile(owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', owner,
    'profile', (coalesce((select me.data from public.items me where me.user_id = owner and me.kind = 'profile' and me.id = 'me'), '{}') - 'handle')
      || coalesce((select jsonb_build_object('handle', h.handle) from public.handles h where h.user_id = owner), '{}'),
    'followers', (select count(*) from public.follows f where f.following_id = owner),
    'following', (select count(*) from public.follows f where f.follower_id = owner),
    'is_following', coalesce((select exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = owner)), false),
    'blocked', coalesce((select exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = owner)), false),
    'playlists', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.data->'name', 'about', p.data->'about', 'cover', p.data->'cover',
        'count', jsonb_array_length(coalesce(p.data->'tracks', '[]')),
        'thumbs', (select coalesce(jsonb_agg(t->'thumb'), '[]') from (select t from jsonb_array_elements(coalesce(p.data->'tracks', '[]')) t limit 4) four)
      ) order by p.at desc)
      from public.items p where p.user_id = owner and p.kind = 'playlist' and (p.data->>'public')::boolean), '[]'))
  where exists (select from auth.users u where u.id = owner)
    and not exists (select from public.blocks b where b.blocker_id = owner and b.blocked_id = auth.uid())
$$;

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
      and not exists (select from public.blocks b where b.blocker_id = h.user_id and b.blocked_id = auth.uid())
      and (h.handle ilike '%' || n.s || '%' or coalesce(me.data->>'name', '') ilike '%' || n.s || '%')
    order by exact desc, h.handle
    limit 20
  ) r
$$;
