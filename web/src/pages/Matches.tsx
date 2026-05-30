import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api, Match } from "../api";
import { SponsorBanner } from "../components/SponsorBanner";

function fmtLocal(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Countdown({ iso }: { iso: string }) {
  const target = new Date(iso).getTime();
  const diff = target - Date.now();
  if (diff <= 0) return <span className="text-red-400">LOCKED</span>;
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  return <span className="text-wc-gold">in {h}h {m}m</span>;
}

export default function Matches() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["matches"],
    queryFn: () => api.get<Match[]>("/matches?limit=100"),
    refetchInterval: 60_000,
  });

  if (isLoading) return <p className="text-white/60">Loading matches…</p>;
  if (error) return <p className="text-red-400">{(error as Error).message}</p>;
  if (!data || data.length === 0)
    return (
      <div className="bg-white/5 p-6 rounded-xl">
        <h2 className="text-xl font-bold mb-2">No matches yet</h2>
        <p className="text-white/60 text-sm">
          The admin hasn't loaded any fixtures yet. Once they do, you'll see every match here with a
          live countdown.
        </p>
      </div>
    );

  return (
    <div className="space-y-3">
      <SponsorBanner slot="home" />
      <h1 className="text-2xl font-bold">All Matches</h1>
      {data.map((m) => (
        <Link
          key={m.id}
          to={`/match/${m.id}`}
          className="block bg-white/5 hover:bg-white/10 transition rounded-xl p-4"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs uppercase opacity-60">{m.stage} · {m.venue || "TBD"}</div>
              <div className="text-lg font-semibold mt-1">
                {m.home_team.name} <span className="opacity-50">vs</span> {m.away_team.name}
              </div>
              <div className="text-sm opacity-70 mt-1">{fmtLocal(m.kickoff_utc)}</div>
            </div>
            <div className="text-right">
              {m.status === "scheduled" ? (
                <Countdown iso={m.kickoff_utc} />
              ) : m.status === "final" ? (
                <div className="text-xl font-bold">
                  {m.home_score} – {m.away_score}
                </div>
              ) : (
                <div className="text-xs uppercase opacity-60">{m.status}</div>
              )}
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
