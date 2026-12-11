from __future__ import annotations

from typing import Any

import numpy as np

from .types import ProblemInstance


def build(config: dict[str, Any], dataset_path=None) -> ProblemInstance:
    variant = str(config.get("variant", "zdt1")).lower()
    n = int(config.get("n_var", 30))
    n = max(2, min(n, 50))
    low = np.zeros(n)
    high = np.ones(n)
    maximize = np.array([False, False], dtype=bool)
    obj_names = config.get("objective_names") or ["f1", "f2"]
    var_names = [f"x{i+1}" for i in range(n)]

    def evaluate(x: np.ndarray) -> np.ndarray:
        x = np.clip(x, 0.0, 1.0)
        f1 = x[0]
        g = 1.0 + 9.0 * np.sum(x[1:]) / (n - 1)
        if variant == "zdt2":
            h = 1.0 - (f1 / g) ** 2
        else:
            # zdt1
            h = 1.0 - np.sqrt(f1 / g)
        f2 = g * h
        return np.array([f1, f2], dtype=float)

    return ProblemInstance(
        problem_type="zdt",
        evaluate=evaluate,
        low=low,
        high=high,
        maximize=maximize,
        objective_names=list(obj_names)[:2],
        variable_names=var_names,
        repair=lambda x: np.clip(x, 0.0, 1.0),
        meta={"variant": variant if variant in {"zdt1", "zdt2"} else "zdt1", "n_var": n},
    )
