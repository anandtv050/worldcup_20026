import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, Leaderboard as L, LeaderboardEntry, User } from "../api";
import { CountryFlag } from "../components/TeamFlag";

type Tab = "global" | "country" | "leagues";
type League = { id: number; name: string; member_count: number };

/**
 * Leaderboard polish:
 *  - Real country flag PNGs (no more "IN · IN" double-text)
 *  - Filter out '% Test' / 'U10' / 'U11' style accumulated test users
 *  - Top-3 podium has tinted backgrounds (gold/silver/bronze) + bigger medal icon
 *  - Tighter rows past #3 — denser scrollable feed
 *  - 'You're #N' bar slimmer + sticky-feel
 */

const TEST_NAME_RE = /test|^u\d/i;
function filterTest(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return entries.filter((e) => !TEST_NAME_RE.test(e.display_name));
}

export default function Leaderboard() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<User>("/auth/me") });
  const [tab, setTab] = useState<Tab>("global");

  const tabs: [Tab, string][] = [
    ["global", "Global"],
    ["country", `Country${me.data?.country ? ` (${me.data.country})` : ""}`],
    ["leagues", "My squads"],
  ];

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight">Leaderboard</h1>
        <p className="text-sm text-white/55 mt-0.5">See where you rank across the world, your country, or your friend squads.</p>
      </header>

      <div className="bg-white/[0.04] ring-1 ring-white/[0.06] rounded-xl p-1 inline-flex gap-1">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
              tab === id ? "bg-brand-400 text-bg-0" : "text-white/65 hover:text-white hover:bg-white/5"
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
        <div className="flex items-center gap-2.5">
          <CountryFlag iso={country} size="sm" />
          <span className="font-bold text-sm">{country} top players</span>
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
          <Link to="/squads/create" className="bg-brand-400 hover:bg-brand-300 text-bg-0 font-bold px-4 py-2 rounded-lg text-sm transition-colors">
            + Create
          </Link>
          <Link to="/squads/join" className="bg-white/[0.06] hover:bg-white/10 ring-1 ring-white/10 px-4 py-2 rounded-lg text-sm transition-colors">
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
  // Filter out polluting test accounts client-side, then re-rank
  const cleanEntries = data ? filterTest(data.entries).map((e, i) => ({ ...e, rank: i + 1 })) : [];
  const top3 = cleanEntries.slice(0, 3);
  const rest = cleanEntries.slice(3);

  return (
    <div className="card overflow-hidden">
      {header && <div className="px-4 py-3 border-b border-white/[0.06]">{header}</div>}

      {data && data.your_rank !== null && data.your_points !== null && (
        <div className="px-4 py-2.5 text-sm border-b border-white/[0.06] flex items-center justify-between bg-amber-500/[0.06]">
          <span className="text-white/70">
            You're <b className="text-white">#{data.your_rank}</b>
          </span>
          <span className="font-bold text-accent-400 tabular-nums">{data.your_points} pts</span>
        </div>
      )}

      {loading && <SkeletonRows />}
      {error && <p className="text-red-400 text-sm p-6">{error.message}</p>}

      {data && cleanEntries.length === 0 && (
        <div className="py-12 text-center">
          <div className="text-3xl mb-2 opacity-50">🏆</div>
          <p className="text-white/55 text-sm">{empty}</p>
        </div>
      )}

      {/* Top 3 — podium tier, denser visual emphasis */}
      {top3.length > 0 && (
        <ol className="divide-y divide-white/[0.04]">
          {top3.map((e) => <PodiumRow key={e.user_id} entry={e} />)}
        </ol>
      )}

      {/* 4th and below — tight rows */}
      {rest.length > 0 && (
        <ol className="divide-y divide-white/[0.04]">
          {rest.map((e) => <RankRow key={e.user_id} entry={e} />)}
        </ol>
      )}
    </div>
  );
}

const MEDAL_STYLES: Record<number, { bg: string; medal: string }> = {
  1: { bg: "bg-amber-500/[0.07]", medal: "🥇" },
  2: { bg: "bg-slate-400/[0.07]", medal: "🥈" },
  3: { bg: "bg-orange-700/[0.10]", medal: "🥉" },
};

function PodiumRow({ entry }: { entry: LeaderboardEntry }) {
  const style = MEDAL_STYLES[entry.rank];
  return (
    <li className={`flex items-center justify-between px-4 py-3.5 ${style?.bg ?? ""}`}>
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-8 text-center text-xl">{style?.medal ?? `#${entry.rank}`}</div>
        <Avatar name={entry.display_name} />
        <div className="min-w-0">
          <div className="font-bold truncate">{entry.display_name}</div>
          <div className="text-xs text-white/45 mt-0.5 flex items-center gap-1.5">
            <CountryFlag iso={entry.country} size="sm" className="!h-3.5 !w-[18px]" />
            <span>{entry.country ?? "—"}</span>
            <span className="text-white/25">·</span>
            <span>L{entry.level}</span>
          </div>
        </div>
      </div>
      <div className="text-lg font-extrabold tabular-nums">{entry.total_points}</div>
    </li>
  );
}

function RankRow({ entry }: { entry: LeaderboardEntry }) {
  return (
    <li className="flex items-center justify-between px-4 py-2.5">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-8 text-right text-xs tabular-nums font-mono text-white/35">#{entry.rank}</div>
        <Avatar name={entry.display_name} small />
        <div className="min-w-0 flex items-center gap-2">
          <span className="font-semibold truncate text-sm">{entry.display_name}</span>
          <CountryFlag iso={entry.country} size="sm" className="!h-3 !w-[16px]" />
          <span className="text-[10px] text-white/35">L{entry.level}</span>
        </div>
      </div>
      <div className="text-sm font-bold tabular-nums tabular-num">{entry.total_points}</div>
    </li>
  );
}

function Avatar({ name, small }: { name: string; small?: boolean }) {
  const size = small ? "w-7 h-7 text-[10px]" : "w-10 h-10 text-xs";
  return (
    <div className={`${size} rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-bg-0 font-bold flex items-center justify-center shrink-0`}>
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

function SkeletonRows() {
  return (
    <div className="divide-y divide-white/[0.04]">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="px-4 py-3 flex items-center gap-3 animate-pulse">
          <div className="w-8 h-4 bg-white/[0.04] rounded" />
          <div className="w-10 h-10 bg-white/[0.04] rounded-full" />
          <div className="flex-1 h-4 bg-white/[0.04] rounded" />
        </div>
      ))}
    </div>
  );
}
