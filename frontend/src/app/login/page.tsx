"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "../../lib/auth";

export default function LoginPage() {
  const { login, user } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) router.replace("/scenarios");
  }, [user, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email, password);
      router.push("/scenarios");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка входа");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page flex min-h-screen items-center justify-center">
      <div className="w-full max-w-md panel fade-in">
        <p className="text-sm text-[var(--accent)] mb-2">МКО · ГА</p>
        <h1 className="font-display text-3xl mb-2">Вход</h1>
        <p className="text-sm text-[var(--muted)] mb-6">
          Рабочий стенд многокритериальной оптимизации: NSGA-II и VEGA, фронт Парето.
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <div className="label-row">Email</div>
            <input
              className="field"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          <div>
            <div className="label-row">Пароль</div>
            <input
              className="field"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>
          {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
          <button className="btn w-full" disabled={busy} type="submit">
            {busy ? "Входим…" : "Войти"}
          </button>
        </form>
        <p className="mt-5 text-sm text-[var(--muted)]">
          Нет аккаунта?{" "}
          <Link className="text-[var(--accent)] underline-offset-2 hover:underline" href="/register">
            Создать
          </Link>
        </p>
      </div>
    </div>
  );
}
