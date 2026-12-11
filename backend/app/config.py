import os
import tempfile
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
# Sample CSV: monorepo `data/` locally; on Vercel backend service root may be `backend/`.
_DATA_CANDIDATES = (
    ROOT / "data",
    BACKEND_DIR / "data",
    Path(__file__).resolve().parents[1].parent / "data",
)
DATA_DIR = next((p for p in _DATA_CANDIDATES if p.is_dir()), ROOT / "data")

# Vercel / serverless: only /tmp is writable.
_VERCEL = bool(os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))
_RUNTIME_ROOT = Path(tempfile.gettempdir()) / "mko-ga" if _VERCEL else BACKEND_DIR
STORE_DIR = _RUNTIME_ROOT / "data" / "store"
STORAGE_DIR = _RUNTIME_ROOT / "storage"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    auth_mode: str = "local"  # local | supabase
    jwt_secret: str = "change-me-to-a-long-random-string"
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 72
    api_cors_origins: str = "http://localhost:3000"

    max_population: int = 200
    max_generations: int = 300
    max_csv_bytes: int = 1_048_576

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    admin_emails: str = "test_admin@gmail.com"
    admin_bootstrap_password: str = "Admin123!"

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip() for o in self.api_cors_origins.split(",") if o.strip()]
        # Same-origin rewrite still benefits from allowing the deployment URL.
        vercel_url = os.environ.get("VERCEL_URL")
        if vercel_url:
            origins.append(f"https://{vercel_url}")
        return origins

    @property
    def admin_email_set(self) -> set[str]:
        return {
            e.strip().lower()
            for e in self.admin_emails.split(",")
            if e.strip()
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()
