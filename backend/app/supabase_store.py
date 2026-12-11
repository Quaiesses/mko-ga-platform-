from __future__ import annotations

import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import DATA_DIR, STORAGE_DIR
from .supabase_client import get_service_client


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _as_str(value: Any) -> str | None:
    if value is None:
        return None
    return str(value)


def _resolve_dataset_path(row: dict[str, Any]) -> dict[str, Any]:
    """Для системных сценариев подставляем локальный CSV из data/."""
    out = dict(row)
    path = out.get("dataset_path")
    name = out.get("dataset_name")
    if path and Path(str(path)).exists():
        out["dataset_path"] = str(path)
        return out
    if name:
        local = DATA_DIR / str(name)
        if local.exists():
            out["dataset_path"] = str(local)
            return out
        cached = STORAGE_DIR / "system" / str(name)
        if cached.exists():
            out["dataset_path"] = str(cached)
            return out
    return out


def _normalize_scenario(row: dict[str, Any]) -> dict[str, Any]:
    row = _resolve_dataset_path(row)
    return {
        "id": str(row["id"]),
        "user_id": _as_str(row.get("user_id")),
        "name": row.get("name") or "",
        "description": row.get("description") or "",
        "problem_type": row["problem_type"],
        "config": row.get("config") or {},
        "default_ga_params": row.get("default_ga_params") or {},
        "dataset_path": row.get("dataset_path"),
        "dataset_name": row.get("dataset_name"),
        "is_system": bool(row.get("is_system")),
        "created_at": str(row.get("created_at") or _now()),
        "updated_at": str(row.get("updated_at") or _now()),
    }


def _normalize_run(row: dict[str, Any], pareto: list[dict] | None = None) -> dict[str, Any]:
    return {
        "id": str(row["id"]),
        "user_id": str(row["user_id"]),
        "scenario_id": _as_str(row.get("scenario_id")) or "",
        "scenario_name": row.get("scenario_name") or "",
        "algorithm": row["algorithm"],
        "params": row.get("params") or {},
        "metrics": row.get("metrics") or {},
        "objective_names": row.get("objective_names") or [],
        "variable_names": row.get("variable_names") or [],
        "maximize": row.get("maximize") or [],
        "status": row.get("status") or "completed",
        "duration_ms": int(row.get("duration_ms") or 0),
        "created_at": str(row.get("created_at") or _now()),
        "pareto": pareto,
    }


class SupabaseStore:
    """Сценарии/прогоны в Postgres Supabase; CSV — локально (+ опционально Storage)."""

    def __init__(self) -> None:
        STORAGE_DIR.mkdir(parents=True, exist_ok=True)
        (STORAGE_DIR / "system").mkdir(parents=True, exist_ok=True)
        for name in ("sample_portfolio_returns.csv", "sample_linear_mo.csv"):
            src = DATA_DIR / name
            dst = STORAGE_DIR / "system" / name
            if src.exists() and not dst.exists():
                shutil.copy2(src, dst)
        self.db = get_service_client()

    # ---- users (Auth only; profiles via trigger) ----
    def create_user(self, email: str, password: str, display_name: str) -> dict:
        from .supabase_client import get_anon_client

        name = display_name or email.split("@")[0]
        try:
            created = self.db.auth.admin.create_user(
                {
                    "email": email,
                    "password": password,
                    "email_confirm": True,
                    "user_metadata": {"display_name": name},
                }
            )
        except Exception as exc:  # noqa: BLE001
            raise ValueError(str(exc)) from exc
        if not created.user:
            raise ValueError("Не удалось зарегистрировать пользователя")

        anon = get_anon_client()
        signed = anon.auth.sign_in_with_password(
            {"email": email, "password": password}
        )
        if not signed.session:
            raise ValueError(
                "Пользователь создан, но нет сессии. Проверьте Auth settings."
            )
        return {
            "id": str(created.user.id),
            "email": (created.user.email or email).lower(),
            "display_name": name,
            "access_token": signed.session.access_token,
        }

    def authenticate(self, email: str, password: str) -> dict | None:
        from .supabase_client import get_anon_client

        anon = get_anon_client()
        try:
            signed = anon.auth.sign_in_with_password(
                {"email": email, "password": password}
            )
        except Exception:
            return None
        if not signed.user or not signed.session:
            return None
        meta = signed.user.user_metadata or {}
        return {
            "id": str(signed.user.id),
            "email": (signed.user.email or email).lower(),
            "display_name": meta.get("display_name")
            or (signed.user.email or email).split("@")[0],
            "access_token": signed.session.access_token,
        }

    def get_user(self, user_id: str) -> dict | None:
        res = (
            self.db.table("profiles")
            .select("id,display_name")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
        if not res.data:
            return {"id": user_id, "email": "", "display_name": user_id}
        row = res.data[0]
        return {
            "id": str(row["id"]),
            "email": "",
            "display_name": row.get("display_name") or user_id,
        }

    # ---- scenarios ----
    def list_scenarios(self, user_id: str) -> list[dict]:
        system = (
            self.db.table("scenarios")
            .select("*")
            .eq("is_system", True)
            .execute()
            .data
            or []
        )
        own = (
            self.db.table("scenarios")
            .select("*")
            .eq("user_id", user_id)
            .eq("is_system", False)
            .execute()
            .data
            or []
        )
        rows = [_normalize_scenario(r) for r in (system + own)]
        rows.sort(key=lambda s: (not s["is_system"], s["name"]))
        return rows

    def get_scenario(self, scenario_id: str, user_id: str | None = None) -> dict | None:
        res = (
            self.db.table("scenarios")
            .select("*")
            .eq("id", scenario_id)
            .limit(1)
            .execute()
        )
        if not res.data:
            return None
        row = _normalize_scenario(res.data[0])
        if row["is_system"]:
            return row
        if user_id is None or row["user_id"] == user_id:
            return row
        return None

    def create_scenario(self, user_id: str, payload: dict) -> dict:
        now = _now()
        insert = {
            "user_id": user_id,
            "name": payload["name"],
            "description": payload.get("description") or "",
            "problem_type": payload["problem_type"],
            "config": payload.get("config") or {},
            "default_ga_params": payload.get("default_ga_params") or {},
            "dataset_path": None,
            "dataset_name": None,
            "is_system": False,
            "created_at": now,
            "updated_at": now,
        }
        res = self.db.table("scenarios").insert(insert).execute()
        return _normalize_scenario(res.data[0])

    def update_scenario(self, scenario_id: str, user_id: str, patch: dict) -> dict:
        current = self.get_scenario(scenario_id, user_id)
        if not current:
            raise KeyError("Сценарий не найден")
        if current["is_system"] or current["user_id"] != user_id:
            raise PermissionError("Нельзя изменить этот сценарий")
        data: dict[str, Any] = {"updated_at": _now()}
        for key in ("name", "description", "config", "default_ga_params"):
            if key in patch and patch[key] is not None:
                data[key] = patch[key]
        res = (
            self.db.table("scenarios")
            .update(data)
            .eq("id", scenario_id)
            .eq("user_id", user_id)
            .execute()
        )
        if not res.data:
            raise KeyError("Сценарий не найден")
        return _normalize_scenario(res.data[0])

    def delete_scenario(self, scenario_id: str, user_id: str) -> None:
        current = self.get_scenario(scenario_id, user_id)
        if not current:
            raise KeyError("Сценарий не найден")
        if current["is_system"] or current["user_id"] != user_id:
            raise PermissionError("Нельзя удалить этот сценарий")
        dp = current.get("dataset_path")
        if dp:
            p = Path(str(dp))
            if p.exists() and STORAGE_DIR.resolve() in p.resolve().parents:
                p.unlink(missing_ok=True)
        self.db.table("scenarios").delete().eq("id", scenario_id).eq(
            "user_id", user_id
        ).execute()

    def duplicate_scenario(self, scenario_id: str, user_id: str) -> dict:
        src = self.get_scenario(scenario_id, user_id)
        if not src:
            raise KeyError("Сценарий не найден")
        row = self.create_scenario(
            user_id,
            {
                "name": f"{src['name']} (копия)",
                "description": src.get("description") or "",
                "problem_type": src["problem_type"],
                "config": src.get("config") or {},
                "default_ga_params": src.get("default_ga_params") or {},
            },
        )
        src_path = src.get("dataset_path")
        if src_path and Path(str(src_path)).exists():
            name = src.get("dataset_name") or Path(str(src_path)).name
            content = Path(str(src_path)).read_bytes()
            row = self.save_dataset(row["id"], user_id, name, content)
        return row

    def save_dataset(
        self, scenario_id: str, user_id: str, filename: str, content: bytes
    ) -> dict:
        current = self.get_scenario(scenario_id, user_id)
        if not current:
            raise KeyError("Сценарий не найден")
        if current["is_system"] or current["user_id"] != user_id:
            raise PermissionError("Нельзя загрузить данные в этот сценарий")

        dest_dir = STORAGE_DIR / user_id
        dest_dir.mkdir(parents=True, exist_ok=True)
        safe = Path(filename).name
        dest = dest_dir / f"{scenario_id}_{safe}"
        dest.write_bytes(content)

        # mirror into Supabase Storage (best-effort)
        storage_path = f"{user_id}/{scenario_id}_{safe}"
        try:
            self.db.storage.from_("datasets").upload(
                storage_path,
                content,
                {"content-type": "text/csv", "upsert": "true"},
            )
        except Exception:
            pass

        res = (
            self.db.table("scenarios")
            .update(
                {
                    "dataset_path": str(dest),
                    "dataset_name": safe,
                    "updated_at": _now(),
                }
            )
            .eq("id", scenario_id)
            .eq("user_id", user_id)
            .execute()
        )
        return _normalize_scenario(res.data[0])

    # ---- runs ----
    def create_run(self, row: dict) -> dict:
        run_id = row.get("id") or str(uuid.uuid4())
        insert = {
            "id": run_id,
            "user_id": row["user_id"],
            "scenario_id": row.get("scenario_id") or None,
            "scenario_name": row.get("scenario_name") or "",
            "algorithm": row["algorithm"],
            "params": row.get("params") or {},
            "metrics": row.get("metrics") or {},
            "objective_names": row.get("objective_names") or [],
            "variable_names": row.get("variable_names") or [],
            "maximize": row.get("maximize") or [],
            "status": row.get("status") or "completed",
            "duration_ms": int(row.get("duration_ms") or 0),
            "created_at": row.get("created_at") or _now(),
        }
        res = self.db.table("optimization_runs").insert(insert).execute()
        pareto = row.get("pareto") or []
        if pareto:
            points = [
                {
                    "run_id": run_id,
                    "objectives": p["objectives"],
                    "x": p["x"],
                }
                for p in pareto
            ]
            self.db.table("pareto_points").insert(points).execute()
        return _normalize_run(res.data[0], pareto)

    def list_runs(self, user_id: str) -> list[dict]:
        res = (
            self.db.table("optimization_runs")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
        return [_normalize_run(r, None) for r in (res.data or [])]

    def get_run(self, run_id: str, user_id: str) -> dict | None:
        res = (
            self.db.table("optimization_runs")
            .select("*")
            .eq("id", run_id)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        if not res.data:
            return None
        pts = (
            self.db.table("pareto_points")
            .select("objectives,x")
            .eq("run_id", run_id)
            .execute()
            .data
            or []
        )
        pareto = [{"objectives": p["objectives"], "x": p["x"]} for p in pts]
        return _normalize_run(res.data[0], pareto)

    def ensure_user(self, email: str, password: str, display_name: str) -> dict:
        listed = self.db.auth.admin.list_users()
        users = getattr(listed, "users", None) or listed or []
        for u in users:
            u_email = getattr(u, "email", None) or (u.get("email") if isinstance(u, dict) else None)
            if u_email and str(u_email).lower() == email.lower():
                uid = str(getattr(u, "id", None) or u.get("id"))
                return {
                    "id": uid,
                    "email": str(u_email),
                    "display_name": display_name,
                    "created": False,
                }
        created = self.db.auth.admin.create_user(
            {
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"display_name": display_name},
            }
        )
        user = created.user
        return {
            "id": str(user.id),
            "email": user.email or email,
            "display_name": display_name,
            "created": True,
        }

    def update_system_scenario(self, scenario_id: str, patch: dict) -> dict:
        current = self.get_scenario(scenario_id, None)
        if not current:
            raise KeyError("Сценарий не найден")
        if not current["is_system"]:
            raise PermissionError("Можно менять только системные сценарии")
        data: dict[str, Any] = {"updated_at": _now()}
        for key in ("name", "description", "config", "default_ga_params"):
            if key in patch and patch[key] is not None:
                data[key] = patch[key]
        res = (
            self.db.table("scenarios")
            .update(data)
            .eq("id", scenario_id)
            .eq("is_system", True)
            .execute()
        )
        if not res.data:
            raise KeyError("Сценарий не найден")
        return _normalize_scenario(res.data[0])

    def save_system_dataset(
        self, scenario_id: str, filename: str, content: bytes
    ) -> dict:
        current = self.get_scenario(scenario_id, None)
        if not current:
            raise KeyError("Сценарий не найден")
        if not current["is_system"]:
            raise PermissionError("Можно менять только системные сценарии")
        dest_dir = STORAGE_DIR / "system"
        dest_dir.mkdir(parents=True, exist_ok=True)
        safe = Path(filename).name
        dest = dest_dir / f"{scenario_id}_{safe}"
        dest.write_bytes(content)
        try:
            self.db.storage.from_("datasets").upload(
                f"system/{scenario_id}_{safe}",
                content,
                {"content-type": "text/csv", "upsert": "true"},
            )
        except Exception:
            pass
        res = (
            self.db.table("scenarios")
            .update(
                {
                    "dataset_path": str(dest),
                    "dataset_name": safe,
                    "updated_at": _now(),
                }
            )
            .eq("id", scenario_id)
            .eq("is_system", True)
            .execute()
        )
        return _normalize_scenario(res.data[0])

    def list_system_scenarios(self) -> list[dict]:
        rows = (
            self.db.table("scenarios")
            .select("*")
            .eq("is_system", True)
            .order("name")
            .execute()
            .data
            or []
        )
        return [_normalize_scenario(r) for r in rows]

    def _list_auth_users(self) -> list[dict]:
        """Auth Admin list_users() возвращает list[User], не объект с .users."""
        profiles: dict[str, dict] = {}
        try:
            for row in (
                self.db.table("profiles")
                .select("id,display_name,created_at")
                .execute()
                .data
                or []
            ):
                profiles[str(row["id"])] = {
                    "display_name": row.get("display_name") or "",
                    "created_at": str(row.get("created_at") or ""),
                }
        except Exception:
            profiles = {}

        by_id: dict[str, dict] = {}
        try:
            listed = self.db.auth.admin.list_users()
            # SDK: list[User]; старые обёртки могли отдавать объект с .users
            raw_users = getattr(listed, "users", None) or listed or []
            for u in raw_users:
                if isinstance(u, dict):
                    uid = str(u.get("id") or "")
                    email = u.get("email") or ""
                    meta = u.get("user_metadata") or {}
                    created = str(u.get("created_at") or "")
                else:
                    uid = str(getattr(u, "id", "") or "")
                    email = getattr(u, "email", None) or ""
                    meta = getattr(u, "user_metadata", None) or {}
                    created = str(getattr(u, "created_at", "") or "")
                if not uid:
                    continue
                prof = profiles.get(uid) or {}
                by_id[uid] = {
                    "id": uid,
                    "email": email,
                    "display_name": (meta or {}).get("display_name")
                    or prof.get("display_name")
                    or "",
                    "created_at": created or prof.get("created_at") or "",
                }
        except Exception:
            pass

        for uid, prof in profiles.items():
            if uid in by_id:
                if not by_id[uid].get("display_name") and prof.get("display_name"):
                    by_id[uid]["display_name"] = prof["display_name"]
                continue
            by_id[uid] = {
                "id": uid,
                "email": "",
                "display_name": prof.get("display_name") or "",
                "created_at": prof.get("created_at") or "",
            }
        return list(by_id.values())

    def admin_stats(self) -> dict:
        from .store import _build_admin_stats

        scenarios = [
            _normalize_scenario(r)
            for r in (self.db.table("scenarios").select("*").execute().data or [])
        ]
        runs = [
            _normalize_run(r, None)
            for r in (
                self.db.table("optimization_runs").select("*").execute().data or []
            )
        ]
        return _build_admin_stats(self._list_auth_users(), scenarios, runs)

    def list_users_admin(self) -> list[dict]:
        from collections import Counter

        runs = (
            self.db.table("optimization_runs").select("user_id").execute().data or []
        )
        runs_by_user = Counter(str(r.get("user_id")) for r in runs if r.get("user_id"))
        users = {str(u["id"]): {**u, "runs": 0} for u in self._list_auth_users()}
        for uid, count in runs_by_user.items():
            if uid in users:
                users[uid]["runs"] = count
            else:
                users[uid] = {
                    "id": uid,
                    "email": "",
                    "display_name": "",
                    "created_at": "",
                    "runs": count,
                }
        out = list(users.values())
        out.sort(key=lambda x: x.get("created_at") or "", reverse=True)
        return out

    def create_user_admin(
        self, email: str, password: str, display_name: str
    ) -> dict:
        created = self.db.auth.admin.create_user(
            {
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"display_name": display_name},
            }
        )
        user = created.user
        uid = str(user.id)
        try:
            self.db.table("profiles").upsert(
                {"id": uid, "display_name": display_name}
            ).execute()
        except Exception:
            pass
        return {
            "id": uid,
            "email": user.email or email,
            "display_name": display_name,
            "created_at": str(getattr(user, "created_at", "") or _now()),
            "runs": 0,
        }

    def update_user_admin(
        self, user_id: str, patch: dict, *, actor_id: str | None = None
    ) -> dict:
        attrs: dict[str, Any] = {}
        if "display_name" in patch and patch["display_name"] is not None:
            attrs["user_metadata"] = {"display_name": str(patch["display_name"])[:80]}
        if patch.get("password"):
            attrs["password"] = str(patch["password"])
        if attrs:
            self.db.auth.admin.update_user_by_id(user_id, attrs)
        if "display_name" in patch and patch["display_name"] is not None:
            try:
                self.db.table("profiles").upsert(
                    {
                        "id": user_id,
                        "display_name": str(patch["display_name"])[:80],
                    }
                ).execute()
            except Exception:
                pass
        users = {u["id"]: u for u in self._list_auth_users()}
        u = users.get(str(user_id))
        if not u:
            raise KeyError("Пользователь не найден")
        return {**u, "runs": 0}

    def delete_user_admin(self, user_id: str, *, actor_id: str | None = None) -> None:
        if actor_id and str(actor_id) == str(user_id):
            raise PermissionError("Нельзя удалить свою учётную запись")
        # чужие сценарии/прогоны оставляем или чистим — чистим прогоны и user scenarios
        try:
            self.db.table("optimization_runs").delete().eq("user_id", user_id).execute()
        except Exception:
            pass
        try:
            self.db.table("scenarios").delete().eq("user_id", user_id).eq(
                "is_system", False
            ).execute()
        except Exception:
            pass
        self.db.auth.admin.delete_user(user_id)
