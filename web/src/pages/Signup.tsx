import { useEffect, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";
import { useToast } from "../components/Toast";
import { AuthShell } from "../components/AuthShell";

export default function Signup() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [search] = useSearchParams();
  const [form, setForm] = useState({
    email: "",
    password: "",
    display_name: "",
    country: "",
    whatsapp_phone: "",
    whatsapp_optin: false,
    referral_code: "",
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ref = search.get("ref");
    if (ref) setForm((f) => ({ ...f, referral_code: ref.toUpperCase() }));
  }, [search]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const user = await api.post<User>("/auth/signup", {
        ...form,
        tz,
        country: form.country || null,
        referral_code: form.referral_code || null,
      });
      qc.setQueryData(["me"], user);
      const welcome = form.referral_code
        ? `Welcome, ${user.display_name.split(" ")[0]}! +50 pts referral bonus added.`
        : `Welcome, ${user.display_name.split(" ")[0]}! Your code is ${user.user_code}.`;
      toast(welcome, "success");
      nav("/", { replace: true });
    } catch (e) {
      toast(e instanceof Error ? e.message.replace(/^\d+:\s*/, "") : "Signup failed", "error");
    } finally {
      setLoading(false);
    }
  }

  const hasRef = form.referral_code.length >= 4;

  return (
    <AuthShell
      title="Create your account"
      subtitle="Predict every match. Win real rewards."
      footer={<>Already have an account? <Link to="/login" className="text-brand-400 font-semibold hover:underline">Log in</Link></>}
    >
      {hasRef && (
        <div className="mb-4 bg-emerald-500/10 ring-1 ring-emerald-500/25 rounded-xl p-3.5 flex items-center gap-3">
          <span className="text-2xl">🎁</span>
          <div className="text-sm">
            <div className="font-semibold">Referred by <span className="font-mono text-emerald-300 tracking-widest">{form.referral_code}</span></div>
            <div className="text-xs text-white/60">You both earn +50 pts when you finish signup.</div>
          </div>
        </div>
      )}

      <form onSubmit={submit} className="space-y-3.5">
        <Field label="Display name">
          <input
            type="text" autoComplete="nickname" autoFocus
            value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            placeholder="What should friends call you?"
            className={inputCls} required minLength={2}
          />
        </Field>
        <Field label="Email">
          <input
            type="email" autoComplete="email"
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="you@example.com"
            className={inputCls} required
          />
        </Field>
        <Field label="Password (min 8 chars)">
          <input
            type="password" autoComplete="new-password"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="••••••••"
            className={inputCls} required minLength={8}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Country (ISO)">
            <input
              type="text"
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase().slice(0, 2) })}
              placeholder="IN"
              className={inputCls} maxLength={2}
            />
          </Field>
          <Field label="WhatsApp (optional)">
            <input
              type="tel" autoComplete="tel"
              value={form.whatsapp_phone}
              onChange={(e) => setForm({ ...form, whatsapp_phone: e.target.value })}
              placeholder="+91…"
              className={inputCls}
            />
          </Field>
        </div>

        <details className={`rounded-xl ring-1 ring-white/[0.08] ${hasRef ? "open:bg-white/[0.04]" : ""}`} open={hasRef}>
          <summary className="cursor-pointer px-3.5 py-2.5 text-xs text-white/55 select-none uppercase tracking-widest font-semibold">
            {hasRef ? "Referral code ✓" : "Got a referral code? (optional)"}
          </summary>
          <div className="px-3.5 pb-3.5">
            <input
              type="text"
              value={form.referral_code}
              onChange={(e) => setForm({ ...form, referral_code: e.target.value.toUpperCase().slice(0, 12) })}
              placeholder="ABC12DEF"
              className={`${inputCls} font-mono tracking-[0.25em] text-center`}
              maxLength={12}
            />
          </div>
        </details>

        <button
          type="submit" disabled={loading}
          className="w-full bg-brand-400 hover:bg-brand-300 text-bg-0 font-bold py-3.5 rounded-xl disabled:opacity-50 transition-colors text-base"
        >
          {loading ? "Creating account…" : "Create account"}
        </button>

        <p className="text-[10px] text-white/35 text-center">
          By signing up, you agree to play fair. No bots, no multi-accounting.
        </p>
      </form>
    </AuthShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-[10px] uppercase tracking-widest text-white/50 mb-1.5 font-semibold">{label}</div>
      {children}
    </label>
  );
}

const inputCls =
  "w-full bg-white/[0.04] ring-1 ring-white/[0.10] focus:ring-2 focus:ring-brand-500/50 placeholder:text-white/30 px-3.5 py-3 rounded-xl outline-none transition text-base";
