from fastapi import APIRouter, Depends, Query

from ..deps import current_user
from ..services import climate, energy

router = APIRouter(tags=["Аналитика"])


@router.get("/energy")
def energy_summary(period: str = Query("day", pattern="^(day|week|month)$"), user: dict = Depends(current_user)):
    return energy.summary(period)


@router.get("/climate/history")
def climate_history(hours: int = Query(24, ge=1, le=72), user: dict = Depends(current_user)):
    return climate.history(hours)
