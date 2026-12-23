-- Short links to YouTube Music's artists, albums and playlists (mixtaped.tech/artist/<code>, /album/, /playlist/), whose own ids are
-- long. The code is the first 64 bits of the id's SHA-256 (src/short.ts writes it as 11 letters), so an id always has the same
-- link, and nobody can point a link at something else.
create table if not exists public.item_links (
  prefix text primary key,
  target text not null
);
alter table public.item_links enable row level security;
revoke all on public.item_links from public, anon, authenticated;

-- Keeps an id for its link, made when the link is copied. True once it's there.
create or replace function public.save_link(target text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  code text;
begin
  if auth.uid() is null or target is null or target !~ '^(UC[A-Za-z0-9_-]{22}|MPREb_[A-Za-z0-9_-]{6,24}|VL[A-Za-z0-9_-]{12,80})$' then return false; end if;
  code := encode(substring(sha256(convert_to(target, 'UTF8')) from 1 for 8), 'hex');
  insert into public.item_links (prefix, target) values (code, save_link.target) on conflict do nothing;
  return exists (select 1 from public.item_links l where l.prefix = code and l.target = save_link.target);
end
$$;
revoke all on function public.save_link(text) from public, anon;
grant execute on function public.save_link(text) to authenticated;

-- The id a link is for ("07bd9ac1-0f39-4155…", as src/short.ts reads the code).
create or replace function public.link_target(prefix text) returns text
language sql stable security definer set search_path = '' as $$
  select l.target from public.item_links l where l.prefix = replace(link_target.prefix, '-', '')
$$;
revoke all on function public.link_target(text) from public;
grant execute on function public.link_target(text) to anon, authenticated;
