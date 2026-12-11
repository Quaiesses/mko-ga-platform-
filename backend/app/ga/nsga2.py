from __future__ import annotations

import numpy as np

from .base import (
    GAParams,
    GAResult,
    EvaluateFn,
    RepairFn,
    dominates,
    do_crossover,
    do_mutation,
    evaluate_population,
    frontier_snapshot,
    init_population,
    non_dominated_mask,
)


def fast_non_dominated_sort(objs: np.ndarray, maximize: np.ndarray) -> list[list[int]]:
    n = objs.shape[0]
    S = [[] for _ in range(n)]
    n_dom = np.zeros(n, dtype=int)
    ranks: list[list[int]] = [[]]

    for p in range(n):
        for q in range(n):
            if p == q:
                continue
            if dominates(objs[p], objs[q], maximize):
                S[p].append(q)
            elif dominates(objs[q], objs[p], maximize):
                n_dom[p] += 1
        if n_dom[p] == 0:
            ranks[0].append(p)

    i = 0
    while ranks[i]:
        next_front: list[int] = []
        for p in ranks[i]:
            for q in S[p]:
                n_dom[q] -= 1
                if n_dom[q] == 0:
                    next_front.append(q)
        i += 1
        ranks.append(next_front)
    return [f for f in ranks if f]


def crowding_distance(objs: np.ndarray, front: list[int]) -> dict[int, float]:
    dist = {i: 0.0 for i in front}
    if len(front) <= 2:
        for i in front:
            dist[i] = float("inf")
        return dist

    m = objs.shape[1]
    for k in range(m):
        sorted_front = sorted(front, key=lambda i: objs[i, k])
        dist[sorted_front[0]] = float("inf")
        dist[sorted_front[-1]] = float("inf")
        span = objs[sorted_front[-1], k] - objs[sorted_front[0], k]
        if span <= 1e-14:
            continue
        for j in range(1, len(sorted_front) - 1):
            prev_v = objs[sorted_front[j - 1], k]
            next_v = objs[sorted_front[j + 1], k]
            dist[sorted_front[j]] += (next_v - prev_v) / span
    return dist


def tournament(
    idxs: list[int],
    rank: np.ndarray,
    crowd: np.ndarray,
    rng: np.random.Generator,
) -> int:
    a, b = rng.choice(idxs, size=2, replace=False)
    if rank[a] < rank[b]:
        return int(a)
    if rank[b] < rank[a]:
        return int(b)
    return int(a if crowd[a] >= crowd[b] else b)


def run_nsga2(
    evaluate: EvaluateFn,
    low: np.ndarray,
    high: np.ndarray,
    maximize: np.ndarray,
    params: GAParams,
    repair: RepairFn | None = None,
) -> GAResult:
    rng = np.random.default_rng(params.seed)
    pop = init_population(params.population_size, low, high, rng, repair)
    objs = evaluate_population(pop, evaluate)
    history = [frontier_snapshot(0, objs, maximize)]

    for gen in range(params.generations):
        fronts = fast_non_dominated_sort(objs, maximize)
        rank = np.full(len(pop), fill_value=10**9, dtype=int)
        crowd = np.zeros(len(pop))
        for r, front in enumerate(fronts):
            cd = crowding_distance(objs, front)
            for i in front:
                rank[i] = r
                crowd[i] = cd[i]

        idxs = list(range(len(pop)))
        offspring = []
        while len(offspring) < params.population_size:
            i1 = tournament(idxs, rank, crowd, rng)
            i2 = tournament(idxs, rank, crowd, rng)
            c1, c2 = pop[i1].copy(), pop[i2].copy()
            if rng.random() < params.crossover_prob:
                c1, c2 = do_crossover(pop[i1], pop[i2], params, rng, low, high)
            c1 = do_mutation(c1, params, rng, low, high)
            c2 = do_mutation(c2, params, rng, low, high)
            if repair is not None:
                c1, c2 = repair(c1), repair(c2)
            offspring.append(c1)
            if len(offspring) < params.population_size:
                offspring.append(c2)

        offspring_arr = np.vstack(offspring)
        off_objs = evaluate_population(offspring_arr, evaluate)
        combined = np.vstack([pop, offspring_arr])
        combined_objs = np.vstack([objs, off_objs])

        fronts = fast_non_dominated_sort(combined_objs, maximize)
        new_pop: list[np.ndarray] = []
        new_objs: list[np.ndarray] = []
        for front in fronts:
            if len(new_pop) + len(front) <= params.population_size:
                for i in front:
                    new_pop.append(combined[i])
                    new_objs.append(combined_objs[i])
            else:
                cd = crowding_distance(combined_objs, front)
                ordered = sorted(front, key=lambda i: cd[i], reverse=True)
                for i in ordered:
                    if len(new_pop) >= params.population_size:
                        break
                    new_pop.append(combined[i])
                    new_objs.append(combined_objs[i])
                break

        pop = np.vstack(new_pop)
        objs = np.vstack(new_objs)
        history.append(frontier_snapshot(gen + 1, objs, maximize))

    mask = non_dominated_mask(objs, maximize)
    pareto_x = pop[mask]
    pareto_obj = objs[mask]

    # unique-ish by rounded objectives
    rounded = np.round(pareto_obj, 8)
    _, uniq_idx = np.unique(rounded, axis=0, return_index=True)
    uniq_idx = np.sort(uniq_idx)
    pareto_x = pareto_x[uniq_idx]
    pareto_obj = pareto_obj[uniq_idx]

    return GAResult(
        population=pop,
        objectives=objs,
        pareto_x=pareto_x,
        pareto_obj=pareto_obj,
        metrics={
            "algorithm": "nsga2",
            "pareto_size": int(len(pareto_x)),
            "population_size": int(params.population_size),
            "generations": int(params.generations),
            "history": history,
        },
    )
