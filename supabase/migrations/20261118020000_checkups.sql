-- Security checkups: now and then a sign-in has to show it's really you, with the 6-digit code Supabase emails
-- (the app asks for one with signInWithOtp; verifying it starts a new session made with a code). checkup() is
-- asked once per session: it notes the device and where it came from, and says why it wants a code, or null.
-- Until a session is cleared it can't sync, read your library or delete the account. Run after
-- 20261118010000_saves_by_saved.sql.

-- One row per session (sign-in). cleared: it passed, or never needed to; reason: why it asked.
create table public.sign_ins (
  session_id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  device text,
  ip text,
  country text,
  reason text,
  cleared boolean not null default false,
  at timestamptz not null default now()
);
create index sign_ins_by_user on public.sign_ins (user_id, at);
-- Wrong passwords, reported by the app (GoTrue keeps no count of them). Anyone can add one, so it's capped and
-- only ever makes the next sign-in ask for a code.
create table public.failed_sign_ins (email text not null, at timestamptz not null default now());
create index failed_sign_ins_by_email on public.failed_sign_ins (email, at);
alter table public.sign_ins enable row level security;
alter table public.failed_sign_ins enable row level security;
revoke all on public.sign_ins, public.failed_sign_ins from anon, authenticated;

create function public.sign_in_failed(addr text) returns void
language sql security definer set search_path = '' as $$
  insert into public.failed_sign_ins (email) select lower(addr)
  where (select count(*) from public.failed_sign_ins f where f.email = lower(addr) and f.at > now() - interval '1 day') < 20
$$;

-- Whether this session passed its checkup.
create function public.cleared() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sign_ins s where s.session_id = nullif((select auth.jwt())->>'session_id', '')::uuid and s.cleared)
$$;

-- Asks for a code on: a device or network this account hasn't passed a checkup on, a new country, 3 wrong
-- passwords since the last sign-in, 90 days since the last one, and 1 sign-in in 20 at random. Never on a
-- sign-in made with an emailed code or link (that already proved it), nor on an account's first sign-in here
-- (a new account, or one from before checkups), nor without an email to send to.
create function public.checkup(device text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := nullif(auth.jwt()->>'session_id', '')::uuid;
  h json := coalesce(current_setting('request.headers', true), '{}')::json;
  from_ip text := coalesce(h->>'cf-connecting-ip', nullif(trim(split_part(h->>'x-forwarded-for', ',', 1)), ''));
  from_country text := nullif(h->>'cf-ipcountry', 'XX');
  addr text;
  why text;
  ok boolean;
  seen timestamptz;
begin
  if uid is null or sid is null then raise exception 'Sign in first' using errcode = '28000'; end if;
  select s.reason, s.cleared into why, ok from public.sign_ins s where s.session_id = sid;
  if found then return case when ok then null else why end; end if;
  delete from public.failed_sign_ins f where f.at < now() - interval '30 days';
  select u.email into addr from auth.users u where u.id = uid;
  select max(s.at) into seen from public.sign_ins s where s.user_id = uid and s.cleared;
  why := case
    when addr is null or seen is null then null
    when exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]')) m where m->>'method' in ('otp', 'magiclink', 'email/signup', 'recovery')) then null
    when not exists (select 1 from public.sign_ins s where s.user_id = uid and s.cleared and s.device = checkup.device) then 'device'
    when from_country is not null and not exists (select 1 from public.sign_ins s where s.user_id = uid and s.cleared and s.country = from_country) then 'country'
    when from_ip is not null and not exists (select 1 from public.sign_ins s where s.user_id = uid and s.cleared and s.ip = from_ip) then 'place'
    when (select count(*) from public.failed_sign_ins f where f.email = lower(addr) and f.at > seen) >= 3 then 'attempts'
    when seen < now() - interval '90 days' then 'gap'
    when random() < 0.05 then 'random'
  end;
  insert into public.sign_ins (session_id, user_id, device, ip, country, reason, cleared) values (sid, uid, checkup.device, from_ip, from_country, why, why is null);
  return why;
end $$;

-- sync() as before, once the session is cleared (SV003 tells the app to ask for the code).
alter function public.sync(jsonb, bigint, boolean) rename to sync_unchecked;
revoke execute on function public.sync_unchecked(jsonb, bigint, boolean) from public, anon, authenticated;
create function public.sync(changes jsonb, since bigint, bulk boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.cleared() then raise exception 'Confirm it’s you first' using errcode = 'SV003'; end if;
  return public.sync_unchecked(changes, since, bulk);
end $$;
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cleared() then raise exception 'Confirm it’s you first' using errcode = 'SV003'; end if;
  delete from auth.users where id = auth.uid();
end $$;
alter policy "read own" on public.items using (user_id = (select auth.uid()) and (select public.cleared()));
alter policy "own" on public.spotify_connections using (user_id = (select auth.uid()) and (select public.cleared())) with check (user_id = (select auth.uid()) and (select public.cleared()));
alter policy "read own" on public.spotify_plays using (user_id = (select auth.uid()) and (select public.cleared()));
alter policy "delete own" on public.spotify_plays using (user_id = (select auth.uid()) and (select public.cleared()));

revoke execute on function public.sync(jsonb, bigint, boolean), public.checkup(text), public.cleared() from public, anon;
grant execute on function public.sync(jsonb, bigint, boolean), public.checkup(text), public.cleared() to authenticated;
grant execute on function public.sign_in_failed(text) to anon, authenticated;
