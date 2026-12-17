from fastapi import APIRouter, Depends

from ..deps import current_user
from ..services import scenes

router = APIRouter(prefix="/scenes", tags=["Сценарии"])


@router.get("")
def list_scenes(user: dict = Depends(current_user)):
    return scenes.list_scenes()


@router.post("/{scene_id}/run")
def run_scene(scene_id: int, user: dict = Depends(current_user)):
    return scenes.run_scene(scene_id, user)
