"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { CsvUploadHint } from "../../components/CsvUploadHint";
import { algorithmLabel, problemTypeLabel } from "../../lib/labels";
import type {
  AdminStats,
  AdminUser,
  Algorithm,
  ProblemType,
  Scenario,
} from "../../lib/types";

type Tab = "stats" | "users" | "demos";

function formatUserLabel(u: {
  email?: string;
  display_name?: string;
  user_label?: string;
}) {
  if (u.user_label) return u.user_label;
  const name = (u.display_name || "").trim();
  const email = (u.email || "").trim();
  if (name && email) return `${name} · ${email}`;
  return email || name || "Неизвестный";
}

export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("stats");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [system, setSystem] = useState<Scenario[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [editUserId, setEditUserId] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editPassword, setEditPassword] = useState("");

  async function load() {
    try {
      const [s, scen, us] = await Promise.all([
        api.adminStats(),
        api.adminListSystemScenarios(),
        api.adminListUsers(),
      ]);
      setStats(s);
      setSystem(scen);
      setUsers(us);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Нет доступа");
    }
  }

  useEffect(() => {
    if (user?.is_admin) load();
  }, [user?.is_admin]);

  if (!user?.is_admin) {
    return (
      <div className="panel">
        <p className="text-[var(--danger)]">Доступ только для администратора.</p>
        <Link href="/scenarios" className="text-sm text-[var(--accent)] hover:underline">
          К сценариям
        </Link>
      </div>
    );
  }

  async function saveSystem() {
    if (!editId) return;
    setBusy(true);
    setError("");
    try {
      await api.adminUpdateSystemScenario(editId, { name, description });
      if (file) {
        await api.adminUploadSystemDataset(editId, file);
        setFile(null);
      }
      setEditId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения");
    } finally {
      setBusy(false);
    }
  }

  async function createUser() {
    setBusy(true);
    setError("");
    try {
      await api.adminCreateUser({
        email: newEmail.trim(),
        password: newPassword,
        display_name: newDisplayName.trim(),
      });
      setNewEmail("");
      setNewPassword("");
      setNewDisplayName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать");
    } finally {
      setBusy(false);
    }
  }

  async function saveUser() {
    if (!editUserId) return;
    setBusy(true);
    setError("");
    try {
      const body: { display_name?: string; password?: string } = {
        display_name: editDisplayName.trim(),
      };
      if (editPassword.trim()) body.password = editPassword.trim();
      await api.adminUpdateUser(editUserId, body);
      setEditUserId(null);
      setEditPassword("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось сохранить");
    } finally {
      setBusy(false);
    }
  }

  async function removeUser(u: AdminUser) {
    if (u.id === user?.user_id) {
      setError("Нельзя удалить свою учётную запись");
      return;
    }
    if (
      !window.confirm(
        `Удалить пользователя ${formatUserLabel(u)}? Сценарии и прогоны этого пользователя будут удалены.`
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.adminDeleteUser(u.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось удалить");
    } finally {
      setBusy(false);
    }
  }

  const maxDay = Math.max(1, ...(stats?.activity_by_day.map((d) => d.runs) || [1]));

  const tabs: { id: Tab; label: string }[] = [
    { id: "stats", label: "Статистика" },
    { id: "users", label: "Пользователи" },
    { id: "demos", label: "Системные сценарии" },
  ];

  return (
    <div>
      <div className="section">
        <h1 className="font-display text-3xl">Админ</h1>
      </div>

      <div className="mb-5 flex flex-wrap gap-1 border-b border-[var(--line)]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`px-3 py-2 text-sm transition-colors ${
              tab === t.id
                ? "border-b-2 border-[var(--accent)] text-[var(--ink)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="mb-4 text-sm text-[var(--danger)]">{error}</p>}

      {tab === "stats" && stats && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Пользователи" value={stats.totals.users} />
            <StatCard label="Прогоны" value={stats.totals.runs} />
            <StatCard
              label="Сценарии"
              value={`${stats.totals.scenarios} / ${stats.totals.system_scenarios} системных`}
            />
            <StatCard
              label="Медиана времени"
              value={`${stats.totals.median_duration_ms} мс`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="panel">
              <h2 className="font-display text-lg mb-3">Популярные сценарии</h2>
              <ul className="space-y-2 text-sm">
                {stats.top_scenarios.map((s) => (
                  <li key={s.scenario_id} className="flex justify-between gap-2">
                    <span>
                      {s.name}
                      {s.is_system ? " · системный" : ""}
                    </span>
                    <span className="text-[var(--muted)]">{s.runs}</span>
                  </li>
                ))}
                {!stats.top_scenarios.length && (
                  <li className="text-[var(--muted)]">Пока нет прогонов</li>
                )}
              </ul>
            </div>

            <div className="panel space-y-4">
              <div>
                <h2 className="font-display text-lg mb-2">Алгоритмы</h2>
                <ul className="space-y-1 text-sm">
                  {Object.entries(stats.by_algorithm).map(([k, v]) => (
                    <li key={k} className="flex justify-between">
                      <span>{algorithmLabel[k as Algorithm] || k}</span>
                      <span className="text-[var(--muted)]">{v}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="font-display text-lg mb-2">Типы задач</h2>
                <ul className="space-y-1 text-sm">
                  {Object.entries(stats.by_problem_type).map(([k, v]) => (
                    <li key={k} className="flex justify-between">
                      <span>{problemTypeLabel[k as ProblemType] || k}</span>
                      <span className="text-[var(--muted)]">{v}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="panel">
            <h2 className="font-display text-lg mb-3">Активность (30 дней)</h2>
            <div className="flex items-end gap-1 h-24">
              {stats.activity_by_day.map((d) => (
                <div
                  key={d.day}
                  title={`${d.day}: ${d.runs}`}
                  className="flex-1 min-w-0 rounded-sm bg-[var(--accent)]"
                  style={{
                    height: `${Math.max(4, (d.runs / maxDay) * 100)}%`,
                    opacity: d.runs ? 1 : 0.2,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="panel overflow-x-auto">
            <h2 className="font-display text-lg mb-3">Недавние прогоны</h2>
            <table className="w-full text-sm text-left">
              <thead className="text-[var(--muted)]">
                <tr>
                  <th className="py-1 pr-3 font-medium">Сценарий</th>
                  <th className="py-1 pr-3 font-medium">Алгоритм</th>
                  <th className="py-1 pr-3 font-medium">Пользователь</th>
                  <th className="py-1 pr-3 font-medium">мс</th>
                  <th className="py-1 font-medium">Когда</th>
                </tr>
              </thead>
              <tbody>
                {stats.recent_runs.map((r) => (
                  <tr key={r.id} className="border-t border-[var(--line)]">
                    <td className="py-1.5 pr-3">{r.scenario_name}</td>
                    <td className="py-1.5 pr-3">
                      {algorithmLabel[r.algorithm as Algorithm] || r.algorithm}
                    </td>
                    <td className="py-1.5 pr-3">{formatUserLabel(r)}</td>
                    <td className="py-1.5 pr-3">{r.duration_ms}</td>
                    <td className="py-1.5">
                      {new Date(r.created_at).toLocaleString("ru-RU")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="panel overflow-x-auto">
            <h2 className="font-display text-lg mb-3">Пользователи по активности</h2>
            <ul className="space-y-1 text-sm">
              {stats.users.map((u) => (
                <li key={u.id} className="flex justify-between gap-2">
                  <span>{formatUserLabel(u)}</span>
                  <span className="text-[var(--muted)]">{u.runs} прог.</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="space-y-5">
          <div className="panel space-y-3">
            <h2 className="font-display text-lg">Новый пользователь</h2>
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <div className="label-row">Ник</div>
                <input
                  className="field"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="Имя"
                />
              </div>
              <div>
                <div className="label-row">Почта</div>
                <input
                  className="field"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="user@example.com"
                />
              </div>
              <div>
                <div className="label-row">Пароль</div>
                <input
                  className="field"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="минимум 6 символов"
                />
              </div>
            </div>
            <button
              className="btn"
              type="button"
              disabled={busy || !newEmail.trim() || newPassword.length < 6}
              onClick={createUser}
            >
              Создать
            </button>
          </div>

          <div className="space-y-3">
            {users.map((u) => (
              <div key={u.id} className="panel space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{formatUserLabel(u)}</div>
                    <p className="text-sm text-[var(--muted)]">
                      {u.runs} прог.
                      {u.created_at
                        ? ` · ${new Date(u.created_at).toLocaleString("ru-RU")}`
                        : ""}
                      {u.id === user?.user_id ? " · вы" : ""}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="btn-ghost"
                      type="button"
                      onClick={() => {
                        setEditUserId(u.id);
                        setEditDisplayName(u.display_name || "");
                        setEditPassword("");
                      }}
                    >
                      Изменить
                    </button>
                    <button
                      className="btn-ghost text-[var(--danger)]"
                      type="button"
                      disabled={busy || u.id === user?.user_id}
                      onClick={() => removeUser(u)}
                    >
                      Удалить
                    </button>
                  </div>
                </div>
                {editUserId === u.id && (
                  <div className="grid gap-3 border-t border-[var(--line)] pt-3 md:grid-cols-2">
                    <div>
                      <div className="label-row">Ник</div>
                      <input
                        className="field"
                        value={editDisplayName}
                        onChange={(e) => setEditDisplayName(e.target.value)}
                      />
                    </div>
                    <div>
                      <div className="label-row">Новый пароль</div>
                      <input
                        className="field"
                        type="password"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="оставить пустым — без смены"
                      />
                    </div>
                    <div className="md:col-span-2 flex gap-2">
                      <button
                        className="btn"
                        type="button"
                        disabled={busy}
                        onClick={saveUser}
                      >
                        Сохранить
                      </button>
                      <button
                        className="btn-ghost"
                        type="button"
                        onClick={() => setEditUserId(null)}
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {!users.length && (
              <p className="text-sm text-[var(--muted)]">Пользователей пока нет</p>
            )}
          </div>
        </div>
      )}

      {tab === "demos" && (
        <div className="space-y-3">
          {system.map((s) => (
            <div key={s.id} className="panel space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-display text-lg">{s.name}</div>
                  <p className="text-sm text-[var(--muted)]">
                    {problemTypeLabel[s.problem_type]} ·{" "}
                    {s.dataset_name || (s.problem_type === "zdt" ? "без CSV" : "нет файла")}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link className="btn-ghost" href={`/scenarios/${s.id}`}>
                    Открыть
                  </Link>
                  <button
                    className="btn"
                    type="button"
                    onClick={() => {
                      setEditId(s.id);
                      setName(s.name);
                      setDescription(s.description || "");
                      setFile(null);
                    }}
                  >
                    Изменить
                  </button>
                </div>
              </div>
              {editId === s.id && (
                <div className="grid gap-3 border-t border-[var(--line)] pt-3 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <div className="label-row">Название</div>
                    <input
                      className="field"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <div className="label-row">Описание</div>
                    <textarea
                      className="field"
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>
                  {s.problem_type !== "zdt" && (
                    <div className="md:col-span-2">
                      <div className="label-row">Новый CSV</div>
                      <input
                        type="file"
                        accept=".csv"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                      />
                      <CsvUploadHint />
                    </div>
                  )}
                  <div className="md:col-span-2 flex gap-2">
                    <button
                      className="btn"
                      type="button"
                      disabled={busy}
                      onClick={saveSystem}
                    >
                      Сохранить
                    </button>
                    <button
                      className="btn-ghost"
                      type="button"
                      onClick={() => setEditId(null)}
                    >
                      Отмена
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="panel">
      <div className="text-sm text-[var(--muted)]">{label}</div>
      <div className="mt-1 font-display text-2xl">{value}</div>
    </div>
  );
}
