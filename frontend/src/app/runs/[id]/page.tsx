"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ConvergenceChart } from "../../../components/ConvergenceChart";
import { ExportMenu } from "../../../components/ExportMenu";
import { ParetoChart } from "../../../components/ParetoChart";
import { WeightsChart } from "../../../components/WeightsChart";
import { api } from "../../../lib/api";
import { algorithmLabel } from "../../../lib/labels";
import type { ConvergenceHistoryPoint, Run } from "../../../lib/types";

export default function RunPage() {
  const { id } = useParams<{ id: string }>();
  const [run, setRun] = useState<Run | null>(null);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .getRun(id)
      .then((r) => {
        setRun(r);
        setSelected(0);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Ошибка"));
  }, [id]);

  const history = useMemo(() => {
    const h = run?.metrics?.history;
    return Array.isArray(h) ? (h as ConvergenceHistoryPoint[]) : [];
  }, [run]);

  if (error) return <p className="text-[var(--danger)]">{error}</p>;
  if (!run) return <p className="text-[var(--muted)]">Загрузка результата…</p>;

  const pareto = run.pareto || [];
  const point = pareto[selected];
  const isExact = run.algorithm === "simplex";
  const gridPoints =
    typeof run.metrics?.grid_points === "number"
      ? run.metrics.grid_points
      : run.params.population_size;
  const looksLikeWeights =
    point != null &&
    Math.abs(point.x.reduce((a, b) => a + b, 0) - 1) < 0.05 &&
    point.x.every((v) => v >= -1e-6);

  return (
    <div className="fade-in space-y-5">
      <div className="section flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/history" className="text-sm text-[var(--accent)] hover:underline">
            ← История
          </Link>
          <h1 className="font-display text-3xl mt-2">Результат прогона</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            {run.scenario_name} · {algorithmLabel[run.algorithm]} ·{" "}
            {(run.duration_ms / 1000).toFixed(2)} с ·{" "}
            {isExact ? `скаляризаций: ${gridPoints},` : ""} фронт: {pareto.length}{" "}
            точек
          </p>
        </div>
        <ExportMenu run={run} />
      </div>

      {isExact && (
        <p className="text-sm text-[var(--muted)] leading-relaxed panel">
          Точный метод для линейной задачи: каждая точка — оптимум ЛП
          (симплекс / HiGHS) при своём ε по второму критерию. Сравнивайте с
          NSGA-II или VEGA на том же сценарии на странице «Сравнение».
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="panel">
          <p className="text-xs text-[var(--muted)]">Алгоритм</p>
          <p className="font-medium mt-1">{algorithmLabel[run.algorithm]}</p>
        </div>
        <div className="panel">
          <p className="text-xs text-[var(--muted)]">
            {isExact ? "Точки сетки ε" : "Популяция / поколения"}
          </p>
          <p className="font-medium mt-1">
            {isExact
              ? gridPoints
              : `${run.params.population_size} / ${run.params.generations}`}
          </p>
        </div>
        <div className="panel">
          <p className="text-xs text-[var(--muted)]">
            {isExact ? "Точек на фронте" : "Недоминируемых"}
          </p>
          <p className="font-medium mt-1">{pareto.length}</p>
        </div>
        <div className="panel">
          <p className="text-xs text-[var(--muted)]">Время</p>
          <p className="font-medium mt-1">{run.duration_ms} мс</p>
        </div>
      </div>

      <div>
        <h2 className="font-display text-lg mb-1">
          {isExact ? "Точный фронт (симплекс, ε-сетка)" : "Фронт Парето"}
        </h2>
        <p className="text-xs text-[var(--muted)] mb-2">
          {isExact
            ? "Каждая точка — точный оптимум одной линейной скаляризации."
            : "Только недоминируемые решения (не вся популяция)."}
        </p>
        <ParetoChart
          xLabel={run.objective_names[0] || "f1"}
          yLabel={run.objective_names[1] || "f2"}
          selectedIndex={selected}
          onSelectIndex={setSelected}
          series={[
            {
              name: algorithmLabel[run.algorithm],
              points: pareto,
              color: "var(--accent)",
            },
          ]}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="panel overflow-auto">
          <h2 className="font-display text-lg mb-2">Точки Парето</h2>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                <th className="py-1.5 pr-2">#</th>
                <th className="py-1.5 pr-2">{run.objective_names[0]}</th>
                <th className="py-1.5">{run.objective_names[1]}</th>
              </tr>
            </thead>
            <tbody>
              {pareto.map((p, i) => (
                <tr
                  key={i}
                  className={`cursor-pointer border-b border-[var(--line)] ${
                    i === selected ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--bg)]"
                  }`}
                  onClick={() => setSelected(i)}
                >
                  <td className="py-1.5 pr-2">{i + 1}</td>
                  <td className="py-1.5 pr-2 font-mono text-xs">{p.objectives[0].toFixed(6)}</td>
                  <td className="py-1.5 font-mono text-xs">{p.objectives[1].toFixed(6)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel">
          <h2 className="font-display text-lg mb-2">Состав решения</h2>
          {!point ? (
            <p className="text-sm text-[var(--muted)]">Нет точек</p>
          ) : (
            <>
              <ul className="mb-4 max-h-40 space-y-1 overflow-auto text-sm">
                {point.x.map((v, i) => (
                  <li
                    key={i}
                    className="flex justify-between gap-3 border-b border-[var(--line)] py-1"
                  >
                    <span className="text-[var(--muted)]">
                      {run.variable_names[i] || `x${i + 1}`}
                    </span>
                    <span className="font-mono text-xs">
                      {looksLikeWeights ? `${(v * 100).toFixed(2)}%` : v.toFixed(6)}
                    </span>
                  </li>
                ))}
              </ul>
              <WeightsChart
                names={run.variable_names.map((n, i) => n || `x${i + 1}`)}
                values={point.x}
                asPercent={looksLikeWeights}
              />
            </>
          )}
        </div>
      </div>

      {!isExact && (
        <div className="panel">
          <h2 className="font-display text-lg mb-2">Сходимость по поколениям</h2>
          <p className="text-sm text-[var(--muted)] mb-3">
            Размер текущего недоминируемого множества в популяции.
          </p>
          <ConvergenceChart history={history} />
        </div>
      )}

      <div className="panel">
        <h2 className="font-display text-lg mb-2">Параметры прогона</h2>
        {isExact ? (
          <dl className="grid gap-2 sm:grid-cols-3 text-sm">
            <div>
              <dt className="text-[var(--muted)]">Метод</dt>
              <dd>ε-ограничение + симплекс</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Точки сетки ε</dt>
              <dd>{gridPoints}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Решатель</dt>
              <dd>linprog / HiGHS</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Решено скаляризаций</dt>
              <dd>
                {typeof run.metrics?.solved_points === "number"
                  ? run.metrics.solved_points
                  : "—"}
              </dd>
            </div>
          </dl>
        ) : (
          <dl className="grid gap-2 sm:grid-cols-3 text-sm">
            <div>
              <dt className="text-[var(--muted)]">P(кроссовер)</dt>
              <dd>{run.params.crossover_prob}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">P(мутация)</dt>
              <dd>{run.params.mutation_prob}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">Seed</dt>
              <dd>{run.params.seed ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">η кроссовера</dt>
              <dd>{run.params.crossover_eta}</dd>
            </div>
            <div>
              <dt className="text-[var(--muted)]">η мутации</dt>
              <dd>{run.params.mutation_eta}</dd>
            </div>
          </dl>
        )}
      </div>
    </div>
  );
}
