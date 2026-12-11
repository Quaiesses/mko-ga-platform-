export type ProblemType = "portfolio" | "linear_mo" | "zdt" | "custom";
export type Algorithm = "nsga2" | "vega" | "simplex";
export type CrossoverType = "sbx" | "blend";
export type MutationType = "polynomial" | "gaussian";

export interface GAParams {
  population_size: number;
  generations: number;
  crossover_prob: number;
  mutation_prob: number;
  mutation_eta: number;
  crossover_eta: number;
  crossover_type: CrossoverType;
  mutation_type: MutationType;
  blend_alpha: number;
  mutation_sigma: number;
  seed: number | null;
}

export interface Scenario {
  id: string;
  user_id: string | null;
  name: string;
  description: string;
  problem_type: ProblemType;
  config: Record<string, unknown>;
  default_ga_params: GAParams;
  dataset_path: string | null;
  dataset_name: string | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export interface ParetoPoint {
  objectives: number[];
  x: number[];
}

export interface ConvergenceHistoryPoint {
  generation: number;
  pareto_size: number;
  span_f1?: number;
  span_f2?: number;
}

export interface RunMetrics {
  algorithm?: string;
  pareto_size?: number;
  population_size?: number;
  generations?: number;
  duration_ms?: number;
  objective_span?: number[];
  history?: ConvergenceHistoryPoint[];
  [key: string]: unknown;
}

export interface Run {
  id: string;
  user_id: string;
  scenario_id: string;
  scenario_name: string;
  algorithm: Algorithm;
  params: GAParams;
  metrics: RunMetrics;
  objective_names: string[];
  variable_names: string[];
  maximize: boolean[];
  status: string;
  duration_ms: number;
  created_at: string;
  pareto: ParetoPoint[] | null;
}

export interface AuthUser {
  access_token: string;
  user_id: string;
  email: string;
  display_name: string;
  is_admin?: boolean;
}

export interface AdminStats {
  totals: {
    users: number;
    scenarios: number;
    system_scenarios: number;
    user_scenarios: number;
    runs: number;
    avg_duration_ms: number;
    median_duration_ms: number;
  };
  by_algorithm: Record<string, number>;
  by_problem_type: Record<string, number>;
  top_scenarios: Array<{
    scenario_id: string;
    name: string;
    problem_type?: string;
    is_system: boolean;
    runs: number;
  }>;
  activity_by_day: Array<{ day: string; runs: number }>;
  recent_runs: Array<{
    id: string;
    scenario_name: string;
    algorithm: string;
    duration_ms: number;
    created_at: string;
    user_email: string;
    user_display_name?: string;
    user_label?: string;
  }>;
  users: Array<{
    id: string;
    email: string;
    display_name: string;
    runs: number;
    created_at?: string;
  }>;
}

export interface AdminUser {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
  runs: number;
}
