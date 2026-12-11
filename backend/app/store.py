from __future__ import annotations

import json
import shutil
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import bcrypt  # noqa: F401 — used by LocalStore helpers

from .config import DATA_DIR, STORAGE_DIR, STORE_DIR

_lock = threading.Lock()


def _hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _read_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def _write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


class LocalStore:
    def __init__(self) -> None:
        STORE_DIR.mkdir(parents=True, exist_ok=True)
        STORAGE_DIR.mkdir(parents=True, exist_ok=True)
        self.users_path = STORE_DIR / "users.json"
        self.scenarios_path = STORE_DIR / "scenarios.json"
        self.runs_path = STORE_DIR / "runs.json"
        self._ensure_seeded()
        self._ensure_demo_user()

    def _ensure_seeded(self) -> None:
        with _lock:
            scenarios = _read_json(self.scenarios_path, [])
            if scenarios:
                return
            scenarios = self._system_scenarios()
            _write_json(self.scenarios_path, scenarios)
            if not self.users_path.exists():
                _write_json(self.users_path, [])
            if not self.runs_path.exists():
                _write_json(self.runs_path, [])

    def _ensure_demo_user(self) -> None:
        """Seed demo account for local / ephemeral Vercel demos."""
        try:
            self.ensure_user("demo_user@mko-ga.local", "DemoUser123!", "Demo User")
        except Exception:
            pass

    def _system_scenarios(self) -> list[dict[str, Any]]:
        portfolio_src = DATA_DIR / "sample_portfolio_returns.csv"
        linear_src = DATA_DIR / "sample_linear_mo.csv"
        sys_dir = STORAGE_DIR / "system"
        sys_dir.mkdir(parents=True, exist_ok=True)
        portfolio_dst = sys_dir / "sample_portfolio_returns.csv"
        linear_dst = sys_dir / "sample_linear_mo.csv"
        if portfolio_src.exists() and not portfolio_dst.exists():
            shutil.copy2(portfolio_src, portfolio_dst)
        if linear_src.exists() and not linear_dst.exists():
            shutil.copy2(linear_src, linear_dst)

        now = _now()
        default_ga = {
            "population_size": 60,
            "generations": 80,
            "crossover_prob": 0.9,
            "mutation_prob": 0.15,
            "mutation_eta": 20.0,
            "crossover_eta": 20.0,
            "crossover_type": "sbx",
            "mutation_type": "polynomial",
            "blend_alpha": 0.5,
            "mutation_sigma": 0.1,
            "seed": 42,
        }
        return [
            {
                "id": "sys-portfolio",
                "user_id": None,
                "name": "Портфель (sample)",
                "description": "Демо: доходность vs риск по sample CSV доходностей активов.",
                "problem_type": "portfolio",
                "config": {
                    "objective_names": ["Доходность", "Риск"],
                    "maximize": [True, False],
                },
                "default_ga_params": default_ga,
                "dataset_path": str(portfolio_dst),
                "dataset_name": "sample_portfolio_returns.csv",
                "is_system": True,
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": "sys-linear",
                "user_id": None,
                "name": "Линейная МКО (sample)",
                "description": "Две линейные цели (прибыль max, затраты min). Сравните симплекс (точный) и NSGA-II/VEGA.",
                "problem_type": "linear_mo",
                "config": {
                    "objective_names": ["Прибыль", "Затраты"],
                    "maximize": [True, False],
                    "low": [0, 0, 0, 0, 0],
                    "high": [1, 1, 1, 1, 1],
                    "simplex": True,
                },
                "default_ga_params": default_ga,
                "dataset_path": str(linear_dst),
                "dataset_name": "sample_linear_mo.csv",
                "is_system": True,
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": "sys-zdt1",
                "user_id": None,
                "name": "ZDT1 (бенчмарк)",
                "description": "Классическая тестовая задача ZDT1 без CSV.",
                "problem_type": "zdt",
                "config": {
                    "variant": "zdt1",
                    "n_var": 10,
                    "objective_names": ["f1", "f2"],
                },
                "default_ga_params": {
                    **default_ga,
                    "population_size": 80,
                    "generations": 100,
                },
                "dataset_path": None,
                "dataset_name": None,
                "is_system": True,
                "created_at": now,
                "updated_at": now,
            },
        ]

    # ---- users ----
    def create_user(self, email: str, password: str, display_name: str) -> dict:
        with _lock:
            users = _read_json(self.users_path, [])
            if any(u["email"].lower() == email.lower() for u in users):
                raise ValueError("Пользователь с таким email уже существует")
            user = {
                "id": str(uuid.uuid4()),
                "email": email.lower(),
                "display_name": display_name or email.split("@")[0],
                "password_hash": _hash_password(password),
                "created_at": _now(),
            }
            users.append(user)
            _write_json(self.users_path, users)
            return {k: v for k, v in user.items() if k != "password_hash"}

    def authenticate(self, email: str, password: str) -> dict | None:
        users = _read_json(self.users_path, [])
        for u in users:
            if u["email"].lower() == email.lower() and _verify_password(
                password, u["password_hash"]
            ):
                return {k: v for k, v in u.items() if k != "password_hash"}
        return None

    def get_user(self, user_id: str) -> dict | None:
        users = _read_json(self.users_path, [])
        for u in users:
            if u["id"] == user_id:
                return {k: v for k, v in u.items() if k != "password_hash"}
        return None

    # ---- scenarios ----
    def list_scenarios(self, user_id: str) -> list[dict]:
        scenarios = _read_json(self.scenarios_path, [])
        return [
            s
            for s in scenarios
            if s.get("is_system") or s.get("user_id") == user_id
        ]

    def get_scenario(self, scenario_id: str, user_id: str | None = None) -> dict | None:
        for s in _read_json(self.scenarios_path, []):
            if s["id"] != scenario_id:
                continue
            if s.get("is_system"):
                return s
            if user_id is None or s.get("user_id") == user_id:
                return s
        return None

    def create_scenario(self, user_id: str, payload: dict) -> dict:
        with _lock:
            scenarios = _read_json(self.scenarios_path, [])
            now = _now()
            row = {
                "id": str(uuid.uuid4()),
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
            scenarios.append(row)
            _write_json(self.scenarios_path, scenarios)
            return row

    def update_scenario(self, scenario_id: str, user_id: str, patch: dict) -> dict:
        with _lock:
            scenarios = _read_json(self.scenarios_path, [])
            for i, s in enumerate(scenarios):
                if s["id"] != scenario_id:
                    continue
                if s.get("is_system") or s.get("user_id") != user_id:
                    raise PermissionError("Нельзя изменить этот сценарий")
                for key in ("name", "description", "config", "default_ga_params"):
                    if key in patch and patch[key] is not None:
                        s[key] = patch[key]
                s["updated_at"] = _now()
                scenarios[i] = s
                _write_json(self.scenarios_path, scenarios)
                return s
            raise KeyError("Сценарий не найден")

    def delete_scenario(self, scenario_id: str, user_id: str) -> None:
        with _lock:
            scenarios = _read_json(self.scenarios_path, [])
            new = []
            found = False
            for s in scenarios:
                if s["id"] == scenario_id:
                    if s.get("is_system") or s.get("user_id") != user_id:
                        raise PermissionError("Нельзя удалить этот сценарий")
                    found = True
                    # remove dataset file if under storage/user
                    dp = s.get("dataset_path")
                    if dp:
                        p = Path(dp)
                        if p.exists() and STORAGE_DIR in p.resolve().parents:
                            p.unlink(missing_ok=True)
                    continue
                new.append(s)
            if not found:
                raise KeyError("Сценарий не найден")
            _write_json(self.scenarios_path, new)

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
        if src.get("dataset_path") and Path(src["dataset_path"]).exists():
            dest_dir = STORAGE_DIR / user_id
            dest_dir.mkdir(parents=True, exist_ok=True)
            name = src.get("dataset_name") or Path(src["dataset_path"]).name
            dest = dest_dir / f"{row['id']}_{name}"
            shutil.copy2(src["dataset_path"], dest)
            with _lock:
                scenarios = _read_json(self.scenarios_path, [])
                for i, s in enumerate(scenarios):
                    if s["id"] == row["id"]:
                        s["dataset_path"] = str(dest)
                        s["dataset_name"] = name
                        s["updated_at"] = _now()
                        scenarios[i] = s
                        row = s
                        break
                _write_json(self.scenarios_path, scenarios)
        return row

    def save_dataset(
        self, scenario_id: str, user_id: str, filename: str, content: bytes
    ) -> dict:
        with _lock:
            scenarios = _read_json(self.scenarios_path, [])
            for i, s in enumerate(scenarios):
                if s["id"] != scenario_id:
                    continue
                if s.get("is_system") or s.get("user_id") != user_id:
                    raise PermissionError("Нельзя загрузить данные в этот сценарий")
                dest_dir = STORAGE_DIR / user_id
                dest_dir.mkdir(parents=True, exist_ok=True)
                safe = Path(filename).name
                dest = dest_dir / f"{scenario_id}_{safe}"
                dest.write_bytes(content)
                s["dataset_path"] = str(dest)
                s["dataset_name"] = safe
                s["updated_at"] = _now()
                scenarios[i] = s
                _write_json(self.scenarios_path, scenarios)
                return s
            raise KeyError("Сценарий не найден")

    # ---- runs ----
    def create_run(self, row: dict) -> dict:
        with _lock:
            runs = _read_json(self.runs_path, [])
            runs.append(row)
            _write_json(self.runs_path, runs)
            return row

    def list_runs(self, user_id: str) -> list[dict]:
        runs = _read_json(self.runs_path, [])
        return sorted(
            [r for r in runs if r.get("user_id") == user_id],
            key=lambda r: r.get("created_at", ""),
            reverse=True,
        )

    def get_run(self, run_id: str, user_id: str) -> dict | None:
        for r in _read_json(self.runs_path, []):
            if r["id"] == run_id and r.get("user_id") == user_id:
                return r
        return None

    def ensure_user(self, email: str, password: str, display_name: str) -> dict:
        existing = None
        for u in _read_json(self.users_path, []):
            if u["email"].lower() == email.lower():
                existing = u
                break
        if existing:
            return {
                "id": existing["id"],
                "email": existing["email"],
                "display_name": existing.get("display_name") or "",
                "created": False,
            }
        user = self.create_user(email, password, display_name)
        return {**user, "created": True}

    def update_system_scenario(self, scenario_id: str, patch: dict) -> dict:
        with _lock:
            scenarios = _read_json(self.scenarios_path, [])
            for i, s in enumerate(scenarios):
                if s["id"] != scenario_id:
                    continue
                if not s.get("is_system"):
                    raise PermissionError("Можно менять только системные сценарии")
                for key in ("name", "description", "config", "default_ga_params"):
                    if key in patch and patch[key] is not None:
                        s[key] = patch[key]
                s["updated_at"] = _now()
                scenarios[i] = s
                _write_json(self.scenarios_path, scenarios)
                return s
            raise KeyError("Сценарий не найден")

    def save_system_dataset(
        self, scenario_id: str, filename: str, content: bytes
    ) -> dict:
        with _lock:
            scenarios = _read_json(self.scenarios_path, [])
            for i, s in enumerate(scenarios):
                if s["id"] != scenario_id:
                    continue
                if not s.get("is_system"):
                    raise PermissionError("Можно менять только системные сценарии")
                dest_dir = STORAGE_DIR / "system"
                dest_dir.mkdir(parents=True, exist_ok=True)
                safe = Path(filename).name
                dest = dest_dir / f"{scenario_id}_{safe}"
                dest.write_bytes(content)
                s["dataset_path"] = str(dest)
                s["dataset_name"] = safe
                s["updated_at"] = _now()
                scenarios[i] = s
                _write_json(self.scenarios_path, scenarios)
                return s
            raise KeyError("Сценарий не найден")

    def admin_stats(self) -> dict:
        users = _read_json(self.users_path, [])
        scenarios = _read_json(self.scenarios_path, [])
        runs = _read_json(self.runs_path, [])
        return _build_admin_stats(users, scenarios, runs)

    def list_system_scenarios(self) -> list[dict]:
        return [s for s in _read_json(self.scenarios_path, []) if s.get("is_system")]

    def list_users_admin(self) -> list[dict]:
        from collections import Counter

        runs = _read_json(self.runs_path, [])
        runs_by_user = Counter(str(r.get("user_id")) for r in runs if r.get("user_id"))
        out = []
        for u in _read_json(self.users_path, []):
            uid = str(u["id"])
            out.append(
                {
                    "id": uid,
                    "email": u.get("email") or "",
                    "display_name": u.get("display_name") or "",
                    "created_at": u.get("created_at") or "",
                    "runs": runs_by_user.get(uid, 0),
                }
            )
        out.sort(key=lambda x: x.get("created_at") or "", reverse=True)
        return out

    def update_user_admin(
        self, user_id: str, patch: dict, *, actor_id: str | None = None
    ) -> dict:
        with _lock:
            users = _read_json(self.users_path, [])
            for i, u in enumerate(users):
                if str(u["id"]) != str(user_id):
                    continue
                if "display_name" in patch and patch["display_name"] is not None:
                    u["display_name"] = str(patch["display_name"])[:80]
                if patch.get("password"):
                    u["password_hash"] = _hash_password(str(patch["password"]))
                users[i] = u
                _write_json(self.users_path, users)
                return {
                    "id": str(u["id"]),
                    "email": u.get("email") or "",
                    "display_name": u.get("display_name") or "",
                    "created_at": u.get("created_at") or "",
                    "runs": 0,
                }
            raise KeyError("Пользователь не найден")

    def delete_user_admin(self, user_id: str, *, actor_id: str | None = None) -> None:
        if actor_id and str(actor_id) == str(user_id):
            raise PermissionError("Нельзя удалить свою учётную запись")
        with _lock:
            users = _read_json(self.users_path, [])
            new_users = [u for u in users if str(u["id"]) != str(user_id)]
            if len(new_users) == len(users):
                raise KeyError("Пользователь не найден")
            _write_json(self.users_path, new_users)
            # удаляем пользовательские сценарии и прогоны
            scenarios = _read_json(self.scenarios_path, [])
            keep_scen = [
                s
                for s in scenarios
                if s.get("is_system") or str(s.get("user_id")) != str(user_id)
            ]
            _write_json(self.scenarios_path, keep_scen)
            runs = _read_json(self.runs_path, [])
            keep_runs = [r for r in runs if str(r.get("user_id")) != str(user_id)]
            _write_json(self.runs_path, keep_runs)

    def create_user_admin(
        self, email: str, password: str, display_name: str
    ) -> dict:
        user = self.create_user(email, password, display_name)
        return {
            "id": str(user["id"]),
            "email": user.get("email") or email,
            "display_name": user.get("display_name") or display_name,
            "created_at": user.get("created_at") or _now(),
            "runs": 0,
        }


def _build_admin_stats(
    users: list[dict], scenarios: list[dict], runs: list[dict]
) -> dict:
    from collections import Counter, defaultdict
    from datetime import datetime, timedelta, timezone

    scen_by_id = {s["id"]: s for s in scenarios}
    system_count = sum(1 for s in scenarios if s.get("is_system"))
    user_scenario_count = len(scenarios) - system_count

    run_users = {r.get("user_id") for r in runs if r.get("user_id")}
    scenario_users = {s.get("user_id") for s in scenarios if s.get("user_id")}
    user_ids = {u.get("id") for u in users if u.get("id")} | run_users | scenario_users

    algo_counts = Counter(r.get("algorithm") or "unknown" for r in runs)
    type_counts: Counter[str] = Counter()
    scenario_run_counts: Counter[str] = Counter()
    for r in runs:
        sid = r.get("scenario_id") or ""
        scenario_run_counts[sid] += 1
        s = scen_by_id.get(sid)
        if s:
            type_counts[s.get("problem_type") or "unknown"] += 1
        else:
            type_counts["unknown"] += 1

    top_scenarios = []
    for sid, count in scenario_run_counts.most_common(10):
        s = scen_by_id.get(sid)
        name = (s or {}).get("name") or next(
            (rr.get("scenario_name") for rr in runs if rr.get("scenario_id") == sid),
            sid or "—",
        )
        top_scenarios.append(
            {
                "scenario_id": sid,
                "name": name,
                "problem_type": (s or {}).get("problem_type"),
                "is_system": bool((s or {}).get("is_system")),
                "runs": count,
            }
        )

    durations = [int(r.get("duration_ms") or 0) for r in runs]
    avg_duration = int(sum(durations) / len(durations)) if durations else 0
    sorted_d = sorted(durations)
    median_duration = (
        sorted_d[len(sorted_d) // 2] if sorted_d else 0
    )

    now = datetime.now(timezone.utc)
    by_day: dict[str, int] = defaultdict(int)
    for i in range(29, -1, -1):
        day = (now - timedelta(days=i)).date().isoformat()
        by_day[day] = 0
    for r in runs:
        raw = r.get("created_at") or ""
        try:
            day = datetime.fromisoformat(raw.replace("Z", "+00:00")).date().isoformat()
        except ValueError:
            continue
        if day in by_day:
            by_day[day] += 1

    email_by_id = {
        str(u.get("id")): (u.get("email") or "") for u in users if u.get("id")
    }
    name_by_id = {
        str(u.get("id")): (u.get("display_name") or "") for u in users if u.get("id")
    }
    recent = sorted(runs, key=lambda r: r.get("created_at") or "", reverse=True)[:15]
    recent_runs = []
    for r in recent:
        uid = str(r.get("user_id") or "")
        email = email_by_id.get(uid) or ""
        dname = name_by_id.get(uid) or ""
        if dname and email:
            label = f"{dname} · {email}"
        elif email:
            label = email
        elif dname:
            label = dname
        else:
            label = "Неизвестный"
        recent_runs.append(
            {
                "id": r.get("id"),
                "scenario_name": r.get("scenario_name"),
                "algorithm": r.get("algorithm"),
                "duration_ms": r.get("duration_ms"),
                "created_at": r.get("created_at"),
                "user_email": email,
                "user_display_name": dname,
                "user_label": label,
            }
        )

    users_summary = []
    runs_by_user = Counter(str(r.get("user_id")) for r in runs if r.get("user_id"))
    known = set(email_by_id.keys())
    for u in users:
        uid = str(u.get("id"))
        users_summary.append(
            {
                "id": uid,
                "email": u.get("email") or "",
                "display_name": u.get("display_name") or "",
                "runs": runs_by_user.get(uid, 0),
                "created_at": u.get("created_at") or "",
            }
        )
    for uid, count in runs_by_user.items():
        if uid not in known:
            users_summary.append(
                {
                    "id": uid,
                    "email": "",
                    "display_name": "Неизвестный",
                    "runs": count,
                    "created_at": "",
                }
            )
    users_summary.sort(key=lambda x: x["runs"], reverse=True)

    return {
        "totals": {
            "users": len(user_ids),
            "scenarios": len(scenarios),
            "system_scenarios": system_count,
            "user_scenarios": user_scenario_count,
            "runs": len(runs),
            "avg_duration_ms": avg_duration,
            "median_duration_ms": median_duration,
        },
        "by_algorithm": dict(algo_counts),
        "by_problem_type": dict(type_counts),
        "top_scenarios": top_scenarios,
        "activity_by_day": [{"day": d, "runs": by_day[d]} for d in sorted(by_day.keys())],
        "recent_runs": recent_runs,
        "users": users_summary[:50],
    }


_store: LocalStore | Any = None


def get_store():
    """LocalStore или SupabaseStore в зависимости от AUTH_MODE."""
    global _store
    if _store is None:
        from .config import get_settings

        if get_settings().auth_mode == "supabase":
            from .supabase_store import SupabaseStore

            _store = SupabaseStore()
        else:
            _store = LocalStore()
    return _store
