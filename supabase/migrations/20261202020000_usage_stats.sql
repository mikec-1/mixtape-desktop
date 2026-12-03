-- Anonymous aggregate feature & resolver health counts (no user IDs, no song titles, no cookies).
create table if not exists public.usage_counts (
  day date not null default (now() at time zone 'utc')::date,
  event text not null,
  platform text not null,
  version text not null,
  n bigint not null default 0,
  primary key (day, event, platform, version)
);

alter table public.usage_counts enable row level security;

drop policy if exists "Owners read usage counts" on public.usage_counts;
create policy "Owners read usage counts" on public.usage_counts
  for select using (public.am_owner());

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
  if ver is null or length(ver) < 1 or length(ver) > 24 then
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
