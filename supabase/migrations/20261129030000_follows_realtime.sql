-- "Someone followed you" arrives live: follows joins the realtime publication (rows are already readable to everyone signed in).
alter publication supabase_realtime add table public.follows;
