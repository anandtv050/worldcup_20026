import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";

const NAV = [
  { to: "/", label: "Today", end: true },
  { to: "/leaderboard", label: "Leaderboard" },
  { to: "/squads", label: "Squads" },
  { to: "/rewards", label: "Rewards" },
  { to: "/shop", label: "Shop" },
];

export function Header({ me }: { me: User | null }) {
  const nav = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMobileOpen(false), [loc.pathname]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function logout() {
    await api.post("/auth/logout").catch(() => {});
    qc.setQueryData(["me"], null);
    qc.invalidateQueries();
    nav("/login");
  }

  const isAuthPage = loc.pathname === "/login" || loc.pathname === "/signup";

  return (
    <header className="sticky top-0 z-30 bg-[#070B17]/85 backdrop-blur-xl border-b border-white/[0.06]">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
          {/* Soccer-ball logo: conic gradient ring + dark inner disc */}
          <span className="relative inline-flex w-9 h-9 rounded-full items-center justify-center text-lg"
                style={{
                  background: "conic-gradient(from 210deg at 50% 50%, #06B6D4, #0E7490, #F59E0B, #06B6D4)",
                }}>
            <span className="absolute inset-1 rounded-full bg-[#070B17] flex items-center justify-center">
              <span className="text-lg" aria-hidden>⚽</span>
            </span>
          </span>
          <div className="hidden sm:flex flex-col leading-tight">
            <span className="font-extrabold tracking-tight text-sm bg-gradient-to-r from-white to-white/70 bg-clip-text text-transparent">
              World Cup Hub
            </span>
            <span className="text-[9px] uppercase tracking-[0.2em] text-white/35 font-semibold">2026</span>
          </div>
        </Link>

        {me && (
          <nav className="hidden md:flex items-center gap-1 text-sm">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `relative px-3 py-1.5 rounded-md transition ${
                    isActive ? "text-white" : "text-white/55 hover:text-white"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span>{n.label}</span>
                    {isActive && (
                      <span className="absolute inset-x-3 -bottom-[13px] h-[2px] bg-gradient-to-r from-brand-400 to-accent-400 rounded-full" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-2">
          {me ? (
            <div ref={menuRef} className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2 hover:bg-white/5 px-1.5 py-1 rounded-full text-sm transition"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <span className="w-8 h-8 rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-bg-0 font-bold flex items-center justify-center text-xs">
                  {me.display_name.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden sm:inline text-xs text-white/55 tabular-nums">{me.total_points} pts</span>
              </button>
              {menuOpen && (
                <div
                  className="absolute right-0 mt-2 w-72 rounded-xl overflow-hidden ring-1 ring-white/10 z-50"
                  style={{
                    backgroundColor: "#0D1426",
                    boxShadow: "0 20px 50px -20px rgba(0,0,0,0.7), 0 8px 24px -8px rgba(0,0,0,0.5)",
                  }}
                >
                  <div className="p-4 border-b border-white/[0.06]">
                    <div className="font-semibold">{me.display_name}</div>
                    <div className="text-xs text-white/50">{me.email}</div>
                    <button
                      onClick={() => navigator.clipboard?.writeText(me.user_code)}
                      title="Copy your code"
                      className="mt-3 w-full bg-white/[0.05] hover:bg-white/[0.10] ring-1 ring-white/10 rounded-lg px-3 py-2 flex items-center justify-between text-left transition-colors"
                    >
                      <div>
                        <div className="text-[10px] uppercase tracking-widest text-white/45">Your code</div>
                        <div className="font-mono font-bold text-accent-400 tracking-[0.2em] text-sm">{me.user_code}</div>
                      </div>
                      <span className="text-xs text-white/40">copy</span>
                    </button>
                    <div className="mt-2.5 flex items-center gap-2 text-xs">
                      <span className="bg-white/[0.06] ring-1 ring-white/10 px-2 py-0.5 rounded font-medium">L{me.level}</span>
                      <span className="text-accent-400 font-bold tabular-nums">{me.total_points} pts</span>
                      {me.current_streak > 0 && (
                        <span className="text-amber-300">🔥 {me.current_streak}</span>
                      )}
                    </div>
                  </div>
                  <Link to="/profile" onClick={() => setMenuOpen(false)} className="block px-4 py-2.5 text-sm hover:bg-white/[0.06] transition-colors">
                    Profile &amp; settings
                  </Link>
                  <Link to="/squads" onClick={() => setMenuOpen(false)} className="block px-4 py-2.5 text-sm hover:bg-white/[0.06] transition-colors">
                    My squads
                  </Link>
                  <button
                    onClick={logout}
                    className="block w-full text-left px-4 py-2.5 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : !isAuthPage ? (
            <div className="flex items-center gap-2">
              <Link to="/login" className="text-sm text-white/70 hover:text-white px-3 py-1.5">
                Log in
              </Link>
              <Link to="/signup" className="bg-brand-400 hover:bg-brand-300 text-bg-0 font-semibold px-3.5 py-1.5 rounded-lg text-sm transition-colors">
                Sign up
              </Link>
            </div>
          ) : null}

          {me && (
            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden bg-white/5 p-2 rounded-md"
              aria-label="Menu"
            >
              <span className="block w-4 h-0.5 bg-white mb-1" />
              <span className="block w-4 h-0.5 bg-white mb-1" />
              <span className="block w-4 h-0.5 bg-white" />
            </button>
          )}
        </div>
      </div>

      {me && mobileOpen && (
        <nav className="md:hidden border-t border-white/[0.06] bg-[#070B17] px-4 py-2 flex flex-col gap-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `px-3 py-2 rounded-md text-sm ${isActive ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5"}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
