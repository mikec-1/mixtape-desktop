-- Allow non-object JSON values for 'pins' (array) and 'timing' (number) sync items
-- while still enforcing object shape for all other kinds and keeping the 4 MB cap.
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
    if v is not null and (
      (c->>'kind' = 'pins' and jsonb_typeof(v) not in ('array', 'object'))
      or (c->>'kind' = 'timing' and jsonb_typeof(v) not in ('number', 'object'))
      or (c->>'kind' not in ('pins', 'timing') and jsonb_typeof(v) <> 'object')
    ) then
      raise exception 'Invalid sync item data' using errcode = '22023';
    end if;
    if v is not null and pg_column_size(v) > 4194304 then
      raise exception 'Sync item too large' using errcode = '22023';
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
