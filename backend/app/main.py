from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import router
from .config import get_settings
from .store import get_store

settings = get_settings()
app = FastAPI(
    title="Multiobjective GA Platform",
    description="NSGA-II / VEGA / симплекс, сценарии МКО (portfolio, linear_mo, zdt, custom)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.on_event("startup")
def on_startup() -> None:
    try:
        get_store()
    except Exception as exc:  # noqa: BLE001 — don't crash the whole function on seed I/O
        # LocalStore may fail on a cold read-only FS; first request will retry.
        print(f"store startup warning: {exc}")
