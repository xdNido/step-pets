-- Pixel step pets: run this once in Supabase > SQL Editor.
-- Each account gets one row and one random pet, chosen by the server.

create table public.pets (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  player     text not null,
  species    smallint not null default floor(random() * 10) check (species between 0 and 9),
  state      jsonb not null default '{}'::jsonb check (pg_column_size(state) < 20000),
  created_at timestamptz not null default now()
);

alter table public.pets enable row level security;

create policy "Players see their own pet" on public.pets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Players save their own pet" on public.pets
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Players may only change their progress, never which animal they got.
revoke all on public.pets from anon, authenticated;
grant select on public.pets to authenticated;
grant update (state) on public.pets to authenticated;

-- Hand out an egg whenever an account is created.
create function public.give_egg() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pets (user_id, player)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'player'), 16), ''), 'Player'));
  return new;
end $$;
revoke execute on function public.give_egg() from public, anon, authenticated;

create trigger give_egg_on_signup after insert on auth.users
  for each row execute function public.give_egg();
