import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";
import { countryFlag } from "../lib/flags";
import { useToast } from "../components/Toast";

type Tier = {
  id: number;
  name: string;
  description: string | null;
  points_required: number;
  image_url: string | null;
  stock: number;
  type: string;
  active: boolean;
};

type Redemption = {
  id: number;
  reward_tier_id: number;
  points_spent: number;
  status: string;
  created_at: string;
};

const TYPE_ICON: Record<string, string> = {
  jersey: "👕",
  turf_slot: "⚽",
  voucher: "🎁",
};

// Streak milestones — kept in sync with worker/tasks.py STREAK_BONUSES
const STREAKS: Array<{ target: number; bonus: number; label: string; icon: string }> = [
  { target: 3, bonus: 5, label: "On a roll", icon: "🔥" },
  { target: 5, bonus: 15, label: "Hot streak", icon: "🔥🔥" },
  { target: 10, bonus: 50, label: "Sharpshooter", icon: "🎯" },
  { target: 20, bonus: 200, label: "Sage", icon: "👑" },
];

export default function Rewards() {
  const qc = useQueryClient();
  const toast = useToast();
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<User>("/auth/me") });
  const tiers = useQuery({ queryKey: ["tiers"], queryFn: () => api.get<Tier[]>("/rewards/tiers") });
  const mine = useQuery({
    queryKey: ["my-redemptions"],
    queryFn: () => api.get<Redemption[]>("/rewards/my-redemptions"),
  });

  const [confirming, setConfirming] = useState<Tier | null>(null);

  const redeem = useMutation({
    mutationFn: (tier_id: number) => api.post<Redemption>("/rewards/redeem", { reward_tier_id: tier_id }),
    onSuccess: (_r, tier_id) => {
      qc.invalidateQueries({ queryKey: ["my-redemptions"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["tiers"] });
      const t = tiers.data?.find((x) => x.id === tier_id);
      toast(`Claimed: ${t?.name}!`, "success");
      setConfirming(null);
    },
    onError: (e: Error) => {
      toast(e.message.replace(/^\d+:\s*/, ""), "error");
      setConfirming(null);
    },
  });

  const myPoints = me.data?.total_points ?? 0;
  const myStreak = me.data?.current_streak ?? 0;
  const myBestStreak = me.data?.best_streak ?? 0;
  const myCountry = me.data?.country ?? null;

  // Sort tiers ascending — the roadmap path
  const sortedTiers = useMemo(
    () => (tiers.data ?? []).filter((t) => t.active).sort((a, b) => a.points_required - b.points_required),
    [tiers.data],
  );

  // Tier states
  const claimedTierIds = new Set((mine.data ?? []).map((r) => r.reward_tier_id));
  const nextLocked = sortedTiers.find((t) => myPoints < t.points_required);

  // Jersey tier (the big "your country's jersey" reward)
  const jerseyTier = sortedTiers.find((t) => t.type === "jersey");

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight">Rewards</h1>
        <p className="text-sm text-white/55">Predict matches. Build streaks. Claim real prizes.</p>
      </header>

      {/* Balance + next reward */}
      <BalanceCard
        myPoints={myPoints}
        myStreak={myStreak}
        nextTier={nextLocked}
      />

      {/* Reward roadmap path */}
      <section>
        <SectionTitle title="Reward path" hint="Earn points → unlock each tier" />
        {tiers.isLoading ? (
          <p className="text-white/45 text-sm">Loading…</p>
        ) : (
          <RewardPath
            tiers={sortedTiers}
            myPoints={myPoints}
            claimedIds={claimedTierIds}
            onClaim={(t) => setConfirming(t)}
          />
        )}
      </section>

      {/* Streak achievements */}
      <section>
        <SectionTitle title="Streak achievements" hint="Win matches in a row to unlock bonus points" />
        <div className="grid sm:grid-cols-2 gap-2.5">
          {STREAKS.map((s) => (
            <StreakRow
              key={s.target}
              {...s}
              currentStreak={myStreak}
              bestStreak={myBestStreak}
            />
          ))}
        </div>
      </section>

      {/* Country jersey quest */}
      {jerseyTier && (
        <section>
          <SectionTitle title="Your country's jersey" hint="The flagship reward" />
          <JerseyQuest
            country={myCountry}
            tier={jerseyTier}
            myPoints={myPoints}
            claimed={claimedTierIds.has(jerseyTier.id)}
            onClaim={() => setConfirming(jerseyTier)}
          />
        </section>
      )}

      {/* My claims history */}
      <section>
        <SectionTitle title="My claims" />
        <div className="card overflow-hidden">
          {mine.isLoading && <p className="text-white/45 text-sm p-4">Loading…</p>}
          {mine.data && mine.data.length === 0 && (
            <p className="text-white/40 text-sm p-6 text-center">Nothing claimed yet.</p>
          )}
          <ul className="divide-y divide-white/[0.06]">
            {mine.data?.map((r) => {
              const tier = tiers.data?.find((t) => t.id === r.reward_tier_id);
              return (
                <li key={r.id} className="px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{TYPE_ICON[tier?.type ?? ""] ?? "🎁"}</span>
                    <div>
                      <div className="font-semibold text-sm">{tier?.name ?? `Tier #${r.reward_tier_id}`}</div>
                      <div className="text-xs text-white/45">
                        {new Date(r.created_at).toLocaleDateString()} · {r.points_spent} pts
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* How it works explainer */}
      <section className="card p-5">
        <h2 className="font-bold mb-2">How it works</h2>
        <ul className="text-sm text-white/70 space-y-1.5 list-disc pl-5">
          <li>Predict exact score → <b className="text-accent-400">+10 pts</b>. Right winner + goal diff → +7. Just the winner → +5.</li>
          <li>3 / 5 / 10 / 20 match streak → bonus <b className="text-accent-400">+5 / +15 / +50 / +200 pts</b>.</li>
          <li>Daily login → <b className="text-accent-400">+1 pt</b>. Referral bonus → <b className="text-accent-400">+50 pts</b> for both sides.</li>
          <li>When you have enough points for a tier, tap <b>Claim</b>. Your XP and level don't drop on a claim — only points spent.</li>
          <li>Claims are processed manually by the team. Status moves from <i>pending</i> to <i>fulfilled</i> here.</li>
        </ul>
      </section>

      {confirming && (
        <ConfirmModal
          tier={confirming}
          myPoints={myPoints}
          onCancel={() => setConfirming(null)}
          onConfirm={() => redeem.mutate(confirming.id)}
          submitting={redeem.isPending}
        />
      )}
    </div>
  );
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-3">
      <h2 className="text-xs uppercase tracking-[0.18em] text-white/40 font-bold">{title}</h2>
      {hint && <p className="text-sm text-white/55 mt-0.5">{hint}</p>}
    </div>
  );
}

function BalanceCard({ myPoints, myStreak, nextTier }: { myPoints: number; myStreak: number; nextTier: Tier | undefined }) {
  const progress = nextTier
    ? Math.min(100, Math.round((myPoints / nextTier.points_required) * 100))
    : 100;
  return (
    <section className="card relative overflow-hidden p-5">
      <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full pointer-events-none opacity-70"
           style={{ background: "radial-gradient(closest-side, rgba(245,158,11,0.18), transparent)" }} aria-hidden />
      <div className="relative">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-white/45 font-bold">Balance</div>
            <div className="text-4xl font-extrabold text-accent-400 tabular-nums leading-tight">
              {myPoints}<span className="text-base text-white/40 font-normal ml-1">pts</span>
            </div>
          </div>
          {myStreak > 0 && (
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-widest text-white/45 font-bold">Streak</div>
              <div className="text-3xl font-extrabold text-amber-300">🔥 {myStreak}</div>
            </div>
          )}
        </div>
        {nextTier && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-white/55">
                Next: <b className="text-white">{nextTier.name}</b>
              </span>
              <span className="text-white/55 tabular-nums">
                <b className="text-accent-400">{nextTier.points_required - myPoints}</b> pts to go
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/[0.04] ring-1 ring-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-brand-500 to-accent-500 transition-all duration-700"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function RewardPath({
  tiers, myPoints, claimedIds, onClaim,
}: {
  tiers: Tier[]; myPoints: number; claimedIds: Set<number>;
  onClaim: (tier: Tier) => void;
}) {
  if (tiers.length === 0) {
    return <p className="text-white/45 text-sm text-center py-8 card">No rewards configured.</p>;
  }
  return (
    <div className="overflow-x-auto -mx-4 px-4 pb-2">
      <div className="flex items-stretch gap-3 min-w-max">
        {tiers.map((t, i) => {
          const claimed = claimedIds.has(t.id);
          const unlocked = myPoints >= t.points_required && t.stock > 0;
          const state: "claimed" | "unlocked" | "locked" | "oos" =
            claimed ? "claimed" :
            t.stock === 0 ? "oos" :
            unlocked ? "unlocked" :
            "locked";
          return (
            <div key={t.id} className="flex items-center gap-3">
              <PathNode tier={t} state={state} onClaim={() => onClaim(t)} />
              {i < tiers.length - 1 && (
                <div className="w-6 h-0.5 bg-gradient-to-r from-white/15 to-white/5 rounded-full" aria-hidden />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PathNode({
  tier, state, onClaim,
}: {
  tier: Tier;
  state: "claimed" | "unlocked" | "locked" | "oos";
  onClaim: () => void;
}) {
  const icon = TYPE_ICON[tier.type] ?? "🎁";
  const baseCls = "w-44 sm:w-48 rounded-2xl ring-1 p-3 flex flex-col relative overflow-hidden transition";
  const stateCls: Record<typeof state, string> = {
    claimed: "bg-emerald-500/[0.08] ring-emerald-500/30",
    unlocked: "bg-gradient-to-br from-accent-500/[0.18] to-amber-600/[0.10] ring-accent-500/40 shadow-glow cursor-pointer hover:brightness-110",
    locked: "bg-white/[0.03] ring-white/[0.08] opacity-80",
    oos: "bg-white/[0.03] ring-white/[0.08] opacity-50",
  };
  return (
    <div
      className={`${baseCls} ${stateCls[state]}`}
      onClick={state === "unlocked" ? onClaim : undefined}
    >
      {/* Top badge */}
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] uppercase tracking-widest font-bold text-white/55">
          {tier.points_required} pts
        </span>
        {state === "claimed" && <span className="text-[9px] uppercase font-bold bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded">Claimed</span>}
        {state === "unlocked" && <span className="text-[9px] uppercase font-bold bg-accent-500 text-bg-0 px-1.5 py-0.5 rounded animate-pulse">Claim</span>}
        {state === "locked" && <span className="text-[10px] text-white/30">🔒</span>}
        {state === "oos" && <span className="text-[9px] uppercase font-bold text-white/40">Sold out</span>}
      </div>

      {/* Icon */}
      <div className={`text-5xl text-center my-2 ${state === "locked" || state === "oos" ? "grayscale opacity-40" : ""}`}>
        {icon}
      </div>

      {/* Name */}
      <div className="text-sm font-bold text-center leading-tight">{tier.name}</div>
      {tier.description && (
        <div className="text-[10px] text-white/40 text-center mt-1 line-clamp-2">{tier.description}</div>
      )}

      {/* Footer hint */}
      <div className="mt-2 text-[10px] text-center text-white/40">
        {state === "claimed" && "✓ in your bag"}
        {state === "unlocked" && "Tap to claim"}
        {state === "locked" && `${tier.stock} in stock`}
        {state === "oos" && "Not available"}
      </div>
    </div>
  );
}

function StreakRow({
  target, bonus, label, icon, currentStreak, bestStreak,
}: {
  target: number; bonus: number; label: string; icon: string;
  currentStreak: number; bestStreak: number;
}) {
  const reached = bestStreak >= target;
  const progress = Math.min(100, Math.round((currentStreak / target) * 100));
  return (
    <div className={`card p-3.5 ${reached ? "ring-emerald-500/30" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-2xl">{icon}</span>
          <div className="min-w-0">
            <div className="font-bold text-sm">{label}</div>
            <div className="text-xs text-white/55">Win <b>{target}</b> in a row → <span className="text-accent-400 font-bold">+{bonus} pts</span></div>
          </div>
        </div>
        {reached ? (
          <span className="text-[9px] uppercase font-bold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded">Unlocked</span>
        ) : (
          <span className="text-xs text-white/45 tabular-nums">{currentStreak}/{target}</span>
        )}
      </div>
      {!reached && (
        <div className="mt-2 h-1 rounded-full bg-white/[0.04] overflow-hidden">
          <div className="h-full bg-gradient-to-r from-amber-400 to-red-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}
    </div>
  );
}

function JerseyQuest({
  country, tier, myPoints, claimed, onClaim,
}: {
  country: string | null; tier: Tier;
  myPoints: number; claimed: boolean; onClaim: () => void;
}) {
  const progress = Math.min(100, Math.round((myPoints / tier.points_required) * 100));
  const ready = myPoints >= tier.points_required && tier.stock > 0 && !claimed;
  return (
    <div className="card relative overflow-hidden p-5">
      <div className="absolute -bottom-12 -right-12 w-44 h-44 rounded-full pointer-events-none opacity-60"
           style={{ background: "radial-gradient(closest-side, rgba(34,211,238,0.18), transparent)" }} aria-hidden />
      <div className="relative flex items-center gap-5">
        <div className="text-7xl drop-shadow-xl">{country ? countryFlag(country) : "👕"}</div>
        <div className="min-w-0 flex-1">
          <div className="font-bold text-lg leading-tight">{tier.name}</div>
          {country && <div className="text-xs text-white/55 mt-0.5">Yours when you hit {tier.points_required} pts</div>}
          {!country && <div className="text-xs text-white/55 mt-0.5">Set your country in your profile to claim your team's jersey.</div>}
          <div className="mt-3 flex items-center justify-between text-xs mb-1.5">
            <span className="text-white/55"><b className="text-white">{myPoints}</b> / {tier.points_required}</span>
            {!claimed && !ready && <span className="text-white/55"><b className="text-accent-400">{tier.points_required - myPoints}</b> to go</span>}
            {claimed && <span className="text-emerald-300 font-bold uppercase text-[10px] tracking-wider">Claimed ✓</span>}
            {ready && <span className="text-accent-400 font-bold uppercase text-[10px] tracking-wider animate-pulse">Ready to claim</span>}
          </div>
          <div className="h-2 rounded-full bg-white/[0.04] ring-1 ring-white/10 overflow-hidden mb-3">
            <div className="h-full bg-gradient-to-r from-brand-500 to-accent-500 transition-all duration-700" style={{ width: `${progress}%` }} />
          </div>
          {ready && (
            <button
              onClick={onClaim}
              className="w-full sm:w-auto bg-gradient-to-r from-accent-500 to-accent-600 hover:brightness-110 text-bg-0 font-bold px-5 py-2 rounded-lg text-sm"
            >
              Claim my jersey
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const cls = status === "fulfilled" ? "bg-emerald-500/15 text-emerald-300"
    : status === "rejected" ? "bg-red-500/15 text-red-300"
    : "bg-amber-500/15 text-amber-300";
  return (
    <span className={`text-[10px] uppercase tracking-wider font-bold px-2.5 py-1 rounded-full ${cls}`}>
      {status}
    </span>
  );
}

function ConfirmModal({ tier, myPoints, onCancel, onConfirm, submitting }: {
  tier: Tier; myPoints: number; onCancel: () => void; onConfirm: () => void; submitting: boolean;
}) {
  return (
    <div className="fixed inset-0 bg-black/70 z-40 flex items-center justify-center p-4" onClick={onCancel}>
      <div className="card max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-3">
          <span className="text-4xl">{TYPE_ICON[tier.type] ?? "🎁"}</span>
          <div>
            <h2 className="text-lg font-bold leading-tight">Claim {tier.name}?</h2>
            <p className="text-xs text-white/55">Your XP and level stay put.</p>
          </div>
        </div>
        <div className="bg-white/[0.03] rounded-lg p-3 text-sm mb-4 space-y-1.5">
          <div className="flex justify-between">
            <span className="text-white/60">Balance</span>
            <span className="font-bold tabular-nums">{myPoints} pts</span>
          </div>
          <div className="flex justify-between text-red-300">
            <span>Cost</span>
            <span className="tabular-nums">−{tier.points_required} pts</span>
          </div>
          <div className="border-t border-white/[0.08] pt-1.5 flex justify-between">
            <span className="text-white/60">After claim</span>
            <span className="font-bold text-accent-400 tabular-nums">{myPoints - tier.points_required} pts</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className="flex-1 bg-white/[0.06] hover:bg-white/10 ring-1 ring-white/10 py-2 rounded-lg text-sm font-semibold">Cancel</button>
          <button onClick={onConfirm} disabled={submitting}
                  className="flex-1 bg-gradient-to-r from-accent-500 to-accent-600 text-bg-0 font-bold py-2 rounded-lg disabled:opacity-50">
            {submitting ? "Claiming…" : "Confirm claim"}
          </button>
        </div>
      </div>
    </div>
  );
}
