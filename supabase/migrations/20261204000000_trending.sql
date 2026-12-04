-- Cached global Trending chart + privacy-safe Mixtape community play blending.
-- All reads and writes go through security definer RPCs; voters are daily salted hashes, never user IDs.

create table if not exists public.trending_global (
  country text primary key,
  tracks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.trending_plays (
  day date not null default (now() at time zone 'utc')::date,
  track_id text not null,
  track jsonb not null,
  plays integer not null default 0,
  listeners integer not null default 0,
  primary key (day, track_id)
);

create table if not exists public.trending_votes (
  day date not null,
  track_id text not null,
  voter text not null,
  primary key (day, track_id, voter)
);

create index if not exists trending_plays_day_idx on public.trending_plays (day desc, listeners desc, plays desc);
create index if not exists trending_votes_day_voter_idx on public.trending_votes (day, voter);

alter table public.trending_global enable row level security;
alter table public.trending_plays enable row level security;
alter table public.trending_votes enable row level security;

create or replace function public._clean_trending_track(t jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  v_id text;
  v_title text;
  v_artists jsonb := '[]'::jsonb;
  v_thumb text;
  v_album text;
  v_album_id text;
  v_duration text;
  a jsonb;
  a_name text;
  a_id text;
begin
  if t is null or jsonb_typeof(t) <> 'object' or pg_column_size(t) > 2048 then
    return null;
  end if;
  v_id := t->>'id';
  if v_id is null or v_id !~ '^[A-Za-z0-9_-]{11}$' then
    return null;
  end if;
  v_title := btrim(coalesce(t->>'title', ''));
  if length(v_title) < 1 or length(v_title) > 200 then
    return null;
  end if;
  if jsonb_typeof(t->'artists') <> 'array' or jsonb_array_length(t->'artists') < 1 or jsonb_array_length(t->'artists') > 15 then
    return null;
  end if;
  for a in select value from jsonb_array_elements(t->'artists') loop
    if jsonb_typeof(a) <> 'object' then continue; end if;
    a_name := btrim(coalesce(a->>'name', ''));
    if length(a_name) < 1 or length(a_name) > 120 then continue; end if;
    a_id := nullif(btrim(coalesce(a->>'id', '')), '');
    if a_id is not null and length(a_id) > 64 then a_id := null; end if;
    v_artists := v_artists || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('name', a_name, 'id', a_id)));
  end loop;
  if jsonb_array_length(v_artists) = 0 then
    return null;
  end if;
  v_thumb := nullif(btrim(coalesce(t->>'thumb', '')), '');
  if v_thumb is not null and (length(v_thumb) > 500 or v_thumb !~ '^https://(lh3\.googleusercontent\.com|yt3\.googleusercontent\.com|i\.ytimg\.com|cdn-images\.dzcdn\.net)/') then
    v_thumb := null;
  end if;
  v_album := nullif(btrim(coalesce(t->>'album', '')), '');
  if v_album is not null and length(v_album) > 200 then v_album := left(v_album, 200); end if;
  v_album_id := nullif(btrim(coalesce(t->>'albumId', '')), '');
  if v_album_id is not null and length(v_album_id) > 64 then v_album_id := null; end if;
  v_duration := nullif(btrim(coalesce(t->>'duration', '')), '');
  if v_duration is not null and v_duration !~ '^\d{1,2}:\d{2}(:\d{2})?$' then v_duration := null; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'id', v_id,
    'title', v_title,
    'artists', v_artists,
    'album', v_album,
    'albumId', v_album_id,
    'thumb', v_thumb,
    'duration', v_duration,
    'explicit', case when (t->>'explicit') = 'true' then true else null end
  ));
end $$;

revoke all on function public._clean_trending_track(jsonb) from public;

create or replace function public.record_trending_play(p_track jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_clean jsonb;
  v_id text;
  v_voter text;
  v_rows int := 0;
  v_is_new boolean := false;
  v_daily_count int;
begin
  if uid is null then return; end if;
  v_clean := public._clean_trending_track(p_track);
  if v_clean is null then return; end if;
  v_id := v_clean->>'id';
  v_voter := pg_catalog.md5(v_today::text || ':' || uid::text || ':mixtape-trend-v1');

  select count(*) into v_daily_count
  from public.trending_votes
  where day = v_today and voter = v_voter;
  if v_daily_count >= 200 then return; end if;

  insert into public.trending_votes (day, track_id, voter)
  values (v_today, v_id, v_voter)
  on conflict (day, track_id, voter) do nothing;
  get diagnostics v_rows = row_count;
  v_is_new := v_rows > 0;

  insert into public.trending_plays (day, track_id, track, plays, listeners)
  values (v_today, v_id, v_clean, 1, case when v_is_new then 1 else 0 end)
  on conflict (day, track_id) do update set
    track = excluded.track,
    plays = least(public.trending_plays.plays + 1, 1000000),
    listeners = public.trending_plays.listeners + case when v_is_new then 1 else 0 end;

  if pg_catalog.random() < 0.02 then
    delete from public.trending_votes where day < v_today - 14;
    delete from public.trending_plays where day < v_today - 14;
  end if;
end $$;

revoke all on function public.record_trending_play(jsonb) from public;
grant execute on function public.record_trending_play(jsonb) to authenticated;

create or replace function public.set_trending_global(p_country text, p_tracks jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_cc text := upper(btrim(coalesce(p_country, '')));
  v_out jsonb := '[]'::jsonb;
  item jsonb;
  v_clean jsonb;
begin
  if auth.uid() is null then return; end if;
  if v_cc <> 'ZZ' then return; end if;
  if p_tracks is null or jsonb_typeof(p_tracks) <> 'array' or pg_column_size(p_tracks) > 48000 then return; end if;
  if jsonb_array_length(p_tracks) < 5 or jsonb_array_length(p_tracks) > 25 then return; end if;

  for item in select value from jsonb_array_elements(p_tracks) loop
    v_clean := public._clean_trending_track(item);
    if v_clean is not null then
      v_out := v_out || jsonb_build_array(v_clean);
    end if;
  end loop;
  if jsonb_array_length(v_out) < 5 then return; end if;

  insert into public.trending_global as tg (country, tracks, updated_at)
  values (v_cc, v_out, now())
  on conflict (country) do update set
    tracks = excluded.tracks,
    updated_at = now()
  where tg.updated_at < now() - interval '6 hours';
end $$;

revoke all on function public.set_trending_global(text, jsonb) from public;
grant execute on function public.set_trending_global(text, jsonb) to authenticated;

create or replace function public.get_trending(p_country text default 'ZZ') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cc text := case when upper(btrim(coalesce(p_country, ''))) ~ '^[A-Z]{2}$' then upper(btrim(p_country)) else 'ZZ' end;
  v_today date := (now() at time zone 'utc')::date;
  v_global jsonb;
  v_updated timestamptz;
  v_stale boolean;
  v_active int;
  v_weight double precision;
  v_tracks jsonb;
begin
  select tracks, updated_at into v_global, v_updated
  from public.trending_global
  where country = v_cc;

  v_stale := (v_updated is null or v_updated < now() - interval '6 hours');

  select count(distinct voter) into v_active
  from public.trending_votes
  where day >= v_today - 6;

  v_weight := least(1.0::double precision, coalesce(v_active, 0)::double precision / 30.0);

  with global_rows as (
    select
      val->>'id' as track_id,
      val as track,
      ord::int as pos,
      greatest(1, 16 - ord::int)::double precision * 6.0 as g_score
    from jsonb_array_elements(coalesce(v_global, '[]'::jsonb)) with ordinality as g(val, ord)
  ),
  daily_votes as (
    select
      track_id,
      day,
      count(*) as day_listeners
    from public.trending_votes
    where day >= v_today - 6
    group by track_id, day
  ),
  community_agg as (
    select
      dv.track_id,
      (select count(distinct tv.voter) from public.trending_votes tv where tv.track_id = dv.track_id and tv.day >= v_today - 6) as distinct_listeners,
      sum(dv.day_listeners::double precision / (1.0 + (v_today - dv.day) * 0.35)) as recency_score
    from daily_votes dv
    group by dv.track_id
  ),
  community_rows as (
    select
      ca.track_id,
      (select tp.track from public.trending_plays tp where tp.track_id = ca.track_id and tp.day >= v_today - 6 order by tp.day desc limit 1) as track,
      ca.recency_score * 14.0 * v_weight as c_score
    from community_agg ca
    where ca.distinct_listeners >= 2
  ),
  blended as (
    select
      coalesce(gr.track_id, cr.track_id) as track_id,
      case
        when cr.track is not null then coalesce(gr.track, cr.track) || '{"mixtape":true}'::jsonb
        else gr.track
      end as track,
      coalesce(gr.g_score, 0) + coalesce(cr.c_score, 0) as score,
      coalesce(gr.pos, 999) as pos
    from global_rows gr
    full outer join community_rows cr on cr.track_id = gr.track_id
  ),
  top12 as (
    select track
    from blended
    where track is not null
    order by score desc, pos asc
    limit 12
  )
  select coalesce(jsonb_agg(track), '[]'::jsonb) into v_tracks from top12;

  return jsonb_build_object(
    'tracks', v_tracks,
    'stale', v_stale,
    'updated_at', v_updated
  );
end $$;

revoke all on function public.get_trending(text) from public;
grant execute on function public.get_trending(text) to anon, authenticated;

notify pgrst, 'reload schema';
