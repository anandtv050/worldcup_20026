from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, ConfigDict


# ===== Auth =====
class SignupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    display_name: str = Field(min_length=2, max_length=60)
    country: str | None = Field(default=None, min_length=2, max_length=2)
    tz: str | None = Field(default=None, max_length=64)
    whatsapp_phone: str | None = Field(default=None, max_length=20)
    whatsapp_optin: bool = False
    referral_code: str | None = Field(default=None, max_length=12)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    user_code: str
    display_name: str
    avatar_url: str | None
    country: str | None
    tz: str
    total_points: int
    xp: int
    level: int
    current_streak: int
    best_streak: int
    email_verified_at: datetime | None
    created_at: datetime


# ===== Teams / Matches =====
class TeamOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    flag_url: str | None
    group_code: str | None


class MatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    home_team: TeamOut
    away_team: TeamOut
    venue: str | None
    kickoff_utc: datetime
    status: str
    home_score: int | None
    away_score: int | None
    stage: str


# ===== Predictions =====
class PredictionIn(BaseModel):
    predicted_home_score: int = Field(ge=0, le=20)
    predicted_away_score: int = Field(ge=0, le=20)
    confidence_pct: int = Field(default=50, ge=1, le=100)


class PredictionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    match_id: int
    predicted_home_score: int | None
    predicted_away_score: int | None
    confidence_pct: int
    points_awarded: int | None
    locked_at: datetime | None
    created_at: datetime


# ===== Hot Takes =====
class HotTakeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    match_id: int
    prompt_text: str
    resolution_type: str
    opens_at_utc: datetime
    closes_at_utc: datetime
    points_if_correct: int
    resolved_value: str | None


class HotTakePickIn(BaseModel):
    user_answer: str = Field(min_length=1, max_length=40)


class HotTakePickOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    hot_take_id: int
    user_answer: str
    points_awarded: int | None
    created_at: datetime


# ===== Leaderboard =====
class LeaderboardEntry(BaseModel):
    rank: int
    user_id: int
    display_name: str
    avatar_url: str | None
    country: str | None
    total_points: int
    level: int


class LeaderboardOut(BaseModel):
    scope: str  # global / country / daily
    entries: list[LeaderboardEntry]
    your_rank: int | None = None
    your_points: int | None = None


# ===== Rewards =====
class RewardTierOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    points_required: int
    image_url: str | None
    stock: int
    type: str
    active: bool


class RedemptionIn(BaseModel):
    reward_tier_id: int
    shipping: dict | None = None


class RedemptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reward_tier_id: int
    points_spent: int
    status: str
    created_at: datetime


# ===== Shop / Sponsor =====
class SponsorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    banner_url: str | None
    target_url: str
    slot: str


class AffiliateProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    image_url: str | None
    price: str | None
    affiliate_url: str
