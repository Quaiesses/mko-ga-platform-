from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np

from .types import ProblemInstance


def load_returns_csv(path: Path) -> tuple[list[str], np.ndarray]:
    data = np.genfromtxt(path, delimiter=",", names=True, dtype=None, encoding="utf-8")
    if data.dtype.names is None:
        raise ValueError("CSV портфеля должен содержать заголовок со столбцами активов")
    names = list(data.dtype.names)
    # drop date-like first column if non-numeric
    asset_names: list[str] = []
    cols: list[np.ndarray] = []
    for name in names:
        col = data[name]
        try:
            vals = np.asarray(col, dtype=float)
        except (ValueError, TypeError):
            continue
        if np.isnan(vals).all():
            continue
        asset_names.append(name)
        cols.append(vals)
    if len(asset_names) < 2:
        raise ValueError("Нужно минимум 2 числовых столбца активов")
    matrix = np.column_stack(cols)
    if np.isnan(matrix).any():
        raise ValueError("CSV содержит пустые/нечисловые значения в доходностях")
    return asset_names, matrix


def build(config: dict[str, Any], dataset_path: str | Path | None) -> ProblemInstance:
    if not dataset_path:
        raise ValueError("Для portfolio нужен CSV с доходностями")
    path = Path(dataset_path)
    if not path.exists():
        raise FileNotFoundError(f"Файл данных не найден: {path}")

    assets, returns = load_returns_csv(path)
    mean = returns.mean(axis=0)
    # bias covariance for numerical stability
    cov = np.cov(returns, rowvar=False)
    cov = cov + np.eye(len(assets)) * 1e-10
    n = len(assets)
    low = np.zeros(n)
    high = np.ones(n)

    def repair(w: np.ndarray) -> np.ndarray:
        w = np.clip(w, 0.0, 1.0)
        s = w.sum()
        if s <= 1e-12:
            w = np.ones(n) / n
        else:
            w = w / s
        return w

    def evaluate(w: np.ndarray) -> np.ndarray:
        w = repair(w)
        ret = float(w @ mean)
        risk = float(np.sqrt(max(w @ cov @ w, 0.0)))
        return np.array([ret, risk], dtype=float)

    obj_names = config.get("objective_names") or ["Доходность", "Риск"]
    maximize = np.array(config.get("maximize", [True, False]), dtype=bool)
    if len(maximize) != 2:
        maximize = np.array([True, False], dtype=bool)

    return ProblemInstance(
        problem_type="portfolio",
        evaluate=evaluate,
        low=low,
        high=high,
        maximize=maximize,
        objective_names=list(obj_names)[:2],
        variable_names=assets,
        repair=repair,
        meta={"n_assets": n, "n_periods": int(returns.shape[0]), "mean": mean.tolist()},
    )
