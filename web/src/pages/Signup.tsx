import { useEffect, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";
import { useToast } from "../components/Toast";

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

  // Auto-fill referral code from URL — invite links look like /signup?ref=XYZ123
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
        ? `Welcome, ${user.display_name.split(" ")[0]}! +50 points referral bonus added.`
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
    <div className="max-w-md mx-auto mt-8">
      <div className="text-center mb-6">
        <div className="inline-flex w-12 h-12 rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 items-center justify-center font-bold text-bg-0 text-xl shadow-glow mb-3">W</div>
        <h1 className="text-3xl font-extrabold tracking-tight">Join the Hub</h1>
        <p className="text-white/55 text-sm mt-1">Predict every match. Win real rewards.</p>
      </div>

      {hasRef && (
        <div className="card p-3.5 mb-4 flex items-center gap-3">
          <span className="text-2xl">🎁</span>
          <div className="text-sm">
            <div className="font-semibold">Referred by <span className="font-mono text-accent-400 tracking-widest">{form.referral_code}</span></div>
            <div className="text-xs text-white/55">You both earn +50 pts when you finish signup.</div>
          </div>
        </div>
      )}

      <form onSubmit={submit} className="card p-6 space-y-4">
        <Field label="Display name">
          <input type="text" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} className={inputCls} required minLength={2} placeholder="What should friends call you?" />
        </Field>
        <Field label="Email">
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} required placeholder="you@example.com" />
        </Field>
        <Field label="Password (min 8 chars)">
          <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} required minLength={8} />
        </Field>
        <Field label="Country (2-letter ISO, optional)">
          <input type="text" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase().slice(0, 2) })} className={inputCls} maxLength={2} placeholder="IN, AE, US…" />
        </Field>

        <details className={`rounded-lg ring-1 ring-white/[0.06] ${hasRef ? "open:bg-white/[0.03]" : ""}`} open={hasRef}>
          <summary className="cursor-pointer px-3 py-2 text-sm text-white/70 select-none">
            {hasRef ? "Referral code ✓" : "Got a referral code? (optional)"}
          </summary>
          <div className="px-3 pb-3">
            <input
              type="text"
              value={form.referral_code}
              onChange={(e) => setForm({ ...form, referral_code: e.target.value.toUpperCase().slice(0, 12) })}
              className={`${inputCls} font-mono tracking-[0.2em] text-center`}
              maxLength={12}
              placeholder="ABC12DEF"
            />
            <p className="text-xs text-white/40 mt-2">You both get +50 pts on first match prediction.</p>
          </div>
        </details>

        <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 font-bold py-2.5 rounded-lg disabled:opacity-50 transition">
          {loading ? "Creating…" : "Create account"}
        </button>
      </form>

      <p className="text-center text-sm text-white/55 mt-6">
        Already have an account? <Link to="/login" className="text-brand-400 font-semibold hover:underline">Log in</Link>
      </p>
    </div>
  );
}

const inputCls =
  "w-full bg-white/[0.04] ring-1 ring-white/10 focus:ring-brand-400 px-3 py-2.5 rounded-lg outline-none transition";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-xs uppercase tracking-wider text-white/45 mb-1.5 font-semibold">{label}</div>
      {children}
    </label>
  );
}
