import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";
import { useToast } from "../components/Toast";
import { AuthShell } from "../components/AuthShell";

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
      toast(e instanceof Error ? e.message.replace(/^\d+:\s*/, "") : "Login failed", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to predict, climb, and earn rewards."
      footer={<>New here? <Link to="/signup" className="text-brand-400 font-semibold hover:underline">Create an account</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <input
            type="email" autoComplete="email" autoFocus
            value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputCls} required
          />
        </Field>
        <Field label="Password" right={<a className="text-xs text-white/45 hover:text-white" href="#">Forgot?</a>}>
          <input
            type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className={inputCls} required
          />
        </Field>

        <button
          type="submit" disabled={loading}
          className="w-full bg-brand-400 hover:bg-brand-300 text-bg-0 font-bold py-3.5 rounded-xl disabled:opacity-50 transition-colors text-base"
        >
          {loading ? "Signing in…" : "Continue"}
        </button>

        <div className="flex items-center gap-3 text-[10px] uppercase tracking-widest text-white/30 font-semibold my-2">
          <span className="flex-1 h-px bg-white/10" />
          <span>or</span>
          <span className="flex-1 h-px bg-white/10" />
        </div>

        <a
          href="/api/auth/google/login"
          className="flex items-center justify-center gap-3 w-full bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-white/10 py-2.5 rounded-xl font-semibold text-sm transition"
        >
          <GoogleIcon /> Continue with Google
        </a>
      </form>
    </AuthShell>
  );
}

function Field({ label, children, right }: { label: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <label className="block">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] uppercase tracking-widest text-white/50 font-semibold">{label}</span>
        {right}
      </div>
      {children}
    </label>
  );
}

const inputCls =
  "w-full bg-white/[0.04] ring-1 ring-white/[0.10] focus:ring-2 focus:ring-brand-500/50 placeholder:text-white/30 px-3.5 py-3 rounded-xl outline-none transition text-base";

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden>
      <path fill="#EA4335" d="M9 3.48c1.69 0 2.84.73 3.5 1.34l2.55-2.48C13.46.89 11.43 0 9 0 5.48 0 2.44 2.02.96 4.96l2.91 2.26C4.6 5.05 6.62 3.48 9 3.48z"/>
      <path fill="#4285F4" d="M17.64 9.2c0-.74-.06-1.28-.19-1.84H9v3.34h4.96c-.1.83-.64 2.08-1.84 2.92l2.84 2.2c1.7-1.57 2.68-3.88 2.68-6.62z"/>
      <path fill="#FBBC05" d="M3.88 10.78a5.54 5.54 0 0 1-.29-1.78c0-.62.11-1.22.27-1.78L.96 4.96A8.99 8.99 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.92-2.26z"/>
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.84-2.2c-.76.53-1.78.9-3.12.9-2.38 0-4.4-1.57-5.12-3.74L.97 13.04C2.45 15.98 5.48 18 9 18z"/>
    </svg>
  );
}
