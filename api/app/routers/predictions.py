from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db
from app.deps import get_current_user
from app.models import Match, Prediction, User
from app.schemas import PredictionIn, PredictionOut

router = APIRouter(prefix="/predictions", tags=["predictions"])


def _winner_team_id(match: Match, home: int, away: int) -> int | None:
    if home > away:
        return match.home_team_id
    if away > home:
        return match.away_team_id
    return None


@router.post("/match/{match_id}", response_model=PredictionOut, status_code=201)
async def submit_prediction(
    match_id: int,
    data: PredictionIn,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Prediction:
    match = await db.scalar(select(Match).where(Match.id == match_id))
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")

    now = datetime.now(timezone.utc)
    if match.kickoff_utc <= now or match.status != "scheduled":
        raise HTTPException(status_code=403, detail="Predictions locked for this match")

    existing = await db.scalar(
        select(Prediction).where(Prediction.user_id == user.id, Prediction.match_id == match_id)
    )
    if existing:
        existing.predicted_home_score = data.predicted_home_score
        existing.predicted_away_score = data.predicted_away_score
        existing.confidence_pct = data.confidence_pct
        existing.predicted_winner_team_id = _winner_team_id(
            match, data.predicted_home_score, data.predicted_away_score
        )
        await db.commit()
        await db.refresh(existing)
        return existing

    pred = Prediction(
        user_id=user.id,
        match_id=match_id,
        predicted_home_score=data.predicted_home_score,
        predicted_away_score=data.predicted_away_score,
        confidence_pct=data.confidence_pct,
        predicted_winner_team_id=_winner_team_id(
            match, data.predicted_home_score, data.predicted_away_score
        ),
    )
    db.add(pred)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Prediction already exists")
    await db.refresh(pred)
    return pred


@router.get("/mine", response_model=list[PredictionOut])
async def my_predictions(
    db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)
) -> list[Prediction]:
    stmt = select(Prediction).where(Prediction.user_id == user.id).order_by(Prediction.created_at.desc())
    result = await db.scalars(stmt)
    return list(result.all())


@router.get("/match/{match_id}", response_model=PredictionOut | None)
async def my_prediction_for_match(
    match_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Prediction | None:
    return await db.scalar(
        select(Prediction).where(Prediction.user_id == user.id, Prediction.match_id == match_id)
    )
