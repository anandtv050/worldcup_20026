/** Approximate primary colors for kit gradients on match cards. */
const COLORS: Record<string, string> = {
  ARG: "#74ACDF", BRA: "#FEDF00", FRA: "#0055A4", ENG: "#FFFFFF",
  ESP: "#C60B1E", GER: "#000000", POR: "#006600", BEL: "#FAE042",
  NED: "#F36C21", CRO: "#FF0000", ITA: "#0066CC", SUI: "#D52B1E",
  JPN: "#BC002D", KOR: "#003478", AUS: "#FFCD00", KSA: "#006C35",
  MAR: "#C1272D", SEN: "#00853F", EGY: "#CE1126", NGA: "#008751",
  COL: "#FCD116", URU: "#7B9CD6", ECU: "#FFDD00", PAR: "#D52B1E",
  DEN: "#C8102E", SWE: "#006AA7", AUT: "#ED2939", POL: "#DC143C",
  TUR: "#E30A17", UKR: "#0057B8", WAL: "#D30731", IRN: "#239F40",
  CMR: "#007A5E", CIV: "#FF8200", TUN: "#E70013", GHA: "#FCD116",
  CRC: "#002B7F", PAN: "#005EB8", JAM: "#FED100", HON: "#0073CF",
  QAT: "#8A1538", UZB: "#1EB53A", JOR: "#000000", UAE: "#008000",
  MEX: "#006847", CAN: "#FF0000", USA: "#3C3B6E", NZL: "#000000",
};

export function teamColor(code: string): string {
  return COLORS[code?.toUpperCase()] ?? "#475569";
}

/** Build a soft gradient using both teams' colors for a card backdrop. */
export function matchGradient(homeCode: string, awayCode: string): string {
  const a = teamColor(homeCode);
  const b = teamColor(awayCode);
  return `linear-gradient(135deg, ${a}22 0%, transparent 35%, transparent 65%, ${b}22 100%)`;
}
