import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";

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

export default function Rewards() {
  const qc = useQueryClient();
  const tiers = useQuery({ queryKey: ["tiers"], queryFn: () => api.get<Tier[]>("/rewards/tiers") });
  const mine = useQuery({
    queryKey: ["my-redemptions"],
    queryFn: () => api.get<Redemption[]>("/rewards/my-redemptions"),
  });
  const redeem = useMutation({
    mutationFn: (tier_id: number) => api.post<Redemption>("/rewards/redeem", { reward_tier_id: tier_id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-redemptions"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["tiers"] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Rewards</h1>
        <p className="text-white/60 text-sm">Cash in your points for real prizes.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {tiers.data?.map((t) => (
          <div key={t.id} className="bg-white/5 rounded-xl p-4">
            <div className="flex items-start gap-3">
              {t.image_url && (
                <img src={t.image_url} alt="" className="w-20 h-20 object-cover rounded" />
              )}
              <div className="flex-1">
                <div className="font-bold">{t.name}</div>
                {t.description && <p className="text-sm opacity-70 mt-1">{t.description}</p>}
                <div className="mt-2 text-sm">
                  <span className="text-wc-gold font-bold">{t.points_required} pts</span>
                  <span className="opacity-50 ml-2">· {t.stock} in stock</span>
                </div>
                <button
                  disabled={redeem.isPending || t.stock <= 0}
                  onClick={() => redeem.mutate(t.id)}
                  className="mt-3 bg-wc-gold text-wc-ink font-bold px-3 py-1 rounded disabled:opacity-50"
                >
                  {t.stock <= 0 ? "Out of stock" : "Redeem"}
                </button>
              </div>
            </div>
          </div>
        ))}
        {tiers.data?.length === 0 && (
          <div className="col-span-2 bg-white/5 rounded-xl p-6 text-white/60 text-sm">
            No rewards configured yet. Admin will add prizes (jerseys, turf slots, vouchers) soon.
          </div>
        )}
      </div>

      {redeem.error && <p className="text-red-400 text-sm">{(redeem.error as Error).message}</p>}

      <div className="bg-white/5 rounded-xl p-5">
        <h2 className="font-bold mb-3">My redemptions</h2>
        <ul className="divide-y divide-white/5">
          {mine.data?.map((r) => (
            <li key={r.id} className="py-2 text-sm flex items-center justify-between">
              <div>
                Tier #{r.reward_tier_id} · {r.points_spent} pts
                <div className="text-xs opacity-50">{new Date(r.created_at).toLocaleString()}</div>
              </div>
              <span className="uppercase text-xs px-2 py-1 rounded bg-white/10">{r.status}</span>
            </li>
          ))}
          {mine.data?.length === 0 && (
            <li className="text-white/50 text-sm py-2">No redemptions yet.</li>
          )}
        </ul>
      </div>
    </div>
  );
}
