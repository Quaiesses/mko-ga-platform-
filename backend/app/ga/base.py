from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

import numpy as np

EvaluateFn = Callable[[np.ndarray], np.ndarray]
RepairFn = Callable[[np.ndarray], np.ndarray]


@dataclass
class GAParams:
    population_size: int = 60
    generations: int = 80
    crossover_prob: float = 0.9
    mutation_prob: float = 0.1
    mutation_eta: float = 20.0
    crossover_eta: float = 20.0
    crossover_type: str = "sbx"  # sbx | blend
    mutation_type: str = "polynomial"  # polynomial | gaussian
    blend_alpha: float = 0.5
    mutation_sigma: float = 0.1
    seed: int | None = 42


@dataclass
class GAResult:
    population: np.ndarray
    objectives: np.ndarray
    pareto_x: np.ndarray
    pareto_obj: np.ndarray
    metrics: dict


def dominates(a: np.ndarray, b: np.ndarray, maximize: np.ndarray) -> bool:
    """Return True if a dominates b given maximize flags (True=max, False=min)."""
    better_or_equal = True
    strictly_better = False
    for i in range(len(a)):
        ai, bi = a[i], b[i]
        if maximize[i]:
            if ai < bi:
                better_or_equal = False
                break
            if ai > bi:
                strictly_better = True
        else:
            if ai > bi:
                better_or_equal = False
                break
            if ai < bi:
                strictly_better = True
    return better_or_equal and strictly_better


def non_dominated_mask(objs: np.ndarray, maximize: np.ndarray) -> np.ndarray:
    n = objs.shape[0]
    mask = np.ones(n, dtype=bool)
    for i in range(n):
        if not mask[i]:
            continue
        for j in range(n):
            if i == j or not mask[j]:
                continue
            if dominates(objs[j], objs[i], maximize):
                mask[i] = False
                break
    return mask


def sbx_crossover(
    p1: np.ndarray,
    p2: np.ndarray,
    eta: float,
    rng: np.random.Generator,
    low: np.ndarray,
    high: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    c1, c2 = p1.copy(), p2.copy()
    for i in range(len(p1)):
        if rng.random() > 0.5 or abs(p1[i] - p2[i]) < 1e-14:
            continue
        u = rng.random()
        if u <= 0.5:
            beta = (2 * u) ** (1 / (eta + 1))
        else:
            beta = (1 / (2 * (1 - u))) ** (1 / (eta + 1))
        c1[i] = 0.5 * ((1 + beta) * p1[i] + (1 - beta) * p2[i])
        c2[i] = 0.5 * ((1 - beta) * p1[i] + (1 + beta) * p2[i])
    return np.clip(c1, low, high), np.clip(c2, low, high)


def polynomial_mutation(
    x: np.ndarray,
    eta: float,
    prob: float,
    rng: np.random.Generator,
    low: np.ndarray,
    high: np.ndarray,
) -> np.ndarray:
    y = x.copy()
    for i in range(len(x)):
        if rng.random() > prob:
            continue
        span = high[i] - low[i]
        if span <= 0:
            continue
        u = rng.random()
        if u < 0.5:
            delta = (2 * u) ** (1 / (eta + 1)) - 1
        else:
            delta = 1 - (2 * (1 - u)) ** (1 / (eta + 1))
        y[i] = x[i] + delta * span
    return np.clip(y, low, high)


def blend_crossover(
    p1: np.ndarray,
    p2: np.ndarray,
    alpha: float,
    rng: np.random.Generator,
    low: np.ndarray,
    high: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    c1, c2 = p1.copy(), p2.copy()
    for i in range(len(p1)):
        d = abs(p1[i] - p2[i])
        lo = min(p1[i], p2[i]) - alpha * d
        hi = max(p1[i], p2[i]) + alpha * d
        if hi <= lo:
            continue
        c1[i] = rng.uniform(lo, hi)
        c2[i] = rng.uniform(lo, hi)
    return np.clip(c1, low, high), np.clip(c2, low, high)


def gaussian_mutation(
    x: np.ndarray,
    sigma: float,
    prob: float,
    rng: np.random.Generator,
    low: np.ndarray,
    high: np.ndarray,
) -> np.ndarray:
    y = x.copy()
    for i in range(len(x)):
        if rng.random() > prob:
            continue
        span = high[i] - low[i]
        if span <= 0:
            continue
        y[i] = x[i] + rng.normal(0.0, max(sigma, 1e-9) * span)
    return np.clip(y, low, high)


def do_crossover(
    p1: np.ndarray,
    p2: np.ndarray,
    params: GAParams,
    rng: np.random.Generator,
    low: np.ndarray,
    high: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    kind = (params.crossover_type or "sbx").lower()
    if kind == "blend":
        return blend_crossover(p1, p2, params.blend_alpha, rng, low, high)
    return sbx_crossover(p1, p2, params.crossover_eta, rng, low, high)


def do_mutation(
    x: np.ndarray,
    params: GAParams,
    rng: np.random.Generator,
    low: np.ndarray,
    high: np.ndarray,
) -> np.ndarray:
    kind = (params.mutation_type or "polynomial").lower()
    if kind == "gaussian":
        return gaussian_mutation(
            x, params.mutation_sigma, params.mutation_prob, rng, low, high
        )
    return polynomial_mutation(
        x, params.mutation_eta, params.mutation_prob, rng, low, high
    )


def init_population(
    n: int,
    low: np.ndarray,
    high: np.ndarray,
    rng: np.random.Generator,
    repair: RepairFn | None = None,
) -> np.ndarray:
    pop = rng.uniform(low, high, size=(n, len(low)))
    if repair is not None:
        pop = np.vstack([repair(ind) for ind in pop])
    return pop


def evaluate_population(pop: np.ndarray, evaluate: EvaluateFn) -> np.ndarray:
    return np.vstack([evaluate(ind) for ind in pop])


def frontier_snapshot(
    generation: int, objs: np.ndarray, maximize: np.ndarray
) -> dict:
    mask = non_dominated_mask(objs, maximize)
    front = objs[mask]
    if front.size == 0:
        return {
            "generation": int(generation),
            "pareto_size": 0,
            "span_f1": 0.0,
            "span_f2": 0.0,
        }
    spans = front.max(axis=0) - front.min(axis=0)
    return {
        "generation": int(generation),
        "pareto_size": int(front.shape[0]),
        "span_f1": float(spans[0]) if len(spans) > 0 else 0.0,
        "span_f2": float(spans[1]) if len(spans) > 1 else 0.0,
    }
