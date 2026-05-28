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
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Shop</h1>
        <p className="text-white/60 text-sm">Curated picks from our sponsors. Click through helps the platform.</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {q.data?.map((p) => (
          <a
            key={p.id}
            href={`/api/shop/click/${p.id}`}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="bg-white/5 hover:bg-white/10 rounded-xl p-3 block"
          >
            {p.image_url && (
              <img src={p.image_url} alt="" className="w-full h-40 object-cover rounded mb-2" />
            )}
            <div className="font-semibold">{p.title}</div>
            {p.price && <div className="text-wc-gold text-sm mt-1">{p.price}</div>}
          </a>
        ))}
        {q.data?.length === 0 && (
          <p className="col-span-3 text-white/50 text-sm">No products yet. Check back during the tournament.</p>
        )}
      </div>
    </div>
  );
}
