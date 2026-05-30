import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, Match, User } from "../api";
import { MatchCard } from "../components/MatchCard";
import { getClientTzOffsetMinutes } from "../lib/format";

/**
 * Home / "Today" page.
 *
 * Three modules only:
 *   1. Personal strip  — greeting + 3 stat chips
 *   2. Today's matches — grouped by state (LIVE → OPEN → FINAL)
 *   3. Coming up next  — only if today is empty / sparse
 *
 * Design choices:
 *  - State-based grouping (FotMob / OneFootball pattern) so urgency reads first
 *  - Header already shows points + avatar, so we don't repeat that here
 *  - Cool-dominant palette, amber reserved for reward callouts
 *  - No decorative chrome — every pixel earns its place
 */

export default function Today() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<User>("/auth/me") });
  const tzOffset = getClientTzOffsetMinutes();

  const today = useQuery({
    queryKey: ["matches", "today", tzOffset],
    queryFn: () => api.get<Match[]>(`/matches/today?tz_offset=${tzOffset}`),
    refetchInterval: 60_000,
  });

  const nextDay = useQuery({
    queryKey: ["matches", "next-up"],
    queryFn: () => api.get<Match[]>("/matches/upcoming?hours=168"),
  });

  const todayMatches = today.data ?? [];

  // Group by state
  const now = Date.now();
  const live = todayMatches.filter((m) => m.status === "live" || (m.status === "scheduled" && new Date(m.kickoff_utc).getTime() <= now));
  const open = todayMatches.filter((m) => m.status === "scheduled" && new Date(m.kickoff_utc).getTime() > now);
  const final = todayMatches.filter((m) => m.status === "final");

  const showNextUp = todayMatches.length < 3;
  const nextUp = (nextDay.data ?? []).filter((m) => !todayMatches.some((t) => t.id === m.id)).slice(0, 3);

  return (
    <div className="space-y-8 max-w-3xl mx-auto">
      <StatusStrip me={me.data} live={live} open={open} />

      {today.isLoading && <SkeletonFeed />}

      {live.length > 0 && (
        <Section
          title="Live now"
          accent="text-red-400"
          dot={<span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
        >
          <div className="grid gap-3">
            {live.map((m) => <MatchCard key={m.id} match={m} />)}
          </div>
        </Section>
      )}

      {open.length > 0 && (
        <Section title="Predict before kickoff" accent="text-emerald-400">
          <div className="grid gap-3">
            {open.map((m) => <MatchCard key={m.id} match={m} />)}
          </div>
        </Section>
      )}

      {final.length > 0 && (
        <Section title="Full time today" accent="text-white/50">
          <div className="grid gap-3">
            {final.map((m) => <MatchCard key={m.id} match={m} />)}
          </div>
        </Section>
      )}

      {!today.isLoading && todayMatches.length === 0 && <EmptyToday />}

      {showNextUp && nextUp.length > 0 && (
        <Section
          title="Coming up next"
          accent="text-white/50"
          link={{ to: "/upcoming", label: "Full schedule" }}
        >
          <div className="grid gap-3">
            {nextUp.map((m) => <MatchCard key={m.id} match={m} />)}
          </div>
        </Section>
      )}
    </div>
  );
}

/* ============= Modules ============= */

function StatusStrip({ me, live, open }: { me: User | undefined; live: Match[]; open: Match[] }) {
  if (!me) return null;

  // Specific, action-pointing subtitle. Names the actual match instead of "1 match live right now".
  let prompt: React.ReactNode;
  if (live.length > 0) {
    const m = live[0];
    prompt = (
      <>
        <span className="text-red-400 font-semibold">●</span> <b>{m.home_team.name}</b> vs <b>{m.away_team.name}</b> is live — track it now.
      </>
    );
  } else if (open.length > 0) {
    const next = [...open].sort((a, b) => a.kickoff_utc.localeCompare(b.kickoff_utc))[0];
    const mins = Math.max(0, Math.floor((new Date(next.kickoff_utc).getTime() - Date.now()) / 60000));
    prompt = mins <= 120 ? (
      <>Lock in your <b className="text-amber-300">{next.home_team.name} vs {next.away_team.name}</b> pick — kickoff in {mins}m.</>
    ) : (
      <>{open.length} match{open.length > 1 ? "es" : ""} open to predict today.</>
    );
  } else {
    prompt = <>No live matches. Check standings or upcoming fixtures.</>;
  }

  return (
    <header className="space-y-1">
      <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
        {greet()}, <span className="text-white">{me.display_name.split(" ")[0]}</span>
      </h1>
      <p className="text-sm sm:text-base text-white/70">{prompt}</p>
    </header>
  );
}

function Section({
  title, accent, dot, link, children,
}: {
  title: string; accent: string; dot?: React.ReactNode;
  link?: { to: string; label: string }; children: React.ReactNode;
}) {
  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className={`inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] font-bold ${accent}`}>
          {dot}
          {title}
        </h2>
        {link && (
          <Link to={link.to} className="text-xs text-white/55 hover:text-white">{link.label} →</Link>
        )}
      </div>
      {children}
    </section>
  );
}

function SkeletonFeed() {
  return (
    <div className="grid gap-3">
      {[0, 1, 2].map((i) => <div key={i} className="card h-24 animate-pulse" />)}
    </div>
  );
}

function EmptyToday() {
  return (
    <div className="card py-14 text-center">
      <div className="text-4xl mb-3 opacity-70">⚽</div>
      <h3 className="font-semibold">No matches scheduled today</h3>
      <p className="text-sm text-white/50 mt-1">Browse the full World Cup schedule below.</p>
    </div>
  );
}

function greet(): string {
  const h = new Date().getHours();
  if (h < 6) return "Late night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
