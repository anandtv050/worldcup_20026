import { useQuery } from "@tanstack/react-query";
import { api, User } from "../api";

type LedgerRow = {
  id: number;
  delta: number;
  reason: string;
  ref_table: string | null;
  ref_id: number | null;
  note: string | null;
  created_at: string;
};

export default function Profile() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<User>("/auth/me") });
  const hist = useQuery({
    queryKey: ["points-history"],
    queryFn: () => api.get<LedgerRow[]>("/profile/points-history?limit=50"),
  });

  if (me.isLoading) return <p className="text-white/60">Loading…</p>;
  if (me.error) return <p className="text-red-400">Please log in.</p>;
  const u = me.data!;

  return (
    <div className="space-y-6">
      <div className="bg-white/5 rounded-xl p-6">
        <h1 className="text-2xl font-bold">{u.display_name}</h1>
        <p className="text-white/60 text-sm">{u.email}</p>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Points" value={u.total_points} />
          <Stat label="Level" value={`L${u.level}`} />
          <Stat label="XP" value={u.xp} />
          <Stat label="Streak" value={`🔥 ${u.current_streak}`} />
        </div>
      </div>

      <div className="bg-white/5 rounded-xl p-5">
        <h2 className="font-bold mb-3">Points history</h2>
        <ul className="divide-y divide-white/5">
          {hist.data?.map((row) => (
            <li key={row.id} className="flex items-center justify-between py-2 text-sm">
              <div>
                <div>{row.reason}</div>
                <div className="text-xs opacity-50">{new Date(row.created_at).toLocaleString()}</div>
              </div>
              <div className={row.delta >= 0 ? "text-green-400 font-bold" : "text-red-400 font-bold"}>
                {row.delta >= 0 ? "+" : ""}{row.delta}
              </div>
            </li>
          ))}
          {hist.data?.length === 0 && <li className="text-white/50 text-sm py-2">No points yet — start predicting!</li>}
        </ul>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-black/30 rounded-lg p-3">
      <div className="text-xs uppercase opacity-60">{label}</div>
      <div className="text-xl font-bold mt-1">{value}</div>
    </div>
  );
}
