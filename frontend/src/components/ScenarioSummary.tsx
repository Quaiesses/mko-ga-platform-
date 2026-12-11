"use client";

import type { Scenario } from "../lib/types";
import { directionLabel, ownershipLabel, problemTypeLabel } from "../lib/labels";

function objectiveNames(config: Record<string, unknown>): string[] {
  const names = config.objective_names;
  if (Array.isArray(names) && names.every((x) => typeof x === "string")) {
    return names as string[];
  }
  return ["Критерий 1", "Критерий 2"];
}

function maximizeFlags(scenario: Scenario): boolean[] {
  const m = scenario.config.maximize;
  if (Array.isArray(m) && m.length >= 2) {
    return [Boolean(m[0]), Boolean(m[1])];
  }
  if (scenario.problem_type === "zdt") return [false, false];
  if (scenario.problem_type === "portfolio") return [true, false];
  return [true, false];
}

export function ScenarioSummary({ scenario }: { scenario: Scenario }) {
  const objs = objectiveNames(scenario.config);
  const maxFlags = maximizeFlags(scenario);
  const nVar =
    (Array.isArray(scenario.config.low) && scenario.config.low.length) ||
    (typeof scenario.config.n_var === "number" && scenario.config.n_var) ||
    null;

  return (
    <div className="panel space-y-3">
      <div>
        <h2 className="section-title !mb-0 !text-lg">Постановка задачи</h2>
        <p className="text-sm text-[var(--muted)] mt-1">
          {scenario.description || "Описание не задано."}
        </p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2 text-sm">
        <div>
          <dt className="text-[var(--muted)]">Тип</dt>
          <dd className="mt-0.5 font-medium">
            {problemTypeLabel[scenario.problem_type]}
            <span className="ml-2 text-[var(--muted)] font-normal">
              · {ownershipLabel(scenario.is_system).toLowerCase()}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-[var(--muted)]">Данные</dt>
          <dd className="mt-0.5 font-medium">
            {scenario.dataset_name ||
              (scenario.problem_type === "zdt" ? "Не требуются" : "Файл не загружен")}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-[var(--muted)] mb-1">Критерии и направления</dt>
          <dd className="flex flex-wrap gap-2">
            {objs.slice(0, 2).map((name, i) => (
              <span key={`${name}-${i}`} className="badge-type">
                {i + 1}. {name}: {directionLabel(maxFlags[i] ?? false)}
              </span>
            ))}
          </dd>
          {scenario.problem_type === "portfolio" && (
            <p className="mt-2 text-xs text-[var(--muted)]">
              У портфеля смысл осей фиксирован: 1 — доходность (max), 2 — риск (min).
              Подписи можно менять, формулы — нет.
            </p>
          )}
        </div>
        {scenario.problem_type === "zdt" && (
          <div>
            <dt className="text-[var(--muted)]">Вариант / переменные</dt>
            <dd className="mt-0.5 font-medium">
              {String(scenario.config.variant || "zdt1").toUpperCase()}
              {nVar ? ` · ${nVar} переменных` : ""}
            </dd>
          </div>
        )}
        {scenario.problem_type === "portfolio" && (
          <div>
            <dt className="text-[var(--muted)]">Ограничения</dt>
            <dd className="mt-0.5 font-medium">Доли ≥ 0, сумма долей = 1</dd>
          </div>
        )}
        {(scenario.problem_type === "linear_mo" ||
          scenario.problem_type === "custom") && (
          <div>
            <dt className="text-[var(--muted)]">Переменные</dt>
            <dd className="mt-0.5 font-medium">
              {nVar ? `${nVar} шт.` : "По CSV коэффициентов"}
              {scenario.config.simplex ? " · сумма = 1" : ""}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
