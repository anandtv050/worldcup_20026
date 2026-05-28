"""Best-effort score extraction from free-form prediction text.

The user types whatever they want — we try to find a score-like pattern so
the existing points compute can still award them on exact-score / winner.
If no pattern matches, the prediction stays text-only and earns 0 from the
score-based scoring (community-based scoring can be added later).

Supported patterns (case-insensitive, anywhere in text):
  - "1-0", "2 - 1", "3:2"
  - "1 a 0" (Spanish/Portuguese)
  - Numbers must be 0..20
"""
import re

# Strict numeric score: digits separated by -, –, :, or " a ".
_SCORE_RE = re.compile(
    r"\b(\d{1,2})\s*(?:-|–|:| a )\s*(\d{1,2})\b",
    re.IGNORECASE,
)


def extract_score(text: str | None) -> tuple[int, int] | None:
    """Return (home, away) if any 0..20 score pattern is found, else None.
    Picks the FIRST match in the text so users can lead with their pick."""
    if not text:
        return None
    for m in _SCORE_RE.finditer(text):
        h, a = int(m.group(1)), int(m.group(2))
        if 0 <= h <= 20 and 0 <= a <= 20:
            return h, a
    return None
