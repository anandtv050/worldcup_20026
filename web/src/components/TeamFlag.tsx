import { useState } from "react";
import { countryFlagUrl, teamFlagUrl } from "../lib/flags";

/**
 * Real flag PNG (via flagcdn.com). Falls back to the team's 3-letter code
 * in a neutral chip if the image fails to load (offline / blocked / wrong code).
 *
 * Renders at the requested pixel size; uses 2x source for crisp display.
 */
const SIZES = {
  sm: { px: 22, srcH: 60 as const },
  md: { px: 32, srcH: 80 as const },
  lg: { px: 44, srcH: 120 as const },
  xl: { px: 64, srcH: 240 as const },
};

export function TeamFlag({
  code,
  size = "md",
  className = "",
}: {
  code: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const { px, srcH } = SIZES[size];

  if (failed) {
    return (
      <span
        className={`inline-flex items-center justify-center bg-white/10 text-white/70 font-mono font-bold text-[10px] tracking-wider rounded ${className}`}
        style={{ width: px * 1.4, height: px }}
        aria-label={code}
      >
        {code}
      </span>
    );
  }

  return (
    <img
      src={teamFlagUrl(code, srcH)}
      alt={code}
      onError={() => setFailed(true)}
      className={`rounded-[3px] ring-1 ring-black/30 object-cover ${className}`}
      style={{ height: px, width: px * 1.4, aspectRatio: "4 / 3" }}
      loading="lazy"
    />
  );
}

/**
 * Same idea as <TeamFlag /> but takes a 2-letter ISO country code directly
 * (used in leaderboards / profiles where we store ISO, not FIFA codes).
 */
export function CountryFlag({
  iso,
  size = "sm",
  className = "",
}: {
  iso: string | null | undefined;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const { px, srcH } = SIZES[size];

  if (!iso) {
    return (
      <span
        className={`inline-flex items-center justify-center bg-white/[0.06] text-white/40 text-[10px] rounded ${className}`}
        style={{ width: px * 1.4, height: px }}
        aria-hidden
      >
        —
      </span>
    );
  }

  if (failed) {
    return (
      <span
        className={`inline-flex items-center justify-center bg-white/10 text-white/70 font-mono font-bold text-[9px] tracking-wider rounded ${className}`}
        style={{ width: px * 1.4, height: px }}
        aria-label={iso}
      >
        {iso.toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={countryFlagUrl(iso, srcH)}
      alt={iso}
      onError={() => setFailed(true)}
      className={`rounded-[3px] ring-1 ring-black/30 object-cover ${className}`}
      style={{ height: px, width: px * 1.4, aspectRatio: "4 / 3" }}
      loading="lazy"
    />
  );
}
