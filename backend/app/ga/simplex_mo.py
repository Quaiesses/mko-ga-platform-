"""Точный метод для линейной МКО: ε-ограничение + симплекс (linprog/HiGHS)."""

from __future__ import annotations

import numpy as np
from scipy.optimize import linprog

from .base import GAParams, GAResult, non_dominated_mask


def _solve_lp(
    c: np.ndarray,
    low: np.ndarray,
    high: np.ndarray,
    *,
    A_ub: np.ndarray | None = None,
    b_ub: np.ndarray | None = None,
    A_eq: np.ndarray | None = None,
    b_eq: np.ndarray | None = None,
) -> np.ndarray | None:
    bounds = list(zip(low.tolist(), high.tolist()))
    res = linprog(
        c,
        A_ub=A_ub,
        b_ub=b_ub,
        A_eq=A_eq,
        b_eq=b_eq,
        bounds=bounds,
        method="highs",
    )
    if not res.success or res.x is None:
        return None
    return np.asarray(res.x, dtype=float)


def run_simplex(
    coefficients: np.ndarray,
    low: np.ndarray,
    high: np.ndarray,
    maximize: np.ndarray,
    params: GAParams,
    *,
    sum_eq_one: bool = False,
) -> GAResult:
    """
    Двухкритериальная линейная задача.
    Оптимизируется критерий 0; на критерий 1 — сетка ε-ограничений.
    Каждая скаляризация решается симплекс-методом (scipy.linprog, HiGHS).
    """
    C = np.asarray(coefficients, dtype=float)
    if C.ndim != 2 or C.shape[0] < 2:
        raise ValueError("Нужна матрица коэффициентов 2×n")
    C = C[:2]
    low = np.asarray(low, dtype=float)
    high = np.asarray(high, dtype=float)
    maximize = np.asarray(maximize, dtype=bool)
    n = C.shape[1]
    if len(low) != n or len(high) != n:
        raise ValueError("Границы не совпадают с числом переменных")

    n_grid = int(max(5, min(int(params.population_size), 40)))
    A_eq = np.ones((1, n), dtype=float) if sum_eq_one else None
    b_eq = np.array([1.0], dtype=float) if sum_eq_one else None

    def optimize_obj(idx: int, extra_A=None, extra_b=None) -> tuple[np.ndarray, np.ndarray] | None:
        sense = -1.0 if maximize[idx] else 1.0
        c = sense * C[idx]
        A_ub = extra_A
        b_ub = extra_b
        x = _solve_lp(c, low, high, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq)
        if x is None:
            return None
        x = np.clip(x, low, high)
        if sum_eq_one:
            s = float(x.sum())
            if s > 1e-12:
                x = x / s
        return x, C @ x

    samples: list[tuple[np.ndarray, np.ndarray]] = []
    best0 = optimize_obj(0)
    best1 = optimize_obj(1)
    if best0 is not None:
        samples.append(best0)
    if best1 is not None:
        samples.append(best1)

    f1_vals = [s[1][1] for s in samples]
    # Углы бокса (или симплекса) для устойчивого диапазона ε
    corners = [low.copy(), high.copy()]
    if sum_eq_one:
        for i in range(n):
            e = np.zeros(n, dtype=float)
            e[i] = 1.0
            corners.append(e)
    for x in corners:
        xx = np.clip(x, low, high)
        if sum_eq_one:
            s = float(xx.sum())
            xx = xx / s if s > 1e-12 else np.ones(n) / n
        f1_vals.append(float((C @ xx)[1]))

    f1_lo, f1_hi = float(min(f1_vals)), float(max(f1_vals))
    if abs(f1_hi - f1_lo) < 1e-12:
        f1_hi = f1_lo + 1e-6

    if maximize[1]:
        eps_grid = np.linspace(f1_hi, f1_lo, n_grid)
    else:
        eps_grid = np.linspace(f1_lo, f1_hi, n_grid)

    for eps in eps_grid:
        if maximize[1]:
            # C[1] @ x >= eps  →  -C[1] @ x <= -eps
            A_ub = -C[1].reshape(1, -1)
            b_ub = np.array([-float(eps)])
        else:
            # C[1] @ x <= eps
            A_ub = C[1].reshape(1, -1)
            b_ub = np.array([float(eps)])
        sol = optimize_obj(0, extra_A=A_ub, extra_b=b_ub)
        if sol is not None:
            samples.append(sol)

    if not samples:
        empty = np.zeros((0, n), dtype=float)
        empty_o = np.zeros((0, 2), dtype=float)
        return GAResult(
            population=empty,
            objectives=empty_o,
            pareto_x=empty,
            pareto_obj=empty_o,
            metrics={
                "algorithm": "simplex",
                "pareto_size": 0,
                "population_size": n_grid,
                "generations": 0,
                "history": [],
                "method": "epsilon_constraint_simplex",
                "grid_points": n_grid,
                "solved_points": 0,
            },
        )

    xs = np.vstack([s[0] for s in samples])
    objs = np.vstack([s[1] for s in samples])
    rounded = np.round(objs, 10)
    _, uniq_idx = np.unique(rounded, axis=0, return_index=True)
    uniq_idx = np.sort(uniq_idx)
    xs = xs[uniq_idx]
    objs = objs[uniq_idx]

    mask = non_dominated_mask(objs, maximize)
    pareto_x = xs[mask]
    pareto_obj = objs[mask]

    history = [
        {
            "generation": i,
            "pareto_size": int(min(i + 1, len(pareto_x))),
            "span_f1": float(pareto_obj[:, 0].max() - pareto_obj[:, 0].min())
            if len(pareto_obj)
            else 0.0,
            "span_f2": float(pareto_obj[:, 1].max() - pareto_obj[:, 1].min())
            if len(pareto_obj)
            else 0.0,
        }
        for i in range(n_grid)
    ]

    return GAResult(
        population=xs,
        objectives=objs,
        pareto_x=pareto_x,
        pareto_obj=pareto_obj,
        metrics={
            "algorithm": "simplex",
            "pareto_size": int(len(pareto_x)),
            "population_size": n_grid,
            "generations": 0,
            "history": history,
            "method": "epsilon_constraint_simplex",
            "grid_points": n_grid,
            "solved_points": int(len(samples)),
        },
    )
