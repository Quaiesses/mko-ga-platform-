from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from typing import Any

import numpy as np
from fastapi import HTTPException

from ..config import get_settings
from ..ga.base import GAParams
from ..ga.nsga2 import run_nsga2
from ..ga.vega import run_vega
from ..problems import build_problem


def _clamp_params(raw: dict[str, Any]) -> GAParams:
    settings = get_settings()
    pop = int(raw.get("population_size", 60))
    gens = int(raw.get("generations", 80))
    pop = max(10, min(pop, settings.max_population))
    gens = max(1, min(gens, settings.max_generations))
    crossover_type = str(raw.get("crossover_type", "sbx")).lower()
    if crossover_type not in ("sbx", "blend"):
        crossover_type = "sbx"
    mutation_type = str(raw.get("mutation_type", "polynomial")).lower()
    if mutation_type not in ("polynomial", "gaussian"):
        mutation_type = "polynomial"
    return GAParams(
        population_size=pop,
        generations=gens,
        crossover_prob=float(raw.get("crossover_prob", 0.9)),
        mutation_prob=float(raw.get("mutation_prob", 0.1)),
        mutation_eta=float(raw.get("mutation_eta", 20.0)),
        crossover_eta=float(raw.get("crossover_eta", 20.0)),
        crossover_type=crossover_type,
        mutation_type=mutation_type,
        blend_alpha=float(raw.get("blend_alpha", 0.5)),
        mutation_sigma=float(raw.get("mutation_sigma", 0.1)),
        seed=raw.get("seed", 42),
    )


def run_optimization(
    store: Any,
    user: dict,
    scenario_id: str,
    algorithm: str,
    ga_params_override: dict[str, Any] | None = None,
) -> dict:
    scenario = store.get_scenario(scenario_id, user["id"])
    if not scenario:
        raise HTTPException(status_code=404, detail="Сценарий не найден")

    try:
        problem = build_problem(
            scenario["problem_type"],
            scenario.get("config") or {},
            scenario.get("dataset_path"),
        )
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    merged = {**(scenario.get("default_ga_params") or {}), **(ga_params_override or {})}
    params = _clamp_params(merged)
    algo = algorithm.lower().strip()
    t0 = time.perf_counter()
    if algo == "nsga2":
        result = run_nsga2(
            problem.evaluate,
            problem.low,
            problem.high,
            problem.maximize,
            params,
            repair=problem.repair,
        )
    elif algo == "vega":
        result = run_vega(
            problem.evaluate,
            problem.low,
            problem.high,
            problem.maximize,
            params,
            repair=problem.repair,
        )
    elif algo == "simplex":
        from ..ga.simplex_mo import run_simplex

        meta = problem.meta or {}
        coeffs = meta.get("coefficients")
        if coeffs is None or problem.problem_type not in ("linear_mo", "custom"):
            raise HTTPException(
                status_code=400,
                detail="Симплекс доступен только для линейной / произвольной (линейной) задачи",
            )
        result = run_simplex(
            np.asarray(coeffs, dtype=float),
            problem.low,
            problem.high,
            problem.maximize,
            params,
            sum_eq_one=bool(meta.get("simplex")),
        )
    else:
        raise HTTPException(
            status_code=400, detail="Алгоритм: nsga2, vega или simplex"
        )

    duration_ms = int((time.perf_counter() - t0) * 1000)
    pareto = [
        {"objectives": obj.tolist(), "x": x.tolist()}
        for x, obj in zip(result.pareto_x, result.pareto_obj)
    ]
    # sort by first objective for stable UI
    reverse = bool(problem.maximize[0])
    pareto.sort(key=lambda p: p["objectives"][0], reverse=reverse)

    metrics = {
        **result.metrics,
        "duration_ms": duration_ms,
        "objective_span": _span(pareto),
    }
    row = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "scenario_id": scenario["id"],
        "scenario_name": scenario["name"],
        "algorithm": algo,
        "params": {
            "population_size": params.population_size,
            "generations": params.generations,
            "crossover_prob": params.crossover_prob,
            "mutation_prob": params.mutation_prob,
            "mutation_eta": params.mutation_eta,
            "crossover_eta": params.crossover_eta,
            "crossover_type": params.crossover_type,
            "mutation_type": params.mutation_type,
            "blend_alpha": params.blend_alpha,
            "mutation_sigma": params.mutation_sigma,
            "seed": params.seed,
        },
        "metrics": metrics,
        "objective_names": problem.objective_names,
        "variable_names": problem.variable_names,
        "maximize": problem.maximize.astype(bool).tolist(),
        "status": "completed",
        "duration_ms": duration_ms,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "pareto": pareto,
    }
    return store.create_run(row)


def _span(pareto: list[dict]) -> list[float]:
    if not pareto:
        return [0.0, 0.0]
    objs = np.array([p["objectives"] for p in pareto], dtype=float)
    return (objs.max(axis=0) - objs.min(axis=0)).tolist()
