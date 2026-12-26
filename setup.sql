-- Pixel pets: run this once in Supabase > SQL Editor.
-- Each account gets one row and one random pet, chosen by the server.

create table public.pets (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  player     text not null,
  species    smallint not null default floor(random() * 20) check (species between 0 and 19),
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
-- the fewest players have, so nobody shares one until all 20 are out.
create function public.give_egg() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pick smallint;
begin
  perform pg_catalog.pg_advisory_xact_lock(4217);  -- two sign-ups at the same moment take turns
  select s.n into pick
  from pg_catalog.generate_series(0, 19) as s(n)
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
    where e.key in ('v','curve','name','hatched','warm','total','full','clean','energy','asleep','angry','tucked','seen','mood','berries','berryAt','born','last','hat','place')))
  from public.pets p where length(code) = 28 and p.widget_code = code;
$$;
revoke execute on function public.widget_pet(text) from public;
grant execute on function public.widget_pet(text) to anon, authenticated;

-- ---------- friends, gifts and new eggs ----------
alter table public.pets add column no int generated always as identity unique;      -- what other players know a pet by
alter table public.pets add column album jsonb not null default '[]'::jsonb;        -- the grown pets; only the server changes it

create table public.gifts (
  id        bigint generated always as identity primary key,
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user   uuid not null references auth.users (id) on delete cascade,
  kind      text not null check (kind in ('pet', 'berry')),
  day       date not null default (now() at time zone 'Europe/Oslo')::date,
  unique (from_user, to_user, kind, day), check (from_user <> to_user)
);
create index gifts_to_user on public.gifts (to_user, id);
alter table public.gifts enable row level security;
revoke all on public.gifts from anon, authenticated;                                -- only through the functions below

-- Every pet as other players may see it: no email, no coins, no account id.
create function public.friends() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('no', p.no, 'me', p.user_id = (select auth.uid()), 'player', p.player, 'species', p.species, 'grown', jsonb_array_length(p.album),
    'sent', (select coalesce(jsonb_agg(g.kind), '[]'::jsonb) from public.gifts g where g.from_user = (select auth.uid()) and g.to_user = p.user_id and g.day = (now() at time zone 'Europe/Oslo')::date),
    'state', (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(p.state) e where e.key in ('v','curve','name','hatched','total','hat','place','best','asleep','deco'))) order by p.no), '[]'::jsonb)
  from public.pets p where (select auth.uid()) is not null;
$$;

-- One petting and one berry for each friend each day. True if it was sent.
create function public.send_gift(friend int, what text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare target uuid; me uuid := (select auth.uid());
begin
  if me is null or what is null or what not in ('pet', 'berry', 'play') then return false; end if;
  select p.user_id into target from public.pets p where p.no = friend and p.user_id <> me;
  if target is null then return false; end if;
  insert into public.gifts (from_user, to_user, kind) values (me, target, what) on conflict do nothing;
  return found;
end $$;

create function public.my_gifts(after bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'from', x.player) order by x.id), '[]'::jsonb)
  from (select g.id, g.kind, p.player from public.gifts g join public.pets p on p.user_id = g.from_user
        where g.to_user = (select auth.uid()) and g.id > after order by g.id limit 100) x;
$$;

-- A pet at level 10 moves to the album, and an animal that the player has not had yet takes its place, as an egg.
create function public.new_egg() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.pets; pick smallint; t bigint := (extract(epoch from now()) * 1000)::bigint; grown numeric;
begin
  select * into p from public.pets where user_id = (select auth.uid()) for update;
  grown := coalesce((p.state ->> 'total')::numeric, 0);
  if p.state ->> 'curve' is distinct from '2' then grown := case when grown >= 1000 then 2000 + (grown - 1000) / 300 * 500 else 0 end; end if;   -- saved when level 10 took 1000
  if p.user_id is null or grown < 2000 or p.state ->> 'hatched' is distinct from 'true' then return null; end if;
  select s.n into pick from generate_series(0, 19) as s(n)
  where s.n <> p.species and not exists (select 1 from jsonb_array_elements(p.album) a where (a ->> 'species')::int = s.n) order by random() limit 1;
  if pick is null then return null; end if;
  update public.pets set species = pick,
    album = p.album || jsonb_build_object('species', p.species, 'name', left(p.state ->> 'name', 14), 'total', round(grown)),
    state = p.state || jsonb_build_object('curve', 2, 'total', 0, 'warm', 0, 'hatched', false, 'name', '', 'born', 0, 'full', 60, 'clean', 80, 'energy', 80, 'mood', 70, 'asleep', false, 'angry', 0, 'tucked', false, 'hat', '', 'petAt', 0, 'ev', null, 'last', t, 'seen', t, 'eggs', jsonb_array_length(p.album) + 1)
  where user_id = p.user_id returning * into p;
  return jsonb_build_object('species', p.species, 'state', p.state, 'album', p.album);
end $$;

-- A phone that still holds the old pet can't save it over the new egg.
create function public.check_egg() returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce((new.state ->> 'eggs')::int, 0) <> jsonb_array_length(new.album) then raise exception 'old pet'; end if;
  return new;
end $$;
create trigger check_egg before update of state on public.pets for each row execute function public.check_egg();

revoke execute on function public.friends(), public.send_gift(int, text), public.my_gifts(bigint), public.new_egg(), public.check_egg() from public, anon, authenticated;
grant execute on function public.friends(), public.send_gift(int, text), public.my_gifts(bigint), public.new_egg() to authenticated;

-- ---------- visits ----------
alter table public.gifts drop constraint gifts_kind_check;
alter table public.gifts add constraint gifts_kind_check check (kind in ('pet', 'berry', 'play'));
alter table public.gifts add column sent_at timestamptz;
alter table public.gifts alter column sent_at set default now();
-- The last visits to my own pet.
create function public.my_news() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'from', x.player, 'at', (extract(epoch from coalesce(x.sent_at, x.day::timestamptz)) * 1000)::bigint) order by x.id desc), '[]'::jsonb)
  from (select g.id, g.kind, g.sent_at, g.day, p.player from public.gifts g join public.pets p on p.user_id = g.from_user
        where g.to_user = (select auth.uid()) order by g.id desc limit 12) x;
$$;
revoke execute on function public.my_news() from public, anon, authenticated;
grant execute on function public.my_news() to authenticated;

-- ---------- more than one pet ----------
-- team: the animals of a player, 1 to 4, in the order they came. Only the server changes it.
-- state.slot says which one is on the screen, and species always follows it. The others wait in state.rest.
alter table public.pets add column team smallint[];
update public.pets set team = array[species];
alter table public.pets alter column team set not null;
alter table public.pets add constraint pets_team_check check (array_length(team, 1) between 1 and 4);

-- An animal for a new egg: one that nobody else has. When all are taken, one of those that the fewest have.
create function public.pick_animal(had int[]) returns smallint
language sql volatile set search_path = '' as $$
  select s.n::smallint from pg_catalog.generate_series(0, 19) as s(n)
  left join (select u.a from public.pets p, unnest(p.team) as u(a)) t on t.a = s.n
  where s.n <> all (had) group by s.n order by count(t.a), random() limit 1;
$$;

create or replace function public.give_egg() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pick smallint;
begin
  perform pg_catalog.pg_advisory_xact_lock(4217);  -- two new eggs at the same moment take turns
  pick := public.pick_animal('{}');
  insert into public.pets (user_id, player, species, team)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'player'), 16), ''), 'Player'), pick, array[pick]);
  return new;
end $$;

-- A phone that still holds the old pets can't save them over a new egg.
create or replace function public.check_egg() returns trigger language plpgsql set search_path = '' as $$
declare many int := array_length(new.team, 1); slot int := coalesce((new.state ->> 'slot')::int, 0);
  places int := case when jsonb_typeof(new.state -> 'rest') = 'array' then jsonb_array_length(new.state -> 'rest') else 1 end;
begin
  if coalesce((new.state ->> 'eggs')::int, 0) <> jsonb_array_length(new.album) or places <> many then raise exception 'old pet'; end if;
  if slot < 0 or slot >= many then raise exception 'no such pet'; end if;
  new.species := new.team[slot + 1];
  return new;
end $$;

create or replace function public.new_egg() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.pets; pick smallint; slot int; t bigint := (extract(epoch from now()) * 1000)::bigint; grown numeric;
begin
  perform pg_catalog.pg_advisory_xact_lock(4217);
  select * into p from public.pets where user_id = (select auth.uid()) for update;
  grown := coalesce((p.state ->> 'total')::numeric, 0);
  if p.state ->> 'curve' is distinct from '2' then grown := case when grown >= 1000 then 2000 + (grown - 1000) / 300 * 500 else 0 end; end if;   -- saved when level 10 took 1000
  if p.user_id is null or grown < 2000 or p.state ->> 'hatched' is distinct from 'true' then return null; end if;
  slot := coalesce((p.state ->> 'slot')::int, 0);
  pick := public.pick_animal(p.team::int[] || array(select (a ->> 'species')::int from jsonb_array_elements(p.album) a));
  if pick is null then return null; end if;
  p.team[slot + 1] := pick;
  update public.pets set team = p.team,
    album = p.album || jsonb_build_object('species', p.species, 'name', left(p.state ->> 'name', 14), 'total', round(grown)),
    state = p.state || jsonb_build_object('curve', 2, 'total', 0, 'warm', 0, 'hatched', false, 'name', '', 'born', 0, 'full', 60, 'clean', 80, 'energy', 80, 'mood', 70, 'asleep', false, 'angry', 0, 'tucked', false, 'hat', '', 'petAt', 0, 'ev', null, 'last', t, 'seen', t, 'eggs', jsonb_array_length(p.album) + 1)
  where user_id = p.user_id returning * into p;
  return jsonb_build_object('species', p.species, 'state', p.state, 'album', p.album, 'team', to_jsonb(p.team));
end $$;

-- One more egg for 200 coins, next to the pets the player already has. Four at most.
create function public.buy_egg() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.pets; pick smallint; t bigint := (extract(epoch from now()) * 1000)::bigint; coins numeric;
begin
  perform pg_catalog.pg_advisory_xact_lock(4217);
  select * into p from public.pets where user_id = (select auth.uid()) for update;
  if p.user_id is null then return null; end if;
  coins := coalesce((p.state ->> 'coins')::numeric, 0);
  if coins < 200 or array_length(p.team, 1) >= 4 then return null; end if;
  pick := public.pick_animal(p.team::int[] || array(select (a ->> 'species')::int from jsonb_array_elements(p.album) a));
  if pick is null then return null; end if;
  update public.pets set team = p.team || pick,
    state = p.state || jsonb_build_object('coins', coins - 200,
      'rest', case when jsonb_typeof(p.state -> 'rest') = 'array' then p.state -> 'rest' else '[null]'::jsonb end || jsonb_build_array(jsonb_build_object(
        'total', 0, 'warm', 0, 'full', 60, 'clean', 80, 'energy', 80, 'asleep', false, 'napFrom', 100, 'angry', 0, 'tucked', false, 'seen', t, 'mood', 70, 'hat', '', 'name', '', 'hatched', false, 'born', 0, 'petAt', 0, 'last', t)))
  where user_id = p.user_id returning * into p;
  return jsonb_build_object('species', p.species, 'state', p.state, 'album', p.album, 'team', to_jsonb(p.team));
end $$;

-- Friends also see how many other pets a player has.
create or replace function public.friends() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('no', p.no, 'me', p.user_id = (select auth.uid()), 'player', p.player, 'species', p.species, 'grown', jsonb_array_length(p.album), 'more', array_length(p.team, 1) - 1,
    'sent', (select coalesce(jsonb_agg(g.kind), '[]'::jsonb) from public.gifts g where g.from_user = (select auth.uid()) and g.to_user = p.user_id and g.day = (now() at time zone 'Europe/Oslo')::date),
    'state', (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(p.state) e where e.key in ('v','curve','name','hatched','total','hat','place','best','asleep','deco'))) order by p.no), '[]'::jsonb)
  from public.pets p where (select auth.uid()) is not null;
$$;

-- The widget gets every pet, so it can show the one that needs its player most.
create or replace function public.widget_pet(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('species', p.species, 'state', (
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(p.state) e
    where e.key in ('v','curve','name','hatched','warm','total','full','clean','energy','asleep','angry','tucked','seen','mood','berries','berryAt','born','last','hat','place')),
    'others', (select coalesce(jsonb_agg(jsonb_build_object('species', p.team[r.i], 'state', r.pet) order by r.i), '[]'::jsonb)
      from jsonb_array_elements(case when jsonb_typeof(p.state -> 'rest') = 'array' then p.state -> 'rest' else '[]'::jsonb end) with ordinality as r(pet, i) where jsonb_typeof(r.pet) = 'object'))
  from public.pets p where length(code) = 28 and p.widget_code = code;
$$;

revoke execute on function public.pick_animal(int[]), public.buy_egg() from public, anon, authenticated;
grant execute on function public.buy_egg() to authenticated;

-- ---------- legends ----------
-- Animals 20 to 25 are legends. One egg in 50 holds one of them; the others hold one of the 20 ordinary animals.
alter table public.pets drop constraint pets_species_check;
alter table public.pets add constraint pets_species_check check (species between 0 and 25);
create or replace function public.pick_animal(had int[]) returns smallint
language sql volatile set search_path = '' as $$
  with luck as materialized (select random() < 0.02 as rare)
  select s.n::smallint from pg_catalog.generate_series(0, 25) as s(n) cross join luck
  left join (select u.a from public.pets p, unnest(p.team) as u(a)) t on t.a = s.n
  where s.n <> all (had) and (s.n < 20 or luck.rare)
  group by s.n, luck.rare order by (luck.rare and s.n >= 20) desc, count(t.a), random() limit 1;
$$;
