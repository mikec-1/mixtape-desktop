-- Ending a Jam takes back the invites to it, so the host may delete the ones they sent.
drop policy if exists "withdraw sent invites" on public.friend_jam_invites;
create policy "withdraw sent invites" on public.friend_jam_invites for delete to authenticated
using (sender = (select auth.uid()));
