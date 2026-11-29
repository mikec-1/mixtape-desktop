-- The Friends project owns account IDs. A separate Jam project only owns its rooms.
create table public.friend_jam_invites (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null default auth.uid() references auth.users on delete cascade,
  recipient uuid not null references auth.users on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{6}$'),
  project text not null check (length(project) between 1 and 255),
  created_at timestamptz not null default now(),
  unique (sender, recipient, project, code),
  check (sender <> recipient)
);
create index friend_jam_inbox on public.friend_jam_invites (recipient, created_at desc);
alter table public.friend_jam_invites enable row level security;
revoke all on public.friend_jam_invites from public, anon, authenticated;
grant select, delete, insert (recipient, project, code) on public.friend_jam_invites to authenticated;
create policy "invite followed friends" on public.friend_jam_invites for insert to authenticated
with check (sender = (select auth.uid()) and exists (
  select 1 from public.follows where follower_id = (select auth.uid()) and following_id = recipient
));
create policy "read received invites" on public.friend_jam_invites for select to authenticated
using (recipient = (select auth.uid()));
create policy "dismiss received invites" on public.friend_jam_invites for delete to authenticated
using (recipient = (select auth.uid()));
alter publication supabase_realtime add table public.friend_jam_invites;
