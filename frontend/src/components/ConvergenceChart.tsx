"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type HistoryPoint = {
  generation: number;
  pareto_size: number;
  span_f1?: number;
  span_f2?: number;
};

export function ConvergenceChart({ history }: { history: HistoryPoint[] }) {
  if (!history.length) {
    return (
      <p className="text-sm text-[var(--muted)]">Нет данных сходимости для этого прогона.</p>
    );
  }

  return (
    <div className="h-56 w-full border border-[var(--line)] bg-white p-2">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={history} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
          <XAxis
            dataKey="generation"
            tick={{ fontSize: 11, fill: "var(--muted)" }}
            label={{ value: "Поколение", position: "insideBottom", offset: -2, fill: "var(--muted)" }}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "var(--muted)" }}
            allowDecimals={false}
            label={{
              value: "Точек Парето",
              angle: -90,
              position: "insideLeft",
              fill: "var(--muted)",
            }}
          />
          <Tooltip />
          <Line
            type="monotone"
            dataKey="pareto_size"
            name="Размер фронта"
            stroke="var(--pareto)"
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
