import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, User } from "../api";
import { CountryFlag } from "../components/TeamFlag";
import { useToast } from "../components/Toast";

/**
 * Rewards — calm pass:
 *  - Filter out polluting Test/Cheap-test reward tiers
 *  - Real country flag PNG on the jersey card (no more "IN" letter text)
 *  - Drop the over-glow: no shadow-glow, no animated pulses, no gradient buttons
 *  - Simpler state language on path nodes (Claimed / Available / Locked / Sold out)
 *  - Tighter, scan-friendly streak rows
 */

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

const STREAKS: Array<{ target: number; bonus: number; label: string; icon: string }> = [
  { target: 3, bonus: 5, label: "On a roll", icon: "🔥" },
  { target: 5, bonus: 15, label: "Hot streak", icon: "🔥🔥" },
  { target: 10, bonus: 50, label: "Sharpshooter", icon: "🎯" },
  { target: 20, bonus: 200, label: "Sage", icon: "👑" },
];

// Filter accumulated test pollution
const TEST_RE = /^test reward|cheap test|^smoke[- ]/i;
function isRealTier(t: Tier): boolean {
  if (TEST_RE.test(t.name)) return false;
  if (t.description && TEST_RE.test(t.description)) return false;
  return true;
}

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

  const sortedTiers = useMemo(
    () =>
      (tiers.data ?? [])
        .filter((t) => t.active && isRealTier(t))
        .sort((a, b) => a.points_required - b.points_required),
    [tiers.data],
  );

  const claimedTierIds = new Set((mine.data ?? []).map((r) => r.reward_tier_id));
  const nextLocked = sortedTiers.find((t) => myPoints < t.points_required);
  const jerseyTier = sortedTiers.find((t) => t.type === "jersey");

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight">Rewards</h1>
        <p className="text-sm text-white/55">Predict matches. Build streaks. Claim real prizes.</p>
      </header>

      <BalanceCard myPoints={myPoints} myStreak={myStreak} nextTier={nextLocked} />

      <section>
        <SectionTitle title="Reward path" hint="Earn points → unlock each tier" />
        {tiers.isLoading ? (
          <SkeletonPath />
        ) : sortedTiers.length === 0 ? (
          <p className="text-white/45 text-sm text-center py-8 card">No rewards configured yet.</p>
        ) : (
          <RewardPath
            tiers={sortedTiers}
            myPoints={myPoints}
            claimedIds={claimedTierIds}
            onClaim={(t) => setConfirming(t)}
          />
        )}
      </section>

      <section>
        <SectionTitle title="Streak achievements" hint="Win matches in a row for bonus points" />
        <div className="grid sm:grid-cols-2 gap-2.5">
          {STREAKS.map((s) => (
            <StreakRow key={s.target} {...s} currentStreak={myStreak} bestStreak={myBestStreak} />
          ))}
        </div>
      </section>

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

      <section className="card p-5">
        <h2 className="font-bold mb-2">How it works</h2>
        <ul className="text-sm text-white/70 space-y-1.5 list-disc pl-5">
          <li>Predict exact score → <b className="text-accent-400">+10 pts</b>. Right winner + goal diff → <b>+7</b>. Just the winner → <b>+5</b>.</li>
          <li>3 / 5 / 10 / 20 match streak → bonus <b className="text-accent-400">+5 / +15 / +50 / +200 pts</b>.</li>
          <li>Daily login → <b className="text-accent-400">+1 pt</b>. Referral → <b className="text-accent-400">+50 pts</b> for both sides.</li>
          <li>Hit a tier's point total, then tap <b>Claim</b>. Your XP and level stay — only the points balance drops.</li>
          <li>Claims are reviewed by the team. Status moves <i>pending → fulfilled</i> here.</li>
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

/* ============= Modules ============= */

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
    <section className="card p-5">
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
          <div className="h-1.5 rounded-full bg-white/[0.05] overflow-hidden">
            <div
              className="h-full bg-accent-400 transition-all duration-700"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function RewardPath({
  tiers, myPoints, claimedIds, onClaim,
}: {
  tiers: Tier[]; myPoints: number; claimedIds: Set<number>;
  onClaim: (tier: Tier) => void;
}) {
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
            <div key={t.id} className="flex items-center gap-2.5">
              <PathNode tier={t} state={state} onClaim={() => onClaim(t)} />
              {i < tiers.length - 1 && <div className="w-5 h-px bg-white/15" aria-hidden />}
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

  const stateBg: Record<typeof state, string> = {
    claimed: "bg-emerald-500/[0.06] ring-emerald-500/25",
    unlocked: "bg-amber-500/[0.10] ring-amber-500/30 cursor-pointer hover:bg-amber-500/[0.15]",
    locked: "bg-white/[0.03] ring-white/[0.08]",
    oos: "bg-white/[0.03] ring-white/[0.08] opacity-60",
  };
  const stateBadge: Record<typeof state, React.ReactNode> = {
    claimed: <span className="text-[9px] uppercase font-bold bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded">Claimed</span>,
    unlocked: <span className="text-[9px] uppercase font-bold bg-amber-400 text-bg-0 px-1.5 py-0.5 rounded">Available</span>,
    locked: <span className="text-[10px] text-white/35">🔒</span>,
    oos: <span className="text-[9px] uppercase font-bold text-white/40">Sold out</span>,
  };

  return (
    <div
      className={`w-44 sm:w-48 rounded-2xl ring-1 p-3 flex flex-col transition-colors ${stateBg[state]}`}
      onClick={state === "unlocked" ? onClaim : undefined}
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] uppercase tracking-widest font-bold text-white/55">
          {tier.points_required} pts
        </span>
        {stateBadge[state]}
      </div>
      <div className={`text-5xl text-center my-2 ${state === "locked" || state === "oos" ? "grayscale opacity-50" : ""}`}>
        {icon}
      </div>
      <div className="text-sm font-bold text-center leading-tight">{tier.name}</div>
      {tier.description && (
        <div className="text-[10px] text-white/40 text-center mt-1 line-clamp-2">{tier.description}</div>
      )}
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
    <div className={`card p-3.5 ${reached ? "ring-emerald-500/25 bg-emerald-500/[0.04]" : ""}`}>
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
      {!reached && currentStreak > 0 && (
        <div className="mt-2 h-1 rounded-full bg-white/[0.04] overflow-hidden">
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${progress}%` }} />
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
    <div className="card p-5">
      <div className="flex items-center gap-5">
        {country ? (
          <CountryFlag iso={country} size="xl" />
        ) : (
          <div className="w-24 h-[68px] rounded ring-1 ring-white/10 bg-white/[0.04] flex items-center justify-center text-3xl text-white/35">
            👕
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="font-bold text-lg leading-tight">{tier.name}</div>
          {country ? (
            <div className="text-xs text-white/55 mt-0.5">Yours when you hit {tier.points_required} pts</div>
          ) : (
            <div className="text-xs text-amber-300 mt-0.5">Set your country in your profile to unlock.</div>
          )}
          <div className="mt-3 flex items-center justify-between text-xs mb-1.5">
            <span className="text-white/55"><b className="text-white">{myPoints}</b> / {tier.points_required}</span>
            {claimed ? (
              <span className="text-emerald-300 font-bold uppercase text-[10px] tracking-wider">Claimed ✓</span>
            ) : ready ? (
              <span className="text-amber-300 font-bold uppercase text-[10px] tracking-wider">Ready to claim</span>
            ) : (
              <span className="text-white/55"><b className="text-accent-400">{tier.points_required - myPoints}</b> to go</span>
            )}
          </div>
          <div className="h-2 rounded-full bg-white/[0.04] overflow-hidden mb-3">
            <div className="h-full bg-accent-400 transition-all duration-700" style={{ width: `${progress}%` }} />
          </div>
          {ready && (
            <button
              onClick={onClaim}
              className="bg-amber-400 hover:bg-amber-300 text-bg-0 font-bold px-5 py-2 rounded-lg text-sm transition-colors"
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
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={onCancel}>
      <div
        className="max-w-md w-full p-6 rounded-xl ring-1 ring-white/10"
        style={{ backgroundColor: "#0D1426", boxShadow: "0 20px 50px -20px rgba(0,0,0,0.7)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-4">
          <span className="text-4xl">{TYPE_ICON[tier.type] ?? "🎁"}</span>
          <div>
            <h2 className="text-lg font-bold leading-tight">Claim {tier.name}?</h2>
            <p className="text-xs text-white/55">Your XP and level stay put.</p>
          </div>
        </div>
        <div className="bg-white/[0.04] rounded-lg p-3 text-sm mb-4 space-y-1.5">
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
          <button onClick={onCancel} className="flex-1 bg-white/[0.06] hover:bg-white/10 ring-1 ring-white/10 py-2 rounded-lg text-sm font-semibold transition-colors">Cancel</button>
          <button onClick={onConfirm} disabled={submitting}
                  className="flex-1 bg-amber-400 hover:bg-amber-300 text-bg-0 font-bold py-2 rounded-lg disabled:opacity-50 transition-colors">
            {submitting ? "Claiming…" : "Confirm claim"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SkeletonPath() {
  return (
    <div className="flex gap-3 overflow-hidden">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="w-44 h-44 bg-white/[0.04] rounded-2xl animate-pulse" />
      ))}
    </div>
  );
}
