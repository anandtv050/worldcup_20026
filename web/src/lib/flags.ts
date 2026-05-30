/**
 * Map 3-letter team codes (FIFA/IOC style) to flag emoji + 2-letter ISO codes.
 *
 * Flag emojis are built from the regional-indicator-symbol Unicode characters
 * for a country's 2-letter ISO code. We hard-code the FIFA -> ISO mapping
 * because FIFA uses non-standard codes for some teams (e.g. ENG, WAL, KOR).
 */

const FIFA_TO_ISO: Record<string, string> = {
  // Group A
  MEX: "MX", CAN: "CA", USA: "US", NZL: "NZ",
  // Group B
  ARG: "AR", FRA: "FR", BRA: "BR", ENG: "GB-ENG",
  // Group C
  ESP: "ES", GER: "DE", POR: "PT", BEL: "BE",
  // Group D
  NED: "NL", CRO: "HR", ITA: "IT", SUI: "CH",
  // Group E
  JPN: "JP", KOR: "KR", AUS: "AU", KSA: "SA",
  // Group F
  MAR: "MA", SEN: "SN", EGY: "EG", NGA: "NG",
  // Group G
  COL: "CO", URU: "UY", ECU: "EC", PAR: "PY",
  // Group H
  DEN: "DK", SWE: "SE", AUT: "AT", POL: "PL",
  // Group I
  TUR: "TR", UKR: "UA", WAL: "GB-WLS", IRN: "IR",
  // Group J
  CMR: "CM", CIV: "CI", TUN: "TN", GHA: "GH",
  // Group K
  CRC: "CR", PAN: "PA", JAM: "JM", HON: "HN",
  // Group L
  QAT: "QA", UZB: "UZ", JOR: "JO", UAE: "AE",
};

const REGIONAL_BASE = 0x1f1e6 - "A".charCodeAt(0);

function isoToEmoji(iso: string): string {
  // Subdivisions like GB-ENG don't have an emoji; substitute the parent flag
  const root = iso.split("-")[0];
  if (root.length !== 2) return "";
  return String.fromCodePoint(
    root.charCodeAt(0) + REGIONAL_BASE,
    root.charCodeAt(1) + REGIONAL_BASE,
  );
}

export function teamFlag(code: string): string {
  if (!code) return "🏳️";
  const iso = FIFA_TO_ISO[code.toUpperCase()];
  if (!iso) {
    // Fallback: try the code itself as ISO (works for some countries where
    // FIFA == ISO, e.g. UAE -> AE doesn't but BRA -> BR matches via map).
    return isoToEmoji(code) || "🏳️";
  }
  return isoToEmoji(iso) || "🏳️";
}

export function countryFlag(countryIso: string | null | undefined): string {
  if (!countryIso) return "🌍";
  return isoToEmoji(countryIso) || "🌍";
}

/**
 * Real flag PNG URL from flagcdn.com — used by <TeamFlag /> so Windows users
 * actually see flags (Windows emoji font doesn't render regional-indicator
 * pairs as flags, it shows letter codes instead).
 *
 * `code` is a FIFA 3-letter team code; we map it via FIFA_TO_ISO, then drop the
 * country slug into flagcdn's h{height} path.
 */
export function teamFlagUrl(code: string, h: 40 | 60 | 80 | 120 | 240 = 80): string {
  if (!code) return "";
  const iso = FIFA_TO_ISO[code.toUpperCase()] ?? code.toLowerCase();
  return `https://flagcdn.com/h${h}/${iso.toLowerCase()}.png`;
}

export function countryFlagUrl(countryIso: string | null | undefined, h: 40 | 60 | 80 | 120 | 240 = 40): string {
  if (!countryIso) return "";
  return `https://flagcdn.com/h${h}/${countryIso.toLowerCase()}.png`;
}
