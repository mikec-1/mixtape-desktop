-- Relax checkup() so normal laptop/mobile/VPN IP changes and 5% random prompts don't lock people
-- behind email codes; keep new device, new country, 3 wrong passwords, and 90-day gaps. Also index
-- public playlists and saved-playlist lookups so shared links don't scan public.items.

create or replace function public.checkup(device text) returns text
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
    when (select count(*) from public.failed_sign_ins f where f.email = lower(addr) and f.at > seen) >= 3 then 'attempts'
    when seen < now() - interval '90 days' then 'gap'
  end;
  insert into public.sign_ins (session_id, user_id, device, ip, country, reason, cleared) values (sid, uid, checkup.device, from_ip, from_country, why, why is null);
  return why;
end $$;

create index if not exists items_public_playlists on public.items (id text_pattern_ops) where kind = 'playlist' and (data->>'public')::boolean;
create index if not exists items_saved_playlists on public.items ((data->'saved'->>'at')) where kind = 'playlist' and data->'saved'->>'at' is not null;
