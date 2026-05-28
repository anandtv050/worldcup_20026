import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, Leaderboard as L, User } from "../api";
import { countryFlag } from "../lib/flags";

type Tab = "global" | "country" | "leagues";

type League = { id: number; name: string; member_count: number };

export default function Leaderboard() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<User>("/auth/me") });
  const [tab, setTab] = useState<Tab>("global");

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold tracking-tight">Leaderboard</h1>

      <div className="bg-white/[0.04] ring-1 ring-white/[0.06] rounded-xl p-1 inline-flex gap-1">
        {(
          [
            ["global", "Global"],
            ["country", `Country${me.data?.country ? ` (${me.data.country})` : ""}`],
            ["leagues", "My squads"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${
              tab === id ? "bg-gradient-to-r from-brand-500 to-brand-600 text-bg-0" : "text-white/65 hover:text-white hover:bg-white/5"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "global" && <GlobalBoard />}
      {tab === "country" && <CountryBoard country={me.data?.country ?? null} />}
      {tab === "leagues" && <LeaguesPanel />}
    </div>
  );
}

function GlobalBoard() {
  const q = useQuery({
    queryKey: ["lb", "global"],
    queryFn: () => api.get<L>("/leaderboard"),
    refetchInterval: 30_000,
  });
  return <BoardCard data={q.data} loading={q.isLoading} error={q.error as Error | null} empty="No scores yet — be the first to predict!" />;
}

function CountryBoard({ country }: { country: string | null }) {
  if (!country) {
    return (
      <div className="card p-8 text-center">
        <p className="text-white/60 text-sm mb-3">
          Set your country in your profile to see your country leaderboard.
        </p>
        <Link to="/profile" className="text-brand-400 underline text-sm">Update profile →</Link>
      </div>
    );
  }
  const q = useQuery({
    queryKey: ["lb", "country", country],
    queryFn: () => api.get<L>(`/leaderboard/country/${country}`),
    refetchInterval: 30_000,
  });
  return (
    <BoardCard
      data={q.data}
      loading={q.isLoading}
      error={q.error as Error | null}
      empty={`No scores yet for ${country}. Get predicting!`}
      header={
        <div className="flex items-center gap-2">
          <span className="text-2xl">{countryFlag(country)}</span>
          <span className="font-bold">{country} top players</span>
        </div>
      }
    />
  );
}

function LeaguesPanel() {
  const squads = useQuery({
    queryKey: ["squads", "mine"],
    queryFn: () => api.get<League[]>("/leagues/mine"),
  });
  if (squads.isLoading) return <p className="text-white/55 text-sm">Loading…</p>;
  if (!squads.data || squads.data.length === 0) {
    return (
      <div className="card p-8 text-center">
        <div className="text-3xl mb-2">🏆</div>
        <p className="text-white/60 text-sm mb-3">
          You're not in any squads yet. Make one and add your friends.
        </p>
        <div className="flex justify-center gap-2">
          <Link to="/squads/create" className="bg-gradient-to-r from-brand-500 to-brand-600 text-bg-0 font-bold px-4 py-2 rounded-lg text-sm">
            + Create
          </Link>
          <Link to="/squads/join" className="bg-white/[0.06] hover:bg-white/10 ring-1 ring-white/10 px-4 py-2 rounded-lg text-sm">
            Join with code
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {squads.data.map((l) => (
        <Link
          key={l.id}
          to={`/squads/${l.id}`}
          className="card card-hover p-4"
        >
          <div className="font-bold text-lg">{l.name}</div>
          <div className="text-xs text-white/45 mt-1">{l.member_count} member{l.member_count !== 1 ? "s" : ""}</div>
          <div className="mt-2 text-xs text-brand-400">View standings →</div>
        </Link>
      ))}
    </div>
  );
}

function BoardCard({
  data,
  loading,
  error,
  empty,
  header,
}: {
  data: L | undefined;
  loading: boolean;
  error: Error | null;
  empty: string;
  header?: React.ReactNode;
}) {
  return (
    <div className="card overflow-hidden">
      {header && <div className="px-4 py-3 border-b border-white/[0.06]">{header}</div>}

      {data && data.your_rank !== null && (
        <div className="bg-accent-500/[0.10] px-4 py-2.5 text-sm border-b border-accent-500/20">
          You're <b>#{data.your_rank}</b> with <b className="text-accent-400">{data.your_points} pts</b>
        </div>
      )}

      {loading && <p className="text-white/55 text-sm p-6">Loading…</p>}
      {error && <p className="text-red-400 text-sm p-6">{error.message}</p>}

      {data && data.entries.length === 0 && (
        <p className="text-white/55 text-sm p-8 text-center">{empty}</p>
      )}

      <ol className="divide-y divide-white/[0.06]">
        {data?.entries.map((e) => {
          const medal = e.rank === 1 ? "🥇" : e.rank === 2 ? "🥈" : e.rank === 3 ? "🥉" : null;
          return (
            <li key={e.user_id} className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 text-right tabular-nums font-mono text-white/40">
                  {medal ?? `#${e.rank}`}
                </div>
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-bg-0 font-bold flex items-center justify-center text-xs">
                  {e.display_name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold truncate">{e.display_name}</div>
                  <div className="text-xs text-white/40">
                    {countryFlag(e.country)} {e.country ?? "—"} · L{e.level}
                  </div>
                </div>
              </div>
              <div className="font-bold tabular-nums">{e.total_points}</div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
