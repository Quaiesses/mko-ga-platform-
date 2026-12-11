"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function WeightsChart({
  names,
  values,
  asPercent = false,
}: {
  names: string[];
  values: number[];
  asPercent?: boolean;
}) {
  const data = names.map((name, i) => ({
    name,
    value: asPercent ? values[i] * 100 : values[i],
  }));

  return (
    <div className="h-64 w-full border border-[var(--line)] bg-white p-2">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 24, left: 8 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted)" }} interval={0} angle={-25} textAnchor="end" height={50} />
          <YAxis
            tick={{ fontSize: 11, fill: "var(--muted)" }}
            label={{
              value: asPercent ? "%" : "значение",
              angle: -90,
              position: "insideLeft",
              fill: "var(--muted)",
            }}
          />
          <Tooltip
            formatter={(value) =>
              typeof value === "number"
                ? asPercent
                  ? `${value.toFixed(2)}%`
                  : value.toFixed(6)
                : String(value ?? "")
            }
          />
          <Bar dataKey="value" fill="var(--accent)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
