from __future__ import annotations

from pathlib import Path
from typing import Any

from . import custom, linear_mo, portfolio, zdt
from .types import ProblemInstance

__all__ = ["ProblemInstance", "build_problem"]


def build_problem(
    problem_type: str,
    config: dict[str, Any],
    dataset_path: str | Path | None = None,
) -> ProblemInstance:
    pt = problem_type.lower().strip()
    if pt == "portfolio":
        return portfolio.build(config, dataset_path)
    if pt == "linear_mo":
        return linear_mo.build(config, dataset_path)
    if pt == "custom":
        return custom.build(config, dataset_path)
    if pt == "zdt":
        return zdt.build(config)
    raise ValueError(f"Неизвестный тип задачи: {problem_type}")
