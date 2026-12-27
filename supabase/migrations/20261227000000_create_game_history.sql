create table public.games (
	id uuid primary key default gen_random_uuid(),
	user_id uuid not null references auth.users (id) on delete cascade,
	finished_at timestamptz not null default now(),
	rounds integer not null check (rounds > 0),
	finisher_name text not null,
	doubled_player_name text,
	winner_names text[] not null,
	players jsonb not null check (jsonb_typeof(players) = 'array')
);

alter table public.games enable row level security;

grant select, insert on public.games to authenticated;

create policy "Users can read their own games"
	on public.games for select
	to authenticated
	using ((select auth.uid()) = user_id);

create policy "Users can insert their own games"
	on public.games for insert
	to authenticated
	with check ((select auth.uid()) = user_id);
