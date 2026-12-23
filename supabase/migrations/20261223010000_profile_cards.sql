-- The large card a profile's link shows in a chat (src/card.ts draws it on your computer): your picture and name, 1200 × 630.
-- One each, gone with the account. made_of says what it was drawn from, so a card with an old picture or name is never shown.
create table if not exists public.profile_cards (
  user_id uuid primary key references auth.users on delete cascade,
  card text not null,
  made_of text not null
);
alter table public.profile_cards enable row level security;
revoke all on public.profile_cards from public, anon, authenticated;

-- Keeps your card; none takes it down. True once that's done.
create or replace function public.save_card(card text, made_of text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.cleared() then return false; end if;
  if save_card.card is null then
    delete from public.profile_cards c where c.user_id = auth.uid();
    return true;
  end if;
  if length(save_card.card) > 400000 or save_card.card !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$' or save_card.made_of is null or save_card.made_of !~ '^[0-9a-f]{64}$' then return false; end if;
  insert into public.profile_cards as c (user_id, card, made_of) values (auth.uid(), save_card.card, save_card.made_of)
    on conflict (user_id) do update set card = excluded.card, made_of = excluded.made_of;
  return true;
end
$$;
revoke all on function public.save_card(text, text) from public, anon;
grant execute on function public.save_card(text, text) to authenticated;

-- A profile's card, if it still matches the profile (the same sum as cardOf in src/card.ts).
create or replace function public.profile_card(owner uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.card from public.profile_cards c, private.public_profile_json(profile_card.owner) p
  where c.user_id = profile_card.owner and p->>'avatar' is not null
    and c.made_of = encode(sha256(convert_to(coalesce(nullif(p->>'name', ''), '@' || (p->>'handle')) || chr(10) || (p->>'avatar'), 'UTF8')), 'hex')
$$;
revoke all on function public.profile_card(uuid) from public;
grant execute on function public.profile_card(uuid) to anon, authenticated;
