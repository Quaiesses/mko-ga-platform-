"""Свободный формат: две линейные цели по CSV коэффициентов + границы и направления."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np

from . import linear_mo
from .types import ProblemInstance


def build(config: dict[str, Any], dataset_path: str | Path | None) -> ProblemInstance:
    cfg = dict(config or {})
    if "simplex" not in cfg:
        cfg["simplex"] = False
    inst = linear_mo.build(cfg, dataset_path)
    # Имена и направления из мастера имеют приоритет над строками CSV
    names = cfg.get("objective_names")
    if isinstance(names, list) and len(names) >= 2:
        inst.objective_names = [str(names[0]), str(names[1])]
    maximize = cfg.get("maximize")
    if isinstance(maximize, list) and len(maximize) >= 2:
        inst.maximize = np.asarray([bool(maximize[0]), bool(maximize[1])], dtype=bool)
    inst.problem_type = "custom"
    return inst
