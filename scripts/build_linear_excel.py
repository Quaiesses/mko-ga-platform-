"""
Сборка Excel: линейная МКО (sample) — точный фронт (симплекс)
и приближённый (NSGA-II) для сравнения.

Запуск из корня репозитория:
  backend\\.venv\\Scripts\\python scripts\\build_linear_excel.py
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from openpyxl import Workbook
from openpyxl.chart import Reference, ScatterChart, Series
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.ga.base import GAParams  # noqa: E402
from app.ga.nsga2 import run_nsga2  # noqa: E402
from app.ga.simplex_mo import run_simplex  # noqa: E402
from app.problems.linear_mo import build as build_linear  # noqa: E402
from app.problems.linear_mo import load_coeff_csv  # noqa: E402

CSV_PATH = ROOT / "data" / "sample_linear_mo.csv"
OUT_PATH = ROOT / "docs" / "excel" / "linear_compare.xlsx"

HEADER_FILL = PatternFill("solid", fgColor="1F6F8B")
HEADER_FONT = Font(color="FFFFFF", bold=True)
THIN = Border(
    left=Side(style="thin", color="D8DEE6"),
    right=Side(style="thin", color="D8DEE6"),
    top=Side(style="thin", color="D8DEE6"),
    bottom=Side(style="thin", color="D8DEE6"),
)


def style_header(ws, row: int, cols: int) -> None:
    for c in range(1, cols + 1):
        cell = ws.cell(row, c)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", wrap_text=True)


def autosize(ws, max_width: int = 16) -> None:
    for col in ws.columns:
        letter = get_column_letter(col[0].column)
        width = min(
            max_width,
            max((len(str(c.value)) if c.value is not None else 0) for c in col) + 2,
        )
        ws.column_dimensions[letter].width = max(width, 10)


def nearest_dist(point: np.ndarray, cloud: np.ndarray) -> float:
    if len(cloud) == 0:
        return float("nan")
    d = np.linalg.norm(cloud - point, axis=1)
    return float(d.min())


def main() -> None:
    obj_names, var_names, C = load_coeff_csv(CSV_PATH)
    config = {
        "objective_names": obj_names,
        "maximize": [True, False],
        "low": [0] * C.shape[1],
        "high": [1] * C.shape[1],
        "simplex": True,
    }
    problem = build_linear(config, CSV_PATH)

    params_exact = GAParams(population_size=20, generations=1, seed=42)
    exact = run_simplex(
        C,
        problem.low,
        problem.high,
        problem.maximize,
        params_exact,
        sum_eq_one=True,
    )

    params_ga = GAParams(population_size=80, generations=100, seed=42)
    ga = run_nsga2(
        problem.evaluate,
        problem.low,
        problem.high,
        problem.maximize,
        params_ga,
        repair=problem.repair,
    )

    wb = Workbook()

    # --- Инструкция ---
    ws = wb.active
    ws.title = "Инструкция"
    lines = [
        "Линейная двухкритериальная задача (sample_linear_mo.csv).",
        "f1 = profit = C1·x → max; f2 = cost = C2·x → min; x≥0, Σx=1.",
        "",
        "Exact_simplex — точный фронт: ε-ограничение + симплекс (linprog/HiGHS).",
        "Program_NSGA2 — приближённый фронт NSGA-II из приложения (N=80, G=100).",
        "Compare — сводка и график наложения.",
        "",
        "Лист Model — коэффициенты и формулы для ручного Solver в Excel.",
        "Ожидание: точки симплекса лежат на истинном фронте; NSGA-II близко, но гуще/реже.",
    ]
    for i, t in enumerate(lines, 1):
        ws.cell(i, 1, t)
    ws.column_dimensions["A"].width = 92

    # --- Coeff ---
    ws = wb.create_sheet("Coeff")
    ws.append(["objective", *var_names])
    style_header(ws, 1, 1 + len(var_names))
    for name, row in zip(obj_names, C):
        ws.append([name, *row.tolist()])
    autosize(ws)

    # --- Model (для Solver) ---
    ws = wb.create_sheet("Model")
    ws.append(["Переменная", "Вес x", "Коэф. прибыли", "Коэф. затрат", "Вклад прибыль", "Вклад затраты"])
    style_header(ws, 1, 6)
    n = len(var_names)
    for i, name in enumerate(var_names):
        r = i + 2
        ws.cell(r, 1, name)
        ws.cell(r, 2, 1.0 / n)
        ws.cell(r, 3, float(C[0, i]))
        ws.cell(r, 4, float(C[1, i]))
        ws.cell(r, 5, f"=B{r}*C{r}")
        ws.cell(r, 6, f"=B{r}*D{r}")
    end = n + 1
    ws.cell(end + 1, 1, "Сумма весов")
    ws.cell(end + 1, 2, f"=SUM(B2:B{end})")
    ws.cell(end + 2, 1, "Прибыль (max)")
    ws.cell(end + 2, 2, f"=SUM(E2:E{end})")
    ws.cell(end + 3, 1, "Затраты (min)")
    ws.cell(end + 3, 2, f"=SUM(F2:F{end})")
    ws.cell(end + 5, 1, "Solver: целевая = прибыль; ограничение суммы весов = 1; затраты ≤ ε; веса ≥ 0.")
    autosize(ws, 22)

    # --- Exact ---
    ws = wb.create_sheet("Exact_simplex")
    headers = ["#", obj_names[0], obj_names[1], *[f"w_{v}" for v in var_names], "method"]
    ws.append(headers)
    style_header(ws, 1, len(headers))
    order = np.argsort(-exact.pareto_obj[:, 0])
    for i, idx in enumerate(order, 1):
        obj = exact.pareto_obj[idx]
        x = exact.pareto_x[idx]
        ws.append([i, float(obj[0]), float(obj[1]), *x.tolist(), "ε-constraint + simplex"])
    autosize(ws)

    # --- NSGA-II ---
    ws = wb.create_sheet("Program_NSGA2")
    ws.append(headers[:-1] + ["algorithm"])
    style_header(ws, 1, len(headers))
    order_g = np.argsort(-ga.pareto_obj[:, 0])
    for i, idx in enumerate(order_g, 1):
        obj = ga.pareto_obj[idx]
        x = ga.pareto_x[idx]
        ws.append([i, float(obj[0]), float(obj[1]), *x.tolist(), "NSGA-II"])
    autosize(ws)

    # --- Compare ---
    ws = wb.create_sheet("Compare")
    ws.append(["Показатель", "Симплекс (точный)", "NSGA-II (приближённый)"])
    style_header(ws, 1, 3)
    ws.append(["Число точек фронта", int(len(exact.pareto_obj)), int(len(ga.pareto_obj))])
    ws.append(
        [
            "Диапазон прибыли",
            f"{exact.pareto_obj[:, 0].min():.6f} … {exact.pareto_obj[:, 0].max():.6f}"
            if len(exact.pareto_obj)
            else "—",
            f"{ga.pareto_obj[:, 0].min():.6f} … {ga.pareto_obj[:, 0].max():.6f}"
            if len(ga.pareto_obj)
            else "—",
        ]
    )
    ws.append(
        [
            "Диапазон затрат",
            f"{exact.pareto_obj[:, 1].min():.6f} … {exact.pareto_obj[:, 1].max():.6f}"
            if len(exact.pareto_obj)
            else "—",
            f"{ga.pareto_obj[:, 1].min():.6f} … {ga.pareto_obj[:, 1].max():.6f}"
            if len(ga.pareto_obj)
            else "—",
        ]
    )

    # mean distance of GA points to exact front
    if len(exact.pareto_obj) and len(ga.pareto_obj):
        dists = [nearest_dist(p, exact.pareto_obj) for p in ga.pareto_obj]
        ws.append(["Среднее расстояние GA→точный фронт", "", f"{float(np.mean(dists)):.6g}"])
        ws.append(["Макс. расстояние GA→точный фронт", "", f"{float(np.max(dists)):.6g}"])

    ws.append([])
    ws.append(["Точки для графика (прибыль, затраты)"])
    ws.append(["Симплекс_прибыль", "Симплекс_затраты", "NSGA_прибыль", "NSGA_затраты"])
    style_header(ws, ws.max_row, 4)
    chart_start = ws.max_row + 1
    m = max(len(exact.pareto_obj), len(ga.pareto_obj))
    for i in range(m):
        row = [None, None, None, None]
        if i < len(exact.pareto_obj):
            j = order[i]
            row[0] = float(exact.pareto_obj[j, 0])
            row[1] = float(exact.pareto_obj[j, 1])
        if i < len(ga.pareto_obj):
            j = order_g[i]
            row[2] = float(ga.pareto_obj[j, 0])
            row[3] = float(ga.pareto_obj[j, 1])
        ws.append(row)
    chart_end = ws.max_row

    chart = ScatterChart()
    chart.title = "Фронт: симплекс vs NSGA-II"
    chart.x_axis.title = obj_names[0]
    chart.y_axis.title = obj_names[1]
    chart.style = 10
    xref = Reference(ws, min_col=1, min_row=chart_start, max_row=chart_end)
    yref = Reference(ws, min_col=2, min_row=chart_start, max_row=chart_end)
    s1 = Series(yref, xref, title="Симплекс")
    chart.series.append(s1)
    xref2 = Reference(ws, min_col=3, min_row=chart_start, max_row=chart_end)
    yref2 = Reference(ws, min_col=4, min_row=chart_start, max_row=chart_end)
    s2 = Series(yref2, xref2, title="NSGA-II")
    chart.series.append(s2)
    ws.add_chart(chart, "F3")
    autosize(ws, 28)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT_PATH)
    print(f"Wrote {OUT_PATH}")
    print(
        f"simplex points={len(exact.pareto_obj)}, nsga2 points={len(ga.pareto_obj)}"
    )


if __name__ == "__main__":
    main()
