import { useEffect, useState } from "react";

/**
 * WC 2026 Sponsor Portal.
 *
 * Sponsors self-register, wait for admin approval, then upload match-winner
 * rewards (turf slots, jerseys, vouchers). Each reward is tied to one match
 * and goes live only after an admin approves it.
 *
 * Auth: cookie-based (`sponsor_token`, set by the API). Every request uses
 * credentials:"include"; talks to /api/sponsor/* (proxied to the API).
 */

/* ============= API helpers (cookie auth) ============= */
async function http<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/sponsor${path}`, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) {
    let detail = `${r.status}`;
    try { const j = await r.json(); detail = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail); } catch { /* ignore */ }
    throw new HttpError(r.status, detail);
  }
  if (r.status === 204) return null as T;
  return r.json();
}
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const apiGet = <T,>(path: string) => http<T>("GET", path);
const apiPost = <T,>(path: string, body?: unknown) => http<T>("POST", path, body);
const apiPatch = <T,>(path: string, body: unknown) => http<T>("PATCH", path, body);
const apiDelete = <T,>(path: string) => http<T>("DELETE", path);

/* ============= Types ============= */
type Me = { id: number; email: string; company_name: string; contact_name: string | null; logo_url: string | null; status: string };
type MatchOpt = { id: number; label: string; kickoff_utc: string; stage: string };
type Reward = {
  id: number; match_id: number; match_label: string | null; title: string;
  description: string | null; type: string; image_url: string | null;
  quantity: number; status: string; admin_notes: string | null; created_at: string;
};

const REWARD_TYPES = ["turf", "jersey", "voucher", "other"] as const;

/* ============= Root ============= */
export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  async function refreshMe() {
    try { setMe(await apiGet<Me>("/me")); }
    catch { setMe(null); }
    finally { setLoading(false); }
  }
  useEffect(() => { refreshMe(); }, []);

  if (loading) return <Centered><p className="text-slate-500">Loading…</p></Centered>;
  if (!me) return <AuthScreen onAuthed={refreshMe} />;
  if (me.status !== "approved") return <PendingScreen me={me} onLogout={() => setMe(null)} onRecheck={refreshMe} />;
  return <Dashboard me={me} onLogout={() => setMe(null)} />;
}

/* ============= Layout primitives ============= */
function Centered({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">{children}</div>;
}
function Button({ kind = "primary", children, ...rest }: { kind?: "primary" | "ghost" | "danger" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const map = {
    primary: "bg-indigo-600 hover:bg-indigo-700 text-white",
    ghost: "bg-slate-100 hover:bg-slate-200 text-slate-700",
    danger: "bg-red-600 hover:bg-red-700 text-white",
  };
  return <button {...rest} className={`${map[kind]} font-semibold text-sm px-3.5 py-2 rounded-lg disabled:opacity-50 transition-colors ${rest.className ?? ""}`}>{children}</button>;
}
function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`w-full border border-slate-300 px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${props.className ?? ""}`} />;
}
function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`w-full border border-slate-300 px-3 py-2 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${props.className ?? ""}`} />;
}
function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`w-full border border-slate-300 px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${props.className ?? ""}`} />;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm"><div className="text-xs uppercase tracking-wider text-slate-500 mb-1 font-semibold">{label}</div>{children}</label>;
}
function Logo() {
  return <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white font-bold text-2xl flex items-center justify-center">W</div>;
}
function StatusBadge({ status }: { status: string }) {
  const cls = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-emerald-100 text-emerald-800",
    rejected: "bg-red-100 text-red-800",
    suspended: "bg-red-100 text-red-800",
  }[status] ?? "bg-slate-200 text-slate-700";
  return <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${cls}`}>{status}</span>;
}

/* ============= Auth (login / signup) ============= */
function AuthScreen({ onAuthed }: { onAuthed: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [f, setF] = useState({ email: "", password: "", company_name: "", contact_name: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true); setErr(null);
    try {
      if (mode === "signup") {
        await apiPost("/signup", { email: f.email, password: f.password, company_name: f.company_name, contact_name: f.contact_name || null });
      } else {
        await apiPost("/login", { email: f.email, password: f.password });
      }
      onAuthed();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <Centered>
      <div className="bg-white rounded-2xl p-8 shadow-lg w-full max-w-md border border-slate-200">
        <Logo />
        <h1 className="text-2xl font-bold mt-4 mb-1">Sponsor Portal</h1>
        <p className="text-sm text-slate-500 mb-6">
          {mode === "login" ? "Log in to manage your match rewards." : "Register your brand to offer match-winner prizes."}
        </p>
        <div className="space-y-3">
          {mode === "signup" && (
            <>
              <Field label="Company / brand name"><Input value={f.company_name} onChange={(e) => setF({ ...f, company_name: e.target.value })} placeholder="Acme Sports" /></Field>
              <Field label="Contact name (optional)"><Input value={f.contact_name} onChange={(e) => setF({ ...f, contact_name: e.target.value })} /></Field>
            </>
          )}
          <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Password">
            <Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") submit(); }} placeholder={mode === "signup" ? "Min. 8 characters" : ""} />
          </Field>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <Button onClick={submit} disabled={busy || !f.email || !f.password || (mode === "signup" && !f.company_name)} className="w-full !py-2.5">
            {busy ? "…" : mode === "login" ? "Log in" : "Create account"}
          </Button>
        </div>
        <p className="text-sm text-slate-500 mt-5 text-center">
          {mode === "login" ? "New sponsor?" : "Already registered?"}{" "}
          <button className="text-indigo-600 font-semibold hover:underline" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setErr(null); }}>
            {mode === "login" ? "Create an account" : "Log in"}
          </button>
        </p>
      </div>
    </Centered>
  );
}

/* ============= Pending / suspended gate ============= */
function PendingScreen({ me, onLogout, onRecheck }: { me: Me; onLogout: () => void; onRecheck: () => void }) {
  const suspended = me.status === "suspended";
  async function logout() { await apiPost("/logout").catch(() => {}); onLogout(); }
  return (
    <Centered>
      <div className="bg-white rounded-2xl p-8 shadow-lg w-full max-w-md border border-slate-200 text-center">
        <div className="text-5xl mb-3">{suspended ? "⛔" : "⏳"}</div>
        <h1 className="text-xl font-bold mb-2">{suspended ? "Account suspended" : "Awaiting approval"}</h1>
        <p className="text-sm text-slate-500 mb-6">
          {suspended
            ? "Your sponsor account has been suspended. Please contact the World Cup Hub team."
            : <>Thanks for registering, <b>{me.company_name}</b>. An admin will review your account shortly. You'll be able to upload rewards once approved.</>}
        </p>
        <div className="flex gap-2 justify-center">
          {!suspended && <Button kind="ghost" onClick={onRecheck}>Re-check status</Button>}
          <Button kind="ghost" onClick={logout}>Log out</Button>
        </div>
      </div>
    </Centered>
  );
}

/* ============= Dashboard ============= */
function Dashboard({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const [rewards, setRewards] = useState<Reward[] | null>(null);
  const [matches, setMatches] = useState<MatchOpt[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<Reward | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Reward | null>(null);

  async function load() {
    setErr(null);
    try {
      const [r, m] = await Promise.all([apiGet<Reward[]>("/rewards"), apiGet<MatchOpt[]>("/matches")]);
      setRewards(r); setMatches(m);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }
  useEffect(() => { load(); }, []);
  async function logout() { await apiPost("/logout").catch(() => {}); onLogout(); }

  const counts = {
    approved: rewards?.filter((r) => r.status === "approved").length ?? 0,
    pending: rewards?.filter((r) => r.status === "pending").length ?? 0,
    rejected: rewards?.filter((r) => r.status === "rejected").length ?? 0,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center">W</div>
            <div>
              <div className="font-bold text-sm leading-tight">{me.company_name}</div>
              <div className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">Sponsor Portal</div>
            </div>
          </div>
          <button onClick={logout} className="text-xs text-slate-500 hover:text-red-600 font-medium">Log out</button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        <div className="flex items-end justify-between flex-wrap gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Match rewards</h1>
            <p className="text-sm text-slate-500 mt-1">Upload a prize for a match winner. Each reward needs admin approval before users see it.</p>
          </div>
          <Button onClick={() => setCreating(true)} disabled={matches.length === 0}>+ New reward</Button>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <StatCard label="Live" value={counts.approved} accent="emerald" />
          <StatCard label="Pending review" value={counts.pending} accent="amber" />
          <StatCard label="Rejected" value={counts.rejected} accent="slate" />
        </div>

        {err && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3 mb-4">{err}</div>}

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {!rewards && <p className="p-6 text-sm text-slate-500">Loading…</p>}
          {rewards && rewards.length === 0 && (
            <div className="p-10 text-center">
              <div className="text-4xl mb-2">🎁</div>
              <p className="text-sm text-slate-500">No rewards yet. Create your first match prize.</p>
            </div>
          )}
          {rewards && rewards.length > 0 && (
            <ul className="divide-y divide-slate-100">
              {rewards.map((r) => (
                <li key={r.id} className="px-5 py-4 flex items-start justify-between gap-4 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{r.title}</span>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">{r.type}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="text-xs text-slate-500 mt-1">🏟 {r.match_label ?? `Match #${r.match_id}`} · {r.quantity} winner{r.quantity > 1 ? "s" : ""}</div>
                    {r.description && <p className="text-sm text-slate-600 mt-1 line-clamp-2">{r.description}</p>}
                    {r.status === "rejected" && r.admin_notes && <p className="text-xs text-red-600 mt-1">Admin: {r.admin_notes}</p>}
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button kind="ghost" onClick={() => setEditing(r)}>Edit</Button>
                    <Button kind="danger" onClick={() => setDeleting(r)}>Delete</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>

      {(creating || editing) && (
        <RewardForm
          matches={matches}
          existing={editing ?? undefined}
          onClose={() => { setCreating(false); setEditing(null); }}
          onSaved={() => { setCreating(false); setEditing(null); load(); }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete "${deleting.title}"?`}
          onCancel={() => setDeleting(null)}
          onConfirm={async () => { await apiDelete(`/rewards/${deleting.id}`); setDeleting(null); load(); }}
        />
      )}
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: number; accent: "emerald" | "amber" | "slate" }) {
  const ring = { emerald: "border-emerald-200 bg-emerald-50", amber: "border-amber-200 bg-amber-50", slate: "border-slate-200 bg-white" }[accent];
  return (
    <div className={`rounded-xl p-4 border ${ring}`}>
      <div className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">{label}</div>
      <div className="text-2xl font-extrabold tabular-nums mt-0.5">{value}</div>
    </div>
  );
}

/* ============= Modal + forms ============= */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <h2 className="font-bold">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-2xl leading-none">×</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function ConfirmDialog({ title, onCancel, onConfirm }: { title: string; onCancel: () => void; onConfirm: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="text-sm text-slate-600 mb-5">This can't be undone.</p>
      <div className="flex justify-end gap-2">
        <Button kind="ghost" onClick={onCancel}>Cancel</Button>
        <Button kind="danger" disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } }}>Delete</Button>
      </div>
    </Modal>
  );
}

function RewardForm({ matches, existing, onClose, onSaved }: { matches: MatchOpt[]; existing?: Reward; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    match_id: existing?.match_id ?? 0,
    title: existing?.title ?? "",
    description: existing?.description ?? "",
    type: existing?.type ?? "voucher",
    image_url: existing?.image_url ?? "",
    quantity: existing?.quantity ?? 1,
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true); setErr(null);
    try {
      const payload = { ...f, match_id: +f.match_id, description: f.description || null, image_url: f.image_url || null };
      if (existing) await apiPatch(`/rewards/${existing.id}`, payload);
      else await apiPost("/rewards", payload);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={existing ? `Edit "${existing.title}"` : "New match reward"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Match">
          <Select value={f.match_id} onChange={(e) => setF({ ...f, match_id: +e.target.value })}>
            <option value={0}>— pick a match —</option>
            {matches.map((m) => <option key={m.id} value={m.id}>{m.label} · {new Date(m.kickoff_utc).toLocaleDateString()}</option>)}
          </Select>
        </Field>
        <Field label="Reward title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="2-hour turf booking" /></Field>
        <Field label="Description"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} placeholder="What the winner gets, how to redeem…" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
              {REWARD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="Winners"><Input type="number" min={1} max={1000} value={f.quantity} onChange={(e) => setF({ ...f, quantity: +e.target.value })} /></Field>
        </div>
        <Field label="Image URL (optional)"><Input value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} /></Field>
        {existing && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">Editing resets this reward to <b>pending</b> for re-approval.</p>}
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy || !f.match_id || !f.title}>{busy ? "Saving…" : "Submit for approval"}</Button>
        </div>
      </div>
    </Modal>
  );
}
