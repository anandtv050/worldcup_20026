import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, Sponsor } from "../api";

export function SponsorBanner({ slot }: { slot: "home" | "match" | "leaderboard" }) {
  const { data } = useQuery({
    queryKey: ["sponsors", slot],
    queryFn: () => api.get<Sponsor[]>(`/sponsors?slot=${slot}`),
    staleTime: 5 * 60_000,
  });

  if (!data || data.length === 0) return null;
  // Rotate by minute so different sponsors get airtime
  const s = data[Math.floor(Date.now() / 60_000) % data.length];

  return <SponsorSlot sponsor={s} />;
}

function SponsorSlot({ sponsor: s }: { sponsor: Sponsor }) {
  const [imageOk, setImageOk] = useState(true);

  // No banner or image failed -> render a tiny text-only credit (not a giant empty box)
  if (!s.banner_url || !imageOk) {
    return (
      <div className="text-center text-xs text-white/30 mt-2">
        Sponsored by{" "}
        <a
          href={s.target_url}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="text-white/55 hover:text-white underline"
        >
          {s.name}
        </a>
      </div>
    );
  }

  return (
    <a
      href={s.target_url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className="block rounded-xl overflow-hidden ring-1 ring-white/[0.06] hover:ring-white/15 transition mt-2"
    >
      <img
        src={s.banner_url}
        alt={s.name}
        className="w-full h-24 sm:h-28 object-cover"
        onError={() => setImageOk(false)}
        loading="lazy"
      />
    </a>
  );
}
