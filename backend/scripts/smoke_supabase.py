from app.config import get_settings

get_settings.cache_clear()
import app.store as st
import app.supabase_client as sc

st._store = None
sc.get_service_client.cache_clear()
sc.get_anon_client.cache_clear()

from app.auth import _user_from_supabase_token
from app.store import get_store
import time

s = get_store()
email = f"mko{int(time.time())}@gmail.com"
u = s.create_user(email, "secret12", "MKO")
me = _user_from_supabase_token(u["access_token"])
print("me", me)

from fastapi.testclient import TestClient
from app.main import app

st._store = s
client = TestClient(app)
h = {"Authorization": f"Bearer {u['access_token']}"}
r = client.get("/api/scenarios", headers=h)
print("scenarios", r.status_code, len(r.json()))
opt = client.post(
    "/api/optimize",
    headers=h,
    json={
        "scenario_id": "11111111-1111-1111-1111-111111111111",
        "algorithm": "vega",
        "ga_params": {"population_size": 16, "generations": 6, "seed": 2},
    },
)
print(
    "opt",
    opt.status_code,
    opt.json().get("metrics", {}).get("pareto_size"),
    opt.json().get("detail"),
)
