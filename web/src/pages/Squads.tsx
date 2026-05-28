import { useEffect, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";
import { countryFlag } from "../lib/flags";
import { useToast } from "../components/Toast";

type Squad = {
  id: number;
  name: string;
  slug: string;
  invite_code: string;
  owner_user_id: number;
  member_count: number;
  description: string | null;
  created_at: string;
};

type SquadMember = {
  user_id: number;
  display_name: string;
  avatar_url: string | null;
  country: string | null;
  total_points: number;
  level: number;
  role: string;
  is_you: boolean;
};

type SquadDetail = {
  league: Squad;
  members: SquadMember[];
  your_rank: number | null;
};

type SearchResult = {
  id: number;
  user_code: string;
  display_name: string;
  country: string | null;
  level: number;
  avatar_url: string | null;
};

export default function Squads() {
  return (
    <Routes>
      <Route index element={<MySquads />} />
      <Route path="create" element={<CreateSquad />} />
      <Route path="join" element={<JoinSquad />} />
      <Route path=":id" element={<SquadView />} />
    </Routes>
  );
}

function MySquads() {
  const q = useQuery({ queryKey: ["squads", "mine"], queryFn: () => api.get<Squad[]>("/leagues/mine") });

  if (q.isLoading) return <p className="text-white/55 text-sm">Loading…</p>;

  if (!q.data || q.data.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold tracking-tight">Squads</h1>
        <p className="text-sm text-white/55">
          Play with friends. Each squad has its own private leaderboard — predict, climb, talk smack.
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          <BigCTA
            to="create"
            emoji="⚡"
            title="Start a squad"
            sub="Name it, invite your friends, top the table"
            primary
          />
          <BigCTA
            to="join"
            emoji="🎟️"
            title="Join with a code"
            sub="Got an 8-character code from a friend?"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Squads</h1>
          <p className="text-sm text-white/55 mt-0.5">{q.data.length} squad{q.data.length !== 1 ? "s" : ""}.</p>
        </div>
        <div className="flex gap-2">
          <Link to="join" className="bg-white/[0.06] hover:bg-white/10 px-3.5 py-2 rounded-lg text-sm font-semibold ring-1 ring-white/10">
            Join with code
          </Link>
          <Link to="create" className="bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 font-bold px-3.5 py-2 rounded-lg text-sm">
            + New squad
          </Link>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {q.data.map((l) => <SquadRow key={l.id} squad={l} />)}
      </div>
    </div>
  );
}

function SquadRow({ squad }: { squad: Squad }) {
  return (
    <Link to={`${squad.id}`} className="card card-hover p-5 relative overflow-hidden block group">
      <div className="absolute -top-12 -right-12 w-32 h-32 rounded-full pointer-events-none opacity-50"
           style={{ background: "radial-gradient(closest-side, rgba(34,211,238,0.25), transparent)" }} aria-hidden />
      <div className="relative">
        <div className="font-bold text-lg leading-tight">{squad.name}</div>
        {squad.description && <p className="text-sm text-white/55 mt-1 line-clamp-1">{squad.description}</p>}
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="text-white/45">
            {squad.member_count} {squad.member_count === 1 ? "member" : "members"}
          </span>
          <span className="font-mono bg-white/5 ring-1 ring-white/10 px-2 py-0.5 rounded text-accent-400">
            {squad.invite_code}
          </span>
        </div>
      </div>
    </Link>
  );
}

function BigCTA({ to, emoji, title, sub, primary }: { to: string; emoji: string; title: string; sub: string; primary?: boolean }) {
  return (
    <Link
      to={to}
      className={`card card-hover relative overflow-hidden p-6 block ${primary ? "ring-brand-400/20 hover:ring-brand-400/40" : ""}`}
    >
      {primary && (
        <div className="absolute inset-0 pointer-events-none opacity-60"
             style={{ background: "radial-gradient(closest-side at 80% 20%, rgba(6,182,212,0.20), transparent 60%)" }}
             aria-hidden />
      )}
      <div className="relative">
        <div className="text-3xl">{emoji}</div>
        <h2 className="text-lg font-bold mt-2">{title}</h2>
        <p className="text-sm text-white/55 mt-1">{sub}</p>
        <div className="mt-3 text-sm text-brand-400 font-semibold">Continue →</div>
      </div>
    </Link>
  );
}

function CreateSquad() {
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const mut = useMutation({
    mutationFn: () => api.post<Squad>("/leagues", { name, description: description || null, max_members: 50 }),
    onSuccess: (squad) => {
      qc.invalidateQueries({ queryKey: ["squads", "mine"] });
      toast(`'${squad.name}' created. Now add some friends.`, "success");
      nav(`/squads/${squad.id}`, { replace: true });
    },
    onError: (e: Error) => toast(e.message.replace(/^\d+:\s*/, ""), "error"),
  });

  return (
    <div className="max-w-md mx-auto space-y-4">
      <Link to="/squads" className="text-sm text-white/55 hover:text-white">← Back</Link>
      <h1 className="text-2xl font-extrabold tracking-tight">Start a squad</h1>
      <form
        onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}
        className="card p-6 space-y-4"
      >
        <label className="block">
          <div className="text-xs uppercase tracking-wider text-white/45 mb-1.5 font-semibold">Squad name</div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Office WC Sweepstake"
            required minLength={2} maxLength={60}
            className={inputCls} autoFocus
          />
        </label>
        <label className="block">
          <div className="text-xs uppercase tracking-wider text-white/45 mb-1.5 font-semibold">Tagline (optional)</div>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Loser buys pizza"
            maxLength={140}
            className={inputCls}
          />
        </label>
        <button
          type="submit"
          disabled={mut.isPending || name.length < 2}
          className="w-full bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 font-bold py-2.5 rounded-lg disabled:opacity-50"
        >
          {mut.isPending ? "Creating…" : "Create squad"}
        </button>
      </form>
    </div>
  );
}

function JoinSquad() {
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [code, setCode] = useState("");

  const mut = useMutation({
    mutationFn: () => api.post<Squad>("/leagues/join", { invite_code: code.trim().toUpperCase() }),
    onSuccess: (squad) => {
      qc.invalidateQueries({ queryKey: ["squads", "mine"] });
      toast(`Joined ${squad.name}`, "success");
      nav(`/squads/${squad.id}`, { replace: true });
    },
    onError: (e: Error) => toast(e.message.replace(/^\d+:\s*/, ""), "error"),
  });

  return (
    <div className="max-w-md mx-auto space-y-4">
      <Link to="/squads" className="text-sm text-white/55 hover:text-white">← Back</Link>
      <h1 className="text-2xl font-extrabold tracking-tight">Join a squad</h1>
      <form
        onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}
        className="card p-6 space-y-4"
      >
        <label className="block">
          <div className="text-xs uppercase tracking-wider text-white/45 mb-1.5 font-semibold">Invite code</div>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABC12XYZ"
            required maxLength={12}
            className={`${inputCls} font-mono tracking-[0.3em] text-lg text-center`}
            autoFocus
          />
        </label>
        <button
          type="submit"
          disabled={mut.isPending || code.length < 4}
          className="w-full bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 font-bold py-2.5 rounded-lg disabled:opacity-50"
        >
          {mut.isPending ? "Joining…" : "Join"}
        </button>
      </form>
    </div>
  );
}

function SquadView() {
  const { id } = useParams();
  const toast = useToast();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<User>("/auth/me") });
  const q = useQuery({
    queryKey: ["squad", Number(id)],
    queryFn: () => api.get<SquadDetail>(`/leagues/${id}`),
  });

  const leave = useMutation({
    mutationFn: () => api.post(`/leagues/${id}/leave`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["squads", "mine"] });
      toast("Left squad", "info");
      nav("/squads");
    },
    onError: (e: Error) => toast(e.message.replace(/^\d+:\s*/, ""), "error"),
  });

  if (q.isLoading) return <p className="text-white/55 text-sm">Loading…</p>;
  if (q.error || !q.data) return <p className="text-red-400">{(q.error as Error)?.message ?? "Squad not found"}</p>;

  const { league, members, your_rank } = q.data;
  const isOwner = league.owner_user_id === me.data?.id;

  function copyCode() {
    navigator.clipboard?.writeText(league.invite_code).then(
      () => toast("Code copied — share it with friends", "success"),
      () => toast("Copy failed", "error"),
    );
  }
  function shareLink() {
    const url = `${window.location.origin}/squads/join?code=${league.invite_code}`;
    if (navigator.share) {
      navigator.share({ title: `Join my squad: ${league.name}`, text: `Join my World Cup squad on the Hub`, url }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).then(() => toast("Link copied", "success"));
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/squads" className="text-sm text-white/55 hover:text-white">← All squads</Link>

      <div className="card p-5 relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full pointer-events-none opacity-60"
             style={{ background: "radial-gradient(closest-side, rgba(34,211,238,0.20), transparent)" }} aria-hidden />
        <div className="relative">
          <h1 className="text-2xl font-extrabold tracking-tight">{league.name}</h1>
          {league.description && <p className="text-sm text-white/60 mt-1">{league.description}</p>}
          <div className="mt-4 flex items-center gap-2 flex-wrap text-sm">
            <button onClick={copyCode} className="bg-white/[0.06] hover:bg-white/10 ring-1 ring-white/10 px-3 py-1.5 rounded-lg flex items-center gap-2">
              <span className="text-xs text-white/45">Code</span>
              <span className="font-mono font-bold text-accent-400 tracking-[0.2em]">{league.invite_code}</span>
            </button>
            <button onClick={shareLink} className="bg-white/[0.06] hover:bg-white/10 ring-1 ring-white/10 px-3 py-1.5 rounded-lg text-xs">
              Share invite
            </button>
            {isOwner && (
              <button
                onClick={() => setShowAdd(true)}
                className="bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 px-3 py-1.5 rounded-lg text-xs font-bold"
              >
                + Add friend
              </button>
            )}
            <span className="text-white/40">·</span>
            <span className="text-white/55">{league.member_count} {league.member_count === 1 ? "member" : "members"}</span>
            {your_rank !== null && (
              <>
                <span className="text-white/40">·</span>
                <span className="text-accent-400 font-semibold">You're #{your_rank}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.06]">
          <h2 className="font-bold">Standings</h2>
        </div>
        <ol className="divide-y divide-white/[0.06]">
          {members.map((m, i) => (
            <li key={m.user_id} className={`flex items-center justify-between px-4 py-3 ${m.is_you ? "bg-accent-500/[0.06]" : ""}`}>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-7 text-right tabular-nums text-white/40 font-mono text-sm">
                  {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}
                </div>
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-bg-0 font-bold flex items-center justify-center text-xs">
                  {m.display_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold truncate flex items-center gap-2">
                    {m.display_name}
                    {m.is_you && <span className="text-[10px] uppercase font-bold bg-accent-500 text-bg-0 px-1.5 rounded">You</span>}
                    {m.role === "owner" && <span className="text-xs" title="Squad owner">👑</span>}
                  </div>
                  <div className="text-xs text-white/45">
                    {countryFlag(m.country)} {m.country ?? "—"} · L{m.level}
                  </div>
                </div>
              </div>
              <div className="font-bold tabular-nums">{m.total_points}</div>
            </li>
          ))}
        </ol>
      </section>

      {!isOwner && (
        <button
          onClick={() => { if (confirm(`Leave '${league.name}'?`)) leave.mutate(); }}
          className="text-sm text-red-400 hover:text-red-300"
        >
          Leave squad
        </button>
      )}

      {showAdd && <AddFriendModal squadId={league.id} onClose={() => setShowAdd(false)} existingIds={new Set(members.map((m) => m.user_id))} />}
    </div>
  );
}

function AddFriendModal({ squadId, onClose, existingIds }: { squadId: number; onClose: () => void; existingIds: Set<number> }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  // Code lookup: pure uppercase 4-12 chars, no spaces -> primary path
  const isLikelyCode = /^[A-Z0-9]{4,12}$/.test(debounced.toUpperCase());
  const codeQ = useQuery({
    queryKey: ["users", "by-code", debounced.toUpperCase()],
    queryFn: () => api.get<SearchResult>(`/users/by-code/${encodeURIComponent(debounced.toUpperCase())}`),
    enabled: debounced.length >= 4 && isLikelyCode,
    retry: false,
  });
  // Fuzzy search: name or email
  const search = useQuery({
    queryKey: ["users", "search", debounced],
    queryFn: () => api.get<SearchResult[]>(`/users/search?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
  });

  const add = useMutation({
    mutationFn: (user_id: number) => api.post(`/leagues/${squadId}/add-member`, { user_id }),
    onSuccess: (_d, user_id) => {
      qc.invalidateQueries({ queryKey: ["squad", squadId] });
      const name = search.data?.find((u) => u.id === user_id)?.display_name
        ?? codeQ.data?.display_name
        ?? "friend";
      toast(`${name} added`, "success");
    },
    onError: (e: Error) => toast(e.message.replace(/^\d+:\s*/, ""), "error"),
  });

  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard?.readText();
      if (text) setQ(text.trim().toUpperCase().slice(0, 12));
    } catch {
      toast("Couldn't read clipboard", "error");
    }
  }

  const exactCodeUser = codeQ.data;
  const nameResults = (search.data ?? []).filter((u) => u.id !== exactCodeUser?.id);

  return (
    <div className="fixed inset-0 bg-black/70 z-40 flex items-start sm:items-center justify-center p-4 sm:p-6 overflow-y-auto" onClick={onClose}>
      <div className="card w-full max-w-md p-5 mt-12 sm:mt-0" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-bold text-lg">Add to squad</h2>
          <button onClick={onClose} className="text-white/50 hover:text-white text-xl leading-none">×</button>
        </div>
        <p className="text-xs text-white/55 mb-3">
          Paste a friend's code (e.g. <span className="font-mono">AB12CD34</span>) or search by name.
        </p>

        <div className="flex items-stretch gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value.toUpperCase().slice(0, 40))}
            placeholder="Code or name"
            className={`${inputCls} flex-1 font-mono tracking-widest`}
            autoFocus
          />
          <button
            type="button"
            onClick={pasteFromClipboard}
            className="bg-white/[0.06] hover:bg-white/10 ring-1 ring-white/10 px-3 rounded-lg text-sm"
          >
            Paste
          </button>
        </div>

        <div className="mt-3 max-h-80 overflow-y-auto">
          {debounced.length < 2 && (
            <p className="text-sm text-white/45 text-center py-6">
              Type a friend's code or name (min 2 chars).
            </p>
          )}

          {/* Exact code match (always shown first, big card) */}
          {exactCodeUser && (
            <div className="mb-3">
              <div className="text-[10px] uppercase tracking-widest text-emerald-400 font-bold mb-1.5">Exact code match</div>
              <UserRow
                user={exactCodeUser}
                inSquad={existingIds.has(exactCodeUser.id)}
                onAdd={() => add.mutate(exactCodeUser.id)}
                adding={add.isPending}
                emphasized
              />
            </div>
          )}

          {debounced.length >= 2 && search.isLoading && !exactCodeUser && (
            <p className="text-sm text-white/45 text-center py-4">Searching…</p>
          )}

          {nameResults.length > 0 && (
            <>
              <div className="text-[10px] uppercase tracking-widest text-white/45 font-bold mb-1.5">
                {exactCodeUser ? "Other results" : "Results"}
              </div>
              <ul className="divide-y divide-white/[0.06]">
                {nameResults.map((u) => (
                  <UserRow
                    key={u.id}
                    user={u}
                    inSquad={existingIds.has(u.id)}
                    onAdd={() => add.mutate(u.id)}
                    adding={add.isPending}
                  />
                ))}
              </ul>
            </>
          )}

          {debounced.length >= 2 && !search.isLoading && nameResults.length === 0 && !exactCodeUser && (
            <p className="text-sm text-white/45 text-center py-4">
              No one found. Ask your friend to share their code from their profile.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function UserRow({
  user,
  inSquad,
  onAdd,
  adding,
  emphasized,
}: {
  user: SearchResult;
  inSquad: boolean;
  onAdd: () => void;
  adding: boolean;
  emphasized?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between py-2.5 ${emphasized ? "bg-white/[0.04] ring-1 ring-emerald-500/20 rounded-lg px-3" : ""}`}>
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-bg-0 font-bold flex items-center justify-center text-xs shrink-0">
          {user.display_name.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <div className="font-semibold truncate">{user.display_name}</div>
          <div className="text-xs text-white/45 flex items-center gap-1.5">
            <span className="font-mono font-bold text-accent-400 tracking-widest">{user.user_code}</span>
            <span className="text-white/30">·</span>
            <span>{countryFlag(user.country)} {user.country ?? "—"}</span>
            <span className="text-white/30">·</span>
            <span>L{user.level}</span>
          </div>
        </div>
      </div>
      {inSquad ? (
        <span className="text-xs text-white/45 uppercase tracking-wider">In squad</span>
      ) : (
        <button
          onClick={onAdd}
          disabled={adding}
          className="bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 text-xs font-bold px-3 py-1.5 rounded disabled:opacity-50"
        >
          + Add
        </button>
      )}
    </div>
  );
}

const inputCls =
  "w-full bg-white/[0.04] ring-1 ring-white/10 focus:ring-brand-400 px-3 py-2.5 rounded-lg outline-none transition";
