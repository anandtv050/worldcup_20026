import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, Leaderboard as L } from "../api";

export default function Leaderboard() {
  const [country, setCountry] = useState("");
  const path = country ? `/leaderboard/country/${country.toUpperCase()}` : "/leaderboard";
  const q = useQuery({ queryKey: ["lb", country], queryFn: () => api.get<L>(path), refetchInterval: 30_000 });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold">Leaderboard</h1>
        <div className="flex items-center gap-2 text-sm">
          <label className="opacity-70">Country (ISO):</label>
          <input
            type="text"
            value={country}
            onChange={(e) => setCountry(e.target.value.slice(0, 2).toUpperCase())}
            placeholder="all"
            className="bg-white/10 px-2 py-1 rounded w-20 text-center"
            maxLength={2}
          />
        </div>
      </div>
      {q.data?.your_rank !== null && q.data?.your_rank !== undefined && (
        <div className="bg-wc-gold/20 border border-wc-gold rounded-lg p-3 text-sm">
          You are <b>#{q.data.your_rank}</b> with <b>{q.data.your_points} pts</b>
        </div>
      )}
      <ol className="bg-white/5 rounded-xl divide-y divide-white/5">
        {q.data?.entries.map((e) => (
          <li key={e.user_id} className="flex items-center justify-between p-3">
            <div className="flex items-center gap-3">
              <div className="w-8 text-right opacity-50 tabular-nums">#{e.rank}</div>
              <div>
                <div className="font-medium">{e.display_name}</div>
                <div className="text-xs opacity-50">L{e.level} · {e.country || "—"}</div>
              </div>
            </div>
            <div className="font-bold tabular-nums">{e.total_points}</div>
          </li>
        ))}
        {q.data?.entries.length === 0 && (
          <li className="p-6 text-white/50 text-sm">No scores yet — be the first to predict!</li>
        )}
      </ol>
    </div>
  );
}
