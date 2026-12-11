# Диаграммы классов — Mermaid

Две схемы по слоям приложения (как в `docs/materials/diagrams/04_*.html` и `05_*.html`).  
Пунктирные связи `..>` — зависимость «use».

Скопируй нужный блок в [Mermaid Live](https://mermaid.live) или в редактор с поддержкой Mermaid и экспортируй PNG/SVG для отчёта.

---

## 1. Клиентское приложение

```mermaid
classDiagram
  direction TB

  class AuthProvider {
    +user: AuthUser | null
    +loading: boolean
    +login()
    +logout()
  }

  class AppShell {
    навигация, guard
    +render(children)
  }

  class api {
    <<module>>
    +listScenarios()
    +optimize()
    +listRuns()
    +compare()
    +adminStats()
  }

  class types {
    <<module>>
    Scenario
    Run
    ParetoPoint
    GAParams
    Algorithm
    ProblemType
  }

  class Pages {
    scenarios / [id]
    runs / [id]
    history / compare
    admin / help / login
    +useAuth()
    +api.*
  }

  class Charts {
    ParetoChart
    ConvergenceChart
    WeightsChart
    props: points, labels
  }

  class ExportMenu {
    +exportRunCsv()
    +exportRunPdf()
    +exportNodePng()
  }

  AuthProvider ..> AppShell : use
  AppShell ..> Pages : use
  Pages ..> api : use
  api ..> types : use
  Pages ..> Charts : use
  Pages ..> ExportMenu : use
```

**Algorithm:** `nsga2 | vega | simplex`  
**ProblemType:** `portfolio | linear_mo | zdt | custom`

---

## 2. Серверное приложение

```mermaid
classDiagram
  direction TB

  class schemas {
    <<Pydantic>>
    OptimizeIn
    ScenarioIn
    ScenarioOut
    RunOut
    CompareIn
    GAParamsIn
    валидация входов
  }

  class routes {
    <<api.routes>>
    auth / scenarios
    optimize / runs
    admin / health
    +Depends(get_current_user)
    +require_admin
  }

  class optimize {
    <<services.optimize>>
    +run_optimization(...)
    +_clamp_params()
    выбор nsga2|vega|simplex
  }

  class Store {
    LocalStore | SupabaseStore
    +get_scenario()
    +create_run()
    +list_runs()
    +admin_stats()
  }

  class ProblemInstance {
    +problem_type: str
    +evaluate(x) objectives
    +low / high / maximize
    +repair / meta
    meta.coefficients
    meta.simplex
  }

  class build_problem {
    portfolio / linear_mo
    zdt / custom
    +build() ProblemInstance
  }

  class GAParams {
    +N, G, pc, pm
    +crossover / mutation
    +seed
    simplex: N = |ε-сетка|
  }

  class GAResult {
    +population / objectives
    +pareto_x / pareto_obj
    +metrics
  }

  class run_nsga2 {
    ранг + crowding
  }

  class run_vega {
    подпопуляции
  }

  class run_simplex {
    ε-constraint + linprog
    только linear_mo / custom
  }

  schemas ..> routes : use
  routes ..> optimize : use
  optimize ..> Store : use
  optimize ..> build_problem : use
  optimize ..> GAParams : use
  build_problem ..> ProblemInstance : use
  optimize ..> run_nsga2 : use
  optimize ..> run_vega : use
  optimize ..> run_simplex : use
  run_nsga2 ..> GAResult : use
  run_vega ..> GAResult : use
  run_simplex ..> GAResult : use
  ProblemInstance ..> run_simplex : meta.coefficients
```

Симплекс использует матрицу коэффициентов из `ProblemInstance.meta`, а не популяционный цикл ГА.
