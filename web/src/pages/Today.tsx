import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, Match } from "../api";
import { MatchCard } from "../components/MatchCard";
import { SponsorBanner } from "../components/SponsorBanner";
import { fmtDayHeader, getClientTzOffsetMinutes } from "../lib/format";

export default function Today() {
  const tzOffset = getClientTzOffsetMinutes();

  const today = useQuery({
    queryKey: ["matches", "today", tzOffset],
    queryFn: () => api.get<Match[]>(`/matches/today?tz_offset=${tzOffset}`),
    refetchInterval: 60_000,
  });

  // Fallback: if no matches today, show the next day with matches.
  const nextDay = useQuery({
    queryKey: ["matches", "next-day"],
    queryFn: () => api.get<Match[]>("/matches/upcoming?hours=168"),
    enabled: !today.isLoading && (today.data?.length ?? 0) === 0,
  });

  const todayMatches = today.data ?? [];
  const showFallback = !today.isLoading && todayMatches.length === 0;
  const fallbackMatches = showFallback ? (nextDay.data ?? []).slice(0, 5) : [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold tracking-tight">
        {showFallback ? "Next matches" : "Today"}
      </h1>

      {today.isLoading && <SkeletonFeed />}

      {!today.isLoading && todayMatches.length > 0 && (
        <div className="grid gap-3">
          {todayMatches.map((m) => <MatchCard key={m.id} match={m} />)}
        </div>
      )}

      {showFallback && fallbackMatches.length > 0 && (
        <FallbackFeed matches={fallbackMatches} />
      )}

      {showFallback && fallbackMatches.length === 0 && (
        <div className="card py-16 text-center">
          <p className="text-sm text-white/55">No matches scheduled yet. Check back soon.</p>
        </div>
      )}

      <SponsorBanner slot="home" />
    </div>
  );
}

function FallbackFeed({ matches }: { matches: Match[] }) {
  const groups = new Map<string, Match[]>();
  for (const m of matches) {
    const k = fmtDayHeader(m.kickoff_utc);
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  return (
    <div className="space-y-6">
      <p className="text-sm text-white/55">
        Nothing today. Here's what's coming up — make your picks early.
      </p>
      {[...groups.entries()].map(([day, ms]) => (
        <section key={day}>
          <h2 className="text-xs uppercase tracking-[0.18em] text-white/40 font-semibold mb-3">{day}</h2>
          <div className="grid gap-3">
            {ms.map((m) => <MatchCard key={m.id} match={m} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

function SkeletonFeed() {
  return (
    <div className="grid gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card h-28 animate-pulse" />
      ))}
    </div>
  );
}

// silence unused import warning if anyone removes the link later
void Link;
