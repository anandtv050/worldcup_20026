import { Link } from "react-router-dom";
import { Match } from "../api";
import { fmtCountdown, fmtTimeOnly } from "../lib/format";
import { TeamFlag } from "./TeamFlag";

/**
 * Match card — calm pass:
 *  - Real flag PNGs (flagcdn) instead of emoji (which Windows can't render)
 *  - No glow shadows on CTAs, just solid color buttons
 *  - No team-color gradient backdrop on the card body — it added noise without info
 *  - No hover radial-glow — just a subtle bg/ring change
 *  - Status accent bar on the left stays (small, useful)
 *  - "Closes in Xm" stops pulsing — color signals urgency, animation is noise
 */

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

const ACCENT: Record<string, string> = {
  scheduled: "bg-emerald-400",
  live: "bg-red-500",
  locked: "bg-amber-400",
  final: "bg-white/30",
};

export function MatchCard({ match }: { match: Match }) {
  const cd = fmtCountdown(match.kickoff_utc);
  const isFinal = match.status === "final";
  const isLive = !isFinal && (match.status === "live" || cd.isLive);
  const isLocked = !isFinal && !isLive && cd.isPast;
  const isOpen = !isFinal && !isLive && !isLocked;

  const venue = showVenue(match.venue);
  const stage = STAGE_LABEL[match.stage] ?? match.stage;
  const statusKey = isFinal ? "final" : isLive ? "live" : isLocked ? "locked" : "scheduled";

  // "Soon" — kickoff within 2 hours, drives urgency styling
  const minutesToKickoff = Math.max(0, Math.floor((new Date(match.kickoff_utc).getTime() - Date.now()) / 60000));
  const isSoon = isOpen && minutesToKickoff <= 120;

  return (
    <Link
      to={`/match/${match.id}`}
      className="relative block bg-white/[0.03] hover:bg-white/[0.05] ring-1 ring-white/[0.06] hover:ring-white/[0.12] rounded-2xl overflow-hidden transition-colors duration-150 group"
    >
      {/* Slim status accent bar */}
      <div className={`absolute left-0 top-3 bottom-3 w-[3px] rounded-r ${ACCENT[statusKey]}`} aria-hidden />

      <div className="px-5 py-4">
        {/* Top metadata row */}
        <div className="flex items-center justify-between mb-3 text-[11px]">
          <span className="uppercase tracking-[0.12em] text-white/45 font-semibold">
            {stage}
            {venue && <span className="text-white/30"> · {venue}</span>}
          </span>
          {isLive && <StatusPill tone="red">Live</StatusPill>}
          {isOpen && !isSoon && <StatusPill tone="emerald">Open</StatusPill>}
          {isSoon && <StatusPill tone="amber">Closes in {minutesToKickoff}m</StatusPill>}
          {isLocked && <StatusPill tone="amber-dim">Locked</StatusPill>}
          {isFinal && <StatusPill tone="muted">Final</StatusPill>}
        </div>

        {/* Match row: teams + score/time */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <TeamFlag code={match.home_team.code} size="md" />
            <div className="min-w-0">
              <div className="font-bold leading-tight truncate text-white text-base sm:text-lg">{match.home_team.name}</div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-white/35 mt-0.5">{match.home_team.code}</div>
            </div>
          </div>

          <div className="text-center min-w-[90px] px-2">
            {isFinal && match.home_score !== null ? (
              <div>
                <div className="text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight text-white">
                  {match.home_score}<span className="text-white/30 mx-1">–</span>{match.away_score}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-white/35 mt-1">Full time</div>
              </div>
            ) : isLive ? (
              <div>
                <div className="text-xl font-extrabold text-red-300 tracking-tight uppercase">Live</div>
                <div className="text-[10px] uppercase tracking-widest text-white/45 mt-1">{fmtTimeOnly(match.kickoff_utc)}</div>
              </div>
            ) : (
              <>
                <div className="text-base sm:text-lg font-bold text-white tabular-nums">{fmtTimeOnly(match.kickoff_utc)}</div>
                <div className={`text-xs font-semibold tabular-nums mt-0.5 ${isLocked ? "text-white/35" : isSoon ? "text-amber-300" : "text-white/55"}`}>
                  {cd.text}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 min-w-0 justify-end">
            <div className="min-w-0 text-right">
              <div className="font-bold leading-tight truncate text-white text-base sm:text-lg">{match.away_team.name}</div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-white/35 mt-0.5">{match.away_team.code}</div>
            </div>
            <TeamFlag code={match.away_team.code} size="md" />
          </div>
        </div>

        {/* CTA footer — every state gets a clear next-step */}
        <CtaFooter isLive={isLive} isOpen={isOpen} isSoon={isSoon} isLocked={isLocked} isFinal={isFinal} />
      </div>
    </Link>
  );
}

function StatusPill({ tone, children }: { tone: "red" | "emerald" | "amber" | "amber-dim" | "muted"; children: React.ReactNode }) {
  const cls = {
    red: "bg-red-500/12 text-red-300 ring-red-500/30",
    emerald: "bg-emerald-500/12 text-emerald-300 ring-emerald-500/30",
    amber: "bg-amber-500/15 text-amber-300 ring-amber-500/35",
    "amber-dim": "bg-amber-500/8 text-amber-300/80 ring-amber-500/20",
    muted: "bg-white/5 text-white/55 ring-white/15",
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ring-1 ${cls}`}>
      {tone === "red" && <span className="w-1.5 h-1.5 rounded-full bg-red-400" />}
      {children}
    </span>
  );
}

function CtaFooter({ isLive, isOpen, isSoon, isLocked, isFinal }: {
  isLive: boolean; isOpen: boolean; isSoon: boolean; isLocked: boolean; isFinal: boolean;
}) {
  let label = "Open";
  let hint = "";
  let textColor = "text-white/55 group-hover:text-white";
  let bgClass = "";

  if (isLive) {
    label = "Watch live";
    hint = "See the action";
    textColor = "text-red-300 group-hover:text-red-200";
  } else if (isSoon) {
    label = "Predict now";
    hint = "Kickoff is close";
    textColor = "text-bg-0";
    bgClass = "bg-amber-400 group-hover:bg-amber-300";
  } else if (isOpen) {
    label = "Predict";
    hint = "Make your call";
    textColor = "text-bg-0";
    bgClass = "bg-brand-400 group-hover:bg-brand-300";
  } else if (isLocked) {
    label = "View pick";
    hint = "Match locked";
  } else if (isFinal) {
    label = "See result";
    hint = "Full time";
  }

  const isButton = isOpen || isSoon;

  return (
    <div className="mt-3 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3 text-xs">
      <span className="text-white/50">{hint}</span>
      {isButton ? (
        <span className={`inline-flex items-center gap-1.5 ${bgClass} ${textColor} font-bold px-3 py-1.5 rounded-md transition-colors`}>
          {label}
          <Arrow />
        </span>
      ) : (
        <span className={`inline-flex items-center gap-1 ${textColor} font-bold transition-colors`}>
          {label}
          <Arrow />
        </span>
      )}
    </div>
  );
}

function Arrow() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" className="translate-y-px">
      <path d="M3 6h6m0 0L6 3m3 3L6 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
