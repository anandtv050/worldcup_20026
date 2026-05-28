import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api, User } from "../api";

export default function Signup() {
  const nav = useNavigate();
  const [form, setForm] = useState({
    email: "",
    password: "",
    display_name: "",
    country: "",
    whatsapp_phone: "",
    whatsapp_optin: false,
  });
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await api.post<User>("/auth/signup", { ...form, tz, country: form.country || null });
      nav("/matches");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Signup failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto bg-white/5 rounded-xl p-6 mt-10">
      <h1 className="text-2xl font-bold mb-1">Join the Hub</h1>
      <p className="text-white/60 text-sm mb-6">Predict every match. Earn real rewards.</p>
      <form onSubmit={submit} className="space-y-3">
        <input
          type="text"
          placeholder="Display name"
          value={form.display_name}
          onChange={(e) => setForm({ ...form, display_name: e.target.value })}
          className="w-full bg-white/10 px-3 py-2 rounded"
          required
          minLength={2}
        />
        <input
          type="email"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="w-full bg-white/10 px-3 py-2 rounded"
          required
        />
        <input
          type="password"
          placeholder="Password (min 8 chars)"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="w-full bg-white/10 px-3 py-2 rounded"
          required
          minLength={8}
        />
        <input
          type="text"
          placeholder="Country code (e.g. IN, AE)"
          value={form.country}
          onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase().slice(0, 2) })}
          className="w-full bg-white/10 px-3 py-2 rounded"
          maxLength={2}
        />
        <input
          type="tel"
          placeholder="WhatsApp phone (optional)"
          value={form.whatsapp_phone}
          onChange={(e) => setForm({ ...form, whatsapp_phone: e.target.value })}
          className="w-full bg-white/10 px-3 py-2 rounded"
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.whatsapp_optin}
            onChange={(e) => setForm({ ...form, whatsapp_optin: e.target.checked })}
          />
          Send me match alerts on WhatsApp
        </label>
        {err && <p className="text-red-400 text-sm">{err}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-wc-gold text-wc-ink font-bold py-2 rounded disabled:opacity-50"
        >
          {loading ? "..." : "Create account"}
        </button>
      </form>
      <div className="mt-4 text-center text-sm text-white/60">
        Already have an account? <Link to="/login" className="underline text-wc-gold">Log in</Link>
      </div>
    </div>
  );
}
