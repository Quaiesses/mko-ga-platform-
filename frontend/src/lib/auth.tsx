"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api } from "./api";
import type { AuthUser } from "./types";

type AuthState = {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const raw = localStorage.getItem("auth");
    if (!raw) {
      setLoading(false);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as AuthUser;
      localStorage.setItem("token", parsed.access_token);
      setUser(parsed);
      api
        .me()
        .then((me) => {
          const next = {
            ...parsed,
            email: me.email,
            display_name: me.display_name,
            is_admin: me.is_admin,
          };
          localStorage.setItem("auth", JSON.stringify(next));
          setUser(next);
          setLoading(false);
        })
        .catch(() => {
          localStorage.removeItem("auth");
          localStorage.removeItem("token");
          setUser(null);
          setLoading(false);
        });
    } catch {
      setLoading(false);
    }
  }, []);

  const persist = (u: AuthUser) => {
    localStorage.setItem("auth", JSON.stringify(u));
    localStorage.setItem("token", u.access_token);
    setUser(u);
  };

  const login = useCallback(async (email: string, password: string) => {
    const u = await api.login(email, password);
    persist(u);
  }, []);

  const register = useCallback(
    async (email: string, password: string, name: string) => {
      const u = await api.register(email, password, name);
      persist(u);
    },
    []
  );

  const logout = useCallback(() => {
    localStorage.removeItem("auth");
    localStorage.removeItem("token");
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth outside provider");
  return ctx;
}
