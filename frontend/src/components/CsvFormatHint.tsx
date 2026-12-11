"use client";

import type { ProblemType } from "../lib/types";

const EXAMPLES: Partial<Record<ProblemType, { title: string; body: string; file: string }>> = {
  portfolio: {
    title: "Формат CSV для портфеля",
    file: "data/sample_portfolio_returns.csv",
    body: `date,AAPL,MSFT,GOOG,...
2020-01-01,0.032,-0.012,-0.026,...
2020-02-01,-0.006,0.024,-0.002,...
…
Строки — периоды, столбцы — активы (доходности). Первая колонка-дата может быть.`,
  },
  linear_mo: {
    title: "Формат CSV для линейной задачи",
    file: "data/sample_linear_mo.csv",
    body: `name,x1,x2,x3,x4,x5
profit,4.0,3.0,2.5,1.5,2.0
cost,1.0,2.0,1.5,3.0,2.5
Заголовок + минимум 2 строки коэффициентов целей.`,
  },
  custom: {
    title: "Формат CSV для произвольной постановки",
    file: "data/sample_custom_production.csv",
    body: `name,P01,P02,…,P80
profit,12.4,9.1,…
emissions,3.2,4.0,…
Две строки коэффициентов целей × n переменных (образец — производственный план, 80 продуктов). Имена и max/min задаются в сценарии.`,
  },
};

export function CsvFormatHint({ problemType }: { problemType: ProblemType }) {
  const ex = EXAMPLES[problemType];
  if (!ex) {
    return (
      <p className="text-sm text-[var(--muted)]">Для этого типа CSV не требуется.</p>
    );
  }
  return (
    <details className="rounded-md border border-[var(--line)] bg-[var(--bg)] p-3 text-sm">
      <summary className="cursor-pointer font-medium text-[var(--ink)]">
        {ex.title} — пример
      </summary>
      <p className="mt-2 text-xs text-[var(--muted)]">
        Образец в репозитории: <code>{ex.file}</code>
      </p>
      <pre className="mt-2 overflow-x-auto rounded bg-white p-2 text-xs leading-relaxed border border-[var(--line)] whitespace-pre-wrap">
        {ex.body}
      </pre>
    </details>
  );
}
