"""
Share-card PNG generator. Produces 1080x1080 images suitable for WhatsApp /
Twitter / Instagram Stories. Saves locally to api/share_cards/ in dev; uploads
to Cloudflare R2 when R2_* env vars are set.

Card layouts:
 - prediction: team_a vs team_b + user's score pick + confidence + user level
 - level_up: hero badge + new title + total points
 - streak: streak count + flame icon + user name

All text is rendered with the bundled default PIL font (no system font deps).
For prod, optionally drop a TTF into api/app/assets/font.ttf and the code will
pick it up automatically.
"""
from __future__ import annotations

import io
import os
from pathlib import Path
from typing import Literal

from PIL import Image, ImageDraw, ImageFont

from app.config import get_settings

settings = get_settings()
LOCAL_DIR = Path(__file__).resolve().parent.parent / "share_cards"
LOCAL_DIR.mkdir(exist_ok=True)
ASSET_FONT = Path(__file__).resolve().parent / "assets" / "font.ttf"

# Brand colors
GREEN = (10, 77, 46)
GOLD = (245, 185, 66)
INK = (10, 14, 26)
WHITE = (245, 245, 250)
MUTED = (160, 170, 185)


def _font(size: int) -> ImageFont.ImageFont:
    if ASSET_FONT.exists():
        try:
            return ImageFont.truetype(str(ASSET_FONT), size=size)
        except OSError:
            pass
    return ImageFont.load_default(size=size)


def _draw_centered(d: ImageDraw.ImageDraw, text: str, y: int, font, color, width: int = 1080) -> None:
    bbox = d.textbbox((0, 0), text, font=font)
    w = bbox[2] - bbox[0]
    d.text(((width - w) // 2, y), text, font=font, fill=color)


def _new_card() -> Image.Image:
    img = Image.new("RGB", (1080, 1080), INK)
    d = ImageDraw.Draw(img)
    # Vertical gradient header strip
    for y in range(0, 180):
        ratio = y / 180
        r = int(GREEN[0] * (1 - ratio) + INK[0] * ratio)
        g = int(GREEN[1] * (1 - ratio) + INK[1] * ratio)
        b = int(GREEN[2] * (1 - ratio) + INK[2] * ratio)
        d.line([(0, y), (1080, y)], fill=(r, g, b))
    _draw_centered(d, "WC 2026 HUB", 60, _font(48), GOLD)
    return img


def render_prediction_card(
    user_name: str,
    user_level: int,
    home_team: str,
    away_team: str,
    home_score: int,
    away_score: int,
    confidence_pct: int,
) -> bytes:
    img = _new_card()
    d = ImageDraw.Draw(img)
    _draw_centered(d, "MY PREDICTION", 220, _font(36), MUTED)
    _draw_centered(d, f"{home_team}  vs  {away_team}", 300, _font(54), WHITE)

    # Big scoreline
    score_text = f"{home_score} - {away_score}"
    bbox = d.textbbox((0, 0), score_text, font=_font(180))
    sw = bbox[2] - bbox[0]
    d.text(((1080 - sw) // 2, 440), score_text, font=_font(180), fill=GOLD)

    _draw_centered(d, f"Confidence: {confidence_pct}%", 700, _font(40), WHITE)

    # Footer
    d.line([(120, 880), (960, 880)], fill=MUTED, width=2)
    _draw_centered(d, user_name, 920, _font(40), WHITE)
    _draw_centered(d, f"Level {user_level} - worldcup2026.app", 980, _font(28), MUTED)

    return _to_bytes(img)


def render_level_up_card(user_name: str, level: int, title: str, total_points: int) -> bytes:
    img = _new_card()
    d = ImageDraw.Draw(img)
    _draw_centered(d, "LEVEL UP!", 240, _font(72), GOLD)
    _draw_centered(d, f"L{level} - {title}", 380, _font(96), WHITE)
    _draw_centered(d, f"{total_points} points", 540, _font(56), MUTED)
    _draw_centered(d, user_name, 740, _font(48), WHITE)
    _draw_centered(d, "Keep predicting on worldcup2026.app", 820, _font(28), MUTED)
    return _to_bytes(img)


def render_streak_card(user_name: str, streak: int) -> bytes:
    img = _new_card()
    d = ImageDraw.Draw(img)
    _draw_centered(d, "ON FIRE", 240, _font(64), GOLD)
    _draw_centered(d, f"{streak} in a row", 370, _font(120), WHITE)
    _draw_centered(d, "predictions correct", 540, _font(36), MUTED)
    _draw_centered(d, user_name, 740, _font(48), WHITE)
    _draw_centered(d, "Can you beat their streak? worldcup2026.app", 820, _font(24), MUTED)
    return _to_bytes(img)


def _to_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


# ===== storage =====
def _r2_enabled() -> bool:
    return all([settings.R2_ACCOUNT_ID, settings.R2_ACCESS_KEY_ID, settings.R2_SECRET_ACCESS_KEY, settings.R2_BUCKET])


def store_card(filename: str, png_bytes: bytes) -> str:
    """Save the card PNG. Returns a public URL (R2) or a local path string."""
    if _r2_enabled():
        try:
            import boto3
            from botocore.config import Config

            client = boto3.client(
                "s3",
                endpoint_url=f"https://{settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com",
                aws_access_key_id=settings.R2_ACCESS_KEY_ID,
                aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
                config=Config(signature_version="s3v4"),
            )
            client.put_object(
                Bucket=settings.R2_BUCKET,
                Key=filename,
                Body=png_bytes,
                ContentType="image/png",
                CacheControl="public, max-age=31536000, immutable",
            )
            base = settings.R2_PUBLIC_URL.rstrip("/") if settings.R2_PUBLIC_URL else ""
            if base:
                return f"{base}/{filename}"
            return f"https://{settings.R2_BUCKET}.r2.cloudflarestorage.com/{filename}"
        except Exception:
            # Fall through to local storage if upload fails
            pass
    path = LOCAL_DIR / filename
    path.write_bytes(png_bytes)
    return f"/share-cards/{filename}"


CardKind = Literal["prediction", "level_up", "streak"]
