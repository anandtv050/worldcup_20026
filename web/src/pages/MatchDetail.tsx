import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, Match, MatchReward, ShareCard } from "../api";
import { TeamFlag } from "../components/TeamFlag";
import { fmtCountdown, fmtTimeOnly } from "../lib/format";
import { matchGradient } from "../lib/teamColors";
import { useToast } from "../components/Toast";

type Prediction = {
  id: number;
  match_id: number;
  predicted_home_score: number | null;
  predicted_away_score: number | null;
  confidence_pct: number;
  points_awarded: number | null;
  locked_at: string | null;
  created_at: string;
};

type Take = {
  id: number;
  match_id: number;
  body: string;
  created_at: string;
  user_id: number;
  user_display_name: string;
  user_code: string;
  user_country: string | null;
  is_mine: boolean;
};

const MAX_SCORE = 99;

function confidenceLabel(pct: number): { emoji: string; label: string; color: string } {
  if (pct >= 90) return { emoji: "💯", label: "Locked in", color: "text-red-400" };
  if (pct >= 75) return { emoji: "🔥", label: "Strong call", color: "text-accent-400" };
  if (pct >= 50) return { emoji: "😎", label: "Pretty sure", color: "text-brand-400" };
  if (pct >= 25) return { emoji: "🤔", label: "Worth a shot", color: "text-white/70" };
  return { emoji: "🎲", label: "Just a guess", color: "text-white/50" };
}

export default function MatchDetail() {
  const { id } = useParams();
  const matchId = Number(id);
  const qc = useQueryClient();
  const toast = useToast();

  const matchQ = useQuery({ queryKey: ["match", matchId], queryFn: () => api.get<Match>(`/matches/${matchId}`) });
  const myPredQ = useQuery({
    queryKey: ["my-pred", matchId],
    queryFn: () => api.get<Prediction | null>(`/predictions/match/${matchId}`),
  });
  const rewardsQ = useQuery({
    queryKey: ["match-rewards", matchId],
    queryFn: () => api.get<MatchReward[]>(`/match-rewards/match/${matchId}`),
  });

  const [home, setHome] = useState<number>(1);
  const [away, setAway] = useState<number>(0);
  const [conf, setConf] = useState<number>(60);

  useEffect(() => {
    if (myPredQ.data?.predicted_home_score !== null && myPredQ.data?.predicted_home_score !== undefined) {
      setHome(myPredQ.data.predicted_home_score);
      setAway(myPredQ.data.predicted_away_score ?? 0);
      setConf(myPredQ.data.confidence_pct ?? 50);
    }
  }, [myPredQ.data]);

  const submitPred = useMutation({
    mutationFn: () => api.post<Prediction>(`/predictions/match/${matchId}`, {
      predicted_home_score: home,
      predicted_away_score: away,
      confidence_pct: conf,
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-pred", matchId] });
      toast(myPredQ.data ? "Updated" : "Locked in", "success");
    },
    onError: (e: Error) => toast(e.message.replace(/^\d+:\s*/, ""), "error"),
  });

  const shareMut = useMutation({
    mutationFn: () => api.post<ShareCard>(`/share/prediction/${matchId}`, { platform: "copy" }),
    onSuccess: async (card) => {
      const fullUrl = card.url.startsWith("http") ? card.url : `${window.location.origin}/api${card.url}`;
      if (navigator.share) {
        try { await navigator.share({ text: "My WC 2026 prediction", url: fullUrl }); } catch { /* cancel */ }
      } else {
        await navigator.clipboard.writeText(fullUrl);
        toast("Link copied", "success");
      }
    },
    onError: (e: Error) => toast(e.message.replace(/^\d+:\s*/, ""), "error"),
  });

  if (matchQ.isLoading) return <p className="text-white/55 text-sm">Loading…</p>;
  if (matchQ.error || !matchQ.data) return <p className="text-red-400">Match not found</p>;
  const m = matchQ.data;
  const cd = fmtCountdown(m.kickoff_utc);
  const locked = m.status !== "scheduled" || new Date(m.kickoff_utc).getTime() <= Date.now();
  const isFinal = m.status === "final";
  const gradient = matchGradient(m.home_team.code, m.away_team.code);
  const conLabel = confidenceLabel(conf);
  const resultPreview = home > away ? `${m.home_team.name} wins` : home < away ? `${m.away_team.name} wins` : "Draw";

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <Link to="/" className="text-sm text-white/55 hover:text-white inline-flex items-center gap-1">
        <span>←</span> Today
      </Link>

      {/* Header card */}
      <div className="card relative overflow-hidden">
        <div className="absolute inset-0 opacity-90 pointer-events-none" style={{ background: gradient }} aria-hidden />
        <div className="relative p-5">
          <div className="text-[11px] uppercase tracking-[0.15em] text-white/45 font-medium">
            {m.stage === "group" ? "Group Stage" : m.stage}
            {m.venue && !m.venue.toLowerCase().includes("demo") && ` · ${m.venue.split(",")[0]}`}
          </div>
          <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
            <TeamHeader code={m.home_team.code} name={m.home_team.name} />
            <CenterBlock isFinal={isFinal} home={m.home_score} away={m.away_score} kickoff={m.kickoff_utc} cd={cd} locked={locked} />
            <TeamHeader code={m.away_team.code} name={m.away_team.name} />
          </div>
        </div>
      </div>

      {/* Sponsor match-winner prize(s) */}
      {rewardsQ.data && rewardsQ.data.length > 0 && (
        <div className="space-y-2">
          {rewardsQ.data.map((rw) => <MatchRewardBanner key={rw.id} reward={rw} />)}
        </div>
      )}

      {/* Score prediction */}
      <section className="card p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="font-bold">Score prediction</h2>
          {myPredQ.data?.points_awarded !== null && myPredQ.data?.points_awarded !== undefined && (
            <span className="text-sm font-bold text-accent-400 tabular-nums">+{myPredQ.data.points_awarded} pts</span>
          )}
        </div>

        {locked ? (
          myPredQ.data?.predicted_home_score !== null && myPredQ.data?.predicted_home_score !== undefined ? (
            <LockedScore
              home={myPredQ.data.predicted_home_score!}
              away={myPredQ.data.predicted_away_score!}
              conf={myPredQ.data.confidence_pct}
              onShare={() => shareMut.mutate()}
              sharing={shareMut.isPending}
            />
          ) : (
            <p className="text-sm text-white/50">No prediction was submitted. 😬</p>
          )
        ) : (
          <ScorePicker
            home={home} away={away} conf={conf}
            onHome={setHome} onAway={setAway} onConf={setConf}
            homeName={m.home_team.name} awayName={m.away_team.name}
            resultPreview={resultPreview} conLabel={conLabel}
            onSubmit={() => submitPred.mutate()}
            submitting={submitPred.isPending}
            isEditing={!!myPredQ.data}
          />
        )}
      </section>

      <TakesSection matchId={matchId} locked={locked} />
    </div>
  );
}

const REWARD_EMOJI: Record<string, string> = { turf: "🥅", jersey: "👕", voucher: "🎟️", other: "🎁" };

function MatchRewardBanner({ reward }: { reward: MatchReward }) {
  return (
    <div className="card p-4 relative overflow-hidden ring-1 ring-accent-500/30 bg-gradient-to-br from-accent-500/[0.10] to-transparent">
      <div className="flex items-center gap-3">
        <div className="text-2xl shrink-0">{REWARD_EMOJI[reward.type] ?? "🏆"}</div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-widest text-accent-400 font-bold">
            Win this · top predictor{reward.quantity > 1 ? `s (${reward.quantity})` : ""}
          </div>
          <div className="font-bold text-sm leading-tight mt-0.5">{reward.title}</div>
          {reward.description && <p className="text-xs text-white/55 mt-1 line-clamp-2">{reward.description}</p>}
          <div className="text-[11px] text-white/45 mt-1.5 flex items-center gap-1.5">
            {reward.sponsor_logo_url
              ? <img src={reward.sponsor_logo_url} alt="" className="h-4 w-4 rounded object-contain" />
              : <span>🤝</span>}
            <span>Sponsored by <span className="font-semibold text-white/70">{reward.sponsor_name}</span></span>
          </div>
        </div>
      </div>
    </div>
  );
}

function TeamHeader({ code, name }: { code: string; name: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <TeamFlag code={code} size="lg" />
      <div className="font-bold text-center text-sm">{name}</div>
    </div>
  );
}

function CenterBlock({ isFinal, home, away, kickoff, cd, locked }: { isFinal: boolean; home: number | null; away: number | null; kickoff: string; cd: ReturnType<typeof fmtCountdown>; locked: boolean }) {
  if (isFinal && home !== null && away !== null) {
    return (
      <div className="text-center">
        <div className="text-3xl font-extrabold tabular-nums">
          {home}<span className="text-white/30 mx-1.5">–</span>{away}
        </div>
        <div className="text-[10px] uppercase tracking-widest text-white/40 mt-1">Full time</div>
      </div>
    );
  }
  return (
    <div className="text-center">
      <div className="text-base font-bold tabular-nums">{fmtTimeOnly(kickoff)}</div>
      <div className={`text-xs font-bold tabular-nums mt-0.5 ${cd.isLive ? "text-red-400" : locked ? "text-white/40" : "text-accent-400"}`}>
        {cd.text}
      </div>
    </div>
  );
}

function ScorePicker({
  home, away, conf, onHome, onAway, onConf,
  homeName, awayName, resultPreview, conLabel,
  onSubmit, submitting, isEditing,
}: {
  home: number; away: number; conf: number;
  onHome: (n: number) => void; onAway: (n: number) => void; onConf: (n: number) => void;
  homeName: string; awayName: string;
  resultPreview: string;
  conLabel: { emoji: string; label: string; color: string };
  onSubmit: () => void; submitting: boolean; isEditing: boolean;
}) {
  return (
    <div className="space-y-5">
      {/* Two clean number inputs */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3 sm:gap-5">
        <ScoreField label={homeName} value={home} onChange={onHome} />
        <div className="text-3xl font-bold text-white/30 pb-3">–</div>
        <ScoreField label={awayName} value={away} onChange={onAway} />
      </div>

      <div className="text-center text-sm text-white/55">
        {home === away
          ? <>Predicting a <span className="font-bold text-white">draw</span></>
          : <>Predicting <span className="font-bold text-white">{resultPreview}</span></>}
      </div>

      {/* Confidence */}
      <div>
        <div className="flex items-baseline justify-between mb-2">
          <div className="text-[10px] uppercase tracking-widest text-white/40 font-semibold">Confidence</div>
          <div className={`text-sm font-bold ${conLabel.color}`}>
            {conLabel.emoji} {conLabel.label} <span className="text-white/40 tabular-nums">· {conf}%</span>
          </div>
        </div>
        <ConfidenceTrack value={conf} onChange={onConf} />
      </div>

      <button
        onClick={onSubmit}
        disabled={submitting}
        className="w-full bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 font-bold py-3 rounded-lg disabled:opacity-50 transition shadow-glow"
      >
        {submitting ? "Saving…" : isEditing ? "Update prediction" : "Lock in prediction"}
      </button>
    </div>
  );
}

function ScoreField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [focused, setFocused] = useState(false);
  function setRaw(v: string) {
    // Strip non-digits, clamp to MAX_SCORE
    const digits = v.replace(/\D/g, "").slice(0, 2);
    const n = digits === "" ? 0 : Math.min(MAX_SCORE, parseInt(digits, 10));
    onChange(n);
  }
  return (
    <label className="block text-center cursor-text">
      <div className="text-[11px] uppercase tracking-widest text-white/55 mb-2 font-semibold truncate" title={label}>
        {label}
      </div>
      <div
        className={`relative rounded-xl transition ${
          focused
            ? "bg-white/[0.10] ring-2 ring-brand-400 shadow-glow"
            : "bg-white/[0.06] ring-1 ring-white/15 hover:bg-white/[0.08] hover:ring-white/25"
        }`}
      >
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={value}
          onChange={(e) => setRaw(e.target.value)}
          onFocus={(e) => { setFocused(true); e.target.select(); }}
          onBlur={() => setFocused(false)}
          aria-label={`Goals for ${label}`}
          className="w-full bg-transparent py-4 text-center text-5xl font-extrabold tabular-nums outline-none caret-brand-400 cursor-text"
        />
        {/* Underline indicator that brightens on focus — the universal "this is an input" hint */}
        <div className={`absolute bottom-2 left-6 right-6 h-0.5 rounded-full transition ${focused ? "bg-brand-400" : "bg-white/25"}`} />
      </div>
      <div className={`text-[10px] mt-1.5 transition ${focused ? "text-brand-400" : "text-white/40"}`}>
        {focused ? "type any number" : "tap to type"}
      </div>
    </label>
  );
}

function ConfidenceTrack({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="relative">
      {/* Background gradient track */}
      <div className="h-3 rounded-full overflow-hidden ring-1 ring-white/10 bg-white/[0.04]">
        <div
          className="h-full bg-gradient-to-r from-slate-500 via-brand-500 via-accent-500 to-red-500 transition-all duration-200"
          style={{ width: `${value}%` }}
        />
      </div>
      <input
        type="range" min={5} max={100} step={5} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full h-3 opacity-0 cursor-pointer"
      />
      {/* Thumb indicator */}
      <div
        className="absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white shadow-lg ring-2 ring-bg-0 pointer-events-none transition-all duration-200"
        style={{ left: `calc(${value}% - 10px)` }}
      />
    </div>
  );
}

function LockedScore({ home, away, conf, onShare, sharing }: { home: number; away: number; conf: number; onShare: () => void; sharing: boolean }) {
  return (
    <div className="space-y-3">
      <div className="bg-gradient-to-br from-white/[0.06] to-white/[0.02] ring-1 ring-white/10 rounded-xl p-4 flex items-center justify-center gap-4">
        <span className="font-extrabold text-4xl tabular-nums">{home}</span>
        <span className="text-white/30 text-2xl">–</span>
        <span className="font-extrabold text-4xl tabular-nums">{away}</span>
      </div>
      <div className="text-center text-sm text-white/55">
        {confidenceLabel(conf).emoji} {confidenceLabel(conf).label} <span className="text-white/40">· {conf}% confident</span>
      </div>
      <button
        onClick={onShare}
        disabled={sharing}
        className="w-full bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-white/10 text-white font-semibold py-2.5 rounded-lg text-sm disabled:opacity-50 transition"
      >
        {sharing ? "Generating…" : "Share my pick"}
      </button>
    </div>
  );
}

function TakesSection({ matchId, locked }: { matchId: number; locked: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const takes = useQuery({
    queryKey: ["takes", matchId],
    queryFn: () => api.get<Take[]>(`/takes/match/${matchId}`),
    refetchInterval: 30_000,
  });
  const [body, setBody] = useState("");

  const post = useMutation({
    mutationFn: () => api.post<Take>(`/takes/match/${matchId}`, { body: body.trim() }),
    onSuccess: () => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["takes", matchId] });
      toast("Take posted", "success");
    },
    onError: (e: Error) => toast(e.message.replace(/^\d+:\s*/, ""), "error"),
  });

  const del = useMutation({
    mutationFn: (id: number) => api.delete(`/takes/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["takes", matchId] });
      toast("Deleted", "info");
    },
    onError: (e: Error) => toast(e.message.replace(/^\d+:\s*/, ""), "error"),
  });

  return (
    <section className="card p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="font-bold">🔥 Hot takes</h2>
        <span className="text-xs text-white/45">{takes.data?.length ?? 0} call{takes.data?.length === 1 ? "" : "s"}</span>
      </div>

      {!locked && (
        <div className="mb-4">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, 280))}
            placeholder="Mbappé scores in first 15 min. Match goes to penalties. Underdog wins…"
            rows={2}
            className="w-full bg-white/[0.04] ring-1 ring-white/10 focus:ring-brand-400 rounded-lg p-3 outline-none transition resize-none text-sm"
            maxLength={280}
          />
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-white/40 tabular-nums">{body.length}/280</span>
            <button
              onClick={() => post.mutate()}
              disabled={post.isPending || body.trim().length < 2}
              className="bg-gradient-to-r from-brand-500 to-brand-600 hover:brightness-110 text-bg-0 font-bold text-sm px-4 py-1.5 rounded-lg disabled:opacity-50"
            >
              {post.isPending ? "Posting…" : "Post take"}
            </button>
          </div>
        </div>
      )}

      {takes.isLoading && <p className="text-sm text-white/45 py-3 text-center">Loading…</p>}
      {takes.data && takes.data.length === 0 && (
        <p className="text-sm text-white/40 py-6 text-center">
          {locked ? "No hot takes were posted." : "Be the first — drop a hot take."}
        </p>
      )}

      <ul className="space-y-2.5">
        {takes.data?.map((t) => (
          <li key={t.id} className={`rounded-lg p-3 ring-1 ${t.is_mine ? "bg-accent-500/[0.06] ring-accent-500/20" : "bg-white/[0.03] ring-white/[0.06]"}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-sm">{t.body}</div>
                <div className="text-[11px] text-white/45 mt-1.5 flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-white/70">{t.user_display_name}</span>
                  {t.is_mine && <span className="text-[9px] uppercase font-bold bg-accent-500 text-bg-0 px-1.5 rounded">you</span>}
                  <span className="text-white/30">·</span>
                  <span>{timeAgo(t.created_at)}</span>
                </div>
              </div>
              {t.is_mine && (
                <button
                  onClick={() => { if (confirm("Delete this take?")) del.mutate(t.id); }}
                  className="text-white/40 hover:text-red-400 text-lg leading-none"
                  title="Delete"
                >
                  ×
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}
