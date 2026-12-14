-- Cookie-free daily aggregate visit & download counters recorded at the edge.
-- Zero PII: no cookies, no IP addresses, no user IDs, no per-session tokens.

create table if not exists public.site_counts (
  day     date   not null default (now() at time zone 'utc')::date,
  event   text   not null,
  source  text   not null default 'direct',
  os      text   not null default 'other',
  country text   not null default 'XX',
  n       bigint not null default 0,
  primary key (day, event, source, os, country)
);

alter table public.site_counts enable row level security;

create policy "Owners read site counts"
  on public.site_counts for select
  using (public.am_owner());

create or replace function public.bump_site(
  ev text,
  src text default 'direct',
  os_name text default 'other',
  cc text default 'XX'
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src text;
  v_os  text;
  v_cc  text;
begin
  if ev is null or ev not in (
    'landing',
    'app_open',
    'dl_mac',
    'dl_win',
    'share_playlist',
    'share_profile',
    'share_jam'
  ) then
    return;
  end if;

  v_os := lower(coalesce(os_name, 'other'));
  if v_os not in ('mac', 'win', 'ios', 'android', 'linux', 'other') then
    v_os := 'other';
  end if;

  v_cc := upper(coalesce(cc, 'XX'));
  if v_cc !~ '^[A-Z]{2}$' then
    v_cc := 'XX';
  end if;

  v_src := lower(trim(coalesce(src, 'direct')));
  if v_src !~ '^[a-z0-9._-]{1,32}$' then
    v_src := 'direct';
  end if;

  insert into public.site_counts (day, event, source, os, country, n)
  values ((now() at time zone 'utc')::date, ev, v_src, v_os, v_cc, 1)
  on conflict (day, event, source, os, country) do update
    set n = public.site_counts.n + 1;
end;
$$;

revoke all on function public.bump_site(text, text, text, text) from public;
grant execute on function public.bump_site(text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
