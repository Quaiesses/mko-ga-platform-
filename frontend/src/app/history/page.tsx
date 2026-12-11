"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { algorithmLabel } from "../../lib/labels";
import type { Run } from "../../lib/types";

export default function HistoryPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .listRuns()
      .then(setRuns)
      .catch((err) => setError(err instanceof Error ? err.message : "Ошибка"));
  }, []);

  return (
    <div>
      <div className="section">
        <h1 className="font-display text-3xl">История прогонов</h1>
        <p className="section-desc !mb-0">
          Сохранённые запуски NSGA-II, VEGA и симплекса.
        </p>
      </div>
      {error && <p className="text-sm text-[var(--danger)] mb-4">{error}</p>}
      <div className="panel overflow-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--line)] text-[var(--muted)]">
              <th className="py-2 pr-2">Сценарий</th>
              <th className="py-2 pr-2">Алгоритм</th>
              <th className="py-2 pr-2">Парето</th>
              <th className="py-2 pr-2">Время</th>
              <th className="py-2">Дата</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id} className="border-b border-[var(--line)] hover:bg-[var(--bg)]">
                <td className="py-2.5 pr-2">
                  <Link className="text-[var(--accent)] hover:underline" href={`/runs/${r.id}`}>
                    {r.scenario_name}
                  </Link>
                </td>
                <td className="py-2.5 pr-2">{algorithmLabel[r.algorithm]}</td>
                <td className="py-2.5 pr-2">
                  {String(r.metrics?.pareto_size ?? "—")}
                </td>
                <td className="py-2.5 pr-2">{r.duration_ms} мс</td>
                <td className="py-2.5 text-xs text-[var(--muted)]">
                  {new Date(r.created_at).toLocaleString("ru-RU")}
                </td>
              </tr>
            ))}
            {!runs.length && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-[var(--muted)]">
                  Пока нет запусков. Откройте сценарий и запустите оптимизацию.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
