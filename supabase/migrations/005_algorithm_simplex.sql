-- Exact LP for linear_mo: epsilon-constraint + simplex (replaces any prior SLSQP check)
delete from public.optimization_runs where algorithm = 'slsqp';

alter table public.optimization_runs
  drop constraint if exists optimization_runs_algorithm_check;

alter table public.optimization_runs
  add constraint optimization_runs_algorithm_check
  check (algorithm in ('nsga2', 'vega', 'simplex'));
