import { useEffect, useState } from "react";

const LS_KEY = "wc_admin_token";

type Tab = "team" | "match" | "score" | "hot_take" | "resolve_take" | "reward" | "sponsor" | "product";

export default function App() {
  const [token, setToken] = useState<string>(() => localStorage.getItem(LS_KEY) ?? "");
  const [tab, setTab] = useState<Tab>("match");

  useEffect(() => {
    if (token) localStorage.setItem(LS_KEY, token);
  }, [token]);

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-200">
        <div className="bg-white rounded-xl p-6 shadow w-full max-w-sm">
          <h1 className="text-xl font-bold mb-2">WC 2026 Admin</h1>
          <p className="text-sm text-gray-600 mb-4">
            Enter the admin token (matches <code>ADMIN_TOKEN</code> env var on the API).
          </p>
          <input
            type="password"
            placeholder="Admin token"
            onKeyDown={(e) => {
              if (e.key === "Enter") setToken((e.target as HTMLInputElement).value);
            }}
            className="w-full border px-3 py-2 rounded"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white border-b shadow-sm">
        <div className="max-w-5xl mx-auto p-4 flex items-center justify-between">
          <h1 className="font-bold">WC 2026 Admin</h1>
          <button
            onClick={() => {
              localStorage.removeItem(LS_KEY);
              setToken("");
            }}
            className="text-sm text-gray-500 hover:text-red-600"
          >
            Log out
          </button>
        </div>
        <nav className="max-w-5xl mx-auto px-4 pb-3 flex flex-wrap gap-2 text-sm">
          {(
            [
              ["team", "Teams"],
              ["match", "Matches"],
              ["score", "Enter score"],
              ["hot_take", "Hot takes"],
              ["resolve_take", "Resolve hot take"],
              ["reward", "Reward tiers"],
              ["sponsor", "Sponsors"],
              ["product", "Affiliate products"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1 rounded ${tab === t ? "bg-emerald-700 text-white" : "bg-gray-200"}`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <main className="max-w-5xl mx-auto p-4">
        {tab === "team" && <TeamForm token={token} />}
        {tab === "match" && <MatchForm token={token} />}
        {tab === "score" && <ScoreForm token={token} />}
        {tab === "hot_take" && <HotTakeForm token={token} />}
        {tab === "resolve_take" && <ResolveTakeForm token={token} />}
        {tab === "reward" && <RewardForm token={token} />}
        {tab === "sponsor" && <SponsorForm token={token} />}
        {tab === "product" && <ProductForm token={token} />}
      </main>
    </div>
  );
}

async function postAdmin(token: string, path: string, body: unknown) {
  const r = await fetch(`/api/admin${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Token": token },
    body: JSON.stringify(body),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`${r.status}: ${txt}`);
  return JSON.parse(txt);
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl shadow p-5 max-w-xl">
      <h2 className="font-bold text-lg mb-4">{title}</h2>
      {children}
    </div>
  );
}

function Result({ result, error }: { result: string | null; error: string | null }) {
  return (
    <>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {result && <p className="mt-3 text-sm text-emerald-700">{result}</p>}
    </>
  );
}

function useFormSubmit<T>(handler: (form: T) => Promise<unknown>) {
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async (form: T) => {
    setResult(null);
    setError(null);
    setPending(true);
    try {
      const r = await handler(form);
      setResult(`OK · ${JSON.stringify(r)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  };
  return { submit, result, error, pending };
}

function TeamForm({ token }: { token: string }) {
  const [f, setF] = useState({ code: "", name: "", flag_url: "", group_code: "" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postAdmin(token, "/teams", { ...form, flag_url: form.flag_url || null, group_code: form.group_code || null })
  );
  return (
    <Card title="Add team">
      <div className="grid grid-cols-2 gap-3">
        <input className="border px-3 py-2 rounded" placeholder="Code (BRA)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={3} />
        <input className="border px-3 py-2 rounded" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="border px-3 py-2 rounded col-span-2" placeholder="Flag URL" value={f.flag_url} onChange={(e) => setF({ ...f, flag_url: e.target.value })} />
        <input className="border px-3 py-2 rounded" placeholder="Group (A-H)" value={f.group_code} onChange={(e) => setF({ ...f, group_code: e.target.value.toUpperCase().slice(0, 1) })} maxLength={1} />
      </div>
      <button disabled={pending} onClick={() => submit(f)} className="mt-4 bg-emerald-700 text-white px-4 py-2 rounded disabled:opacity-50">Create</button>
      <Result result={result} error={error} />
    </Card>
  );
}

function MatchForm({ token }: { token: string }) {
  const [f, setF] = useState({ home_team_id: 0, away_team_id: 0, venue: "", kickoff_utc: "", stage: "group", fifa_match_id: "" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postAdmin(token, "/matches", {
      home_team_id: Number(form.home_team_id),
      away_team_id: Number(form.away_team_id),
      venue: form.venue || null,
      kickoff_utc: new Date(form.kickoff_utc).toISOString(),
      stage: form.stage,
      fifa_match_id: form.fifa_match_id || null,
    })
  );
  return (
    <Card title="Add match">
      <div className="grid grid-cols-2 gap-3">
        <input type="number" className="border px-3 py-2 rounded" placeholder="Home team id" value={f.home_team_id || ""} onChange={(e) => setF({ ...f, home_team_id: +e.target.value })} />
        <input type="number" className="border px-3 py-2 rounded" placeholder="Away team id" value={f.away_team_id || ""} onChange={(e) => setF({ ...f, away_team_id: +e.target.value })} />
        <input className="border px-3 py-2 rounded col-span-2" placeholder="Venue" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} />
        <input type="datetime-local" className="border px-3 py-2 rounded" placeholder="Kickoff (local)" value={f.kickoff_utc} onChange={(e) => setF({ ...f, kickoff_utc: e.target.value })} />
        <select className="border px-3 py-2 rounded" value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>
          <option value="group">Group</option>
          <option value="r16">Round of 16</option>
          <option value="qf">Quarter-final</option>
          <option value="sf">Semi-final</option>
          <option value="final">Final</option>
        </select>
        <input className="border px-3 py-2 rounded col-span-2" placeholder="FIFA match id (opt)" value={f.fifa_match_id} onChange={(e) => setF({ ...f, fifa_match_id: e.target.value })} />
      </div>
      <button disabled={pending} onClick={() => submit(f)} className="mt-4 bg-emerald-700 text-white px-4 py-2 rounded disabled:opacity-50">Create</button>
      <Result result={result} error={error} />
    </Card>
  );
}

function ScoreForm({ token }: { token: string }) {
  const [f, setF] = useState({ match_id: 0, home_score: 0, away_score: 0 });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postAdmin(token, `/matches/${form.match_id}/score`, {
      home_score: Number(form.home_score),
      away_score: Number(form.away_score),
    })
  );
  return (
    <Card title="Enter final score (triggers points compute)">
      <div className="grid grid-cols-3 gap-3">
        <input type="number" className="border px-3 py-2 rounded" placeholder="Match id" value={f.match_id || ""} onChange={(e) => setF({ ...f, match_id: +e.target.value })} />
        <input type="number" className="border px-3 py-2 rounded" placeholder="Home" value={f.home_score} onChange={(e) => setF({ ...f, home_score: +e.target.value })} />
        <input type="number" className="border px-3 py-2 rounded" placeholder="Away" value={f.away_score} onChange={(e) => setF({ ...f, away_score: +e.target.value })} />
      </div>
      <button disabled={pending} onClick={() => submit(f)} className="mt-4 bg-emerald-700 text-white px-4 py-2 rounded disabled:opacity-50">Submit & compute</button>
      <Result result={result} error={error} />
    </Card>
  );
}

function HotTakeForm({ token }: { token: string }) {
  const [f, setF] = useState({ match_id: 0, prompt_text: "", opens_at_utc: "", closes_at_utc: "", points_if_correct: 10 });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postAdmin(token, "/hot-takes", {
      match_id: Number(form.match_id),
      prompt_text: form.prompt_text,
      resolution_type: "yes_no",
      opens_at_utc: new Date(form.opens_at_utc).toISOString(),
      closes_at_utc: new Date(form.closes_at_utc).toISOString(),
      points_if_correct: Number(form.points_if_correct),
    })
  );
  return (
    <Card title="Add hot take">
      <input type="number" className="border px-3 py-2 rounded w-full mb-2" placeholder="Match id" value={f.match_id || ""} onChange={(e) => setF({ ...f, match_id: +e.target.value })} />
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Prompt (e.g. Mbappé scores 2+)" value={f.prompt_text} onChange={(e) => setF({ ...f, prompt_text: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <input type="datetime-local" className="border px-3 py-2 rounded" value={f.opens_at_utc} onChange={(e) => setF({ ...f, opens_at_utc: e.target.value })} />
        <input type="datetime-local" className="border px-3 py-2 rounded" value={f.closes_at_utc} onChange={(e) => setF({ ...f, closes_at_utc: e.target.value })} />
      </div>
      <input type="number" className="border px-3 py-2 rounded mt-2" placeholder="Points if correct" value={f.points_if_correct} onChange={(e) => setF({ ...f, points_if_correct: +e.target.value })} />
      <button disabled={pending} onClick={() => submit(f)} className="block mt-4 bg-emerald-700 text-white px-4 py-2 rounded disabled:opacity-50">Create</button>
      <Result result={result} error={error} />
    </Card>
  );
}

function ResolveTakeForm({ token }: { token: string }) {
  const [f, setF] = useState({ hot_take_id: 0, resolved_value: "yes" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postAdmin(token, `/hot-takes/${form.hot_take_id}/resolve`, { resolved_value: form.resolved_value })
  );
  return (
    <Card title="Resolve hot take (triggers payout)">
      <input type="number" className="border px-3 py-2 rounded w-full mb-2" placeholder="Hot take id" value={f.hot_take_id || ""} onChange={(e) => setF({ ...f, hot_take_id: +e.target.value })} />
      <select className="border px-3 py-2 rounded w-full" value={f.resolved_value} onChange={(e) => setF({ ...f, resolved_value: e.target.value })}>
        <option value="yes">yes</option>
        <option value="no">no</option>
      </select>
      <button disabled={pending} onClick={() => submit(f)} className="block mt-4 bg-emerald-700 text-white px-4 py-2 rounded disabled:opacity-50">Resolve</button>
      <Result result={result} error={error} />
    </Card>
  );
}

function RewardForm({ token }: { token: string }) {
  const [f, setF] = useState({ name: "", description: "", points_required: 100, image_url: "", stock: 10, type: "voucher" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postAdmin(token, "/reward-tiers", { ...form, description: form.description || null, image_url: form.image_url || null })
  );
  return (
    <Card title="Add reward tier">
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <textarea className="border px-3 py-2 rounded w-full mb-2" placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Image URL" value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} />
      <div className="grid grid-cols-3 gap-2">
        <input type="number" className="border px-3 py-2 rounded" placeholder="Points req" value={f.points_required} onChange={(e) => setF({ ...f, points_required: +e.target.value })} />
        <input type="number" className="border px-3 py-2 rounded" placeholder="Stock" value={f.stock} onChange={(e) => setF({ ...f, stock: +e.target.value })} />
        <select className="border px-3 py-2 rounded" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          <option>voucher</option>
          <option>jersey</option>
          <option>turf_slot</option>
        </select>
      </div>
      <button disabled={pending} onClick={() => submit(f)} className="block mt-4 bg-emerald-700 text-white px-4 py-2 rounded disabled:opacity-50">Create</button>
      <Result result={result} error={error} />
    </Card>
  );
}

function SponsorForm({ token }: { token: string }) {
  const [f, setF] = useState({ name: "", banner_url: "", target_url: "", slot: "home" });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postAdmin(token, "/sponsors", { ...form, banner_url: form.banner_url || null })
  );
  return (
    <Card title="Add sponsor">
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Banner URL" value={f.banner_url} onChange={(e) => setF({ ...f, banner_url: e.target.value })} />
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Target URL" value={f.target_url} onChange={(e) => setF({ ...f, target_url: e.target.value })} />
      <select className="border px-3 py-2 rounded w-full" value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}>
        <option value="home">home</option>
        <option value="match">match</option>
        <option value="leaderboard">leaderboard</option>
      </select>
      <button disabled={pending} onClick={() => submit(f)} className="block mt-4 bg-emerald-700 text-white px-4 py-2 rounded disabled:opacity-50">Create</button>
      <Result result={result} error={error} />
    </Card>
  );
}

function ProductForm({ token }: { token: string }) {
  const [f, setF] = useState({ title: "", image_url: "", price: "", affiliate_url: "", commission_pct: 0, sponsor_id: 0 });
  const { submit, result, error, pending } = useFormSubmit((form: typeof f) =>
    postAdmin(token, "/affiliate-products", {
      ...form,
      image_url: form.image_url || null,
      price: form.price || null,
      sponsor_id: form.sponsor_id || null,
    })
  );
  return (
    <Card title="Add affiliate product">
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Image URL" value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} />
      <input className="border px-3 py-2 rounded w-full mb-2" placeholder="Affiliate URL" value={f.affiliate_url} onChange={(e) => setF({ ...f, affiliate_url: e.target.value })} />
      <div className="grid grid-cols-3 gap-2">
        <input className="border px-3 py-2 rounded" placeholder="Price (e.g. ₹999)" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
        <input type="number" className="border px-3 py-2 rounded" placeholder="Commission %" value={f.commission_pct} onChange={(e) => setF({ ...f, commission_pct: +e.target.value })} />
        <input type="number" className="border px-3 py-2 rounded" placeholder="Sponsor id (opt)" value={f.sponsor_id || ""} onChange={(e) => setF({ ...f, sponsor_id: +e.target.value })} />
      </div>
      <button disabled={pending} onClick={() => submit(f)} className="block mt-4 bg-emerald-700 text-white px-4 py-2 rounded disabled:opacity-50">Create</button>
      <Result result={result} error={error} />
    </Card>
  );
}
