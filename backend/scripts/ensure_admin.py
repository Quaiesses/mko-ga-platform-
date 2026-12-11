"""Создаёт учётку администратора, если её ещё нет.

Использование из корня репозитория:
  backend\\.venv\\Scripts\\python backend\\scripts\\ensure_admin.py
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.config import get_settings  # noqa: E402
from app.store import get_store  # noqa: E402


def main() -> None:
    get_settings.cache_clear()
    settings = get_settings()
    emails = sorted(settings.admin_email_set)
    if not emails:
        print("ADMIN_EMAILS пуст — нечего создавать")
        return
    password = settings.admin_bootstrap_password
    store = get_store()
    for email in emails:
        result = store.ensure_user(email, password, "Admin")
        status = "создан" if result.get("created") else "уже есть"
        print(f"{email}: {status} (id={result.get('id')})")
    print(f"Пароль bootstrap: {password}")
    print("Войдите через /login; права админа по ADMIN_EMAILS.")


if __name__ == "__main__":
    main()
