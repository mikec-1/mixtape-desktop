-- Slurs and swear words stay out of what other people see, the same check as src/rude.ts (keep the two lists
-- alike). A profile item's rude fields are dropped and a rude public playlist goes private, rather than
-- refusing the write, so one bad item can't jam someone's sync; the app gets the cleaned copy back.
-- Handles are refused outright. ponytail: a word list, not a classifier.
create or replace function public.rude(text text) returns boolean
language sql immutable set search_path = '' as $$
  with plain as (select translate(lower(coalesce(text, '')), '01!|34@57+89$', 'oiiieaasttbgs') p),
  words as (
    select w from plain, regexp_split_to_table(p, '[^a-z*]+') w where w not like '%*%'
    union all select replace(w, '*', v) from plain, regexp_split_to_table(p, '[^a-z*]+') w, unnest(array['a','e','i','o','u']) v where w like '%*%'
    union all select regexp_replace(m[1], '[^a-z]', '', 'g') from plain, regexp_matches(p, '(\m[a-z](?:[\s.*_-]+[a-z]\M)+)', 'g') m)
  select exists (select from words where w <> '' and (w ~ '^(?:a+s+s+|a+r+s+e+|d+i+c+k+|c+o+c+k+|f+a+g+|c+o+o+n+|s+p+i+c+|s+p+i+c+k+|p+a+k+i+|t+w+a+t+|p+r+i+c+k+|c+h+i+n+k+|g+o+o+k+|k+i+k+e+|d+y+k+e+|c+u+m+|t+i+t+|p+i+s+s+|j+i+z+z+|n+o+n+c+e+|s+k+a+n+k+|p+u+s+s+y+|p+u+s+s+i+e+s+)(?:s|es|ed|er|ers|ing|head|heads|hole|holes|face|faces|sucker|suckers|bag|bags|wad|wads)?$' or w ~ '^(?:f+u+c+k+|f+u+k+|f+c+k+|p+h+u+c+k+|s+h+i+t+|c+u+n+t+|b+i+t+c+h+|b+a+s+t+a+r+d+|b+o+l+l+o+c+k+|w+a+n+k+|w+h+o+r+e+|s+l+u+t+|a+s+s+h+o+l+e+|a+r+s+e+h+o+l+e+|m+o+t+h+e+r+f+u+c+k+|n+i+g+g+e+r+|n+i+g+g+a+|n+i+g+g+u+h+|f+a+g+o+t+|r+e+t+a+r+d+|t+r+a+n+n+y+|t+r+a+n+n+i+e+|w+e+t+b+a+c+k+|b+e+a+n+e+r+|t+o+w+e+l+h+e+a+d+|r+a+g+h+e+a+d+|s+a+n+d+n+i+g+g+e+r+|p+o+r+c+h+m+o+n+k+e+y+|j+i+g+a+b+o+o+|c+h+i+n+g+c+h+o+n+g+|s+p+a+s+t+i+c+)'))
$$;

create or replace function public.keep_it_clean() returns trigger
language plpgsql set search_path = '' as $$
declare f text;
begin
  if new.data is null then return new; end if;
  if new.kind = 'profile' then
    foreach f in array array['name', 'handle', 'bio', 'status', 'pronouns', 'place'] loop
      if public.rude(new.data->>f) then new.data := new.data - f; end if;
    end loop;
  elsif new.kind = 'playlist' and (new.data->>'public')::boolean and (public.rude(new.data->>'name') or public.rude(new.data->>'about')) then
    new.data := jsonb_set(new.data, '{public}', 'false');
  end if;
  return new;
end $$;
drop trigger if exists keep_it_clean on public.items;
create trigger keep_it_clean before insert or update of data on public.items for each row execute function public.keep_it_clean();

-- not valid: only new and changed handles are checked, so an old one doesn't stop this running.
alter table public.handles add constraint handles_clean check (not public.rude(handle)) not valid;
