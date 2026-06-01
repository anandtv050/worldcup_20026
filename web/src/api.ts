const BASE = "/api";

type RequestInitX = RequestInit & { json?: unknown };

async function request<T>(path: string, init: RequestInitX = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const opts: RequestInit = {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(headers as Record<string, string> | undefined),
    },
    ...rest,
  };
  if (json !== undefined) opts.body = JSON.stringify(json);
  const r = await fetch(BASE + path, opts);
  if (!r.ok) {
    const txt = await r.text().catch(() => "");
    let detail = txt;
    try {
      detail = JSON.parse(txt).detail ?? detail;
    } catch {
      /* ignore */
    }
    throw new Error(`${r.status}: ${detail || r.statusText}`);
  }
  if (r.status === 204) return undefined as T;
  return (await r.json()) as T;
}

export const api = {
  get: <T>(p: string) => request<T>(p),
  post: <T>(p: string, body?: unknown) => request<T>(p, { method: "POST", json: body }),
  patch: <T>(p: string, body?: unknown) => request<T>(p, { method: "PATCH", json: body }),
  delete: <T>(p: string) => request<T>(p, { method: "DELETE" }),
};

// ===== Types =====
export type User = {
  id: number;
  email: string;
  user_code: string;
  display_name: string;
  avatar_url: string | null;
  country: string | null;
  tz: string;
  total_points: number;
  xp: number;
  level: number;
  current_streak: number;
  best_streak: number;
};

export type UserCard = {
  id: number;
  user_code: string;
  display_name: string;
  country: string | null;
  level: number;
  avatar_url: string | null;
};

export type Team = { id: number; code: string; name: string; flag_url: string | null; group_code: string | null };

export type Match = {
  id: number;
  home_team: Team;
  away_team: Team;
  venue: string | null;
  kickoff_utc: string;
  status: string;
  home_score: number | null;
  away_score: number | null;
  stage: string;
};

export type Prediction = {
  id: number;
  match_id: number;
  predicted_home_score: number;
  predicted_away_score: number;
  confidence_pct: number;
  points_awarded: number | null;
  locked_at: string | null;
  created_at: string;
};

export type HotTake = {
  id: number;
  match_id: number;
  prompt_text: string;
  resolution_type: string;
  opens_at_utc: string;
  closes_at_utc: string;
  points_if_correct: number;
  resolved_value: string | null;
};

export type LeaderboardEntry = {
  rank: number;
  user_id: number;
  display_name: string;
  avatar_url: string | null;
  country: string | null;
  total_points: number;
  level: number;
};

export type Leaderboard = {
  scope: string;
  entries: LeaderboardEntry[];
  your_rank: number | null;
  your_points: number | null;
};

export type HotTakeSignal = {
  hot_take_id: number;
  total_picks: number;
  counts: Record<string, number>;
  percentages: Record<string, number>;
  your_pick: string | null;
  resolved_value: string | null;
};

export type Sponsor = {
  id: number;
  name: string;
  banner_url: string | null;
  target_url: string;
  slot: string;
};

export type ShareCard = {
  url: string;
  filename: string;
};

export type MatchReward = {
  id: number;
  title: string;
  description: string | null;
  type: string;
  image_url: string | null;
  quantity: number;
  sponsor_name: string;
  sponsor_logo_url: string | null;
};
