import { useQuery } from "@tanstack/react-query";
import { api, Match } from "../api";
import { MatchCard } from "../components/MatchCard";
import { fmtDayHeader } from "../lib/format";

export default function Upcoming() {
  const q = useQuery({
    queryKey: ["matches", "upcoming-full"],
    queryFn: () => api.get<Match[]>("/matches/upcoming?hours=720"),
  });

  if (q.isLoading) return <p className="text-white/50 text-sm">Loading…</p>;
  if (q.error) return <p className="text-red-400">{(q.error as Error).message}</p>;

  const groups = new Map<string, Match[]>();
  for (const m of q.data ?? []) {
    const key = fmtDayHeader(m.kickoff_utc);
    const arr = groups.get(key) ?? [];
    arr.push(m);
    groups.set(key, arr);
  }

  if (groups.size === 0) {
    return (
      <div className="bg-white/[0.03] rounded-xl py-16 text-center ring-1 ring-white/5">
        <p className="text-sm text-white/50">No upcoming matches yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Upcoming</h1>
        <p className="text-sm text-white/50 mt-0.5">Predict any match before its kickoff.</p>
      </header>
      {[...groups.entries()].map(([day, matches]) => (
        <section key={day}>
          <h2 className="text-xs uppercase tracking-[0.15em] text-white/40 font-semibold mb-3">{day}</h2>
          <div className="grid gap-2">
            {matches.map((m) => <MatchCard key={m.id} match={m} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
