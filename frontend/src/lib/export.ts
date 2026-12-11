import type { Run } from "./types";
import { algorithmLabel } from "./labels";

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRunCsv(run: Run) {
  const pareto = run.pareto || [];
  const objHeaders = run.objective_names.map((n, i) => n || `f${i + 1}`);
  const varHeaders = run.variable_names.map((n, i) => n || `x${i + 1}`);
  const header = ["index", ...objHeaders, ...varHeaders].join(",");
  const lines = pareto.map((p, i) =>
    [i + 1, ...p.objectives.map((v) => v.toFixed(8)), ...p.x.map((v) => v.toFixed(8))].join(
      ","
    )
  );
  const csv = [header, ...lines].join("\n");
  downloadBlob(
    `pareto_${run.algorithm}_${run.id.slice(0, 8)}.csv`,
    new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
  );
}

export async function exportNodePng(node: HTMLElement | null, filename: string) {
  if (!node) return;
  const { toPng } = await import("html-to-image");
  const dataUrl = await toPng(node, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: "#ffffff",
  });
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = "";
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, cy);
    cy += lineHeight;
  }
  return cy;
}

function drawParetoChartPng(run: Run): string | null {
  const pts = run.pareto || [];
  if (!pts.length) return null;
  const W = 1000;
  const H = 620;
  const pad = { l: 72, r: 28, t: 48, b: 64 };
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const xs = pts.map((p) => p.objectives[0] ?? 0);
  const ys = pts.map((p) => p.objectives[1] ?? 0);
  let minX = Math.min(...xs);
  let maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  const dx = maxX - minX || 1e-9;
  const dy = maxY - minY || 1e-9;
  minX -= dx * 0.05;
  maxX += dx * 0.05;
  minY -= dy * 0.05;
  maxY += dy * 0.05;

  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const sx = (v: number) => pad.l + ((v - minX) / (maxX - minX)) * plotW;
  const sy = (v: number) => pad.t + plotH - ((v - minY) / (maxY - minY)) * plotH;

  ctx.strokeStyle = "#d8dee6";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const yy = pad.t + (plotH * i) / 4;
    const xx = pad.l + (plotW * i) / 4;
    ctx.beginPath();
    ctx.moveTo(pad.l, yy);
    ctx.lineTo(pad.l + plotW, yy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(xx, pad.t);
    ctx.lineTo(xx, pad.t + plotH);
    ctx.stroke();
  }

  ctx.strokeStyle = "#142033";
  ctx.strokeRect(pad.l, pad.t, plotW, plotH);

  ctx.fillStyle = "#1f6f8b";
  for (let i = 0; i < pts.length; i++) {
    const x = sx(xs[i]);
    const y = sy(ys[i]);
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#5b677a";
  ctx.font = "18px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(run.objective_names[0] || "f1", pad.l + plotW / 2, H - 18);
  ctx.save();
  ctx.translate(22, pad.t + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(run.objective_names[1] || "f2", 0, 0);
  ctx.restore();

  ctx.textAlign = "left";
  ctx.fillStyle = "#142033";
  ctx.font = "600 22px Georgia, 'Times New Roman', serif";
  ctx.fillText(`Парето · ${algorithmLabel[run.algorithm] || run.algorithm}`, pad.l, 30);

  return canvas.toDataURL("image/png");
}

/** PDF через Canvas + системные шрифты (кириллица) и график (DOM или нарисованный). */
export async function exportRunPdf(
  run: Run,
  chartSelector: string | null = "#pareto-chart"
) {
  const { jsPDF } = await import("jspdf");
  const p = run.params || ({} as Run["params"]);
  const top = (run.pareto || []).slice(0, 12);
  const obj0 = run.objective_names[0] || "f1";
  const obj1 = run.objective_names[1] || "f2";

  const W = 1240;
  const H = 1754;
  const margin = 56;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas недоступен");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  let y = margin;
  ctx.fillStyle = "#142033";
  ctx.font = "600 36px Georgia, 'Times New Roman', serif";
  ctx.fillText("Отчёт прогона МКО·ГА", margin, y + 36);
  y += 64;

  ctx.fillStyle = "#5b677a";
  ctx.font = "22px 'Segoe UI', system-ui, sans-serif";
  const meta = [
    `Сценарий: ${run.scenario_name}`,
    `Алгоритм: ${algorithmLabel[run.algorithm] || run.algorithm}`,
    `Дата: ${new Date(run.created_at).toLocaleString("ru-RU")}`,
    `Длительность: ${run.duration_ms} мс`,
    `Точек Парето: ${run.pareto?.length ?? 0}`,
    `Параметры: N=${p.population_size}, G=${p.generations}, pc=${p.crossover_prob}, pm=${p.mutation_prob}, кроссовер=${p.crossover_type || "sbx"}, мутация=${p.mutation_type || "polynomial"}, seed=${p.seed ?? "—"}`,
  ];
  for (const line of meta) {
    y = wrapText(ctx, line, margin, y + 8, W - margin * 2, 30) + 4;
  }

  y += 20;
  ctx.fillStyle = "#142033";
  ctx.font = "600 26px Georgia, 'Times New Roman', serif";
  ctx.fillText("Точки Парето", margin, y);
  y += 20;

  const headerTop = y;
  const headerH = 42;
  ctx.fillStyle = "#e6f2f6";
  ctx.fillRect(margin, headerTop, W - margin * 2, headerH);
  ctx.fillStyle = "#142033";
  ctx.font = "600 18px 'Segoe UI', system-ui, sans-serif";
  // baseline выше нижней границы шапки, чтобы буквы не срезались
  const headerBaseline = headerTop + 28;
  const colX = [margin, margin + 70, margin + 320, margin + 570];
  ctx.fillText("#", colX[0] + 12, headerBaseline);
  ctx.fillText(obj0, colX[1], headerBaseline);
  ctx.fillText(obj1, colX[2], headerBaseline);
  y = headerTop + headerH + 24;

  ctx.font = "18px 'Segoe UI', system-ui, sans-serif";
  if (!top.length) {
    ctx.fillStyle = "#5b677a";
    ctx.fillText("Нет точек", margin + 12, y);
    y += 28;
  } else {
    for (let i = 0; i < top.length; i++) {
      const o = top[i].objectives;
      const rowTop = y - 18;
      if (i % 2 === 0) {
        ctx.fillStyle = "#f7f8fa";
        ctx.fillRect(margin, rowTop, W - margin * 2, 28);
      }
      ctx.fillStyle = "#142033";
      ctx.fillText(String(i + 1), colX[0] + 12, y);
      ctx.fillText((o[0] ?? 0).toFixed(6), colX[1], y);
      ctx.fillText((o[1] ?? 0).toFixed(6), colX[2], y);
      y += 30;
    }
  }

  let chartDataUrl: string | null = null;
  if (chartSelector) {
    const node = document.querySelector(chartSelector) as HTMLElement | null;
    if (node) {
      try {
        const { toPng } = await import("html-to-image");
        chartDataUrl = await toPng(node, {
          cacheBust: true,
          pixelRatio: 2,
          backgroundColor: "#ffffff",
        });
      } catch {
        chartDataUrl = null;
      }
    }
  }
  if (!chartDataUrl) {
    chartDataUrl = drawParetoChartPng(run);
  }

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const m = 24;
  const usableW = pageW - m * 2;

  const contentH = Math.min(H, Math.ceil(y + margin));
  const cropped = document.createElement("canvas");
  cropped.width = W;
  cropped.height = contentH;
  const cctx = cropped.getContext("2d");
  if (cctx) {
    cctx.fillStyle = "#ffffff";
    cctx.fillRect(0, 0, W, contentH);
    cctx.drawImage(canvas, 0, 0);
  }
  const croppedUrl = cropped.toDataURL("image/png");
  const reportH = (contentH / W) * usableW;
  doc.addImage(croppedUrl, "PNG", m, m, usableW, reportH);

  if (chartDataUrl) {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = reject;
      img.src = chartDataUrl!;
    });
    const chartH = (img.height / img.width) * usableW;
    const gap = 16;
    const needPage = m + reportH + gap + Math.min(chartH, 280) > pageH - m;
    let cy = needPage ? m : m + reportH + gap;
    if (needPage) doc.addPage();

    const titleCanvas = document.createElement("canvas");
    titleCanvas.width = 800;
    titleCanvas.height = 48;
    const tctx = titleCanvas.getContext("2d");
    if (tctx) {
      tctx.fillStyle = "#ffffff";
      tctx.fillRect(0, 0, 800, 48);
      tctx.fillStyle = "#142033";
      tctx.font = "600 28px Georgia, 'Times New Roman', serif";
      tctx.fillText("График Парето", 8, 34);
      doc.addImage(titleCanvas.toDataURL("image/png"), "PNG", m, cy, usableW, 28);
      cy += 36;
    }
    doc.addImage(chartDataUrl, "PNG", m, cy, usableW, Math.min(chartH, pageH - cy - m));
  }

  doc.save(`report_${run.algorithm}_${run.id.slice(0, 8)}.pdf`);
}
