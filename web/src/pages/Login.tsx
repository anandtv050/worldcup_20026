import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api, User } from "../api";

export default function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      await api.post<User>("/auth/login", { email, password });
      nav("/matches");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto bg-white/5 rounded-xl p-6 mt-10">
      <h1 className="text-2xl font-bold mb-1">Welcome back</h1>
      <p className="text-white/60 text-sm mb-6">Log in to predict, climb, and earn.</p>
      <form onSubmit={submit} className="space-y-3">
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full bg-white/10 px-3 py-2 rounded outline-none focus:ring-2 ring-wc-gold"
          required
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full bg-white/10 px-3 py-2 rounded outline-none focus:ring-2 ring-wc-gold"
          required
        />
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-wc-gold text-wc-ink font-bold py-2 rounded disabled:opacity-50"
        >
          {loading ? "..." : "Log in"}
        </button>
      </form>
      <div className="mt-4 text-center text-sm">
        <a href="/api/auth/google/login" className="underline text-white/70">Continue with Google</a>
      </div>
      <div className="mt-4 text-center text-sm text-white/60">
        No account? <Link to="/signup" className="underline text-wc-gold">Sign up</Link>
      </div>
    </div>
  );
}
