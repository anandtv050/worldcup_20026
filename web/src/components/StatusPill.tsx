export type MatchStatus = "scheduled" | "locked" | "live" | "final";

const STYLES: Record<MatchStatus, { label: string; cls: string }> = {
  scheduled: { label: "Open", cls: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30" },
  locked: { label: "Locked", cls: "bg-amber-500/15 text-amber-300 ring-amber-500/30" },
  live: { label: "Live", cls: "bg-red-500/20 text-red-300 ring-red-500/40 animate-pulse" },
  final: { label: "Final", cls: "bg-white/10 text-white/70 ring-white/20" },
};

export function StatusPill({ status }: { status: string }) {
  const s = STYLES[status as MatchStatus] ?? STYLES.scheduled;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ring-1 ${s.cls}`}
    >
      {s.label}
    </span>
  );
}
