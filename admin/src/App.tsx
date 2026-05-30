import { useEffect, useState } from "react";

const LS_KEY = "wc_admin_token";

export default function App() {
  const [token, setToken] = useState<string>(() => localStorage.getItem(LS_KEY) ?? "");
  const [tab, setTab] = useState<"ops" | "setup">("ops");
  const [tokenInput, setTokenInput] = useState("");

  useEffect(() => { if (token) localStorage.setItem(LS_KEY, token); }, [token]);

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="bg-white rounded-xl p-8 shadow-lg w-full max-w-sm border border-slate-200">
          <h1 className="text-2xl font-bold mb-1">WC 2026 Admin</h1>
          <p className="text-sm text-slate-500 mb-5">Enter the admin token to continue.</p>
          <input
            type="password"
            placeholder="Admin token"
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
    <div className="min-h-screen bg-slate-100">
      <header className="bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="max-w-6xl mx-auto p-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="font-bold text-lg">WC 2026 Admin</h1>
            <nav className="flex gap-1 text-sm">
              <button
                onClick={() => setTab("ops")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${tab === "ops" ? "bg-emerald-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                Operations
              </button>
              <button
                onClick={() => setTab("setup")}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${tab === "setup" ? "bg-emerald-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                Setup
              </button>
            </nav>
          </div>
          <button
            onClick={() => { localStorage.removeItem(LS_KEY); setToken(""); }}
            className="text-sm text-slate-500 hover:text-red-600"
          >
            Log out
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 space-y-4">
        {tab === "ops" ? <Operations token={token} /> : <Setup token={token} />}
      </main>
    </div>
  );
}

// ============= API helpers =============
async function getJson<T>(token: string, path: string): Promise<T> {
  const r = await fetch(`/api/admin${path}`, { headers: { "X-Admin-Token": token } });
  if (!r.ok) throw new Error(`${r.status}: ${await r.text()}`);
  return r.json();
}
async function postJson<T>(token: string, path: string, body: unknown): Promise<T> {
  const r = await fetch(`/api/admin${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Token": token },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${r.status}: ${await r.text()}`);
  return r.json();
}
function useFetch<T>(token: string, path: string, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const reload = async () => {
    setLoading(true); setError(null);
    try { setData(await getJson<T>(token, path)); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [token, path, ...deps]);
  return { data, error, loading, reload };
}

function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-bold text-base">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <div className="text-xs uppercase tracking-wider text-slate-500 mb-1 font-semibold">{label}</div>
      {children}
    </label>
  );
}
const inputCls = "w-full border border-slate-300 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600";

// ============= OPERATIONS TAB =============
type Stats = { users: number; matches_total: number; matches_final: number; predictions: number; redemptions_pending: number };
type MatchQueueRow = {
  id: number; home_team: string; home_code: string; away_team: string; away_code: string;
  kickoff_utc: string; stage: string; venue: string | null; status: string;
};
type Redemption = {
  id: number; user_id: number; reward_tier_id: number; points_spent: number;
  status: string; created_at: string;
};

function Operations({ token }: { token: string }) {
  const stats = useFetch<Stats>(token, "/stats");
  const matchQ = useFetch<MatchQueueRow[]>(token, "/queue/matches");
  const redQ = useFetch<Redemption[]>(token, "/redemptions?status=pending");

  return (
    <div className="space-y-4">
      {/* Stat strip */}
      {stats.data && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="Users" value={stats.data.users} />
          <Stat label="Matches" value={stats.data.matches_total} />
          <Stat label="Scored" value={stats.data.matches_final} />
          <Stat label="Predictions" value={stats.data.predictions} />
          <Stat
            label="Pending redemptions"
            value={stats.data.redemptions_pending}
            highlight={stats.data.redemptions_pending > 0}
          />
        </div>
      )}

      <Card
        title={`Matches to score${matchQ.data?.length ? ` (${matchQ.data.length})` : ""}`}
        action={<button onClick={matchQ.reload} className="text-xs text-slate-500 hover:text-slate-700">Refresh</button>}
      >
        {matchQ.loading && <p className="text-slate-500 text-sm">Loading…</p>}
        {matchQ.data && matchQ.data.length === 0 && <p className="text-slate-500 text-sm">All caught up — no matches need scoring.</p>}
        <ul className="space-y-2">
          {matchQ.data?.map((m) => (
            <MatchScoreRow key={m.id} match={m} token={token} onDone={() => { matchQ.reload(); stats.reload(); }} />
          ))}
        </ul>
      </Card>

      <Card
        title={`Pending redemptions${redQ.data?.length ? ` (${redQ.data.length})` : ""}`}
        action={<button onClick={redQ.reload} className="text-xs text-slate-500 hover:text-slate-700">Refresh</button>}
      >
        {redQ.loading && <p className="text-slate-500 text-sm">Loading…</p>}
        {redQ.data && redQ.data.length === 0 && <p className="text-slate-500 text-sm">No pending redemptions.</p>}
        <ul className="space-y-2">
          {redQ.data?.map((r) => (
            <RedemptionRow key={r.id} red={r} token={token} onDone={() => { redQ.reload(); stats.reload(); }} />
          ))}
        </ul>
      </Card>

      <Notepad />
    </div>
  );
}

function Notepad() {
  const [text, setText] = useState<string>(() => localStorage.getItem("wc_admin_notepad") ?? "");
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  // Autosave with a small debounce
  useEffect(() => {
    const t = setTimeout(() => {
      localStorage.setItem("wc_admin_notepad", text);
      setSavedAt(new Date());
    }, 400);
    return () => clearTimeout(t);
  }, [text]);

  return (
    <Card
      title="Notepad"
      action={
        <span className="text-xs text-slate-400">
          {savedAt ? `Saved ${savedAt.toLocaleTimeString()}` : "Auto-saves locally"}
        </span>
      }
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"Jot anything — todos, sponsor reminders, support ticket follow-ups...\n\nThis is private to your browser."}
        rows={8}
        className="w-full border border-slate-200 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 font-mono"
      />
    </Card>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`rounded-lg p-3 border ${highlight ? "bg-amber-50 border-amber-300" : "bg-slate-50 border-slate-200"}`}>
      <div className="text-xs uppercase tracking-wider text-slate-500">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
    </div>
  );
}

function MatchScoreRow({ match, token, onDone }: { match: MatchQueueRow; token: string; onDone: () => void }) {
  const [h, setH] = useState<string>("");
  const [a, setA] = useState<string>("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true); setMsg(null); setErr(null);
    try {
      await postJson(token, `/matches/${match.id}/score`, { home_score: Number(h), away_score: Number(a) });
      setMsg("Submitted — points compute enqueued");
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  const ready = h !== "" && a !== "" && Number(h) >= 0 && Number(a) >= 0;

  return (
    <li className="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3 flex-wrap">
      <div className="min-w-0 flex-1">
        <div className="font-semibold">
          <span className="text-slate-400 font-mono text-xs">#{match.id}</span>{" "}
          {match.home_team} <span className="text-slate-400">vs</span> {match.away_team}
        </div>
        <div className="text-xs text-slate-500">
          {new Date(match.kickoff_utc).toLocaleString()} · {match.stage}
          {match.venue && ` · ${match.venue.split(",")[0]}`}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number" min={0} max={20} value={h} onChange={(e) => setH(e.target.value)}
          placeholder="H" className="w-14 text-center border border-slate-300 px-2 py-1.5 rounded"
        />
        <span className="text-slate-400">–</span>
        <input
          type="number" min={0} max={20} value={a} onChange={(e) => setA(e.target.value)}
          placeholder="A" className="w-14 text-center border border-slate-300 px-2 py-1.5 rounded"
        />
        <button
          onClick={submit}
          disabled={!ready || busy}
          className="bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold px-3 py-1.5 rounded disabled:opacity-40"
        >
          {busy ? "…" : "Submit"}
        </button>
      </div>
      {msg && <div className="w-full text-xs text-emerald-700">{msg}</div>}
      {err && <div className="w-full text-xs text-red-600">{err}</div>}
    </li>
  );
}

function RedemptionRow({ red, token, onDone }: { red: Redemption; token: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function update(status: "fulfilled" | "rejected") {
    setBusy(true); setErr(null);
    try {
      await postJson(token, `/redemptions/${red.id}/update`, {
        status,
        admin_notes: status === "fulfilled" ? "Marked fulfilled by admin" : "Rejected by admin",
      });
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  return (
    <li className="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3">
      <div>
        <div className="font-semibold">
          <span className="text-slate-400 font-mono text-xs">#{red.id}</span>{" "}
          user {red.user_id} · tier {red.reward_tier_id}
        </div>
        <div className="text-xs text-slate-500">{red.points_spent} pts · {new Date(red.created_at).toLocaleString()}</div>
      </div>
      <div className="flex gap-2">
        <button onClick={() => update("fulfilled")} disabled={busy}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded disabled:opacity-50">
          Fulfil
        </button>
        <button onClick={() => update("rejected")} disabled={busy}
                className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded disabled:opacity-50">
          Reject
        </button>
      </div>
      {err && <div className="w-full text-xs text-red-600">{err}</div>}
    </li>
  );
}

// ============= SETUP TAB =============
function Setup({ token }: { token: string }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
        These forms are for one-time setup before the tournament. Daily score entry and hot-take resolution happen automatically on the Operations tab.
      </p>
      <Accordion title="Add team">
        <TeamForm token={token} />
      </Accordion>
      <Accordion title="Add match (fixture)">
        <MatchForm token={token} />
      </Accordion>
      <Accordion title="Add reward tier">
        <RewardForm token={token} />
      </Accordion>
      <Accordion title="Add sponsor banner">
        <SponsorForm token={token} />
      </Accordion>
      <Accordion title="Add affiliate product">
        <ProductForm token={token} />
      </Accordion>
    </div>
  );
}

function Accordion({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="bg-white border border-slate-200 rounded-xl shadow-sm">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full px-5 py-3 text-left flex items-center justify-between hover:bg-slate-50"
      >
        <span className="font-semibold">{title}</span>
        <span className="text-slate-400 text-sm">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="px-5 pb-5 pt-1 border-t border-slate-100">{children}</div>}
    </section>
  );
}

function useFormSubmit<T>(handler: (form: T) => Promise<unknown>) {
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async (form: T) => {
    setResult(null); setError(null); setPending(true);
    try {
      const r = await handler(form);
      setResult(`OK · ${JSON.stringify(r)}`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setPending(false); }
  };
  return { submit, result, error, pending };
}
function Alert({ kind, children }: { kind: "ok" | "err"; children: React.ReactNode }) {
  const cls = kind === "ok" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-800 border-red-200";
  return <div className={`text-sm rounded-lg px-3 py-2 border ${cls} mt-3`}>{children}</div>;
}

type Team = { id: number; code: string; name: string; group_code: string | null };

function TeamForm({ token }: { token: string }) {
  const [f, setF] = useState({ code: "", name: "", group_code: "", flag_url: "" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postJson(token, "/teams", { ...form, flag_url: form.flag_url || null, group_code: form.group_code || null })
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Code (3 letters)"><input className={inputCls} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={3} /></Field>
        <Field label="Group (A-L)"><input className={inputCls} value={f.group_code} onChange={(e) => setF({ ...f, group_code: e.target.value.toUpperCase().slice(0, 1) })} maxLength={1} /></Field>
      </div>
      <Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Flag URL (optional)"><input className={inputCls} value={f.flag_url} onChange={(e) => setF({ ...f, flag_url: e.target.value })} /></Field>
      <button onClick={() => submit(f)} disabled={pending || !f.code || !f.name}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
        Create team
      </button>
      {result && <Alert kind="ok">{result}</Alert>}
      {error && <Alert kind="err">{error}</Alert>}
    </div>
  );
}

function MatchForm({ token }: { token: string }) {
  const teams = useFetch<Team[]>(token, "/teams");
  const [f, setF] = useState({ home_team_id: 0, away_team_id: 0, venue: "", kickoff_utc: "", stage: "group" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postJson(token, "/matches", {
      home_team_id: Number(form.home_team_id), away_team_id: Number(form.away_team_id),
      venue: form.venue || null, kickoff_utc: new Date(form.kickoff_utc).toISOString(), stage: form.stage,
    })
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Home team">
          <select className={inputCls} value={f.home_team_id} onChange={(e) => setF({ ...f, home_team_id: +e.target.value })}>
            <option value={0}>—</option>
            {teams.data?.map((t) => <option key={t.id} value={t.id}>{t.code} — {t.name}</option>)}
          </select>
        </Field>
        <Field label="Away team">
          <select className={inputCls} value={f.away_team_id} onChange={(e) => setF({ ...f, away_team_id: +e.target.value })}>
            <option value={0}>—</option>
            {teams.data?.map((t) => <option key={t.id} value={t.id}>{t.code} — {t.name}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Venue"><input className={inputCls} value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kickoff"><input type="datetime-local" className={inputCls} value={f.kickoff_utc} onChange={(e) => setF({ ...f, kickoff_utc: e.target.value })} /></Field>
        <Field label="Stage">
          <select className={inputCls} value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>
            <option value="group">Group</option><option value="r16">Round of 16</option><option value="qf">Quarter-final</option><option value="sf">Semi-final</option><option value="final">Final</option>
          </select>
        </Field>
      </div>
      <button onClick={() => submit(f)} disabled={pending || !f.home_team_id || !f.away_team_id || !f.kickoff_utc}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
        Create match
      </button>
      {result && <Alert kind="ok">{result}</Alert>}
      {error && <Alert kind="err">{error}</Alert>}
    </div>
  );
}

function RewardForm({ token }: { token: string }) {
  const [f, setF] = useState({ name: "", description: "", points_required: 100, image_url: "", stock: 10, type: "voucher" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postJson(token, "/reward-tiers", { ...form, description: form.description || null, image_url: form.image_url || null })
  );
  return (
    <div className="space-y-3">
      <Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Description"><textarea className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} /></Field>
      <Field label="Image URL"><input className={inputCls} value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Points req"><input type="number" className={inputCls} value={f.points_required} onChange={(e) => setF({ ...f, points_required: +e.target.value })} /></Field>
        <Field label="Stock"><input type="number" className={inputCls} value={f.stock} onChange={(e) => setF({ ...f, stock: +e.target.value })} /></Field>
        <Field label="Type">
          <select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            <option>voucher</option><option>jersey</option><option>turf_slot</option>
          </select>
        </Field>
      </div>
      <button onClick={() => submit(f)} disabled={pending || !f.name}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
        Create reward
      </button>
      {result && <Alert kind="ok">{result}</Alert>}
      {error && <Alert kind="err">{error}</Alert>}
    </div>
  );
}

function SponsorForm({ token }: { token: string }) {
  const [f, setF] = useState({ name: "", banner_url: "", target_url: "", slot: "home" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postJson(token, "/sponsors", { ...form, banner_url: form.banner_url || null })
  );
  return (
    <div className="space-y-3">
      <Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Banner URL"><input className={inputCls} value={f.banner_url} onChange={(e) => setF({ ...f, banner_url: e.target.value })} /></Field>
      <Field label="Target URL"><input className={inputCls} value={f.target_url} onChange={(e) => setF({ ...f, target_url: e.target.value })} /></Field>
      <Field label="Slot">
        <select className={inputCls} value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>
          <option value="home">home</option><option value="match">match</option><option value="leaderboard">leaderboard</option>
        </select>
      </Field>
      <button onClick={() => submit(f)} disabled={pending || !f.name || !f.target_url}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
        Create sponsor
      </button>
      {result && <Alert kind="ok">{result}</Alert>}
      {error && <Alert kind="err">{error}</Alert>}
    </div>
  );
}

function ProductForm({ token }: { token: string }) {
  const [f, setF] = useState({ title: "", image_url: "", price: "", affiliate_url: "", commission_pct: 0, sponsor_id: 0 });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postJson(token, "/affiliate-products", { ...form, image_url: form.image_url || null, price: form.price || null, sponsor_id: form.sponsor_id || null })
  );
  return (
    <div className="space-y-3">
      <Field label="Title"><input className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Image URL"><input className={inputCls} value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} /></Field>
      <Field label="Affiliate URL"><input className={inputCls} value={f.affiliate_url} onChange={(e) => setF({ ...f, affiliate_url: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price"><input className={inputCls} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="Rs 999" /></Field>
        <Field label="Commission %"><input type="number" className={inputCls} value={f.commission_pct} onChange={(e) => setF({ ...f, commission_pct: +e.target.value })} /></Field>
      </div>
      <button onClick={() => submit(f)} disabled={pending || !f.title || !f.affiliate_url}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
        Create product
      </button>
      {result && <Alert kind="ok">{result}</Alert>}
      {error && <Alert kind="err">{error}</Alert>}
    </div>
  );
}
