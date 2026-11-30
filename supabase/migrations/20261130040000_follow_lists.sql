-- Who follows someone, or who they follow, as Instagram's lists: newest first, up to 500, leaving out anyone
-- who blocked you. which: 'followers' or 'following' (run after 20261130020000_block_and_report.sql).
create or replace function public.follow_list(owner uuid, which text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(r) order by r.at desc), '[]')
  from (
    select
      p.id,
      h.handle,
      coalesce(me.data->>'name', h.handle, 'Mixtape Listener') as name,
      me.data->>'avatar' as avatar,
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
$$;
revoke execute on function public.follow_list(uuid, text) from public, anon;
grant execute on function public.follow_list(uuid, text) to authenticated;
notify pgrst, 'reload schema';
