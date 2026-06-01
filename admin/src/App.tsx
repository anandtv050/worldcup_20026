import { useEffect, useMemo, useState } from "react";

/**
 * WC 2026 Admin — full control center.
 *
 * Architecture:
 *   - Sidebar nav (Overview / Matches / Teams / Hot takes / Rewards /
 *     Redemptions / Sponsors / Products / Users / Notepad)
 *   - Each section = list + actions (create / edit / delete) via Modal forms
 *   - Talks to /api/admin/* with X-Admin-Token header
 *   - Auth: single shared token from API's ADMIN_TOKEN env var
 */

const LS_KEY = "wc_admin_token";

type Tab =
  | "overview" | "matches" | "teams" | "hot_takes"
  | "rewards" | "redemptions" | "sponsors" | "products"
  | "sponsor_accounts" | "reward_approvals"
  | "users" | "notepad";

const NAV: { id: Tab; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "▣" },
  { id: "matches", label: "Matches", icon: "⚽" },
  { id: "teams", label: "Teams", icon: "🏴" },
  { id: "hot_takes", label: "Hot takes", icon: "🔥" },
  { id: "rewards", label: "Rewards", icon: "🎁" },
  { id: "redemptions", label: "Redemptions", icon: "📦" },
  { id: "sponsor_accounts", label: "Sponsor accounts", icon: "🤝" },
  { id: "reward_approvals", label: "Reward approvals", icon: "✅" },
  { id: "sponsors", label: "Ad sponsors", icon: "📣" },
  { id: "products", label: "Products", icon: "🛍" },
  { id: "users", label: "Users", icon: "👤" },
  { id: "notepad", label: "Notepad", icon: "✎" },
];

export default function App() {
  const [token, setToken] = useState<string>(() => localStorage.getItem(LS_KEY) ?? "");
  const [tab, setTab] = useState<Tab>("overview");
  const [tokenInput, setTokenInput] = useState("");

  useEffect(() => { if (token) localStorage.setItem(LS_KEY, token); }, [token]);

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="bg-white rounded-xl p-8 shadow-lg w-full max-w-sm border border-slate-200">
          <div className="w-12 h-12 rounded-xl bg-emerald-700 text-white font-bold text-2xl flex items-center justify-center mb-4">W</div>
          <h1 className="text-2xl font-bold mb-1">WC 2026 Admin</h1>
          <p className="text-sm text-slate-500 mb-5">Enter admin token to continue.</p>
          <input
            type="password" placeholder="Admin token"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") setToken(tokenInput); }}
            className="w-full border border-slate-300 px-3 py-2 rounded-lg mb-3"
          />
          <button
            onClick={() => setToken(tokenInput)}
            disabled={!tokenInput}
            className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2 rounded-lg disabled:opacity-50"
          >
            Unlock
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-[220px_1fr]">
      <aside className="bg-white border-r border-slate-200 sticky top-0 h-screen p-4 flex flex-col">
        <div className="flex items-center gap-2 mb-6">
          <div className="w-9 h-9 rounded-lg bg-emerald-700 text-white font-bold flex items-center justify-center">W</div>
          <div>
            <div className="font-bold text-sm leading-tight">WC 2026</div>
            <div className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">Admin</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5">
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors ${
                tab === n.id ? "bg-emerald-700 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span className="text-base w-4 text-center">{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>
        <button
          onClick={() => { localStorage.removeItem(LS_KEY); setToken(""); }}
          className="text-xs text-slate-500 hover:text-red-600 px-3 py-2 text-left"
        >
          Log out
        </button>
      </aside>

      <main className="p-6 sm:p-8 max-w-6xl">
        {tab === "overview" && <OverviewPage token={token} />}
        {tab === "matches" && <MatchesPage token={token} />}
        {tab === "teams" && <TeamsPage token={token} />}
        {tab === "hot_takes" && <HotTakesPage token={token} />}
        {tab === "rewards" && <RewardsPage token={token} />}
        {tab === "redemptions" && <RedemptionsPage token={token} />}
        {tab === "sponsor_accounts" && <SponsorAccountsPage token={token} />}
        {tab === "reward_approvals" && <RewardApprovalsPage token={token} />}
        {tab === "sponsors" && <SponsorsPage token={token} />}
        {tab === "products" && <ProductsPage token={token} />}
        {tab === "users" && <UsersPage token={token} />}
        {tab === "notepad" && <NotepadPage />}
      </main>
    </div>
  );
}

/* ============= API helpers ============= */
async function http<T>(method: string, token: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/admin${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Admin-Token": token },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`${r.status}: ${await r.text()}`);
  if (r.status === 204) return null as T;
  return r.json();
}
const apiGet = <T,>(token: string, path: string) => http<T>("GET", token, path);
const apiPost = <T,>(token: string, path: string, body: unknown) => http<T>("POST", token, path, body);
const apiPatch = <T,>(token: string, path: string, body: unknown) => http<T>("PATCH", token, path, body);
const apiDelete = <T,>(token: string, path: string) => http<T>("DELETE", token, path);

function useFetch<T>(token: string, path: string, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const reload = async () => {
    setLoading(true); setErr(null);
    try { setData(await apiGet<T>(token, path)); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [token, path, ...deps]);
  return { data, err, loading, reload };
}

/* ============= Generic UI ============= */
function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between flex-wrap gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function Section({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl border border-slate-200 mb-4 overflow-hidden">
      {(title || action) && (
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
          {title && <h2 className="font-bold text-sm">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function Button({ kind = "primary", children, ...rest }: { kind?: "primary" | "ghost" | "danger" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const map = {
    primary: "bg-emerald-700 hover:bg-emerald-800 text-white",
    ghost: "bg-slate-100 hover:bg-slate-200 text-slate-700",
    danger: "bg-red-600 hover:bg-red-700 text-white",
  };
  return (
    <button {...rest} className={`${map[kind]} font-semibold text-sm px-3 py-1.5 rounded-md disabled:opacity-50 transition-colors ${rest.className ?? ""}`}>
      {children}
    </button>
  );
}

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`w-full border border-slate-300 px-3 py-2 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 ${props.className ?? ""}`} />;
}
function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`w-full border border-slate-300 px-3 py-2 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 ${props.className ?? ""}`} />;
}
function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`w-full border border-slate-300 px-3 py-2 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 ${props.className ?? ""}`} />;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <div className="text-xs uppercase tracking-wider text-slate-500 mb-1 font-semibold">{label}</div>
      {children}
    </label>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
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
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="text-sm text-slate-600 mb-5">This action can't be undone.</p>
      <div className="flex justify-end gap-2">
        <Button kind="ghost" onClick={onCancel}>Cancel</Button>
        <Button kind="danger" onClick={onConfirm}>Delete</Button>
      </div>
    </Modal>
  );
}

/* ============= OVERVIEW ============= */
type Stats = { users: number; matches_total: number; matches_final: number; predictions: number; redemptions_pending: number; sponsors_pending: number; match_rewards_pending: number };
type MatchQueueRow = { id: number; home_team: string; home_code: string; away_team: string; away_code: string; kickoff_utc: string; stage: string; venue: string | null; status: string };
type Redemption = { id: number; user_id: number; reward_tier_id: number; points_spent: number; status: string; created_at: string };

function OverviewPage({ token }: { token: string }) {
  const stats = useFetch<Stats>(token, "/stats");
  const matchQ = useFetch<MatchQueueRow[]>(token, "/queue/matches");
  const reds = useFetch<Redemption[]>(token, "/redemptions?status=pending");

  return (
    <>
      <PageHeader title="Overview" subtitle="Live stats and operational queues at a glance." />

      {stats.data && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
          <Stat label="Users" value={stats.data.users} />
          <Stat label="Matches" value={stats.data.matches_total} />
          <Stat label="Scored" value={stats.data.matches_final} />
          <Stat label="Predictions" value={stats.data.predictions} />
          <Stat label="Pending claims" value={stats.data.redemptions_pending} highlight={stats.data.redemptions_pending > 0} />
          <Stat label="Sponsors to approve" value={stats.data.sponsors_pending} highlight={stats.data.sponsors_pending > 0} />
          <Stat label="Rewards to approve" value={stats.data.match_rewards_pending} highlight={stats.data.match_rewards_pending > 0} />
        </div>
      )}

      <Section title={`Matches to score (${matchQ.data?.length ?? 0})`}>
        {matchQ.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        {matchQ.data && matchQ.data.length === 0 && <p className="p-4 text-sm text-slate-500">All caught up.</p>}
        <ul className="divide-y divide-slate-100">
          {matchQ.data?.map((m) => (
            <ScoreEntryRow key={m.id} match={m} token={token} onDone={() => { matchQ.reload(); stats.reload(); }} />
          ))}
        </ul>
      </Section>

      <Section title={`Pending redemptions (${reds.data?.length ?? 0})`}>
        {reds.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        {reds.data && reds.data.length === 0 && <p className="p-4 text-sm text-slate-500">No pending redemptions.</p>}
        <ul className="divide-y divide-slate-100">
          {reds.data?.map((r) => (
            <RedemptionInlineRow key={r.id} red={r} token={token} onDone={() => { reds.reload(); stats.reload(); }} />
          ))}
        </ul>
      </Section>
    </>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-xl p-3.5 border ${highlight ? "bg-amber-50 border-amber-300" : "bg-white border-slate-200"}`}>
      <div className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">{label}</div>
      <div className="text-2xl font-extrabold tabular-nums mt-0.5">{value}</div>
    </div>
  );
}

function ScoreEntryRow({ match, token, onDone }: { match: MatchQueueRow; token: string; onDone: () => void }) {
  const [h, setH] = useState<string>("");
  const [a, setA] = useState<string>("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      await apiPost(token, `/matches/${match.id}/score`, { home_score: Number(h), away_score: Number(a) });
      onDone();
    } finally { setBusy(false); }
  }
  return (
    <li className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
      <div className="text-sm">
        <span className="text-slate-400 font-mono">#{match.id}</span>{" "}
        <b>{match.home_team}</b> vs <b>{match.away_team}</b>
        <div className="text-xs text-slate-500">{new Date(match.kickoff_utc).toLocaleString()} · {match.stage}</div>
      </div>
      <div className="flex items-center gap-1.5">
        <Input type="number" min={0} max={20} value={h} onChange={(e) => setH(e.target.value)} className="!w-14 text-center" placeholder="H" />
        <span className="text-slate-400">–</span>
        <Input type="number" min={0} max={20} value={a} onChange={(e) => setA(e.target.value)} className="!w-14 text-center" placeholder="A" />
        <Button onClick={submit} disabled={busy || h === "" || a === ""}>{busy ? "…" : "Save"}</Button>
      </div>
    </li>
  );
}

function RedemptionInlineRow({ red, token, onDone }: { red: Redemption; token: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  async function update(status: "fulfilled" | "rejected") {
    setBusy(true);
    try { await apiPost(token, `/redemptions/${red.id}/update`, { status, admin_notes: status === "fulfilled" ? "Fulfilled" : "Rejected" }); onDone(); }
    finally { setBusy(false); }
  }
  return (
    <li className="px-4 py-3 flex items-center justify-between gap-3">
      <div className="text-sm">
        <span className="text-slate-400 font-mono">#{red.id}</span> user {red.user_id} · tier {red.reward_tier_id}
        <div className="text-xs text-slate-500">{red.points_spent} pts · {new Date(red.created_at).toLocaleDateString()}</div>
      </div>
      <div className="flex gap-1.5">
        <Button kind="primary" onClick={() => update("fulfilled")} disabled={busy}>Fulfil</Button>
        <Button kind="danger" onClick={() => update("rejected")} disabled={busy}>Reject</Button>
      </div>
    </li>
  );
}

/* ============= TEAMS ============= */
type Team = { id: number; code: string; name: string; group_code: string | null; flag_url: string | null };
function TeamsPage({ token }: { token: string }) {
  const list = useFetch<Team[]>(token, "/teams");
  const [editing, setEditing] = useState<Team | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Team | null>(null);

  return (
    <>
      <PageHeader title="Teams" subtitle={`${list.data?.length ?? 0} teams in the database.`} action={<Button onClick={() => setCreating(true)}>+ Add team</Button>} />
      <Section>
        {list.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        {list.data && list.data.length === 0 && <p className="p-4 text-sm text-slate-500">No teams yet.</p>}
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-slate-500 text-left">
            <tr><th className="px-4 py-2">Code</th><th className="px-4 py-2">Name</th><th className="px-4 py-2">Group</th><th className="px-4 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.map((t) => (
              <tr key={t.id} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-mono font-bold">{t.code}</td>
                <td className="px-4 py-2">{t.name}</td>
                <td className="px-4 py-2 text-slate-500">{t.group_code ?? "—"}</td>
                <td className="px-4 py-2 text-right space-x-1">
                  <Button kind="ghost" onClick={() => setEditing(t)}>Edit</Button>
                  <Button kind="danger" onClick={() => setDeleting(t)}>Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {creating && <TeamForm token={token} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); list.reload(); }} />}
      {editing && <TeamForm token={token} existing={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
      {deleting && <ConfirmDialog title={`Delete ${deleting.name}?`} onCancel={() => setDeleting(null)} onConfirm={async () => { await apiDelete(token, `/teams/${deleting.id}`); setDeleting(null); list.reload(); }} />}
    </>
  );
}

function TeamForm({ token, existing, onClose, onSaved }: { token: string; existing?: Team; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ code: existing?.code ?? "", name: existing?.name ?? "", group_code: existing?.group_code ?? "", flag_url: existing?.flag_url ?? "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true); setErr(null);
    try {
      const payload = { ...f, group_code: f.group_code || null, flag_url: f.flag_url || null };
      if (existing) await apiPatch(token, `/teams/${existing.id}`, payload);
      else await apiPost(token, "/teams", payload);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={existing ? `Edit ${existing.name}` : "Add team"} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Code (3 letters)"><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={3} /></Field>
          <Field label="Group (A-L)"><Input value={f.group_code} onChange={(e) => setF({ ...f, group_code: e.target.value.toUpperCase().slice(0, 1) })} maxLength={1} /></Field>
        </div>
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Flag URL (optional)"><Input value={f.flag_url} onChange={(e) => setF({ ...f, flag_url: e.target.value })} /></Field>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy || !f.code || !f.name}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============= MATCHES ============= */
type AdminMatch = { id: number; home_team_id: number; away_team_id: number; kickoff_utc: string; status: string; home_score: number | null; away_score: number | null; stage: string; venue: string | null };
function MatchesPage({ token }: { token: string }) {
  const list = useFetch<AdminMatch[]>(token, "/matches");
  const teams = useFetch<Team[]>(token, "/teams");
  const teamMap = useMemo(() => new Map((teams.data ?? []).map((t) => [t.id, t])), [teams.data]);
  const [editing, setEditing] = useState<AdminMatch | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<AdminMatch | null>(null);

  return (
    <>
      <PageHeader title="Matches" subtitle={`${list.data?.length ?? 0} fixtures.`} action={<Button onClick={() => setCreating(true)} disabled={!teams.data}>+ Add fixture</Button>} />
      <Section>
        {list.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-slate-500 text-left">
            <tr><th className="px-4 py-2">#</th><th className="px-4 py-2">Fixture</th><th className="px-4 py-2">Kickoff</th><th className="px-4 py-2">Stage</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Score</th><th className="px-4 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.map((m) => {
              const h = teamMap.get(m.home_team_id);
              const a = teamMap.get(m.away_team_id);
              return (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-mono text-slate-400 text-xs">{m.id}</td>
                  <td className="px-4 py-2 font-semibold">{h?.name ?? "?"} vs {a?.name ?? "?"}</td>
                  <td className="px-4 py-2 text-xs text-slate-500">{new Date(m.kickoff_utc).toLocaleString()}</td>
                  <td className="px-4 py-2 text-xs">{m.stage}</td>
                  <td className="px-4 py-2"><StatusPill status={m.status} /></td>
                  <td className="px-4 py-2 tabular-nums">{m.home_score !== null ? `${m.home_score} – ${m.away_score}` : "—"}</td>
                  <td className="px-4 py-2 text-right space-x-1">
                    <Button kind="ghost" onClick={() => setEditing(m)}>Edit</Button>
                    <Button kind="danger" onClick={() => setDeleting(m)}>Delete</Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Section>

      {creating && teams.data && <MatchForm token={token} teams={teams.data} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); list.reload(); }} />}
      {editing && teams.data && <MatchForm token={token} teams={teams.data} existing={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
      {deleting && <ConfirmDialog title={`Delete match #${deleting.id}?`} onCancel={() => setDeleting(null)} onConfirm={async () => { await apiDelete(token, `/matches/${deleting.id}`); setDeleting(null); list.reload(); }} />}
    </>
  );
}

function StatusPill({ status }: { status: string }) {
  const cls = {
    scheduled: "bg-emerald-100 text-emerald-800",
    live: "bg-red-100 text-red-800",
    locked: "bg-amber-100 text-amber-800",
    final: "bg-slate-200 text-slate-700",
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-emerald-100 text-emerald-800",
    rejected: "bg-red-100 text-red-800",
    suspended: "bg-red-100 text-red-800",
  }[status] ?? "bg-slate-200 text-slate-700";
  return <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${cls}`}>{status}</span>;
}

function MatchForm({ token, teams, existing, onClose, onSaved }: { token: string; teams: Team[]; existing?: AdminMatch; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    home_team_id: existing?.home_team_id ?? 0,
    away_team_id: existing?.away_team_id ?? 0,
    venue: existing?.venue ?? "",
    kickoff_utc: existing ? new Date(existing.kickoff_utc).toISOString().slice(0, 16) : "",
    stage: existing?.stage ?? "group",
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true); setErr(null);
    try {
      const payload = { home_team_id: +f.home_team_id, away_team_id: +f.away_team_id, venue: f.venue || null, kickoff_utc: new Date(f.kickoff_utc).toISOString(), stage: f.stage };
      if (existing) await apiPatch(token, `/matches/${existing.id}`, payload);
      else await apiPost(token, "/matches", payload);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={existing ? `Edit match #${existing.id}` : "Add fixture"} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Home team"><Select value={f.home_team_id} onChange={(e) => setF({ ...f, home_team_id: +e.target.value })}><option value={0}>—</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.code} — {t.name}</option>)}</Select></Field>
          <Field label="Away team"><Select value={f.away_team_id} onChange={(e) => setF({ ...f, away_team_id: +e.target.value })}><option value={0}>—</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.code} — {t.name}</option>)}</Select></Field>
        </div>
        <Field label="Venue"><Input value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kickoff"><Input type="datetime-local" value={f.kickoff_utc} onChange={(e) => setF({ ...f, kickoff_utc: e.target.value })} /></Field>
          <Field label="Stage"><Select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}><option value="group">Group</option><option value="r16">Round of 16</option><option value="qf">QF</option><option value="sf">SF</option><option value="final">Final</option></Select></Field>
        </div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy || !f.home_team_id || !f.away_team_id || !f.kickoff_utc}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============= HOT TAKES ============= */
type HotTake = { id: number; match_id: number; prompt_text: string; points_if_correct: number; opens_at_utc: string; closes_at_utc: string; resolved_value: string | null; resolved_at: string | null };
function HotTakesPage({ token }: { token: string }) {
  const list = useFetch<HotTake[]>(token, "/hot-takes");
  const [deleting, setDeleting] = useState<HotTake | null>(null);

  return (
    <>
      <PageHeader title="Hot takes" subtitle="Legacy admin-defined yes/no calls. User-typed takes live in the user app." />
      <Section>
        {list.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        {list.data && list.data.length === 0 && <p className="p-4 text-sm text-slate-500">No hot takes.</p>}
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-slate-500 text-left">
            <tr><th className="px-4 py-2">#</th><th className="px-4 py-2">Match</th><th className="px-4 py-2">Prompt</th><th className="px-4 py-2">Pts</th><th className="px-4 py-2">Resolved</th><th className="px-4 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.map((h) => (
              <tr key={h.id} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-mono text-slate-400 text-xs">{h.id}</td>
                <td className="px-4 py-2 text-slate-500">match {h.match_id}</td>
                <td className="px-4 py-2">{h.prompt_text}</td>
                <td className="px-4 py-2 tabular-nums">+{h.points_if_correct}</td>
                <td className="px-4 py-2 text-xs">{h.resolved_value ?? <span className="text-slate-400">open</span>}</td>
                <td className="px-4 py-2 text-right">
                  <Button kind="danger" onClick={() => setDeleting(h)}>Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      {deleting && <ConfirmDialog title={`Delete hot take #${deleting.id}?`} onCancel={() => setDeleting(null)} onConfirm={async () => { await apiDelete(token, `/hot-takes/${deleting.id}`); setDeleting(null); list.reload(); }} />}
    </>
  );
}

/* ============= REWARDS ============= */
type Reward = { id: number; name: string; description: string | null; points_required: number; image_url: string | null; stock: number; type: string; active: boolean };
function RewardsPage({ token }: { token: string }) {
  const list = useFetch<Reward[]>(token, "/reward-tiers");
  const [editing, setEditing] = useState<Reward | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Reward | null>(null);

  return (
    <>
      <PageHeader title="Reward tiers" subtitle={`${list.data?.length ?? 0} tiers configured.`} action={<Button onClick={() => setCreating(true)}>+ Add reward</Button>} />
      <Section>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-slate-500 text-left">
            <tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Cost</th><th className="px-4 py-2">Stock</th><th className="px-4 py-2">Active</th><th className="px-4 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-semibold">{r.name}</td>
                <td className="px-4 py-2 text-xs uppercase tracking-wider text-slate-500">{r.type}</td>
                <td className="px-4 py-2 tabular-nums font-bold">{r.points_required} pts</td>
                <td className="px-4 py-2 tabular-nums">{r.stock}</td>
                <td className="px-4 py-2">{r.active ? <span className="text-emerald-700">yes</span> : <span className="text-slate-400">no</span>}</td>
                <td className="px-4 py-2 text-right space-x-1">
                  <Button kind="ghost" onClick={() => setEditing(r)}>Edit</Button>
                  <Button kind="danger" onClick={() => setDeleting(r)}>Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      {creating && <RewardForm token={token} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); list.reload(); }} />}
      {editing && <RewardForm token={token} existing={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
      {deleting && <ConfirmDialog title={`Delete "${deleting.name}"?`} onCancel={() => setDeleting(null)} onConfirm={async () => { await apiDelete(token, `/reward-tiers/${deleting.id}`); setDeleting(null); list.reload(); }} />}
    </>
  );
}

function RewardForm({ token, existing, onClose, onSaved }: { token: string; existing?: Reward; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: existing?.name ?? "",
    description: existing?.description ?? "",
    points_required: existing?.points_required ?? 100,
    stock: existing?.stock ?? 10,
    type: existing?.type ?? "voucher",
    image_url: existing?.image_url ?? "",
    active: existing?.active ?? true,
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true); setErr(null);
    try {
      const payload = { ...f, description: f.description || null, image_url: f.image_url || null };
      if (existing) await apiPatch(token, `/reward-tiers/${existing.id}`, payload);
      else await apiPost(token, "/reward-tiers", payload);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={existing ? `Edit ${existing.name}` : "Add reward tier"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Description"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} /></Field>
        <Field label="Image URL"><Input value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Points"><Input type="number" min={1} value={f.points_required} onChange={(e) => setF({ ...f, points_required: +e.target.value })} /></Field>
          <Field label="Stock"><Input type="number" min={0} value={f.stock} onChange={(e) => setF({ ...f, stock: +e.target.value })} /></Field>
          <Field label="Type"><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option>voucher</option><option>jersey</option><option>turf_slot</option></Select></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Active</label>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy || !f.name}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============= REDEMPTIONS ============= */
function RedemptionsPage({ token }: { token: string }) {
  const [filter, setFilter] = useState<"pending" | "fulfilled" | "rejected" | "all">("pending");
  const list = useFetch<Redemption[]>(token, filter === "all" ? "/redemptions" : `/redemptions?status=${filter}`, [filter]);

  return (
    <>
      <PageHeader
        title="Redemptions"
        subtitle="User claims awaiting processing."
        action={
          <div className="flex gap-1 text-xs">
            {(["pending", "fulfilled", "rejected", "all"] as const).map((k) => (
              <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded font-semibold transition-colors ${filter === k ? "bg-emerald-700 text-white" : "bg-slate-100 hover:bg-slate-200 text-slate-700"}`}>{k}</button>
            ))}
          </div>
        }
      />
      <Section>
        {list.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        {list.data && list.data.length === 0 && <p className="p-4 text-sm text-slate-500">No matching redemptions.</p>}
        <ul className="divide-y divide-slate-100">
          {list.data?.map((r) => <RedemptionInlineRow key={r.id} red={r} token={token} onDone={list.reload} />)}
        </ul>
      </Section>
    </>
  );
}

/* ============= SPONSORS ============= */
type Sponsor = { id: number; name: string; slot: string; banner_url: string | null; target_url: string; active: boolean };
function SponsorsPage({ token }: { token: string }) {
  const list = useFetch<Sponsor[]>(token, "/sponsors");
  const [editing, setEditing] = useState<Sponsor | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Sponsor | null>(null);

  return (
    <>
      <PageHeader title="Sponsors" subtitle="Banner placements on home / match / leaderboard." action={<Button onClick={() => setCreating(true)}>+ Add sponsor</Button>} />
      <Section>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-slate-500 text-left">
            <tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Slot</th><th className="px-4 py-2">Target</th><th className="px-4 py-2">Active</th><th className="px-4 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-semibold">{s.name}</td>
                <td className="px-4 py-2 text-xs uppercase">{s.slot}</td>
                <td className="px-4 py-2 text-xs text-slate-500 truncate max-w-xs">{s.target_url}</td>
                <td className="px-4 py-2">{s.active ? <span className="text-emerald-700">yes</span> : <span className="text-slate-400">no</span>}</td>
                <td className="px-4 py-2 text-right space-x-1">
                  <Button kind="ghost" onClick={() => setEditing(s)}>Edit</Button>
                  <Button kind="danger" onClick={() => setDeleting(s)}>Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      {creating && <SponsorForm token={token} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); list.reload(); }} />}
      {editing && <SponsorForm token={token} existing={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
      {deleting && <ConfirmDialog title={`Delete ${deleting.name}?`} onCancel={() => setDeleting(null)} onConfirm={async () => { await apiDelete(token, `/sponsors/${deleting.id}`); setDeleting(null); list.reload(); }} />}
    </>
  );
}

function SponsorForm({ token, existing, onClose, onSaved }: { token: string; existing?: Sponsor; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: existing?.name ?? "",
    banner_url: existing?.banner_url ?? "",
    target_url: existing?.target_url ?? "",
    slot: existing?.slot ?? "home",
    active: existing?.active ?? true,
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setErr(null);
    try {
      const payload = { ...f, banner_url: f.banner_url || null };
      if (existing) await apiPatch(token, `/sponsors/${existing.id}`, payload);
      else await apiPost(token, "/sponsors", payload);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  return (
    <Modal title={existing ? `Edit ${existing.name}` : "Add sponsor"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Banner URL"><Input value={f.banner_url} onChange={(e) => setF({ ...f, banner_url: e.target.value })} /></Field>
        <Field label="Target URL"><Input value={f.target_url} onChange={(e) => setF({ ...f, target_url: e.target.value })} /></Field>
        <Field label="Slot"><Select value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}><option value="home">home</option><option value="match">match</option><option value="leaderboard">leaderboard</option></Select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Active</label>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy || !f.name || !f.target_url}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============= PRODUCTS ============= */
type Product = { id: number; title: string; image_url: string | null; price: string | null; affiliate_url: string; commission_pct: number; active: boolean };
function ProductsPage({ token }: { token: string }) {
  const list = useFetch<Product[]>(token, "/affiliate-products");
  const [editing, setEditing] = useState<Product | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<Product | null>(null);

  return (
    <>
      <PageHeader title="Affiliate products" subtitle="Items shown in the user-facing Shop." action={<Button onClick={() => setCreating(true)}>+ Add product</Button>} />
      <Section>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-slate-500 text-left">
            <tr><th className="px-4 py-2">Title</th><th className="px-4 py-2">Price</th><th className="px-4 py-2">Commission</th><th className="px-4 py-2">Active</th><th className="px-4 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-semibold">{p.title}</td>
                <td className="px-4 py-2">{p.price ?? <span className="text-slate-400">—</span>}</td>
                <td className="px-4 py-2 tabular-nums">{p.commission_pct}%</td>
                <td className="px-4 py-2">{p.active ? <span className="text-emerald-700">yes</span> : <span className="text-slate-400">no</span>}</td>
                <td className="px-4 py-2 text-right space-x-1">
                  <Button kind="ghost" onClick={() => setEditing(p)}>Edit</Button>
                  <Button kind="danger" onClick={() => setDeleting(p)}>Delete</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      {creating && <ProductForm token={token} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); list.reload(); }} />}
      {editing && <ProductForm token={token} existing={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
      {deleting && <ConfirmDialog title={`Delete "${deleting.title}"?`} onCancel={() => setDeleting(null)} onConfirm={async () => { await apiDelete(token, `/affiliate-products/${deleting.id}`); setDeleting(null); list.reload(); }} />}
    </>
  );
}

function ProductForm({ token, existing, onClose, onSaved }: { token: string; existing?: Product; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    title: existing?.title ?? "",
    image_url: existing?.image_url ?? "",
    price: existing?.price ?? "",
    affiliate_url: existing?.affiliate_url ?? "",
    commission_pct: existing?.commission_pct ?? 8,
    active: existing?.active ?? true,
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setErr(null);
    try {
      const payload = { ...f, image_url: f.image_url || null, price: f.price || null };
      if (existing) await apiPatch(token, `/affiliate-products/${existing.id}`, payload);
      else await apiPost(token, "/affiliate-products", payload);
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  return (
    <Modal title={existing ? `Edit ${existing.title}` : "Add product"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Image URL"><Input value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} /></Field>
        <Field label="Affiliate URL"><Input value={f.affiliate_url} onChange={(e) => setF({ ...f, affiliate_url: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price"><Input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="Rs 999" /></Field>
          <Field label="Commission %"><Input type="number" min={0} max={100} value={f.commission_pct} onChange={(e) => setF({ ...f, commission_pct: +e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Active</label>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy || !f.title || !f.affiliate_url}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============= USERS ============= */
type AdminUser = { id: number; email: string; user_code: string; display_name: string; country: string | null; total_points: number; level: number; current_streak: number; best_streak: number; created_at: string; email_verified: boolean };
function UsersPage({ token }: { token: string }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  const path = debounced.length >= 2 ? `/users?q=${encodeURIComponent(debounced)}` : "/users";
  const list = useFetch<AdminUser[]>(token, path, [debounced]);

  return (
    <>
      <PageHeader title="Users" subtitle={`${list.data?.length ?? 0} users.`} />
      <Section action={<Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name / email / code…" className="!w-72" />}>
        {list.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        {list.data && list.data.length === 0 && <p className="p-4 text-sm text-slate-500">No users found.</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-slate-500 text-left">
              <tr><th className="px-4 py-2">#</th><th className="px-4 py-2">Name</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Code</th><th className="px-4 py-2">Country</th><th className="px-4 py-2">Points</th><th className="px-4 py-2">Level</th><th className="px-4 py-2">Streak</th><th className="px-4 py-2">Joined</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.data?.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-mono text-slate-400 text-xs">{u.id}</td>
                  <td className="px-4 py-2 font-semibold">{u.display_name}</td>
                  <td className="px-4 py-2 text-xs text-slate-500">{u.email}</td>
                  <td className="px-4 py-2 font-mono text-xs tracking-wider text-emerald-700">{u.user_code}</td>
                  <td className="px-4 py-2">{u.country ?? "—"}</td>
                  <td className="px-4 py-2 tabular-nums font-bold">{u.total_points}</td>
                  <td className="px-4 py-2">L{u.level}</td>
                  <td className="px-4 py-2 text-xs">{u.current_streak}<span className="text-slate-400"> · best {u.best_streak}</span></td>
                  <td className="px-4 py-2 text-xs text-slate-500">{new Date(u.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

/* ============= SPONSOR ACCOUNTS (approve / suspend self-service sponsors) ============= */
type SponsorAccount = { id: number; email: string; company_name: string; contact_name: string | null; logo_url: string | null; status: string; approved_at: string | null; created_at: string };
function SponsorAccountsPage({ token }: { token: string }) {
  const [filter, setFilter] = useState<"pending" | "approved" | "suspended" | "all">("pending");
  const list = useFetch<SponsorAccount[]>(token, filter === "all" ? "/sponsor-accounts" : `/sponsor-accounts?status=${filter}`, [filter]);

  async function setStatus(id: number, status: string) {
    await apiPost(token, `/sponsor-accounts/${id}/status`, { status });
    list.reload();
  }

  return (
    <>
      <PageHeader
        title="Sponsor accounts"
        subtitle="Self-registered sponsor companies. Approve to let them upload match rewards."
        action={
          <div className="flex gap-1 text-xs">
            {(["pending", "approved", "suspended", "all"] as const).map((k) => (
              <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded font-semibold transition-colors ${filter === k ? "bg-emerald-700 text-white" : "bg-slate-100 hover:bg-slate-200 text-slate-700"}`}>{k}</button>
            ))}
          </div>
        }
      />
      <Section>
        {list.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        {list.data && list.data.length === 0 && <p className="p-4 text-sm text-slate-500">No matching sponsor accounts.</p>}
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-slate-500 text-left">
            <tr><th className="px-4 py-2">Company</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Contact</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Joined</th><th className="px-4 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.data?.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-semibold">{s.company_name}</td>
                <td className="px-4 py-2 text-xs text-slate-500">{s.email}</td>
                <td className="px-4 py-2 text-slate-500">{s.contact_name ?? "—"}</td>
                <td className="px-4 py-2"><StatusPill status={s.status} /></td>
                <td className="px-4 py-2 text-xs text-slate-500">{new Date(s.created_at).toLocaleDateString()}</td>
                <td className="px-4 py-2 text-right space-x-1">
                  {s.status !== "approved" && <Button kind="primary" onClick={() => setStatus(s.id, "approved")}>Approve</Button>}
                  {s.status !== "suspended" && <Button kind="danger" onClick={() => setStatus(s.id, "suspended")}>Suspend</Button>}
                  {s.status === "suspended" && <Button kind="ghost" onClick={() => setStatus(s.id, "pending")}>Reset</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  );
}

/* ============= REWARD APPROVALS (sponsor-uploaded match prizes) ============= */
type AdminMatchReward = {
  id: number; title: string; description: string | null; type: string; image_url: string | null;
  quantity: number; status: string; admin_notes: string | null; match_id: number; match_label: string;
  kickoff_utc: string; sponsor_id: number; sponsor_name: string; created_at: string;
};
function RewardApprovalsPage({ token }: { token: string }) {
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const list = useFetch<AdminMatchReward[]>(token, filter === "all" ? "/match-rewards" : `/match-rewards?status=${filter}`, [filter]);
  const [rejecting, setRejecting] = useState<AdminMatchReward | null>(null);

  async function approve(id: number) {
    await apiPost(token, `/match-rewards/${id}/review`, { status: "approved" });
    list.reload();
  }

  return (
    <>
      <PageHeader
        title="Reward approvals"
        subtitle="Match-winner prizes uploaded by sponsors. Approved rewards appear on the match in the user app."
        action={
          <div className="flex gap-1 text-xs">
            {(["pending", "approved", "rejected", "all"] as const).map((k) => (
              <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded font-semibold transition-colors ${filter === k ? "bg-emerald-700 text-white" : "bg-slate-100 hover:bg-slate-200 text-slate-700"}`}>{k}</button>
            ))}
          </div>
        }
      />
      <Section>
        {list.loading && <p className="p-4 text-sm text-slate-500">Loading…</p>}
        {list.data && list.data.length === 0 && <p className="p-4 text-sm text-slate-500">No matching rewards.</p>}
        <ul className="divide-y divide-slate-100">
          {list.data?.map((r) => (
            <li key={r.id} className="px-4 py-3 flex items-start justify-between gap-4 flex-wrap">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold">{r.title}</span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">{r.type}</span>
                  <StatusPill status={r.status} />
                </div>
                <div className="text-xs text-slate-500 mt-1">by <b>{r.sponsor_name}</b> · 🏟 {r.match_label} · {r.quantity} winner{r.quantity > 1 ? "s" : ""}</div>
                {r.description && <p className="text-sm text-slate-600 mt-1">{r.description}</p>}
                {r.admin_notes && <p className="text-xs text-red-600 mt-1">Note: {r.admin_notes}</p>}
              </div>
              <div className="flex gap-1.5 shrink-0">
                {r.status !== "approved" && <Button kind="primary" onClick={() => approve(r.id)}>Approve</Button>}
                {r.status !== "rejected" && <Button kind="danger" onClick={() => setRejecting(r)}>Reject</Button>}
              </div>
            </li>
          ))}
        </ul>
      </Section>
      {rejecting && <RejectRewardDialog token={token} reward={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); list.reload(); }} />}
    </>
  );
}

function RejectRewardDialog({ token, reward, onClose, onDone }: { token: string; reward: AdminMatchReward; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function reject() {
    setBusy(true);
    try { await apiPost(token, `/match-rewards/${reward.id}/review`, { status: "rejected", admin_notes: note || "Rejected" }); onDone(); }
    finally { setBusy(false); }
  }
  return (
    <Modal title={`Reject "${reward.title}"?`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">The sponsor will see your note. They can edit and resubmit.</p>
        <Field label="Reason (optional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="e.g. Image missing, prize unclear…" /></Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button kind="ghost" onClick={onClose}>Cancel</Button>
          <Button kind="danger" onClick={reject} disabled={busy}>{busy ? "…" : "Reject reward"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============= NOTEPAD ============= */
function NotepadPage() {
  const [text, setText] = useState<string>(() => localStorage.getItem("wc_admin_notepad") ?? "");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { localStorage.setItem("wc_admin_notepad", text); setSavedAt(new Date()); }, 400);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <>
      <PageHeader title="Notepad" subtitle="Private scratch space — saved in your browser." />
      <Section action={<span className="text-xs text-slate-400">{savedAt ? `Saved ${savedAt.toLocaleTimeString()}` : "Auto-saves locally"}</span>}>
        <div className="p-4">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={16}
            placeholder={"Sponsor follow-ups, support tickets, todos…\nNothing here leaves your browser."}
            className="font-mono"
          />
        </div>
      </Section>
    </>
  );
}
