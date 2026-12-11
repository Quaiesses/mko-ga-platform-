from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np

from .types import ProblemInstance


def load_coeff_csv(path: Path) -> tuple[list[str], list[str], np.ndarray]:
    raw = np.genfromtxt(path, delimiter=",", dtype=str, encoding="utf-8")
    if raw.ndim != 2 or raw.shape[0] < 3:
        raise ValueError(
            "CSV linear_mo: строка заголовка + минимум 2 строки коэффициентов целей"
        )
    header = [h.strip() for h in raw[0].tolist()]
    if header[0].lower() not in {"name", "objective", "obj", "критерий"}:
        # assume first column is name anyway
        pass
    var_names = header[1:]
    obj_names: list[str] = []
    coeffs: list[list[float]] = []
    for row in raw[1:]:
        obj_names.append(row[0].strip())
        coeffs.append([float(x) for x in row[1:]])
    if len(obj_names) < 2:
        raise ValueError("Нужно минимум 2 целевые функции")
    C = np.asarray(coeffs[:2], dtype=float)
    if C.shape[1] != len(var_names):
        raise ValueError("Число коэффициентов не совпадает с числом переменных")
    return obj_names[:2], var_names, C


def build(config: dict[str, Any], dataset_path: str | Path | None) -> ProblemInstance:
    if dataset_path:
        path = Path(dataset_path)
        if not path.exists():
            raise FileNotFoundError(f"Файл данных не найден: {path}")
        obj_names, var_names, C = load_coeff_csv(path)
    else:
        C = np.asarray(config.get("coefficients"), dtype=float)
        if C.ndim != 2 or C.shape[0] < 2:
            raise ValueError("linear_mo: укажите CSV или config.coefficients (2 x n)")
        C = C[:2]
        var_names = config.get("variable_names") or [f"x{i+1}" for i in range(C.shape[1])]
        obj_names = config.get("objective_names") or ["f1", "f2"]

    n = C.shape[1]

    def _fit_bounds(raw: Any, length: int, default: float) -> np.ndarray:
        a = np.asarray(raw if raw is not None else [], dtype=float).reshape(-1)
        if len(a) == length:
            return a
        if len(a) == 0:
            return np.full(length, default, dtype=float)
        out = np.empty(length, dtype=float)
        m = min(len(a), length)
        out[:m] = a[:m]
        if m < length:
            out[m:] = float(a[-1])
        return out

    low = _fit_bounds(config.get("low"), n, 0.0)
    high = _fit_bounds(config.get("high"), n, 1.0)

    simplex = bool(config.get("simplex", False))
    maximize = np.asarray(config.get("maximize", [True, False]), dtype=bool)
    if len(maximize) != 2:
        maximize = np.array([True, False], dtype=bool)

    def repair(x: np.ndarray) -> np.ndarray:
        x = np.clip(x, low, high)
        if simplex:
            s = x.sum()
            if s <= 1e-12:
                x = np.ones(n) / n
            else:
                x = x / s
            x = np.clip(x, low, high)
        return x

    def evaluate(x: np.ndarray) -> np.ndarray:
        x = repair(x)
        return C @ x

    return ProblemInstance(
        problem_type="linear_mo",
        evaluate=evaluate,
        low=low,
        high=high,
        maximize=maximize,
        objective_names=list(obj_names)[:2],
        variable_names=list(var_names),
        repair=repair if simplex else (lambda x: np.clip(x, low, high)),
        meta={"simplex": simplex, "coefficients": C.tolist()},
    )
