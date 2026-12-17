from fastapi import APIRouter, Depends, Query

from .. import config, db
from ..deps import current_user
from ..services import catalog, dashboard, timeline

router = APIRouter(tags=["Дом"])

PHOTO_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}


@router.get("/rooms")
def rooms(user: dict = Depends(current_user)):
    return db.fetch_all(
        "SELECT id, slug, name, icon, plan_x, plan_y, plan_w, plan_h, sort_order FROM rooms ORDER BY sort_order, id"
    )


@router.get("/dashboard")
def get_dashboard(user: dict = Depends(current_user)):
    return dashboard.summary()


@router.get("/timeline")
def get_timeline(hour: float = Query(..., ge=0, le=24), user: dict = Depends(current_user)):
    return timeline.simulate(hour)


@router.get("/meta")
def meta():
    return catalog.meta()


@router.get("/gallery")
def gallery():
    if not config.PHOTOS_DIR.is_dir():
        return []
    files = sorted(p for p in config.PHOTOS_DIR.iterdir() if p.suffix.lower() in PHOTO_EXTENSIONS)
    return [{"url": f"/photos/{p.name}", "title": p.stem.replace("_", " ").replace("-", " ")} for p in files]
