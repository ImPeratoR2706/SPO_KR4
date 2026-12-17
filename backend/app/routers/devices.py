from typing import Optional

from fastapi import APIRouter, Depends, Query

from ..deps import current_user
from ..schemas import BulkIn, StatePatch
from ..services import devices

router = APIRouter(prefix="/devices", tags=["Устройства"])


@router.get("")
def list_devices(
    room: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    user: dict = Depends(current_user),
):
    return devices.list_devices(room, type)


@router.post("/bulk")
def bulk(body: BulkIn, user: dict = Depends(current_user)):
    return devices.apply_target(body.target, body.state, user)


@router.get("/{device_id}")
def get_device(device_id: int, user: dict = Depends(current_user)):
    return devices.get_device(device_id)


@router.patch("/{device_id}/state")
def patch_state(device_id: int, body: StatePatch, user: dict = Depends(current_user)):
    return devices.update_state(device_id, body.state, user)
