import type {
  AdminStats,
  AdminUser,
  Algorithm,
  AuthUser,
  GAParams,
  Run,
  Scenario,
} from "./types";

// Локально по умолчанию :8000. На деплое — тот же origin (/api → FastAPI rewrite).
// Игнорируем NEXT_PUBLIC_API_URL=http://localhost:… если страница не на localhost
// (частая ошибка в Vercel Environment Variables).
function resolveApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  const onLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1");

  if (configured !== undefined && configured !== "") {
    const pointsToLocal = /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?/i.test(
      configured
    );
    if (!(pointsToLocal && !onLocalHost)) {
      return configured;
    }
  }
  if (process.env.VERCEL || (typeof window !== "undefined" && !onLocalHost)) {
    return "";
  }
  return "http://localhost:8000";
}

function authHeader(token?: string | null): HeadersInit {
  const t = token ?? (typeof window !== "undefined" ? localStorage.getItem("token") : null);
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const res = await fetch(`${resolveApiUrl()}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...authHeader(token),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const data = await res.json();
      detail = data.detail || JSON.stringify(data);
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  health: () => request<{ status: string; auth_mode: string }>("/api/health"),
  register: (email: string, password: string, display_name: string) =>
    request<AuthUser>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, display_name }),
    }),
  login: (email: string, password: string) =>
    request<AuthUser>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  me: () =>
    request<{ id: string; email: string; display_name: string; is_admin: boolean }>(
      "/api/auth/me"
    ),
  listScenarios: () => request<Scenario[]>("/api/scenarios"),
  getScenario: (id: string) => request<Scenario>(`/api/scenarios/${id}`),
  createScenario: (body: {
    name: string;
    description?: string;
    problem_type: string;
    config?: Record<string, unknown>;
    default_ga_params?: Partial<GAParams>;
  }) =>
    request<Scenario>("/api/scenarios", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateScenario: (id: string, body: Record<string, unknown>) =>
    request<Scenario>(`/api/scenarios/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteScenario: (id: string) =>
    request<{ ok: boolean }>(`/api/scenarios/${id}`, { method: "DELETE" }),
  duplicateScenario: (id: string) =>
    request<Scenario>(`/api/scenarios/${id}/duplicate`, { method: "POST" }),
  uploadDataset: async (id: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<Scenario>(`/api/scenarios/${id}/dataset`, {
      method: "POST",
      body: fd,
    });
  },
  optimize: (scenario_id: string, algorithm: Algorithm, ga_params?: Partial<GAParams>) =>
    request<Run>("/api/optimize", {
      method: "POST",
      body: JSON.stringify({ scenario_id, algorithm, ga_params }),
    }),
  listRuns: () => request<Run[]>("/api/runs"),
  getRun: (id: string) => request<Run>(`/api/runs/${id}`),
  compare: (run_id_a: string, run_id_b: string) =>
    request<{ run_a: Run; run_b: Run; summary: Record<string, unknown> }>(
      "/api/runs/compare",
      {
        method: "POST",
        body: JSON.stringify({ run_id_a, run_id_b }),
      }
    ),
  adminStats: () => request<AdminStats>("/api/admin/stats"),
  adminListSystemScenarios: () => request<Scenario[]>("/api/admin/scenarios"),
  adminUpdateSystemScenario: (id: string, body: Record<string, unknown>) =>
    request<Scenario>(`/api/admin/scenarios/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminUploadSystemDataset: async (id: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<Scenario>(`/api/admin/scenarios/${id}/dataset`, {
      method: "POST",
      body: fd,
    });
  },
  adminListUsers: () => request<AdminUser[]>("/api/admin/users"),
  adminCreateUser: (body: {
    email: string;
    password: string;
    display_name: string;
  }) =>
    request<AdminUser>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  adminUpdateUser: (
    id: string,
    body: { display_name?: string; password?: string }
  ) =>
    request<AdminUser>(`/api/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  adminDeleteUser: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/users/${id}`, { method: "DELETE" }),
};
