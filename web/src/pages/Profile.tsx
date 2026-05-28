import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";
import { useToast } from "../components/Toast";

type LedgerRow = {
  id: number;
  delta: number;
  reason: string;
  ref_table: string | null;
  ref_id: number | null;
  note: string | null;
  created_at: string;
};

const TZ_OPTIONS = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "America/Mexico_City",
  "America/Sao_Paulo",
  "Africa/Lagos",
  "Africa/Cairo",
];

export default function Profile() {
  const qc = useQueryClient();
  const toast = useToast();
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<User>("/auth/me") });
  const hist = useQuery({
    queryKey: ["points-history"],
    queryFn: () => api.get<LedgerRow[]>("/profile/points-history?limit=50"),
  });

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    display_name: "",
    country: "",
    tz: "UTC",
    whatsapp_phone: "",
    whatsapp_optin: false,
  });

  useEffect(() => {
    if (me.data) {
      setForm({
        display_name: me.data.display_name,
        country: me.data.country ?? "",
        tz: me.data.tz,
        whatsapp_phone: "",  // not in /me response for privacy
        whatsapp_optin: false,
      });
    }
  }, [me.data]);

  const save = useMutation({
    mutationFn: () =>
      api.patch<User>("/profile", {
        display_name: form.display_name,
        country: form.country || null,
        tz: form.tz,
        whatsapp_phone: form.whatsapp_phone || null,
        whatsapp_optin: form.whatsapp_optin,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      setEditing(false);
      toast("Profile updated", "success");
    },
    onError: (e: Error) => toast(e.message, "error"),
  });

  if (me.isLoading) return <p className="text-white/60">Loading…</p>;
  if (me.error) return <p className="text-red-400">Please log in.</p>;
  const u = me.data!;

  function copyCode() {
    navigator.clipboard?.writeText(u.user_code).then(
      () => toast("Code copied", "success"),
      () => toast("Copy failed", "error"),
    );
  }

  function shareInvite() {
    const url = `${window.location.origin}/signup?ref=${u.user_code}`;
    const text = `Join me on the World Cup 2026 Hub — use my code ${u.user_code} and we both get +50 points.`;
    if (navigator.share) {
      navigator.share({ title: "Join my squad", text, url }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).then(
        () => toast("Invite link copied", "success"),
        () => toast("Copy failed", "error"),
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{u.display_name}</h1>
            <p className="text-white/60 text-sm">{u.email}</p>
            <p className="text-white/40 text-xs mt-1">
              {u.country ?? "—"} · {u.tz}
            </p>
          </div>
          <button
            onClick={() => setEditing((v) => !v)}
            className="text-sm underline text-white/70 hover:text-white"
          >
            {editing ? "Cancel" : "Edit"}
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Points" value={u.total_points} />
          <Stat label="Level" value={`L${u.level}`} />
          <Stat label="XP" value={u.xp} />
          <Stat label="Streak" value={`🔥 ${u.current_streak}`} />
        </div>
      </div>

      <section className="card p-6 relative overflow-hidden">
        <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full pointer-events-none opacity-60"
             style={{ background: "radial-gradient(closest-side, rgba(34,211,238,0.20), transparent)" }} aria-hidden />
        <div className="relative">
          <h2 className="font-bold text-lg">Invite friends, earn together</h2>
          <p className="text-sm text-white/55 mt-1">
            Share your code — every friend who joins gives <b className="text-accent-400">+50 pts</b> to both of you.
          </p>
          <div className="mt-4 flex items-center gap-2 flex-wrap">
            <button
              onClick={copyCode}
              title="Copy code"
              className="bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-white/10 rounded-lg px-4 py-2 flex items-center gap-3"
            >
              <div>
                <div className="text-[10px] uppercase tracking-widest text-white/45">Your code</div>
                <div className="font-mono font-extrabold text-accent-400 tracking-[0.2em] text-lg">{u.user_code}</div>
              </div>
              <span className="text-xs text-white/45 ml-2">copy</span>
            </button>
            <button
              onClick={shareInvite}
              className="bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 font-bold px-4 py-2.5 rounded-lg text-sm"
            >
              Share invite link
            </button>
          </div>
        </div>
      </section>

      {editing && (
        <div className="bg-white/5 rounded-xl p-5 space-y-3">
          <h2 className="font-bold">Edit profile</h2>
          <label className="block text-sm">
            <div className="opacity-60 mb-1">Display name</div>
            <input
              type="text"
              value={form.display_name}
              onChange={(e) => setForm({ ...form, display_name: e.target.value })}
              className="w-full bg-white/10 px-3 py-2 rounded"
              minLength={2}
              maxLength={60}
            />
          </label>
          <label className="block text-sm">
            <div className="opacity-60 mb-1">Country (2-letter ISO)</div>
            <input
              type="text"
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase().slice(0, 2) })}
              className="w-full bg-white/10 px-3 py-2 rounded"
              maxLength={2}
            />
          </label>
          <label className="block text-sm">
            <div className="opacity-60 mb-1">Time zone</div>
            <select
              value={form.tz}
              onChange={(e) => setForm({ ...form, tz: e.target.value })}
              className="w-full bg-white/10 px-3 py-2 rounded"
            >
              {TZ_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>{tz}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <div className="opacity-60 mb-1">WhatsApp phone (with country code)</div>
            <input
              type="tel"
              value={form.whatsapp_phone}
              onChange={(e) => setForm({ ...form, whatsapp_phone: e.target.value })}
              className="w-full bg-white/10 px-3 py-2 rounded"
              placeholder="+91…"
              maxLength={20}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.whatsapp_optin}
              onChange={(e) => setForm({ ...form, whatsapp_optin: e.target.checked })}
            />
            Send match alerts via WhatsApp
          </label>
          <button
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className="w-full bg-wc-gold text-wc-ink font-bold py-2 rounded disabled:opacity-50"
          >
            {save.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      )}

      <div className="bg-white/5 rounded-xl p-5">
        <h2 className="font-bold mb-3">Points history</h2>
        <ul className="divide-y divide-white/5">
          {hist.data?.map((row) => (
            <li key={row.id} className="flex items-center justify-between py-2 text-sm">
              <div>
                <div>{row.reason}</div>
                <div className="text-xs opacity-50">{new Date(row.created_at).toLocaleString()}</div>
              </div>
              <div className={row.delta >= 0 ? "text-green-400 font-bold" : "text-red-400 font-bold"}>
                {row.delta >= 0 ? "+" : ""}{row.delta}
              </div>
            </li>
          ))}
          {hist.data?.length === 0 && <li className="text-white/50 text-sm py-2">No points yet — start predicting!</li>}
        </ul>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-black/30 rounded-lg p-3">
      <div className="text-xs uppercase opacity-60">{label}</div>
      <div className="text-xl font-bold mt-1">{value}</div>
    </div>
  );
}
