-- Multiobjective GA Platform schema for Supabase
-- Apply in SQL Editor or via CLI / MCP apply_migration

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.scenarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  problem_type text not null check (problem_type in ('portfolio', 'linear_mo', 'zdt')),
  config jsonb not null default '{}'::jsonb,
  default_ga_params jsonb not null default '{}'::jsonb,
  dataset_path text,
  dataset_name text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.optimization_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scenario_id uuid references public.scenarios(id) on delete set null,
  scenario_name text not null default '',
  algorithm text not null check (algorithm in ('nsga2', 'vega')),
  params jsonb not null default '{}'::jsonb,
  metrics jsonb not null default '{}'::jsonb,
  objective_names jsonb not null default '[]'::jsonb,
  variable_names jsonb not null default '[]'::jsonb,
  maximize jsonb not null default '[]'::jsonb,
  status text not null default 'completed',
  duration_ms integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.pareto_points (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.optimization_runs(id) on delete cascade,
  objectives jsonb not null,
  x jsonb not null
);

create index if not exists idx_scenarios_user on public.scenarios(user_id);
create index if not exists idx_runs_user on public.optimization_runs(user_id);
create index if not exists idx_pareto_run on public.pareto_points(run_id);

alter table public.profiles enable row level security;
alter table public.scenarios enable row level security;
alter table public.optimization_runs enable row level security;
alter table public.pareto_points enable row level security;

create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

create policy "scenarios_select" on public.scenarios
  for select using (is_system or auth.uid() = user_id);
create policy "scenarios_insert_own" on public.scenarios
  for insert with check (auth.uid() = user_id and is_system = false);
create policy "scenarios_update_own" on public.scenarios
  for update using (auth.uid() = user_id and is_system = false);
create policy "scenarios_delete_own" on public.scenarios
  for delete using (auth.uid() = user_id and is_system = false);

create policy "runs_select_own" on public.optimization_runs
  for select using (auth.uid() = user_id);
create policy "runs_insert_own" on public.optimization_runs
  for insert with check (auth.uid() = user_id);
create policy "runs_delete_own" on public.optimization_runs
  for delete using (auth.uid() = user_id);

create policy "pareto_select_own" on public.pareto_points
  for select using (
    exists (
      select 1 from public.optimization_runs r
      where r.id = pareto_points.run_id and r.user_id = auth.uid()
    )
  );
create policy "pareto_insert_own" on public.pareto_points
  for insert with check (
    exists (
      select 1 from public.optimization_runs r
      where r.id = pareto_points.run_id and r.user_id = auth.uid()
    )
  );

-- Storage bucket (run in dashboard or via API): datasets
-- insert into storage.buckets (id, name, public) values ('datasets', 'datasets', false);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
