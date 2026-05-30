import { useEffect, useState, ReactNode } from "react";
import { Link } from "react-router-dom";

/**
 * Auth-page shell — split layout on desktop (hero left, form right),
 * stacked on mobile. Full-screen, no global Header on these pages.
 *
 * Color-theory choices (applied):
 *  - Single dominant brand accent = cyan. Used for logo + focus + headline emphasis sparingly.
 *  - Single supporting accent = amber. Reserved for the "rewards" payoff word + the social-proof number.
 *  - No green/red/extra hues on this page. The page is cool-dominant; warm appears only at reward moments.
 *  - Headline gradient is 2-stop (white -> amber), not 3-stop rainbow.
 *  - No competing gradient on the wordmark — the icon carries identity.
 *  - Soft panel bleed (no hard divider line).
 *  - Uniform vertical rhythm (space-y-6 / space-y-7) so the eye reads top-to-bottom predictably.
 */

type Activity = { who: string; what: string; icon: string };

const ACTIVITIES: Activity[] = [
  { who: "Alice", what: "predicted Argentina 2-1 Brazil", icon: "⚽" },
  { who: "Carlos", what: "claimed the WC 2026 jersey", icon: "👕" },
  { who: "Yuki", what: "joined squad “Tokyo Crew”", icon: "🏆" },
  { who: "Bob", what: "hit a 5-match streak", icon: "🔥" },
  { who: "Mei", what: "predicted France 3-0 Spain", icon: "⚡" },
  { who: "Diego", what: "redeemed a turf-booking slot", icon: "🎁" },
  { who: "Liu", what: "joined via referral · +50 pts", icon: "🎯" },
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => (n + 1) % ACTIVITIES.length), 3000);
    return () => clearInterval(t);
  }, []);
  const current = ACTIVITIES[tick];

  const daysToLaunch = 13;

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.1fr_1fr] relative overflow-hidden">
      {/* Ambient corner washes — calm pass: much fainter */}
      <div className="absolute -top-32 -left-32 w-[480px] h-[480px] rounded-full pointer-events-none opacity-50"
           style={{ background: "radial-gradient(closest-side, rgba(6,182,212,0.12), transparent)" }} aria-hidden />
      <div className="absolute -bottom-32 -right-32 w-[480px] h-[480px] rounded-full pointer-events-none opacity-40"
           style={{ background: "radial-gradient(closest-side, rgba(245,158,11,0.10), transparent)" }} aria-hidden />

      {/* HERO PANEL (left on desktop, top on mobile) */}
      <section className="relative px-6 sm:px-10 lg:px-14 py-10 lg:py-16 flex flex-col">
        {/* Logo + wordmark — wordmark in plain white so the icon carries identity */}
        <Link to="/" className="inline-flex items-center gap-3 group">
          <span className="relative inline-flex w-11 h-11 rounded-full items-center justify-center"
                style={{ background: "conic-gradient(from 210deg at 50% 50%, #06B6D4, #0E7490, #F59E0B, #06B6D4)" }}>
            <span className="absolute inset-1 rounded-full bg-[#070B17] flex items-center justify-center text-xl">⚽</span>
          </span>
          <div className="leading-tight">
            <div className="font-extrabold tracking-tight text-white">World Cup Hub</div>
            <div className="text-[10px] uppercase tracking-[0.25em] text-white/40 font-bold">2026</div>
          </div>
        </Link>

        {/* Main hero content — uniform rhythm via space-y-7 */}
        <div className="flex-1 flex flex-col justify-center max-w-xl space-y-7 mt-12 lg:mt-0">
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-white/60 font-bold">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            World Cup kicks off in {daysToLaunch} days
          </div>

          {/* Headline — 2-stop white -> amber. Warm payoff on "rewards." */}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.05]">
            <span className="text-white">Predict every match.</span>
            <br />
            <span className="bg-gradient-to-r from-white to-accent-400 bg-clip-text text-transparent">
              Win real rewards.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-white/65 max-w-md leading-relaxed">
            Hot takes, friend squads, jersey giveaways. Outpredict your friends, climb the leaderboard, claim real prizes — built for the World Cup 2026.
          </p>

          {/* Stat chips — first one (social proof) emphasized */}
          <div className="flex flex-wrap gap-3">
            <ChipHero label="Predictions made" value="6,300+" />
            <Chip label="Teams" value="48" />
            <Chip label="Reward tiers" value="6" />
          </div>

          {/* Live activity ticker — on-brand cyan, no green */}
          <div className="inline-flex items-center gap-3 bg-white/[0.04] ring-1 ring-white/[0.08] rounded-full px-4 py-2 text-sm max-w-full">
            <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-brand-400 font-bold whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
              Live
            </span>
            <span className="opacity-25">·</span>
            <span className="truncate text-white/75">
              <span className="mr-1">{current.icon}</span>
              <b className="text-white">{current.who}</b> {current.what}
            </span>
          </div>
        </div>

        <div className="text-xs text-white/30 hidden lg:block pt-10">
          © 2026 World Cup Prediction Hub · v1
        </div>
      </section>

      {/* FORM PANEL (right on desktop, bottom on mobile) — no hard border, soft fade only */}
      <section className="relative flex items-center justify-center px-6 sm:px-10 py-10 lg:py-12">
        {/* Subtle inset shadow that whispers "this is a focused area" without a hard line */}
        <div className="hidden lg:block absolute inset-y-12 left-0 w-px pointer-events-none"
             style={{ background: "linear-gradient(to bottom, transparent, rgba(255,255,255,0.08), transparent)" }} aria-hidden />

        <div className="w-full max-w-sm">
          <div className="mb-7">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{title}</h2>
            <p className="text-sm text-white/55 mt-1">{subtitle}</p>
          </div>
          {children}
          {footer && <div className="mt-6 text-center text-sm text-white/55">{footer}</div>}
        </div>
      </section>
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white/[0.04] ring-1 ring-white/[0.08] rounded-xl px-3.5 py-2">
      <div className="text-lg font-extrabold tabular-nums leading-tight text-white">{value}</div>
      <div className="text-[10px] uppercase tracking-widest text-white/40 font-semibold">{label}</div>
    </div>
  );
}

function ChipHero({ label, value }: { label: string; value: string }) {
  // The social-proof number — warmer + heavier so the eye lands on it first.
  return (
    <div className="bg-white/[0.04] ring-1 ring-amber-500/20 rounded-xl px-3.5 py-2">
      <div className="text-2xl font-black tabular-nums leading-tight text-accent-400">{value}</div>
      <div className="text-[10px] uppercase tracking-widest text-white/50 font-semibold">{label}</div>
    </div>
  );
}
