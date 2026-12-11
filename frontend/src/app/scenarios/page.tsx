"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { CsvFormatHint } from "../../components/CsvFormatHint";
import { CsvUploadHint } from "../../components/CsvUploadHint";
import { MAX_CSV_BYTES } from "../../lib/limits";
import { ownershipLabel, problemTypeHint, problemTypeLabel } from "../../lib/labels";
import type { ProblemType, Scenario } from "../../lib/types";

export default function ScenariosPage() {
  const [items, setItems] = useState<Scenario[]>([]);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [problemType, setProblemType] = useState<ProblemType>("portfolio");
  const [obj1, setObj1] = useState("Доходность");
  const [obj2, setObj2] = useState("Риск");
  const [max1, setMax1] = useState(true);
  const [max2, setMax2] = useState(false);
  const [zdtVariant, setZdtVariant] = useState("zdt1");
  const [nVar, setNVar] = useState(5);
  const [lowBound, setLowBound] = useState(0);
  const [highBound, setHighBound] = useState(1);
  const [simplex, setSimplex] = useState(false);
  const [createFile, setCreateFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setItems(await api.listScenarios());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки");
    }
  }

  useEffect(() => {
    load();
  }, []);

  function resetCreate() {
    setShowCreate(false);
    setStep(1);
    setName("");
    setDescription("");
    setProblemType("portfolio");
    setObj1("Доходность");
    setObj2("Риск");
    setMax1(true);
    setMax2(false);
    setZdtVariant("zdt1");
    setNVar(5);
    setLowBound(0);
    setHighBound(1);
    setSimplex(false);
    setCreateFile(null);
  }

  function applyTypeDefaults(t: ProblemType) {
    setProblemType(t);
    if (t === "portfolio") {
      setObj1("Доходность");
      setObj2("Риск");
      setMax1(true);
      setMax2(false);
    } else if (t === "linear_mo") {
      setObj1("Прибыль");
      setObj2("Затраты");
      setMax1(true);
      setMax2(false);
      setNVar(5);
      setSimplex(true);
      setLowBound(0);
      setHighBound(1);
    } else if (t === "custom") {
      setObj1("Прибыль");
      setObj2("Выбросы");
      setMax1(true);
      setMax2(false);
      setNVar(80);
      setSimplex(false);
      setLowBound(0);
      setHighBound(1);
    } else if (t === "zdt") {
      setObj1("f1");
      setObj2("f2");
      setMax1(false);
      setMax2(false);
    }
  }

  function buildConfig(): Record<string, unknown> {
    if (problemType === "zdt") {
      return {
        variant: zdtVariant,
        n_var: nVar,
        objective_names: ["f1", "f2"],
        maximize: [false, false],
      };
    }
    if (problemType === "portfolio") {
      return {
        // Формулы фиксированы: f1 = доходность (max), f2 = риск (min)
        maximize: [true, false],
        objective_names: [obj1 || "Доходность", obj2 || "Риск"],
      };
    }
    const n = Math.max(2, Math.min(100, nVar));
    return {
      maximize: [max1, max2],
      objective_names: [obj1 || "Цель 1", obj2 || "Цель 2"],
      low: Array.from({ length: n }, () => lowBound),
      high: Array.from({ length: n }, () => highBound),
      simplex,
      variable_names: Array.from({ length: n }, (_, i) => `x${i + 1}`),
    };
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if ((problemType === "custom" || problemType === "linear_mo") && !createFile) {
        // custom лучше сразу с данными; linear можно позже, но custom требуем CSV
        if (problemType === "custom") {
          throw new Error("Для свободного формата загрузите CSV с коэффициентами целей");
        }
      }
      if (createFile && createFile.size > MAX_CSV_BYTES) {
        throw new Error(`CSV больше ${MAX_CSV_BYTES.toLocaleString("ru-RU")} байт`);
      }
      const s = await api.createScenario({
        name,
        description,
        problem_type: problemType,
        config: buildConfig(),
      });
      if (createFile && problemType !== "zdt") {
        await api.uploadDataset(s.id, createFile);
      }
      resetCreate();
      window.location.href = `/scenarios/${s.id}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать");
      setBusy(false);
    }
  }

  async function onDelete(id: string) {
    if (!confirm("Удалить сценарий?")) return;
    await api.deleteScenario(id);
    await load();
  }

  const directionsLocked = problemType === "portfolio" || problemType === "zdt";

  return (
    <div>
      <div className="section flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Сценарии</h1>
          <p className="section-desc !mb-0">
            Шаблоны задач или свободный формат со своими CSV и направлениями критериев.
          </p>
        </div>
        <button
          className="btn"
          type="button"
          onClick={() => {
            setShowCreate(true);
            setStep(1);
          }}
        >
          Новый сценарий
        </button>
      </div>

      {error && <p className="mb-4 text-sm text-[var(--danger)]">{error}</p>}

      {showCreate && (
        <form onSubmit={onCreate} className="panel mb-5 space-y-4">
          <div className="flex flex-wrap gap-2 text-sm text-[var(--muted)]">
            <span className={step === 1 ? "font-medium text-[var(--accent)]" : ""}>
              1. Тип
            </span>
            <span>·</span>
            <span className={step === 2 ? "font-medium text-[var(--accent)]" : ""}>
              2. Критерии
            </span>
            <span>·</span>
            <span className={step === 3 ? "font-medium text-[var(--accent)]" : ""}>
              3. Данные
            </span>
          </div>

          {step === 1 && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <div className="label-row">Название</div>
                <input
                  className="field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="md:col-span-2">
                <div className="label-row">Описание</div>
                <textarea
                  className="field"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <div className="label-row">Тип задачи</div>
                <select
                  className="field"
                  value={problemType}
                  onChange={(e) => applyTypeDefaults(e.target.value as ProblemType)}
                >
                  <optgroup label="Шаблоны">
                    <option value="portfolio">Портфель</option>
                    <option value="linear_mo">Линейная задача</option>
                    <option value="zdt">ZDT (бенчмарк)</option>
                  </optgroup>
                  <optgroup label="Произвольная постановка">
                    <option value="custom">Произвольная</option>
                  </optgroup>
                </select>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {problemTypeHint[problemType]}
                </p>
              </div>
              <div className="flex items-end gap-2">
                <button
                  className="btn"
                  type="button"
                  disabled={!name.trim()}
                  onClick={() => setStep(2)}
                >
                  Далее
                </button>
                <button className="btn-ghost" type="button" onClick={resetCreate}>
                  Отмена
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-3 md:grid-cols-2">
              {problemType === "zdt" ? (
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
                  <div className="md:col-span-2 rounded-md border border-[var(--line)] bg-[var(--bg)] p-3 text-sm">
                    Оба критерия: <strong>минимум</strong> (f1, f2).
                  </div>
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
                        {problemType === "portfolio" ? " (доходность по формуле)" : ""}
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
                        {problemType === "portfolio" ? " (риск по формуле)" : ""}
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

                  {problemType === "portfolio" && (
                    <div className="md:col-span-2 rounded-md border border-[var(--line)] bg-[var(--bg)] p-3 text-sm text-[var(--muted)]">
                      Имена — только подписи на графике. Переименование «Риск» ↔ «Доходность»
                      <strong> не меняет</strong> формулы: первая ось всегда max-доходность,
                      вторая — min-риск.
                    </div>
                  )}

                  {(problemType === "linear_mo" || problemType === "custom") && (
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
                          Должно совпадать с числом столбцов данных в CSV (кроме name).
                        </p>
                      </div>
                      <div>
                        <div className="label-row">Ограничение суммы = 1</div>
                        <select
                          className="field"
                          value={simplex ? "yes" : "no"}
                          onChange={(e) => setSimplex(e.target.value === "yes")}
                        >
                          <option value="no">Нет</option>
                          <option value="yes">Да (simplex)</option>
                        </select>
                      </div>
                      <div>
                        <div className="label-row">Нижняя граница (все x)</div>
                        <input
                          className="field"
                          type="number"
                          step="0.01"
                          value={lowBound}
                          onChange={(e) => setLowBound(Number(e.target.value))}
                        />
                      </div>
                      <div>
                        <div className="label-row">Верхняя граница (все x)</div>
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
                </>
              )}
              <div className="md:col-span-2 flex flex-wrap gap-2">
                <button className="btn-ghost" type="button" onClick={() => setStep(1)}>
                  Назад
                </button>
                <button className="btn" type="button" onClick={() => setStep(3)}>
                  Далее
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              {problemType === "zdt" ? (
                <p className="text-sm text-[var(--muted)]">
                  Для ZDT данные не нужны — можно сразу сохранить.
                </p>
              ) : (
                <div className="space-y-3">
                  <div>
                    <div className="label-row">
                      CSV
                      {problemType === "custom" ? " (обязательно)" : " (можно позже)"}
                    </div>
                    <input
                      type="file"
                      accept=".csv"
                      required={problemType === "custom"}
                      onChange={(e) => setCreateFile(e.target.files?.[0] || null)}
                    />
                    <CsvUploadHint />
                  </div>
                  <CsvFormatHint problemType={problemType} />
                </div>
              )}
              <div className="rounded-md border border-[var(--line)] bg-[var(--bg)] p-3 text-sm">
                <div className="font-medium mb-1">Итого по критериям</div>
                <ul className="text-[var(--muted)] space-y-1">
                  <li>
                    1. {obj1 || "—"} —{" "}
                    {directionsLocked
                      ? problemType === "zdt"
                        ? "минимум"
                        : "максимум"
                      : max1
                        ? "максимум"
                        : "минимум"}
                  </li>
                  <li>
                    2. {obj2 || "—"} —{" "}
                    {directionsLocked
                      ? "минимум"
                      : max2
                        ? "максимум"
                        : "минимум"}
                  </li>
                </ul>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-ghost" type="button" onClick={() => setStep(2)}>
                  Назад
                </button>
                <button className="btn" type="submit" disabled={busy}>
                  {busy ? "Создаём…" : "Сохранить сценарий"}
                </button>
                <button className="btn-ghost" type="button" onClick={resetCreate}>
                  Отмена
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {!items.length && !error ? (
        <div className="panel text-center py-10">
          <p className="text-[var(--muted)] mb-3">Пока нет сценариев.</p>
          <button className="btn" type="button" onClick={() => setShowCreate(true)}>
            Создать сценарий
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((s) => (
            <div
              key={s.id}
              className="panel flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/scenarios/${s.id}`}
                    className="font-display text-lg text-[var(--ink)] hover:text-[var(--accent)]"
                  >
                    {s.name}
                  </Link>
                  <span
                    className={s.is_system ? "badge-example" : "badge-mine"}
                  >
                    {ownershipLabel(s.is_system)}
                  </span>
                  <span className="text-xs text-[var(--muted)]">
                    {problemTypeLabel[s.problem_type]}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {s.description || "Без описания"}
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Данные:{" "}
                  {s.dataset_name ||
                    (s.problem_type === "zdt" ? "не требуются" : "не загружены")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link className="btn" href={`/scenarios/${s.id}`}>
                  Открыть
                </Link>
                {!s.is_system && (
                  <>
                    <Link className="btn-ghost" href={`/scenarios/${s.id}?edit=1`}>
                      Редактировать
                    </Link>
                    <button className="btn-ghost" type="button" onClick={() => onDelete(s.id)}>
                      Удалить
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
