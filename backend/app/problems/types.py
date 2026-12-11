from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

import numpy as np


@dataclass
class ProblemInstance:
    problem_type: str
    evaluate: Callable[[np.ndarray], np.ndarray]
    low: np.ndarray
    high: np.ndarray
    maximize: np.ndarray
    objective_names: list[str]
    variable_names: list[str]
    repair: Callable[[np.ndarray], np.ndarray] | None = None
    meta: dict[str, Any] | None = None
