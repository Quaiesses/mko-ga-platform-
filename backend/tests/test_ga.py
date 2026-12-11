from pathlib import Path

import numpy as np

from app.ga.base import GAParams
from app.ga.nsga2 import run_nsga2
from app.ga.vega import run_vega
from app.problems import build_problem

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"


def test_portfolio_nsga2():
    problem = build_problem(
        "portfolio",
        {"maximize": [True, False]},
        DATA / "sample_portfolio_returns.csv",
    )
    params = GAParams(population_size=40, generations=20, seed=1)
    res = run_nsga2(
        problem.evaluate, problem.low, problem.high, problem.maximize, params, problem.repair
    )
    assert len(res.pareto_x) >= 1
    for w in res.pareto_x:
        assert abs(w.sum() - 1.0) < 1e-5
        assert np.all(w >= -1e-8)


def test_zdt_vega():
    problem = build_problem("zdt", {"variant": "zdt1", "n_var": 8})
    params = GAParams(population_size=40, generations=25, seed=2)
    res = run_vega(
        problem.evaluate, problem.low, problem.high, problem.maximize, params, problem.repair
    )
    assert len(res.pareto_obj) >= 1
    assert res.pareto_obj.shape[1] == 2


def test_linear_mo():
    problem = build_problem(
        "linear_mo",
        {
            "maximize": [True, False],
            "low": [0, 0, 0, 0, 0],
            "high": [1, 1, 1, 1, 1],
            "simplex": True,
        },
        DATA / "sample_linear_mo.csv",
    )
    y = problem.evaluate(np.ones(5) / 5)
    assert y.shape == (2,)


def test_linear_simplex_exact():
    from app.ga.simplex_mo import run_simplex

    problem = build_problem(
        "linear_mo",
        {
            "maximize": [True, False],
            "low": [0, 0, 0, 0, 0],
            "high": [1, 1, 1, 1, 1],
            "simplex": True,
        },
        DATA / "sample_linear_mo.csv",
    )
    C = np.asarray(problem.meta["coefficients"], dtype=float)
    params = GAParams(population_size=12, generations=1, seed=3)
    res = run_simplex(
        C, problem.low, problem.high, problem.maximize, params, sum_eq_one=True
    )
    assert len(res.pareto_x) >= 2
    for w in res.pareto_x:
        assert abs(w.sum() - 1.0) < 1e-6
        assert np.all(w >= -1e-8)


def test_custom():
    problem = build_problem(
        "custom",
        {
            "maximize": [False, True],
            "low": [0, 0, 0, 0, 0],
            "high": [1, 1, 1, 1, 1],
            "simplex": False,
        },
        DATA / "sample_custom.csv",
    )
    assert problem.problem_type == "custom"
    assert list(problem.maximize) == [False, True]
