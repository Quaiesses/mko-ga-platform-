"use client";

import { useEffect, useMemo, useState } from "react";
import { ExportMenu } from "../../components/ExportMenu";
import { ParetoChart } from "../../components/ParetoChart";
import { api } from "../../lib/api";
import { exportNodePng } from "../../lib/export";
import { algorithmLabel } from "../../lib/labels";
import type { GAParams, Run } from "../../lib/types";

function runLabel(r: Run) {
  return `${r.scenario_name} · ${algorithmLabel[r.algorithm]} · ${new Date(
    r.created_at
  ).toLocaleString("ru-RU")}`;
}

function crossoverName(p: GAParams) {
  return p.crossover_type === "blend" ? "BLX" : "SBX";
}

function mutationName(p: GAParams) {
  return p.mutation_type === "gaussian" ? "гаусс." : "полином.";
}

function ParamsList({
  params,
  algorithm,
}: {
  params: GAParams;
  algorithm: Run["algorithm"];
}) {
  if (algorithm === "simplex") {
    return (
      <ul className="mt-2 space-y-0.5 text-sm text-[var(--muted)] border-t border-[var(--line)] pt-2">
        <li>ε-сетка: {params.population_size} точек</li>
        <li>метод: симплекс (linprog)</li>
      </ul>
    );
  }
  return (
    <ul className="mt-2 space-y-0.5 text-sm text-[var(--muted)] border-t border-[var(--line)] pt-2">
      <li>
        N={params.population_size}, G={params.generations}
      </li>
      <li>
        pc={params.crossover_prob}, pm={params.mutation_prob}
      </li>
      <li>
        {crossoverName(params)}
        {params.crossover_type === "blend"
          ? ` (α=${params.blend_alpha})`
          : ` (η=${params.crossover_eta})`}
        {" · "}
        {mutationName(params)}
        {params.mutation_type === "gaussian"
          ? ` (σ=${params.mutation_sigma})`
          : ` (η=${params.mutation_eta})`}
      </li>
      <li>seed={params.seed ?? "—"}</li>
    </ul>
  );
}

export default function ComparePage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [runA, setRunA] = useState<Run | null>(null);
  const [runB, setRunB] = useState<Run | null>(null);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listRuns().then(setRuns).catch(() => undefined);
  }, []);

  const runById = useMemo(() => {
    const m = new Map<string, Run>();
    for (const r of runs) m.set(r.id, r);
    return m;
  }, [runs]);

  const selectedA = runById.get(a) || null;
  const selectedB = runById.get(b) || null;

  const optionsB = useMemo(() => {
    if (!selectedA) return runs;
    return runs.filter(
      (r) => r.id !== selectedA.id && r.scenario_id === selectedA.scenario_id
    );
  }, [runs, selectedA]);

  const optionsA = useMemo(() => {
    if (!selectedB) return runs;
    return runs.filter(
      (r) => r.id !== selectedB.id && r.scenario_id === selectedB.scenario_id
    );
  }, [runs, selectedB]);

  function pickA(id: string) {
    setA(id);
    setRunA(null);
    setRunB(null);
    setSummary(null);
    const next = runById.get(id);
    if (next && b) {
      const other = runById.get(b);
      if (!other || other.scenario_id !== next.scenario_id || other.id === id) {
        setB("");
      }
    }
  }

  function pickB(id: string) {
    setB(id);
    setRunA(null);
    setRunB(null);
    setSummary(null);
    const next = runById.get(id);
    if (next && a) {
      const other = runById.get(a);
      if (!other || other.scenario_id !== next.scenario_id || other.id === id) {
        setA("");
      }
    }
  }

  async function compare() {
    if (!selectedA || !selectedB) return;
    if (selectedA.scenario_id !== selectedB.scenario_id) {
      setError("Сравнивать можно только прогоны одного сценария");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await api.compare(a, b);
      setRunA(res.run_a);
      setRunB(res.run_b);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сравнения");
    } finally {
      setBusy(false);
    }
  }

  async function exportComparePng() {
    await exportNodePng(
      document.querySelector("#compare-pareto-chart") as HTMLElement | null,
      "compare_pareto.png"
    );
  }

  const sizeA = runA ? Number(summary?.pareto_size_a ?? runA.metrics.pareto_size) || 0 : 0;
  const sizeB = runB ? Number(summary?.pareto_size_b ?? runB.metrics.pareto_size) || 0 : 0;
  const morePoints =
    runA && runB
      ? sizeA === sizeB
        ? "Одинаково"
        : sizeA > sizeB
          ? algorithmLabel[runA.algorithm]
          : algorithmLabel[runB.algorithm]
      : null;
  const faster =
    runA && runB
      ? runA.duration_ms === runB.duration_ms
        ? "Одинаково"
        : runA.duration_ms < runB.duration_ms
          ? algorithmLabel[runA.algorithm]
          : algorithmLabel[runB.algorithm]
      : null;

  const canCompare =
    !!a && !!b && a !== b && selectedA?.scenario_id === selectedB?.scenario_id;

  return (
    <div>
      <div className="section">
        <h1 className="font-display text-3xl">Сравнение прогонов</h1>
        <p className="section-desc !mb-0">
          Один сценарий. Для линейной задачи удобно сравнить симплекс (точный) и
          NSGA-II/VEGA (приближённый).
        </p>
      </div>

      <div className="panel grid gap-3 md:grid-cols-3 mb-5">
        <div>
          <div className="label-row">Прогон A</div>
          <select className="field" value={a} onChange={(e) => pickA(e.target.value)}>
            <option value="">Выберите…</option>
            {(selectedB ? optionsA : runs).map((r) => (
              <option key={r.id} value={r.id}>
                {runLabel(r)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className="label-row">Прогон B</div>
          <select className="field" value={b} onChange={(e) => pickB(e.target.value)}>
            <option value="">Выберите…</option>
            {(selectedA ? optionsB : runs).map((r) => (
              <option key={r.id} value={r.id}>
                {runLabel(r)}
              </option>
            ))}
          </select>
          {selectedA && !optionsB.length && (
            <p className="mt-1 text-xs text-[var(--muted)]">
              Нет других прогонов этого сценария
            </p>
          )}
        </div>
        <div className="flex items-end">
          <button
            className="btn"
            type="button"
            disabled={!canCompare || busy}
            onClick={compare}
          >
            {busy ? "Сравниваем…" : "Сравнить"}
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-[var(--danger)] mb-4">{error}</p>}

      {runA && runB && (
        <div className="space-y-4 fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg">Фронты на одном графике</h2>
            <button className="btn-ghost" type="button" onClick={exportComparePng}>
              PNG сравнения
            </button>
          </div>
          <ParetoChart
            chartId="compare-pareto-chart"
            xLabel={runA.objective_names[0] || "f1"}
            yLabel={runA.objective_names[1] || "f2"}
            series={[
              {
                name: `A · ${algorithmLabel[runA.algorithm]}`,
                points: runA.pareto || [],
                color: "var(--compare-a)",
                shape: "circle",
              },
              {
                name: `B · ${algorithmLabel[runB.algorithm]}`,
                points: runB.pareto || [],
                color: "var(--compare-b)",
                shape: "diamond",
              },
            ]}
          />
          <p className="text-xs text-[var(--muted)]">
            Недоминируемые решения каждого прогона.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="panel">
              <h3 className="font-medium mb-2 flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: "var(--compare-a)" }}
                />
                Прогон A · {algorithmLabel[runA.algorithm]}
              </h3>
              <ul className="text-sm space-y-1 text-[var(--muted)]">
                <li>Сценарий: {runA.scenario_name}</li>
                <li>Точек Парето: {sizeA}</li>
                <li>Время: {runA.duration_ms} мс</li>
              </ul>
              <ParamsList params={runA.params} algorithm={runA.algorithm} />
              <div className="mt-3">
                <ExportMenu run={runA} chartSelector={null} />
              </div>
            </div>
            <div className="panel">
              <h3 className="font-medium mb-2 flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rotate-45"
                  style={{ background: "var(--compare-b)" }}
                />
                Прогон B · {algorithmLabel[runB.algorithm]}
              </h3>
              <ul className="text-sm space-y-1 text-[var(--muted)]">
                <li>Сценарий: {runB.scenario_name}</li>
                <li>Точек Парето: {sizeB}</li>
                <li>Время: {runB.duration_ms} мс</li>
              </ul>
              <ParamsList params={runB.params} algorithm={runB.algorithm} />
              <div className="mt-3">
                <ExportMenu run={runB} chartSelector={null} />
              </div>
            </div>
          </div>

          <div className="panel">
            <h3 className="font-display text-lg mb-3">Сводка</h3>
            <dl className="grid gap-2 sm:grid-cols-2 text-sm">
              <div className="flex justify-between gap-3 border-b border-[var(--line)] py-1.5">
                <dt className="text-[var(--muted)]">Сценарий</dt>
                <dd className="font-medium text-right">{runA.scenario_name}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[var(--line)] py-1.5">
                <dt className="text-[var(--muted)]">Параметры ГА</dt>
                <dd className="font-medium text-right">
                  {summary?.params_differ ? "Различаются" : "Одинаковые"}
                </dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[var(--line)] py-1.5">
                <dt className="text-[var(--muted)]">Больше точек Парето</dt>
                <dd className="font-medium text-right">{morePoints}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[var(--line)] py-1.5">
                <dt className="text-[var(--muted)]">Точек A / B</dt>
                <dd className="font-medium text-right">
                  {sizeA} / {sizeB}
                </dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[var(--line)] py-1.5">
                <dt className="text-[var(--muted)]">Быстрее</dt>
                <dd className="font-medium text-right">{faster}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[var(--line)] py-1.5">
                <dt className="text-[var(--muted)]">Время A / B</dt>
                <dd className="font-medium text-right">
                  {runA.duration_ms} / {runB.duration_ms} мс
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
