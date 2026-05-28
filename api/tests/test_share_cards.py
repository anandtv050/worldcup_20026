"""Share-card PNG generator: renders valid PNGs for all card kinds."""
from app.share_cards import render_level_up_card, render_prediction_card, render_streak_card


PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def test_prediction_card_returns_valid_png_bytes():
    png = render_prediction_card(
        user_name="Alice",
        user_level=3,
        home_team="Argentina",
        away_team="England",
        home_score=2,
        away_score=1,
        confidence_pct=80,
    )
    assert png.startswith(PNG_MAGIC)
    assert len(png) > 5000  # sanity: not an empty placeholder


def test_level_up_card_returns_valid_png_bytes():
    png = render_level_up_card("Bob", 5, "Tactician", 750)
    assert png.startswith(PNG_MAGIC)
    assert len(png) > 5000


def test_streak_card_returns_valid_png_bytes():
    png = render_streak_card("Charlie", 7)
    assert png.startswith(PNG_MAGIC)
    assert len(png) > 5000
