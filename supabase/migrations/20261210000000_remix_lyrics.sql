-- Lyrics timed to a remix or edit (sections moved, repeated or cut), shared by YouTube upload so the next listener gets them at once.
-- Signed-in users read and upsert; who shared a row is never readable, and the server stamps it and the time itself.

create table if not exists public.remix_lyrics (
  video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  lrc text not null check (length(lrc) between 10 and 20000 and lrc ~ '^\['),
  source_title text check (length(source_title) <= 300),
  votes integer not null default 0,
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null
);

alter table public.remix_lyrics enable row level security;

create or replace function private.stamp_remix_lyrics() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_by := auth.uid();
  new.updated_at := now();
  new.votes := case when tg_op = 'UPDATE' then old.votes else 0 end;
  return new;
end $$;
revoke all on function private.stamp_remix_lyrics() from public, anon, authenticated;

drop trigger if exists stamp_remix_lyrics on public.remix_lyrics;
create trigger stamp_remix_lyrics before insert or update on public.remix_lyrics for each row execute function private.stamp_remix_lyrics();

revoke all on public.remix_lyrics from public, anon, authenticated;
grant select (video_id, lrc, source_title, votes, updated_at) on public.remix_lyrics to authenticated;
grant insert (video_id, lrc, source_title) on public.remix_lyrics to authenticated;
grant update (video_id, lrc, source_title) on public.remix_lyrics to authenticated;

drop policy if exists "remix lyrics read" on public.remix_lyrics;
create policy "remix lyrics read" on public.remix_lyrics for select to authenticated using (true);
drop policy if exists "remix lyrics share" on public.remix_lyrics;
create policy "remix lyrics share" on public.remix_lyrics for insert to authenticated with check ((select auth.uid()) is not null);
drop policy if exists "remix lyrics fix" on public.remix_lyrics;
create policy "remix lyrics fix" on public.remix_lyrics for update to authenticated using ((select auth.uid()) is not null) with check ((select auth.uid()) is not null);
