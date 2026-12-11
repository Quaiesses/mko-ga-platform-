from .nsga2 import run_nsga2
from .vega import run_vega

# run_simplex pulls scipy — import only when needed (see services.optimize).

__all__ = ["run_nsga2", "run_vega", "run_simplex"]


def __getattr__(name: str):
    if name == "run_simplex":
        from .simplex_mo import run_simplex

        return run_simplex
    raise AttributeError(name)
