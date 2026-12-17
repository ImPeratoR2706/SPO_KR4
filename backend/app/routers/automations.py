from fastapi import APIRouter, Depends

from ..deps import current_user
from ..schemas import AutomationIn, AutomationToggle
from ..services import automations

router = APIRouter(prefix="/automations", tags=["Расписания"])


@router.get("")
def list_automations(user: dict = Depends(current_user)):
    return automations.list_automations()


@router.post("", status_code=201)
def create_automation(body: AutomationIn, user: dict = Depends(current_user)):
    return automations.create(body.name, body.time, body.target, body.state, user)


@router.patch("/{automation_id}")
def toggle_automation(automation_id: int, body: AutomationToggle, user: dict = Depends(current_user)):
    return automations.set_enabled(automation_id, body.enabled, user)


@router.delete("/{automation_id}")
def delete_automation(automation_id: int, user: dict = Depends(current_user)):
    automations.delete(automation_id, user)
    return {"ok": True}


@router.post("/{automation_id}/run")
def run_automation(automation_id: int, user: dict = Depends(current_user)):
    result = automations.run(automations.get_automation(automation_id), user, "user")
    return {"changed": len(result["updated"]), "errors": result["errors"], "devices": result["updated"]}
