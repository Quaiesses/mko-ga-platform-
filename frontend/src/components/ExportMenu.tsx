"use client";

import { useState } from "react";
import { exportNodePng, exportRunCsv, exportRunPdf } from "../lib/export";
import type { Run } from "../lib/types";

export function ExportMenu({
  run,
  chartSelector = "#pareto-chart",
}: {
  run: Run;
  /** null — PNG скрыт; в PDF график рисуется из точек Парето */
  chartSelector?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function png() {
    if (!chartSelector) return;
    setBusy(true);
    try {
      const node = document.querySelector(chartSelector) as HTMLElement | null;
      await exportNodePng(node, `pareto_${run.algorithm}_${run.id.slice(0, 8)}.png`);
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  async function pdf() {
    setBusy(true);
    try {
      await exportRunPdf(run, chartSelector);
    } finally {
      setBusy(false);
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <button className="btn-ghost" type="button" onClick={() => setOpen((v) => !v)}>
        Экспорт
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-52 border border-[var(--line)] bg-white p-1 shadow-md">
          <button
            type="button"
            className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-[var(--bg)]"
            onClick={() => {
              exportRunCsv(run);
              setOpen(false);
            }}
          >
            CSV точек Парето
          </button>
          {chartSelector && (
            <button
              type="button"
              className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-[var(--bg)]"
              disabled={busy}
              onClick={png}
            >
              PNG графика
            </button>
          )}
          <button
            type="button"
            className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-[var(--bg)]"
            disabled={busy}
            onClick={pdf}
          >
            PDF-отчёт
          </button>
        </div>
      )}
    </div>
  );
}
