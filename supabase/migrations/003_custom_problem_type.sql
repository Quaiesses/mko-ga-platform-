-- Allow free-form custom problem type alongside templates
alter table public.scenarios
  drop constraint if exists scenarios_problem_type_check;

alter table public.scenarios
  add constraint scenarios_problem_type_check
  check (problem_type in ('portfolio', 'linear_mo', 'zdt', 'custom'));
