"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BusyOverlay } from "../../../components/BusyOverlay";
import { CsvFormatHint } from "../../../components/CsvFormatHint";
import { CsvUploadHint } from "../../../components/CsvUploadHint";
import { ParamField } from "../../../components/ParamField";
import { MAX_CSV_BYTES } from "../../../lib/limits";
import { ScenarioSummary } from "../../../components/ScenarioSummary";
import { api } from "../../../lib/api";
import { useAuth } from "../../../lib/auth";
import {
  algorithmLabel,
  ownershipLabel,
  paramHints,
  problemTypeLabel,
  selectionHint,
} from "../../../lib/labels";
import type {
  Algorithm,
  CrossoverType,
  GAParams,
  MutationType,
  Scenario,
} from "../../../lib/types";

const defaultParams: GAParams = {
  population_size: 60,
  generations: 80,
  crossover_prob: 0.9,
  mutation_prob: 0.15,
  mutation_eta: 20,
  crossover_eta: 20,
  crossover_type: "sbx",
  mutation_type: "polynomial",
  blend_alpha: 0.5,
  mutation_sigma: 0.1,
  seed: 42,
};

function namesFrom(config: Record<string, unknown>): [string, string] {
  const n = config.objective_names;
  if (Array.isArray(n) && n.length >= 2) {
    return [String(n[0]), String(n[1])];
  }
  return ["Критерий 1", "Критерий 2"];
}

function maxFrom(scenario: Scenario): [boolean, boolean] {
  const m = scenario.config.maximize;
  if (Array.isArray(m) && m.length >= 2) {
    return [Boolean(m[0]), Boolean(m[1])];
  }
  if (scenario.problem_type === "zdt") return [false, false];
  return [true, false];
}

export default function ScenarioDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [params, setParams] = useState<GAParams>(defaultParams);
  const [algorithm, setAlgorithm] = useState<Algorithm>("nsga2");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [editing, setEditing] = useState(false);

  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [obj1, setObj1] = useState("");
  const [obj2, setObj2] = useState("");
  const [max1, setMax1] = useState(true);
  const [max2, setMax2] = useState(false);
  const [nVar, setNVar] = useState(5);
  const [lowBound, setLowBound] = useState(0);
  const [highBound, setHighBound] = useState(1);
  const [simplex, setSimplex] = useState(false);
  const [zdtVariant, setZdtVariant] = useState("zdt1");

  const canEdit =
    !!scenario && (!scenario.is_system || (!!user?.is_admin && scenario.is_system));
  const canEditData =
    !!scenario &&
    scenario.problem_type !== "zdt" &&
    (!scenario.is_system || !!user?.is_admin);
  const directionsLocked =
    !!scenario &&
    (scenario.problem_type === "portfolio" || scenario.problem_type === "zdt");

  function hydrateEdit(s: Scenario) {
    setEditName(s.name);
    setEditDesc(s.description || "");
    const [a, b] = namesFrom(s.config);
    setObj1(a);
    setObj2(b);
    const [m1, m2] = maxFrom(s);
    setMax1(m1);
    setMax2(m2);
    const low = Array.isArray(s.config.low) ? (s.config.low as number[]) : [];
    setNVar(
      low.length ||
        (typeof s.config.n_var === "number" ? s.config.n_var : 5)
    );
    setLowBound(low.length ? Number(low[0]) : 0);
    const high = Array.isArray(s.config.high) ? (s.config.high as number[]) : [];
    setHighBound(high.length ? Number(high[0]) : 1);
    setSimplex(Boolean(s.config.simplex));
    setZdtVariant(String(s.config.variant || "zdt1"));
  }

  useEffect(() => {
    const wantEdit =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("edit") === "1";
    api
      .getScenario(id)
      .then((s) => {
        setScenario(s);
        setParams({ ...defaultParams, ...s.default_ga_params });
        hydrateEdit(s);
        if (wantEdit && (!s.is_system || user?.is_admin)) {
          setEditing(true);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Ошибка"));
  }, [id, user?.is_admin]);

  async function upload() {
    if (!file || !scenario) return;
    if (file.size > MAX_CSV_BYTES) {
      setError(`CSV больше ${MAX_CSV_BYTES.toLocaleString("ru-RU")} байт`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const s =
        scenario.is_system && user?.is_admin
          ? await api.adminUploadSystemDataset(scenario.id, file)
          : await api.uploadDataset(scenario.id, file);
      setScenario(s);
      setFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки");
    } finally {
      setBusy(false);
    }
  }

  function buildConfigPatch(): Record<string, unknown> {
    if (!scenario) return {};
    if (scenario.problem_type === "zdt") {
      return {
        variant: zdtVariant,
        n_var: Math.max(2, Math.min(50, nVar)),
        objective_names: ["f1", "f2"],
        maximize: [false, false],
      };
    }
    if (scenario.problem_type === "portfolio") {
      return {
        ...scenario.config,
        objective_names: [obj1 || "Доходность", obj2 || "Риск"],
        maximize: [true, false],
      };
    }
    const n = Math.max(2, Math.min(100, nVar));
    return {
      ...scenario.config,
      objective_names: [obj1 || "Цель 1", obj2 || "Цель 2"],
      maximize: [max1, max2],
      low: Array.from({ length: n }, () => lowBound),
      high: Array.from({ length: n }, () => highBound),
      simplex,
      variable_names: Array.from({ length: n }, (_, i) => `x${i + 1}`),
    };
  }

  async function saveEdits() {
    if (!scenario) return;
    setBusy(true);
    setError("");
    try {
      const body = {
        name: editName,
        description: editDesc,
        config: buildConfigPatch(),
        default_ga_params: params,
      };
      const s =
        scenario.is_system && user?.is_admin
          ? await api.adminUpdateSystemScenario(scenario.id, body)
          : await api.updateScenario(scenario.id, body);
      setScenario(s);
      hydrateEdit(s);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось сохранить");
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    if (!scenario) return;
    setBusy(true);
    setError("");
    try {
      const result = await api.optimize(scenario.id, algorithm, params);
      router.push(`/runs/${result.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка оптимизации");
      setBusy(false);
    }
  }

  if (!scenario && !error) {
    return <p className="text-[var(--muted)]">Загрузка сценария…</p>;
  }
  if (!scenario) return <p className="text-[var(--danger)]">{error}</p>;

  return (
    <div>
      {busy && <BusyOverlay />}
      <div className="section flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/scenarios" className="text-sm text-[var(--accent)] hover:underline">
            ← К списку
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="font-display text-3xl">{scenario.name}</h1>
            <span className={scenario.is_system ? "badge-example" : "badge-mine"}>
              {ownershipLabel(scenario.is_system)}
            </span>
            <span className="text-sm text-[var(--muted)]">
              {problemTypeLabel[scenario.problem_type]}
            </span>
          </div>
          {scenario.is_system && (
            <p className="mt-2 text-sm text-[var(--muted)]">
              Системный сценарий доступен всем пользователям. Для изменений создайте
              редактируемую копию.
            </p>
          )}
        </div>
        {canEdit && !editing && (
          <button
            className="btn-ghost"
            type="button"
            onClick={() => {
              hydrateEdit(scenario);
              setEditing(true);
            }}
          >
            Редактировать
          </button>
        )}
      </div>

      <div className="space-y-4">
        {!editing && <ScenarioSummary scenario={scenario} />}

        {editing && canEdit && (
          <div className="panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg">
                {scenario.is_system
                  ? "Редактирование системного сценария"
                  : "Редактирование сценария"}
              </h2>
              <button
                className="text-sm text-[var(--muted)] hover:underline"
                type="button"
                onClick={() => {
                  hydrateEdit(scenario);
                  setEditing(false);
                }}
              >
                Отмена
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <div className="label-row">Название</div>
                <input
                  className="field"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <div className="label-row">Описание</div>
                <textarea
                  className="field"
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                />
              </div>

              {scenario.problem_type === "zdt" ? (
                <>
                  <div>
                    <div className="label-row">Вариант</div>
                    <select
                      className="field"
                      value={zdtVariant}
                      onChange={(e) => setZdtVariant(e.target.value)}
                    >
                      <option value="zdt1">ZDT1</option>
                      <option value="zdt2">ZDT2</option>
                    </select>
                  </div>
                  <div>
                    <div className="label-row">Число переменных</div>
                    <input
                      className="field"
                      type="number"
                      min={2}
                      max={50}
                      value={nVar}
                      onChange={(e) => setNVar(Number(e.target.value))}
                    />
                  </div>
                  <p className="md:col-span-2 text-sm text-[var(--muted)]">
                    Оба критерия минимизируются (f1, f2).
                  </p>
                </>
              ) : (
                <>
                  <div>
                    <div className="label-row">Критерий 1 (ось X)</div>
                    <input
                      className="field"
                      value={obj1}
                      onChange={(e) => setObj1(e.target.value)}
                    />
                    {directionsLocked ? (
                      <p className="mt-1.5 text-xs text-[var(--muted)]">
                        Направление: <strong>максимум</strong>
                      </p>
                    ) : (
                      <select
                        className="field mt-2"
                        value={max1 ? "max" : "min"}
                        onChange={(e) => setMax1(e.target.value === "max")}
                      >
                        <option value="max">Максимизировать</option>
                        <option value="min">Минимизировать</option>
                      </select>
                    )}
                  </div>
                  <div>
                    <div className="label-row">Критерий 2 (ось Y)</div>
                    <input
                      className="field"
                      value={obj2}
                      onChange={(e) => setObj2(e.target.value)}
                    />
                    {directionsLocked ? (
                      <p className="mt-1.5 text-xs text-[var(--muted)]">
                        Направление: <strong>минимум</strong>
                      </p>
                    ) : (
                      <select
                        className="field mt-2"
                        value={max2 ? "max" : "min"}
                        onChange={(e) => setMax2(e.target.value === "max")}
                      >
                        <option value="max">Максимизировать</option>
                        <option value="min">Минимизировать</option>
                      </select>
                    )}
                  </div>
                </>
              )}

              {(scenario.problem_type === "linear_mo" ||
                scenario.problem_type === "custom") && (
                <>
                  <div>
                    <div className="label-row">Число переменных</div>
                    <input
                      className="field"
                      type="number"
                      min={2}
                      max={100}
                      value={nVar}
                      onChange={(e) => setNVar(Number(e.target.value))}
                    />
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Совпадает с числом столбцов в CSV (кроме name).
                    </p>
                  </div>
                  <div>
                    <div className="label-row">Сумма = 1</div>
                    <select
                      className="field"
                      value={simplex ? "yes" : "no"}
                      onChange={(e) => setSimplex(e.target.value === "yes")}
                    >
                      <option value="no">Нет</option>
                      <option value="yes">Да</option>
                    </select>
                  </div>
                  <div>
                    <div className="label-row">Нижняя граница</div>
                    <input
                      className="field"
                      type="number"
                      step="0.01"
                      value={lowBound}
                      onChange={(e) => setLowBound(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <div className="label-row">Верхняя граница</div>
                    <input
                      className="field"
                      type="number"
                      step="0.01"
                      value={highBound}
                      onChange={(e) => setHighBound(Number(e.target.value))}
                    />
                  </div>
                </>
              )}

              {scenario.problem_type === "portfolio" && (
                <p className="md:col-span-2 text-sm text-[var(--muted)]">
                  Подписи можно менять; формулы портфеля (max доходность / min риск) —
                  нет.
                </p>
              )}
            </div>

            {canEditData && (
              <div className="border-t border-[var(--line)] pt-4 space-y-3">
                <h3 className="font-medium">Данные CSV</h3>
                <p className="text-sm text-[var(--muted)]">
                  {scenario.dataset_name
                    ? `Сейчас: ${scenario.dataset_name}. Можно заменить файл.`
                    : "Файл ещё не загружен."}
                </p>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                <CsvUploadHint />
                {file && (
                  <button className="btn-ghost" type="button" disabled={busy} onClick={upload}>
                    Загрузить выбранный файл
                  </button>
                )}
                <CsvFormatHint problemType={scenario.problem_type} />
              </div>
            )}

            <div className="border-t border-[var(--line)] pt-4">
              <p className="text-sm text-[var(--muted)] mb-3">
                Текущие параметры ГА ниже сохранятся как значения по умолчанию для
                этого сценария.
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="btn" type="button" disabled={busy} onClick={saveEdits}>
                  Сохранить изменения
                </button>
                <button
                  className="btn-ghost"
                  type="button"
                  onClick={() => {
                    hydrateEdit(scenario);
                    setEditing(false);
                    setFile(null);
                  }}
                >
                  Отмена
                </button>
              </div>
            </div>
          </div>
        )}

        {!editing && canEditData && (
          <div className="panel space-y-3">
            <h2 className="font-display text-lg">Данные CSV</h2>
            <p className="text-sm text-[var(--muted)]">
              {scenario.dataset_name
                ? `Сейчас: ${scenario.dataset_name}`
                : "Файл не загружен — нужен для запуска."}
            </p>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <CsvUploadHint />
            <div>
              <button className="btn" type="button" disabled={!file || busy} onClick={upload}>
                Загрузить файл
              </button>
            </div>
            <CsvFormatHint problemType={scenario.problem_type} />
          </div>
        )}

        <div className="panel space-y-4">
          <div>
            <h2 className="font-display text-lg">Параметры запуска</h2>
            <p className="text-sm text-[var(--muted)]">
              Настройте алгоритм и запустите поиск множества Парето.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {namesFrom(scenario.config).map((name, i) => {
                const [m1, m2] = maxFrom(scenario);
                const m = i === 0 ? m1 : m2;
                return (
                  <span key={`${name}-${i}`} className="badge-type">
                    {i + 1}. {name}: {m ? "максимум" : "минимум"}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <ParamField label="Алгоритм" hint={paramHints.algorithm}>
              <select
                className="field"
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as Algorithm)}
              >
                <option value="nsga2">{algorithmLabel.nsga2}</option>
                <option value="vega">{algorithmLabel.vega}</option>
                {(scenario.problem_type === "linear_mo" ||
                  scenario.problem_type === "custom") && (
                  <option value="simplex">{algorithmLabel.simplex}</option>
                )}
              </select>
            </ParamField>
            <div className="md:col-span-2 flex items-end">
              <p className="text-sm text-[var(--muted)] pb-2">{selectionHint[algorithm]}</p>
            </div>

            <ParamField
              label={algorithm === "simplex" ? "Точки сетки ε" : "Популяция"}
              hint={paramHints.population_size}
            >
              <input
                className="field"
                type="number"
                value={params.population_size}
                onChange={(e) =>
                  setParams((p) => ({ ...p, population_size: Number(e.target.value) }))
                }
              />
            </ParamField>
            {algorithm !== "simplex" && (
              <ParamField label="Поколения" hint={paramHints.generations}>
                <input
                  className="field"
                  type="number"
                  value={params.generations}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, generations: Number(e.target.value) }))
                  }
                />
              </ParamField>
            )}
            {algorithm !== "simplex" && (
              <ParamField label="Seed" hint={paramHints.seed}>
                <input
                  className="field"
                  type="number"
                  value={params.seed ?? 0}
                  onChange={(e) =>
                    setParams((p) => ({
                      ...p,
                      seed: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                />
              </ParamField>
            )}
            {algorithm !== "simplex" && (
              <>
                <ParamField label="Вероятность кроссовера" hint={paramHints.crossover_prob}>
                  <input
                    className="field"
                    type="number"
                    step="0.01"
                    min={0}
                    max={1}
                    value={params.crossover_prob}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, crossover_prob: Number(e.target.value) }))
                    }
                  />
                </ParamField>
                <ParamField label="Вероятность мутации" hint={paramHints.mutation_prob}>
                  <input
                    className="field"
                    type="number"
                    step="0.01"
                    min={0}
                    max={1}
                    value={params.mutation_prob}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, mutation_prob: Number(e.target.value) }))
                    }
                  />
                </ParamField>
              </>
            )}
          </div>

          {algorithm !== "simplex" && (
          <div className="pt-1">
            <button
              type="button"
              className="text-sm text-[var(--accent)] hover:underline"
              onClick={() => setAdvanced((v) => !v)}
            >
              {advanced ? "Скрыть дополнительные параметры" : "Дополнительные параметры"}
            </button>
          </div>
          )}

          {algorithm !== "simplex" && advanced && (
            <div className="grid gap-3 md:grid-cols-2">
              <ParamField label="Тип кроссовера" hint={paramHints.crossover_type}>
                <select
                  className="field"
                  value={params.crossover_type}
                  onChange={(e) =>
                    setParams((p) => ({
                      ...p,
                      crossover_type: e.target.value as CrossoverType,
                    }))
                  }
                >
                  <option value="sbx">SBX</option>
                  <option value="blend">BLX-α</option>
                </select>
              </ParamField>
              <ParamField label="Тип мутации" hint={paramHints.mutation_type}>
                <select
                  className="field"
                  value={params.mutation_type}
                  onChange={(e) =>
                    setParams((p) => ({
                      ...p,
                      mutation_type: e.target.value as MutationType,
                    }))
                  }
                >
                  <option value="polynomial">Полиномиальная</option>
                  <option value="gaussian">Гауссова</option>
                </select>
              </ParamField>
              {params.crossover_type === "sbx" ? (
                <ParamField label="η кроссовера (SBX)" hint={paramHints.crossover_eta}>
                  <input
                    className="field"
                    type="number"
                    value={params.crossover_eta}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, crossover_eta: Number(e.target.value) }))
                    }
                  />
                </ParamField>
              ) : (
                <ParamField label="α (BLX)" hint={paramHints.blend_alpha}>
                  <input
                    className="field"
                    type="number"
                    step="0.05"
                    value={params.blend_alpha}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, blend_alpha: Number(e.target.value) }))
                    }
                  />
                </ParamField>
              )}
              {params.mutation_type === "polynomial" ? (
                <ParamField label="η мутации" hint={paramHints.mutation_eta}>
                  <input
                    className="field"
                    type="number"
                    value={params.mutation_eta}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, mutation_eta: Number(e.target.value) }))
                    }
                  />
                </ParamField>
              ) : (
                <ParamField label="σ мутации" hint={paramHints.mutation_sigma}>
                  <input
                    className="field"
                    type="number"
                    step="0.01"
                    value={params.mutation_sigma}
                    onChange={(e) =>
                      setParams((p) => ({
                        ...p,
                        mutation_sigma: Number(e.target.value),
                      }))
                    }
                  />
                </ParamField>
              )}
            </div>
          )}

          {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

          <div className="pt-3 flex flex-wrap gap-2">
            <button className="btn" type="button" disabled={busy} onClick={run}>
              Запустить оптимизацию
            </button>
            {canEdit && !editing && (
              <button
                className="btn-ghost"
                type="button"
                disabled={busy}
                onClick={saveEdits}
                title="Сохранить текущие параметры ГА как значения по умолчанию"
              >
                Сохранить GA по умолчанию
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
