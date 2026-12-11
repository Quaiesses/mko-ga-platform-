from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from ..auth import create_access_token, get_current_user, is_admin_email, require_admin
from ..config import get_settings
from ..schemas import (
    AdminUserCreate,
    AdminUserOut,
    AdminUserUpdate,
    CompareIn,
    CompareOut,
    HealthOut,
    LoginIn,
    OptimizeIn,
    RegisterIn,
    RunOut,
    ScenarioIn,
    ScenarioOut,
    ScenarioUpdate,
    TokenOut,
)
from ..services.optimize import run_optimization
from ..store import get_store

router = APIRouter(prefix="/api")


def _token_out(user: dict, token: str) -> TokenOut:
    return TokenOut(
        access_token=token,
        user_id=user["id"],
        email=user["email"],
        display_name=user.get("display_name") or "",
        is_admin=is_admin_email(user.get("email")),
    )


@router.get("/health", response_model=HealthOut)
def health() -> HealthOut:
    settings = get_settings()
    return HealthOut(
        status="ok",
        auth_mode=settings.auth_mode,
        time=datetime.now(timezone.utc),
    )


@router.post("/auth/register", response_model=TokenOut)
def register(body: RegisterIn) -> TokenOut:
    settings = get_settings()
    store = get_store()
    try:
        user = store.create_user(body.email, body.password, body.display_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if settings.auth_mode == "supabase":
        token = user.get("access_token")
        if not token:
            raise HTTPException(
                status_code=400,
                detail="Нет сессии после регистрации. Отключите Confirm email в Supabase Auth.",
            )
    else:
        token = create_access_token(user["id"], user["email"])
    return _token_out(user, token)


@router.post("/auth/login", response_model=TokenOut)
def login(body: LoginIn) -> TokenOut:
    settings = get_settings()
    user = get_store().authenticate(body.email, body.password)
    if not user:
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    if settings.auth_mode == "supabase":
        token = user.get("access_token")
        if not token:
            raise HTTPException(status_code=401, detail="Нет сессии")
    else:
        token = create_access_token(user["id"], user["email"])
    return _token_out(user, token)


@router.get("/auth/me")
def me(user: dict = Depends(get_current_user)) -> dict:
    return {
        "id": user["id"],
        "email": user["email"],
        "display_name": user.get("display_name") or "",
        "is_admin": bool(user.get("is_admin")),
    }


@router.get("/scenarios", response_model=list[ScenarioOut])
def list_scenarios(user: dict = Depends(get_current_user)) -> list[ScenarioOut]:
    rows = get_store().list_scenarios(user["id"])
    return [ScenarioOut(**r) for r in rows]


@router.post("/scenarios", response_model=ScenarioOut)
def create_scenario(
    body: ScenarioIn, user: dict = Depends(get_current_user)
) -> ScenarioOut:
    row = get_store().create_scenario(
        user["id"],
        {
            "name": body.name,
            "description": body.description,
            "problem_type": body.problem_type,
            "config": body.config,
            "default_ga_params": body.default_ga_params.model_dump(),
        },
    )
    return ScenarioOut(**row)


@router.get("/scenarios/{scenario_id}", response_model=ScenarioOut)
def get_scenario(
    scenario_id: str, user: dict = Depends(get_current_user)
) -> ScenarioOut:
    row = get_store().get_scenario(scenario_id, user["id"])
    if not row:
        raise HTTPException(status_code=404, detail="Сценарий не найден")
    return ScenarioOut(**row)


@router.patch("/scenarios/{scenario_id}", response_model=ScenarioOut)
def update_scenario(
    scenario_id: str, body: ScenarioUpdate, user: dict = Depends(get_current_user)
) -> ScenarioOut:
    patch = body.model_dump(exclude_unset=True)
    if "default_ga_params" in patch and patch["default_ga_params"] is not None:
        patch["default_ga_params"] = body.default_ga_params.model_dump()  # type: ignore
    try:
        row = get_store().update_scenario(scenario_id, user["id"], patch)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ScenarioOut(**row)


@router.delete("/scenarios/{scenario_id}")
def delete_scenario(scenario_id: str, user: dict = Depends(get_current_user)) -> dict:
    try:
        get_store().delete_scenario(scenario_id, user["id"])
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"ok": True}


@router.post("/scenarios/{scenario_id}/duplicate", response_model=ScenarioOut)
def duplicate_scenario(
    scenario_id: str, user: dict = Depends(get_current_user)
) -> ScenarioOut:
    try:
        row = get_store().duplicate_scenario(scenario_id, user["id"])
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ScenarioOut(**row)


@router.post("/scenarios/{scenario_id}/dataset", response_model=ScenarioOut)
async def upload_dataset(
    scenario_id: str,
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
) -> ScenarioOut:
    settings = get_settings()
    content = await file.read()
    if len(content) > settings.max_csv_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"Файл слишком большой (лимит {settings.max_csv_bytes} байт)",
        )
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Ожидается CSV")
    try:
        row = get_store().save_dataset(
            scenario_id, user["id"], file.filename or "data.csv", content
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ScenarioOut(**row)


@router.post("/optimize", response_model=RunOut)
def optimize(body: OptimizeIn, user: dict = Depends(get_current_user)) -> RunOut:
    override = body.ga_params.model_dump() if body.ga_params else None
    row = run_optimization(
        get_store(), user, body.scenario_id, body.algorithm, override
    )
    return RunOut(**row)


@router.get("/runs", response_model=list[RunOut])
def list_runs(user: dict = Depends(get_current_user)) -> list[RunOut]:
    rows = get_store().list_runs(user["id"])
    # list without huge pareto? keep compact: still include for simplicity but ok
    return [RunOut(**{**r, "pareto": None}) for r in rows]


@router.get("/runs/{run_id}", response_model=RunOut)
def get_run(run_id: str, user: dict = Depends(get_current_user)) -> RunOut:
    row = get_store().get_run(run_id, user["id"])
    if not row:
        raise HTTPException(status_code=404, detail="Прогон не найден")
    return RunOut(**row)


@router.post("/runs/compare", response_model=CompareOut)
def compare_runs(body: CompareIn, user: dict = Depends(get_current_user)) -> CompareOut:
    store = get_store()
    a = store.get_run(body.run_id_a, user["id"])
    b = store.get_run(body.run_id_b, user["id"])
    if not a or not b:
        raise HTTPException(status_code=404, detail="Один из прогонов не найден")
    if a.get("scenario_id") != b.get("scenario_id"):
        raise HTTPException(
            status_code=400,
            detail="Сравнивать можно только прогоны одного сценария. Параметры ГА могут отличаться.",
        )
    summary = {
        "pareto_size_a": a.get("metrics", {}).get("pareto_size"),
        "pareto_size_b": b.get("metrics", {}).get("pareto_size"),
        "duration_ms_a": a.get("duration_ms"),
        "duration_ms_b": b.get("duration_ms"),
        "algorithm_a": a.get("algorithm"),
        "algorithm_b": b.get("algorithm"),
        "same_scenario": True,
        "params_differ": (a.get("params") or {}) != (b.get("params") or {}),
    }
    return CompareOut(run_a=RunOut(**a), run_b=RunOut(**b), summary=summary)


@router.get("/admin/stats")
def admin_stats(user: dict = Depends(require_admin)) -> dict:
    return get_store().admin_stats()


@router.get("/admin/scenarios", response_model=list[ScenarioOut])
def admin_list_system_scenarios(
    user: dict = Depends(require_admin),
) -> list[ScenarioOut]:
    return [ScenarioOut(**r) for r in get_store().list_system_scenarios()]


@router.patch("/admin/scenarios/{scenario_id}", response_model=ScenarioOut)
def admin_update_system_scenario(
    scenario_id: str,
    body: ScenarioUpdate,
    user: dict = Depends(require_admin),
) -> ScenarioOut:
    patch = body.model_dump(exclude_unset=True)
    if "default_ga_params" in patch and patch["default_ga_params"] is not None:
        patch["default_ga_params"] = body.default_ga_params.model_dump()  # type: ignore
    try:
        row = get_store().update_system_scenario(scenario_id, patch)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ScenarioOut(**row)


@router.post("/admin/scenarios/{scenario_id}/dataset", response_model=ScenarioOut)
async def admin_upload_system_dataset(
    scenario_id: str,
    file: UploadFile = File(...),
    user: dict = Depends(require_admin),
) -> ScenarioOut:
    settings = get_settings()
    content = await file.read()
    if len(content) > settings.max_csv_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"Файл слишком большой (лимит {settings.max_csv_bytes} байт)",
        )
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Ожидается CSV")
    try:
        row = get_store().save_system_dataset(
            scenario_id, file.filename or "data.csv", content
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ScenarioOut(**row)


@router.get("/admin/users", response_model=list[AdminUserOut])
def admin_list_users(user: dict = Depends(require_admin)) -> list[AdminUserOut]:
    return [AdminUserOut(**r) for r in get_store().list_users_admin()]


@router.post("/admin/users", response_model=AdminUserOut)
def admin_create_user(
    body: AdminUserCreate, user: dict = Depends(require_admin)
) -> AdminUserOut:
    try:
        row = get_store().create_user_admin(
            body.email, body.password, body.display_name
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return AdminUserOut(**row)


@router.patch("/admin/users/{user_id}", response_model=AdminUserOut)
def admin_update_user(
    user_id: str, body: AdminUserUpdate, user: dict = Depends(require_admin)
) -> AdminUserOut:
    patch = body.model_dump(exclude_unset=True)
    try:
        row = get_store().update_user_admin(
            user_id, patch, actor_id=user.get("id")
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return AdminUserOut(**row)


@router.delete("/admin/users/{user_id}")
def admin_delete_user(
    user_id: str, user: dict = Depends(require_admin)
) -> dict:
    try:
        get_store().delete_user_admin(user_id, actor_id=user.get("id"))
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"ok": True}
