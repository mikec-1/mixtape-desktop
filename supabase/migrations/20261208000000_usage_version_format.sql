-- Only accept real version numbers (like 0.6.3) so the stats table can't fill with junk labels.
create or replace function public.bump_usage(events jsonb, plat text, ver text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k text;
  v text;
  c int;
  n_keys int := 0;
begin
  if plat not in ('mac', 'windows', 'linux', 'web') then
    return;
  end if;
  if ver is null or ver !~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$' then
    return;
  end if;
  if events is null or jsonb_typeof(events) <> 'object' then
    return;
  end if;

  for k, v in select key, value #>> '{}' from jsonb_each(events) loop
    n_keys := n_keys + 1;
    exit when n_keys > 20;
    if k in (
      'app_open',
      'play_ok',
      'play_fail',
      'import_spotify',
      'import_apple',
      'import_ytm',
      'import_deezer',
      'import_soundcloud',
      'import_file',
      'jam_host',
      'jam_join',
      'lyrics_open',
      'search'
    ) and v ~ '^[0-9]+$' then
      c := v::int;
      if c >= 1 and c <= 500 then
        insert into public.usage_counts (day, event, platform, version, n)
        values ((now() at time zone 'utc')::date, k, plat, ver, c)
        on conflict (day, event, platform, version)
        do update set n = public.usage_counts.n + excluded.n;
      end if;
    end if;
  end loop;
end $$;

revoke all on function public.bump_usage(jsonb, text, text) from public;
grant execute on function public.bump_usage(jsonb, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
