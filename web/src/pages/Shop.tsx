import { useQuery } from "@tanstack/react-query";
import { api } from "../api";

type Product = {
  id: number;
  title: string;
  image_url: string | null;
  price: string | null;
  affiliate_url: string;
};

export default function Shop() {
  const q = useQuery({ queryKey: ["shop"], queryFn: () => api.get<Product[]>("/shop/products") });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Hub Shop</h1>
        <p className="text-sm text-white/60">
          Curated picks from our partners. Clicks help us keep the platform free and the rewards flowing.
        </p>
      </header>

      <div className="bg-white/5 ring-1 ring-white/10 rounded-xl p-3 text-xs text-white/60 flex items-center gap-2">
        <span className="bg-wc-gold/20 text-wc-gold px-2 py-0.5 rounded font-bold uppercase tracking-wider">
          Affiliate
        </span>
        We earn a small commission on purchases through these links. Prices shown by the partner site at checkout are final.
      </div>

      {q.isLoading && <p className="text-white/60 text-sm">Loading…</p>}

      {q.data && q.data.length === 0 && (
        <div className="bg-white/5 rounded-2xl p-10 text-center">
          <div className="text-4xl mb-2">🛍️</div>
          <p className="text-white/60 text-sm">No products in the shop yet — check back during the tournament.</p>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {q.data?.map((p) => (
          <a
            key={p.id}
            href={`/api/shop/click/${p.id}`}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="bg-white/5 hover:bg-white/10 rounded-2xl overflow-hidden ring-1 ring-white/5 transition group"
          >
            {p.image_url ? (
              <div className="aspect-square bg-wc-ink relative overflow-hidden">
                <img
                  src={p.image_url}
                  alt={p.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition"
                />
              </div>
            ) : (
              <div className="aspect-square bg-gradient-to-br from-wc-green to-wc-ink flex items-center justify-center text-5xl">
                🛒
              </div>
            )}
            <div className="p-4">
              <div className="font-semibold leading-tight line-clamp-2">{p.title}</div>
              <div className="mt-2 flex items-center justify-between">
                {p.price ? (
                  <span className="text-wc-gold font-bold">{p.price}</span>
                ) : (
                  <span className="text-white/40 text-sm">See partner site</span>
                )}
                <span className="text-xs text-white/40 group-hover:text-wc-gold">Visit →</span>
              </div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
