"use client";

import {
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ParetoPoint } from "../lib/types";

type Series = {
  name: string;
  points: ParetoPoint[];
  color: string;
  shape?: "circle" | "diamond" | "square" | "triangle";
};

export function ParetoChart({
  series,
  xLabel,
  yLabel,
  selectedIndex,
  onSelectIndex,
  chartId = "pareto-chart",
}: {
  series: Series[];
  xLabel: string;
  yLabel: string;
  selectedIndex?: number;
  onSelectIndex?: (index: number) => void;
  chartId?: string;
}) {
  const primary = series[0];

  return (
    <div
      id={chartId}
      className="h-[22rem] w-full border border-[var(--line)] bg-white p-3"
    >
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 36, right: 20, bottom: 44, left: 72 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="x"
            name={xLabel}
            tick={{ fill: "var(--muted)", fontSize: 12 }}
            label={{
              value: xLabel,
              position: "insideBottom",
              offset: -28,
              fill: "var(--muted)",
              fontSize: 12,
            }}
            domain={["auto", "auto"]}
            padding={{ left: 8, right: 8 }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name={yLabel}
            tick={{ fill: "var(--muted)", fontSize: 12 }}
            width={64}
            label={{
              value: yLabel,
              angle: -90,
              position: "left",
              offset: 12,
              fill: "var(--muted)",
              fontSize: 12,
            }}
            domain={["auto", "auto"]}
          />
          <Tooltip
            cursor={{ strokeDasharray: "3 3" }}
            formatter={(value) =>
              typeof value === "number" ? value.toFixed(6) : String(value ?? "")
            }
          />
          <Legend
            verticalAlign="top"
            align="center"
            height={28}
            wrapperStyle={{ top: 0, paddingBottom: 4 }}
          />
          {series.map((s) => (
            <Scatter
              key={s.name}
              name={s.name}
              data={s.points.map((p, i) => ({
                x: p.objectives[0],
                y: p.objectives[1],
                i,
              }))}
              fill={s.color}
              shape={s.shape || "circle"}
              onClick={(d) => {
                const idx = (d as { i?: number } | undefined)?.i;
                if (onSelectIndex && s === primary && typeof idx === "number") {
                  onSelectIndex(idx);
                }
              }}
            />
          ))}
          {primary &&
            selectedIndex != null &&
            primary.points[selectedIndex] && (
              <Scatter
                name="Выбрано"
                data={[
                  {
                    x: primary.points[selectedIndex].objectives[0],
                    y: primary.points[selectedIndex].objectives[1],
                  },
                ]}
                fill="var(--ink)"
                shape="diamond"
                legendType="none"
              />
            )}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
