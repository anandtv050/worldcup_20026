import { Link } from "react-router-dom";
import { Match } from "../api";
import { teamFlag } from "../lib/flags";
import { fmtCountdown, fmtTimeOnly } from "../lib/format";
import { matchGradient } from "../lib/teamColors";

const STAGE_LABEL: Record<string, string> = {
  group: "Group Stage",
  r16: "Round of 16",
  qf: "Quarter-final",
  sf: "Semi-final",
  final: "Final",
};

function showVenue(v: string | null): string | null {
  if (!v) return null;
  const lower = v.toLowerCase();
  if (lower.includes("demo") || lower.includes("test") || lower.includes("past")) return null;
  return v.split(",")[0];
}

const STATUS_BAR: Record<string, string> = {
  scheduled: "bg-gradient-to-b from-emerald-400/0 via-emerald-400 to-emerald-400/0",
  live: "bg-gradient-to-b from-red-500/0 via-red-500 to-red-500/0 shadow-[0_0_20px_rgba(239,68,68,0.4)]",
  locked: "bg-gradient-to-b from-amber-500/0 via-amber-500 to-amber-500/0",
  final: "bg-gradient-to-b from-white/0 via-white/30 to-white/0",
};

export function MatchCard({ match }: { match: Match }) {
  const cd = fmtCountdown(match.kickoff_utc);
  const isFinal = match.status === "final";
  const isLive = !isFinal && cd.isLive;
  const isLocked = !isFinal && cd.isPast;
  const isOpen = !isFinal && !isLive && !isLocked;

  const venue = showVenue(match.venue);
  const stage = STAGE_LABEL[match.stage] ?? match.stage;
  const gradient = matchGradient(match.home_team.code, match.away_team.code);
  const statusKey = isFinal ? "final" : isLive ? "live" : isLocked ? "locked" : "scheduled";

  return (
    <Link
      to={`/match/${match.id}`}
      className="card card-hover relative overflow-hidden block group"
    >
      {/* Vertical status accent bar on the left edge */}
      <div className={`absolute left-0 top-3 bottom-3 w-1 rounded-full ${STATUS_BAR[statusKey]}`} aria-hidden />

      {/* Team-color gradient backdrop */}
      <div className="absolute inset-0 opacity-90 pointer-events-none" style={{ background: gradient }} aria-hidden />

      {/* Soft cyan corner glow on hover */}
      <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full pointer-events-none opacity-0 group-hover:opacity-100 transition duration-500"
           style={{ background: "radial-gradient(closest-side, rgba(34,211,238,0.18), transparent)" }}
           aria-hidden />

      <div className="relative px-5 py-4">
        {/* Top metadata row */}
        <div className="flex items-center justify-between mb-3 text-[11px]">
          <span className="uppercase tracking-[0.15em] text-white/55 font-semibold">
            {stage}
            {venue && <span className="text-white/35"> · {venue}</span>}
          </span>
          {isLive && (
            <span className="pill-live">
              <span className="live-dot" /> Live
            </span>
          )}
          {isOpen && <span className="pill-open">Open</span>}
          {isLocked && <span className="pill-locked">Locked</span>}
          {isFinal && <span className="pill-final">Final</span>}
        </div>

        {/* Match row: teams + score/time */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-4xl shrink-0 flag" aria-hidden>{teamFlag(match.home_team.code)}</span>
            <div className="min-w-0">
              <div className="font-bold leading-tight truncate text-white text-base sm:text-lg">{match.home_team.name}</div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-white/40 mt-0.5">{match.home_team.code}</div>
            </div>
          </div>

          <div className="text-center min-w-[90px] px-2">
            {isFinal && match.home_score !== null ? (
              <div>
                <div className="text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">
                  {match.home_score}<span className="text-white/30 mx-1">–</span>{match.away_score}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-white/35 mt-1">Full time</div>
              </div>
            ) : isLive ? (
              <div>
                <div className="text-2xl font-extrabold text-red-300 tracking-tight uppercase">Live</div>
                <div className="text-[10px] uppercase tracking-widest text-white/45 mt-1">{fmtTimeOnly(match.kickoff_utc)}</div>
              </div>
            ) : (
              <>
                <div className="text-lg font-bold text-white tabular-nums">{fmtTimeOnly(match.kickoff_utc)}</div>
                <div className={`text-xs font-bold tabular-nums mt-0.5 ${isLocked ? "text-white/40" : "text-accent-400"}`}>
                  {cd.text}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 min-w-0 justify-end">
            <div className="min-w-0 text-right">
              <div className="font-bold leading-tight truncate text-white text-base sm:text-lg">{match.away_team.name}</div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-white/40 mt-0.5">{match.away_team.code}</div>
            </div>
            <span className="text-4xl shrink-0 flag" aria-hidden>{teamFlag(match.away_team.code)}</span>
          </div>
        </div>

        {/* CTA strip for open matches */}
        {isOpen && (
          <div className="mt-3 pt-3 border-t border-white/[0.08] flex items-center justify-between text-xs">
            <span className="text-white/55">Make your prediction</span>
            <span className="font-bold text-brand-400 group-hover:text-brand-300 inline-flex items-center gap-1 transition">
              Predict
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="translate-y-px group-hover:translate-x-0.5 transition">
                <path d="M3 6h6m0 0L6 3m3 3L6 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
