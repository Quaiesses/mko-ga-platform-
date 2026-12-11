"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useAuth } from "../lib/auth";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/register");

  const links = useMemo(() => {
    const base = [
      { href: "/scenarios", label: "Сценарии" },
      { href: "/history", label: "История" },
      { href: "/compare", label: "Сравнение" },
      { href: "/help", label: "Справка" },
    ];
    if (user?.is_admin) {
      base.push({ href: "/admin", label: "Админ" });
    }
    return base;
  }, [user?.is_admin]);

  useEffect(() => {
    if (!loading && !user && !isAuthPage) {
      router.replace("/login");
    }
  }, [loading, user, isAuthPage, router]);

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center text-[var(--muted)]">
        Загрузка…
      </div>
    );
  }

  if (!user && !isAuthPage) {
    return null;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top,_#e6f2f6_0%,_transparent_70%)]" />
        <div className="relative">{children}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[rgba(247,248,250,0.92)] backdrop-blur">
        <div className="page flex items-center justify-between gap-4 !py-3">
          <div className="flex items-center gap-8">
            <Link href="/scenarios" className="font-display text-lg text-[var(--ink)]">
              МКО<span className="text-[var(--accent)]">·</span>ГА
            </Link>
            <nav className="flex flex-wrap gap-1 text-sm">
              {links.map((l) => {
                const active = pathname.startsWith(l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    className={
                      active
                        ? "rounded-md bg-[var(--accent-soft)] px-3 py-1.5 font-medium text-[var(--accent)]"
                        : "rounded-md px-3 py-1.5 text-[var(--muted)] hover:text-[var(--ink)]"
                    }
                  >
                    {l.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm text-[var(--muted)]">
            <span className="hidden sm:inline truncate max-w-[180px]">
              {user.display_name || user.email}
              {user.is_admin ? " · админ" : ""}
            </span>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                logout();
                router.push("/login");
              }}
            >
              Выйти
            </button>
          </div>
        </div>
      </header>
      <main className="page fade-in">{children}</main>
    </div>
  );
}
