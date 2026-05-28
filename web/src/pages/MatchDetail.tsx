import { useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, HotTake, Match, Prediction } from "../api";

export default function MatchDetail() {
  const { id } = useParams();
  const matchId = Number(id);
  const qc = useQueryClient();

  const matchQ = useQuery({ queryKey: ["match", matchId], queryFn: () => api.get<Match>(`/matches/${matchId}`) });
  const myPredQ = useQuery({
    queryKey: ["my-pred", matchId],
    queryFn: () => api.get<Prediction | null>(`/predictions/match/${matchId}`),
  });
  const takesQ = useQuery({
    queryKey: ["hot-takes", matchId],
    queryFn: () => api.get<HotTake[]>(`/hot-takes/match/${matchId}`),
  });

  const [home, setHome] = useState<number>(0);
  const [away, setAway] = useState<number>(0);
  const [conf, setConf] = useState<number>(50);

  const submitPred = useMutation({
    mutationFn: () =>
      api.post<Prediction>(`/predictions/match/${matchId}`, {
        predicted_home_score: home,
        predicted_away_score: away,
        confidence_pct: conf,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-pred", matchId] }),
  });

  const submitPick = useMutation({
    mutationFn: (vars: { hot_take_id: number; user_answer: string }) =>
      api.post(`/hot-takes/${vars.hot_take_id}/pick`, { user_answer: vars.user_answer }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hot-takes", matchId] }),
  });

  if (matchQ.isLoading) return <p className="text-white/60">Loading…</p>;
  if (matchQ.error) return <p className="text-red-400">{(matchQ.error as Error).message}</p>;
  const m = matchQ.data!;
  const locked = m.status !== "scheduled" || new Date(m.kickoff_utc).getTime() <= Date.now();

  return (
    <div className="space-y-6">
      <div className="bg-white/5 rounded-xl p-5">
        <div className="text-xs uppercase opacity-60">{m.stage} · {m.venue || "TBD"}</div>
        <h1 className="text-2xl font-bold mt-1">
          {m.home_team.name} <span className="opacity-50">vs</span> {m.away_team.name}
        </h1>
        <div className="text-sm opacity-70 mt-1">
          {new Date(m.kickoff_utc).toLocaleString()}{" "}
          <span className="ml-2 uppercase text-xs">{m.status}</span>
        </div>
        {m.status === "final" && (
          <div className="text-3xl font-bold mt-3">
            {m.home_score} – {m.away_score}
          </div>
        )}
      </div>

      <section className="bg-white/5 rounded-xl p-5">
        <h2 className="font-bold mb-3">Your prediction</h2>
        {locked ? (
          myPredQ.data ? (
            <div className="text-sm">
              You picked <b>{myPredQ.data.predicted_home_score} – {myPredQ.data.predicted_away_score}</b>{" "}
              with {myPredQ.data.confidence_pct}% confidence.
              {myPredQ.data.points_awarded !== null && (
                <div className="mt-1 text-wc-gold">+{myPredQ.data.points_awarded} points</div>
              )}
            </div>
          ) : (
            <p className="text-white/50 text-sm">Match is locked. No prediction submitted.</p>
          )
        ) : (
          <div className="flex items-end gap-3 flex-wrap">
            <label className="text-sm">
              <div className="opacity-60">{m.home_team.name}</div>
              <input
                type="number"
                min={0}
                max={20}
                value={home}
                onChange={(e) => setHome(Number(e.target.value))}
                className="w-16 bg-white/10 px-2 py-1 rounded text-center text-lg"
              />
            </label>
            <span className="text-lg pb-1">–</span>
            <label className="text-sm">
              <div className="opacity-60">{m.away_team.name}</div>
              <input
                type="number"
                min={0}
                max={20}
                value={away}
                onChange={(e) => setAway(Number(e.target.value))}
                className="w-16 bg-white/10 px-2 py-1 rounded text-center text-lg"
              />
            </label>
            <label className="text-sm ml-3">
              <div className="opacity-60">Confidence {conf}%</div>
              <input
                type="range"
                min={1}
                max={100}
                value={conf}
                onChange={(e) => setConf(Number(e.target.value))}
              />
            </label>
            <button
              onClick={() => submitPred.mutate()}
              disabled={submitPred.isPending}
              className="bg-wc-gold text-wc-ink font-bold px-4 py-2 rounded disabled:opacity-50"
            >
              {myPredQ.data ? "Update" : "Submit"}
            </button>
            {submitPred.error && (
              <p className="text-red-400 text-sm w-full">{(submitPred.error as Error).message}</p>
            )}
            {submitPred.isSuccess && <p className="text-green-400 text-sm w-full">Saved ✓</p>}
          </div>
        )}
      </section>

      <section className="bg-white/5 rounded-xl p-5">
        <h2 className="font-bold mb-3">🔥 Hot takes</h2>
        {takesQ.isLoading && <p className="text-white/60 text-sm">Loading hot takes…</p>}
        {takesQ.data?.length === 0 && (
          <p className="text-white/50 text-sm">No hot takes for this match yet.</p>
        )}
        <ul className="space-y-3">
          {takesQ.data?.map((t) => {
            const open = Date.now() >= new Date(t.opens_at_utc).getTime() &&
              Date.now() < new Date(t.closes_at_utc).getTime();
            return (
              <li key={t.id} className="border border-white/10 rounded p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">{t.prompt_text}</div>
                    <div className="text-xs opacity-60 mt-1">
                      Worth +{t.points_if_correct} pts {t.resolved_value && `· Resolved: ${t.resolved_value}`}
                    </div>
                  </div>
                  {open && (
                    <div className="flex gap-2">
                      <button
                        className="bg-green-700 hover:bg-green-600 px-3 py-1 rounded text-sm"
                        onClick={() => submitPick.mutate({ hot_take_id: t.id, user_answer: "yes" })}
                      >
                        Yes
                      </button>
                      <button
                        className="bg-red-700 hover:bg-red-600 px-3 py-1 rounded text-sm"
                        onClick={() => submitPick.mutate({ hot_take_id: t.id, user_answer: "no" })}
                      >
                        No
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
