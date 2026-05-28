import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, User } from "./api";

export default function App() {
  const loc = useLocation();
  const nav = useNavigate();
  const { data: me } = useQuery<User | null>({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api.get<User>("/auth/me");
      } catch {
        return null;
      }
    },
  });

  async function logout() {
    await api.post("/auth/logout");
    window.location.href = "/login";
  }

  const isAuthPage = loc.pathname === "/login" || loc.pathname === "/signup";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-wc-green text-white sticky top-0 z-20 shadow">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <Link to="/matches" className="text-lg font-bold tracking-tight">
            ⚽ WC 2026 Hub
          </Link>
          <nav className="flex items-center gap-3 text-sm">
            <Link to="/matches" className="hover:text-wc-gold">Matches</Link>
            <Link to="/leaderboard" className="hover:text-wc-gold">Leaderboard</Link>
            <Link to="/rewards" className="hover:text-wc-gold">Rewards</Link>
            <Link to="/shop" className="hover:text-wc-gold">Shop</Link>
            {me ? (
              <>
                <Link to="/profile" className="hover:text-wc-gold">
                  {me.display_name} · {me.total_points}pt · L{me.level}
                </Link>
                <button onClick={logout} className="text-xs underline opacity-70 hover:opacity-100">
                  Log out
                </button>
              </>
            ) : !isAuthPage ? (
              <button
                onClick={() => nav("/login")}
                className="bg-wc-gold text-wc-ink font-semibold px-3 py-1 rounded"
              >
                Log in
              </button>
            ) : null}
          </nav>
        </div>
      </header>
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6">
        <Outlet />
      </main>
      <footer className="text-center text-xs text-white/40 py-4">
        © 2026 World Cup Prediction Hub
      </footer>
    </div>
  );
}
