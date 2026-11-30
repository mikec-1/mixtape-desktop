-- Reports for the owner's Reports screen (Settings → About): newest first, with both people's email, name and
-- @handle, and how often the reported person has been reported in all. Anyone else gets nothing.
create or replace function public.owner_reports() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(row_to_json(x) order by x.at desc), '[]')
  from (
    select r.id, r.reason, r.created_at as at,
      rep.email as by_email, coalesce(pa.data->>'name', ha.handle) as by_name, ha.handle as by_handle,
      who.email as email, coalesce(pb.data->>'name', hb.handle) as name, hb.handle as handle,
      (select count(*) from public.reports c where c.reported = r.reported) as total
    from public.reports r
    join auth.users rep on rep.id = r.reporter
    join auth.users who on who.id = r.reported
    left join public.handles ha on ha.user_id = r.reporter
    left join public.handles hb on hb.user_id = r.reported
    left join public.items pa on pa.user_id = r.reporter and pa.kind = 'profile' and pa.id = 'me'
    left join public.items pb on pb.user_id = r.reported and pb.kind = 'profile' and pb.id = 'me'
    where public.am_owner()
    order by r.created_at desc
    limit 500
  ) x
$$;
revoke execute on function public.owner_reports() from public, anon;
grant execute on function public.owner_reports() to authenticated;
notify pgrst, 'reload schema';
