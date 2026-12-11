from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field


ProblemType = Literal["portfolio", "linear_mo", "zdt", "custom"]
Algorithm = Literal["nsga2", "vega", "simplex"]


class GAParamsIn(BaseModel):
    population_size: int = Field(60, ge=10, le=500)
    generations: int = Field(80, ge=1, le=1000)
    crossover_prob: float = Field(0.9, ge=0.0, le=1.0)
    mutation_prob: float = Field(0.1, ge=0.0, le=1.0)
    mutation_eta: float = Field(20.0, ge=1.0, le=100.0)
    crossover_eta: float = Field(20.0, ge=1.0, le=100.0)
    crossover_type: Literal["sbx", "blend"] = "sbx"
    mutation_type: Literal["polynomial", "gaussian"] = "polynomial"
    blend_alpha: float = Field(0.5, ge=0.0, le=2.0)
    mutation_sigma: float = Field(0.1, ge=0.001, le=1.0)
    seed: int | None = 42


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    display_name: str = Field(default="", max_length=80)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    email: str
    display_name: str
    is_admin: bool = False


class ScenarioIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""
    problem_type: ProblemType
    config: dict[str, Any] = Field(default_factory=dict)
    default_ga_params: GAParamsIn = Field(default_factory=GAParamsIn)


class ScenarioUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    config: dict[str, Any] | None = None
    default_ga_params: GAParamsIn | None = None


class AdminUserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    display_name: str = Field(default="", max_length=80)


class AdminUserUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=80)
    password: str | None = Field(default=None, min_length=6, max_length=128)


class AdminUserOut(BaseModel):
    id: str
    email: str
    display_name: str
    created_at: str = ""
    runs: int = 0


class ScenarioOut(BaseModel):
    id: str
    user_id: str | None
    name: str
    description: str
    problem_type: ProblemType
    config: dict[str, Any]
    default_ga_params: dict[str, Any]
    dataset_path: str | None
    dataset_name: str | None = None
    is_system: bool
    created_at: str
    updated_at: str


class OptimizeIn(BaseModel):
    scenario_id: str
    algorithm: Algorithm = "nsga2"
    ga_params: GAParamsIn | None = None


class ParetoPointOut(BaseModel):
    objectives: list[float]
    x: list[float]


class RunOut(BaseModel):
    id: str
    user_id: str
    scenario_id: str
    scenario_name: str
    algorithm: Algorithm
    params: dict[str, Any]
    metrics: dict[str, Any]
    objective_names: list[str]
    variable_names: list[str]
    maximize: list[bool]
    status: str
    duration_ms: int
    created_at: str
    pareto: list[ParetoPointOut] | None = None


class CompareIn(BaseModel):
    run_id_a: str
    run_id_b: str


class CompareOut(BaseModel):
    run_a: RunOut
    run_b: RunOut
    summary: dict[str, Any]


class HealthOut(BaseModel):
    status: str
    auth_mode: str
    time: datetime
