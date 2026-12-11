"use client";

import { FormEvent, useState } from "react";
import { getSupabaseBrowser } from "../../lib/supabase";

/** Форма входа через Supabase Auth (AUTH_MODE=supabase). */
export function SupabaseLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const sb = getSupabaseBrowser();
      if (!sb) throw new Error("Supabase не настроен (проверьте NEXT_PUBLIC_SUPABASE_*)");
      const { data, error: err } = await sb.auth.signInWithPassword({ email, password });
      if (err) throw err;
      const session = data.session;
      if (!session) throw new Error("Нет сессии");
      const auth = {
        access_token: session.access_token,
        user_id: session.user.id,
        email: session.user.email || email,
        display_name:
          (session.user.user_metadata?.display_name as string) ||
          email.split("@")[0],
      };
      localStorage.setItem("auth", JSON.stringify(auth));
      localStorage.setItem("token", auth.access_token);
      window.location.href = "/scenarios";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка входа");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <label className="label">Email</label>
        <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div>
        <label className="label">Пароль</label>
        <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button className="btn w-full" disabled={busy} type="submit">
        {busy ? "Входим…" : "Войти через Supabase"}
      </button>
    </form>
  );
}
