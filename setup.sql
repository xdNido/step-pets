-- Pixel pets: run this once in Supabase > SQL Editor.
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

-- Hand out an egg whenever an account is created: a random animal among those that
-- the fewest players have, so nobody shares one until all 10 are out.
create function public.give_egg() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pick smallint;
begin
  perform pg_catalog.pg_advisory_xact_lock(4217);  -- two sign-ups at the same moment take turns
  select s.n into pick
  from pg_catalog.generate_series(0, 9) as s(n)
  left join public.pets p on p.species = s.n
  group by s.n
  order by pg_catalog.count(p.user_id), pg_catalog.random()
  limit 1;
  insert into public.pets (user_id, player, species)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'player'), 16), ''), 'Player'), pick);
  return new;
end $$;
revoke execute on function public.give_egg() from public, anon, authenticated;

create trigger give_egg_on_signup after insert on auth.users
  for each row execute function public.give_egg();

-- ---------- Home Screen widget ----------
-- A private code for each player. Whoever has it can see how that pet is doing, and nothing else.
alter table public.pets add column widget_code text not null unique
  default substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 28);
create function public.widget_pet(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('species', p.species, 'state', (
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(p.state) e
    where e.key in ('v','name','hatched','warm','total','full','clean','energy','asleep','angry','tucked','seen','mood','berries','berryAt','born','last','hat','place')))
  from public.pets p where length(code) = 28 and p.widget_code = code;
$$;
revoke execute on function public.widget_pet(text) from public;
grant execute on function public.widget_pet(text) to anon, authenticated;
