"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "../../lib/auth";

export default function RegisterPage() {
  const { register, user } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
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
      await register(email, password, name);
      router.push("/scenarios");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка регистрации");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page flex min-h-screen items-center justify-center">
      <div className="w-full max-w-md panel fade-in">
        <p className="text-sm text-[var(--accent)] mb-2">МКО · ГА</p>
        <h1 className="font-display text-3xl mb-2">Регистрация</h1>
        <p className="text-sm text-[var(--muted)] mb-6">
          Сохраняйте сценарии и историю прогонов в своём аккаунте.
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <div className="label-row">Имя</div>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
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
            <div className="label-row">Пароль (мин. 6)</div>
            <input
              className="field"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
              autoComplete="new-password"
            />
          </div>
          {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
          <button className="btn w-full" disabled={busy} type="submit">
            {busy ? "Создаём…" : "Создать аккаунт"}
          </button>
        </form>
        <p className="mt-5 text-sm text-[var(--muted)]">
          Уже есть аккаунт?{" "}
          <Link className="text-[var(--accent)] underline-offset-2 hover:underline" href="/login">
            Войти
          </Link>
        </p>
      </div>
    </div>
  );
}
