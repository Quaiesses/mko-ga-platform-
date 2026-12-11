from __future__ import annotations

import numpy as np

from .base import (
    GAParams,
    GAResult,
    EvaluateFn,
    RepairFn,
    do_crossover,
    do_mutation,
    evaluate_population,
    frontier_snapshot,
    init_population,
    non_dominated_mask,
)
from .nsga2 import crowding_distance


def _roulette_select(
    fitness: np.ndarray, rng: np.random.Generator, k: int
) -> np.ndarray:
    f = fitness - fitness.min() + 1e-12
    probs = f / f.sum()
    return rng.choice(len(fitness), size=k, replace=True, p=probs)


def _unique_by_obj(x: np.ndarray, objs: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    rounded = np.round(objs, 8)
    _, uniq_idx = np.unique(rounded, axis=0, return_index=True)
    uniq_idx = np.sort(uniq_idx)
    return x[uniq_idx], objs[uniq_idx]


def _update_archive(
    arch_x: np.ndarray | None,
    arch_obj: np.ndarray | None,
    pop: np.ndarray,
    objs: np.ndarray,
    maximize: np.ndarray,
    max_size: int,
) -> tuple[np.ndarray, np.ndarray]:
    """Архив недоминируемых решений — иначе VEGA даёт редкий фронт из финальной популяции."""
    if arch_x is None or len(arch_x) == 0:
        combined_x, combined_obj = pop, objs
    else:
        combined_x = np.vstack([arch_x, pop])
        combined_obj = np.vstack([arch_obj, objs])
    mask = non_dominated_mask(combined_obj, maximize)
    ax, ao = _unique_by_obj(combined_x[mask], combined_obj[mask])
    if len(ax) <= max_size:
        return ax, ao
    # усечение по crowding distance (как в NSGA-II)
    front = list(range(len(ao)))
    cd = crowding_distance(ao, front)
    ranked = sorted(front, key=lambda i: cd[i], reverse=True)
    keep = np.sort(np.asarray(ranked[:max_size], dtype=int))
    return ax[keep], ao[keep]


def run_vega(
    evaluate: EvaluateFn,
    low: np.ndarray,
    high: np.ndarray,
    maximize: np.ndarray,
    params: GAParams,
    repair: RepairFn | None = None,
) -> GAResult:
    """Vector Evaluated Genetic Algorithm (Schaffer) + архив Парето."""
    rng = np.random.default_rng(params.seed)
    n_obj = len(maximize)
    pop_size = params.population_size
    base = max(pop_size // n_obj, 2)
    pop_size = base * n_obj
    params = GAParams(
        population_size=pop_size,
        generations=params.generations,
        crossover_prob=params.crossover_prob,
        mutation_prob=params.mutation_prob,
        mutation_eta=params.mutation_eta,
        crossover_eta=params.crossover_eta,
        crossover_type=params.crossover_type,
        mutation_type=params.mutation_type,
        blend_alpha=params.blend_alpha,
        mutation_sigma=params.mutation_sigma,
        seed=params.seed,
    )

    pop = init_population(pop_size, low, high, rng, repair)
    objs = evaluate_population(pop, evaluate)
    history = [frontier_snapshot(0, objs, maximize)]
    arch_x, arch_obj = _update_archive(None, None, pop, objs, maximize, pop_size)

    for gen in range(params.generations):
        sub_size = pop_size // n_obj
        selected: list[np.ndarray] = []
        for k in range(n_obj):
            col = objs[:, k].copy()
            fitness = col if maximize[k] else -col
            picks = _roulette_select(fitness, rng, sub_size)
            selected.append(pop[picks])
        mating = np.vstack(selected)
        rng.shuffle(mating)

        offspring = []
        for i in range(0, pop_size, 2):
            p1 = mating[i]
            p2 = mating[(i + 1) % pop_size]
            c1, c2 = p1.copy(), p2.copy()
            if rng.random() < params.crossover_prob:
                c1, c2 = do_crossover(p1, p2, params, rng, low, high)
            c1 = do_mutation(c1, params, rng, low, high)
            c2 = do_mutation(c2, params, rng, low, high)
            if repair is not None:
                c1, c2 = repair(c1), repair(c2)
            offspring.append(c1)
            if len(offspring) < pop_size:
                offspring.append(c2)

        pop = np.vstack(offspring[:pop_size])
        objs = evaluate_population(pop, evaluate)
        arch_x, arch_obj = _update_archive(
            arch_x, arch_obj, pop, objs, maximize, pop_size
        )
        history.append(frontier_snapshot(gen + 1, objs, maximize))

    return GAResult(
        population=pop,
        objectives=objs,
        pareto_x=arch_x,
        pareto_obj=arch_obj,
        metrics={
            "algorithm": "vega",
            "pareto_size": int(len(arch_x)),
            "population_size": int(params.population_size),
            "generations": int(params.generations),
            "history": history,
        },
    )
