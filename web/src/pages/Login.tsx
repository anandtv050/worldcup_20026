import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";
import { useToast } from "../components/Toast";

export default function Login() {
  const nav = useNavigate();
  const loc = useLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const from = (loc.state as { from?: string } | null)?.from ?? "/";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await api.post<User>("/auth/login", { email, password });
      qc.setQueryData(["me"], user);
      toast(`Welcome back, ${user.display_name.split(" ")[0]}`, "success");
      nav(from === "/login" ? "/" : from, { replace: true });
    } catch (e) {
      toast(e instanceof Error ? e.message.split(":").slice(1).join(":").trim() || e.message : "Login failed", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-10">
      <div className="text-center mb-8">
        <div className="text-4xl mb-2">⚽</div>
        <h1 className="text-3xl font-bold">Welcome back</h1>
        <p className="text-white/60 text-sm mt-1">Log in to predict, climb, and earn rewards.</p>
      </div>
      <form onSubmit={submit} className="bg-white/5 rounded-2xl p-6 space-y-4 ring-1 ring-white/10">
        <label className="block">
          <div className="text-xs uppercase tracking-wider text-white/50 mb-1">Email</div>
          <input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-wc-ink/60 px-3 py-2.5 rounded-lg outline-none focus:ring-2 ring-wc-gold ring-1 ring-white/10"
            required
            autoFocus
          />
        </label>
        <label className="block">
          <div className="text-xs uppercase tracking-wider text-white/50 mb-1">Password</div>
          <input
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-wc-ink/60 px-3 py-2.5 rounded-lg outline-none focus:ring-2 ring-wc-gold ring-1 ring-white/10"
            required
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-wc-gold text-wc-ink font-bold py-2.5 rounded-lg disabled:opacity-50 hover:brightness-110 transition"
        >
          {loading ? "Logging in…" : "Log in"}
        </button>
        <div className="text-center">
          <a href="/api/auth/google/login" className="text-sm text-white/70 hover:text-white underline">
            Continue with Google
          </a>
        </div>
      </form>
      <p className="text-center text-sm text-white/60 mt-6">
        New here? <Link to="/signup" className="text-wc-gold font-semibold hover:underline">Create an account</Link>
      </p>
    </div>
  );
}
