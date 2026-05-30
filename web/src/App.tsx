import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { api, User } from "./api";
import { Header } from "./components/Header";
import { useLevelUpDetector } from "./components/Toast";

const PUBLIC_PATHS = new Set(["/login", "/signup"]);

export default function App() {
  const nav = useNavigate();
  const loc = useLocation();

  const { data: me, isLoading } = useQuery<User | null>({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api.get<User>("/auth/me");
      } catch {
        return null;
      }
    },
    refetchInterval: 60_000,
  });
  useLevelUpDetector(me?.level);

  // Redirect to /login if user lands on a protected page without auth
  useEffect(() => {
    if (isLoading) return;
    if (!me && !PUBLIC_PATHS.has(loc.pathname)) {
      nav("/login", { replace: true, state: { from: loc.pathname } });
    }
  }, [me, isLoading, loc.pathname, nav]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white/40">
        <div className="animate-pulse text-sm">Loading…</div>
      </div>
    );
  }

  // Auth pages get the full screen — no Header, no max-width, no footer
  if (PUBLIC_PATHS.has(loc.pathname)) {
    return (
      <div className="min-h-screen">
        <Outlet />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header me={me ?? null} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8">
        <Outlet />
      </main>
      <footer className="text-center text-xs text-white/30 py-8">
        © 2026 World Cup Prediction Hub
      </footer>
    </div>
  );
}
