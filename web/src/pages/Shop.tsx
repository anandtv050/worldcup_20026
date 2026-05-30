import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";

type Product = {
  id: number;
  title: string;
  image_url: string | null;
  price: string | null;
  affiliate_url: string;
};

/**
 * Hub Shop — football-only catalog, affiliate-driven.
 *  - Categories inferred from title (Jersey / Ball / Boots / Accessories / Experience)
 *  - Clear external-link indicator (new tab arrow) so users know they're leaving
 *  - Featured row at top with country jerseys (highest-intent items)
 *  - Disclosure banner kept compact
 *  - Calm pass: no glow, no scale-on-hover, just subtle bg+ring color change
 */

type Category = "all" | "jersey" | "ball" | "boots" | "accessory" | "experience";

const CAT_META: Record<Exclude<Category, "all">, { label: string; icon: string }> = {
  jersey: { label: "Jerseys", icon: "👕" },
  ball: { label: "Footballs", icon: "⚽" },
  boots: { label: "Boots", icon: "🥾" },
  accessory: { label: "Accessories", icon: "🧣" },
  experience: { label: "Experiences", icon: "🎟️" },
};

function categorize(title: string): Exclude<Category, "all"> {
  const t = title.toLowerCase();
  if (t.includes("jersey") || t.includes("kit")) return "jersey";
  if (t.includes("ball") || t.includes("football")) return "ball";
  if (t.includes("boot") || t.includes("cleat")) return "boots";
  if (t.includes("ticket") || t.includes("watch party") || t.includes("experience") || t.includes("tour")) return "experience";
  return "accessory";
}

const CATEGORY_ICON_BIG: Record<Exclude<Category, "all">, string> = {
  jersey: "👕",
  ball: "⚽",
  boots: "🥾",
  accessory: "🧣",
  experience: "🎟️",
};

export default function Shop() {
  const q = useQuery({ queryKey: ["shop"], queryFn: () => api.get<Product[]>("/shop/products") });
  const [cat, setCat] = useState<Category>("all");

  const products = q.data ?? [];
  const filtered = useMemo(
    () => (cat === "all" ? products : products.filter((p) => categorize(p.title) === cat)),
    [products, cat],
  );

  // Counts per category for the filter chips
  const counts = useMemo(() => {
    const c: Record<Exclude<Category, "all">, number> = { jersey: 0, ball: 0, boots: 0, accessory: 0, experience: 0 };
    for (const p of products) c[categorize(p.title)]++;
    return c;
  }, [products]);

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight">Hub Shop</h1>
        <p className="text-sm text-white/60">Curated football gear from our partners. Every click helps fund the rewards.</p>
      </header>

      {/* Compact affiliate disclosure */}
      <div className="flex items-center gap-3 text-xs text-white/55 bg-white/[0.03] ring-1 ring-white/[0.06] rounded-lg px-3 py-2">
        <span className="bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25 px-2 py-0.5 rounded font-bold uppercase tracking-widest text-[10px]">
          Affiliate
        </span>
        <span>
          We earn a small commission on purchases. Prices set by the partner.
        </span>
      </div>

      {/* Category filter chips */}
      <div className="flex flex-wrap gap-2">
        <CatChip label="All" count={products.length} active={cat === "all"} onClick={() => setCat("all")} />
        {(Object.keys(CAT_META) as Array<Exclude<Category, "all">>).map((k) => (
          <CatChip
            key={k}
            label={CAT_META[k].label}
            icon={CAT_META[k].icon}
            count={counts[k]}
            active={cat === k}
            onClick={() => setCat(k)}
          />
        ))}
      </div>

      {q.isLoading && <SkeletonGrid />}

      {q.data && filtered.length === 0 && (
        <div className="card py-12 text-center">
          <div className="text-3xl mb-2 opacity-50">🛍️</div>
          <p className="text-white/55 text-sm">Nothing in this category yet.</p>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  );
}

function CatChip({
  label, count, icon, active, onClick,
}: {
  label: string; count: number; icon?: string; active: boolean; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ring-1 ${
        active
          ? "bg-brand-400 text-bg-0 ring-brand-400"
          : "bg-white/[0.04] text-white/70 hover:text-white hover:bg-white/[0.08] ring-white/[0.10]"
      }`}
    >
      {icon && <span>{icon}</span>}
      {label}
      <span className={`tabular-nums text-[10px] ${active ? "text-bg-0/70" : "text-white/40"}`}>
        {count}
      </span>
    </button>
  );
}

function ProductCard({ product: p }: { product: Product }) {
  const category = categorize(p.title);
  const iconBig = CATEGORY_ICON_BIG[category];

  return (
    <a
      href={`/api/shop/click/${p.id}`}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className="bg-white/[0.03] hover:bg-white/[0.05] ring-1 ring-white/[0.06] hover:ring-white/[0.12] rounded-2xl overflow-hidden transition-colors block group"
    >
      {/* Image / icon block */}
      {p.image_url ? (
        <div className="aspect-[4/3] bg-[#070B17] relative overflow-hidden">
          <img src={p.image_url} alt={p.title} className="w-full h-full object-cover" loading="lazy" />
        </div>
      ) : (
        <div
          className="aspect-[4/3] flex items-center justify-center text-6xl relative"
          style={{
            background: "linear-gradient(135deg, rgba(6,182,212,0.10), rgba(245,158,11,0.06))",
          }}
        >
          <span>{iconBig}</span>
        </div>
      )}

      {/* Body */}
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2 mb-1">
          <span className="text-[10px] uppercase tracking-widest text-white/40 font-bold">
            {CAT_META[category].label.replace(/s$/, "")}
          </span>
          <ExternalIcon />
        </div>
        <div className="font-bold text-sm leading-snug line-clamp-2">{p.title}</div>
        <div className="mt-2.5 flex items-center justify-between">
          {p.price ? (
            <span className="text-accent-400 font-extrabold tabular-nums">{p.price}</span>
          ) : (
            <span className="text-white/40 text-sm">See partner</span>
          )}
          <span className="text-[11px] font-semibold text-brand-400 group-hover:text-brand-300 inline-flex items-center gap-0.5">
            Visit
            <Arrow />
          </span>
        </div>
      </div>
    </a>
  );
}

function ExternalIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" className="text-white/30" aria-hidden>
      <path d="M6 3h7v7M13 3 6 10M5 5H3v8h8v-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
      <path d="M3 6h6m0 0L6 3m3 3L6 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SkeletonGrid() {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="bg-white/[0.04] rounded-2xl aspect-[4/3] animate-pulse" />
      ))}
    </div>
  );
}
