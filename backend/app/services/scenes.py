from typing import Optional

from .. import db
from . import devices


class SceneNotFound(LookupError):
    pass


def list_scenes() -> list:
    return db.fetch_all(
        "SELECT id, name, icon, description, color, actions FROM scenes ORDER BY sort_order, id"
    )


def run_scene(scene_id: int, user: Optional[dict]) -> dict:
    scene = db.fetch_one("SELECT id, name, actions FROM scenes WHERE id = %s", (scene_id,))
    if not scene:
        raise SceneNotFound("Сценарий не найден")
    changed, errors = {}, []
    with devices.LOCK, db.transaction() as conn:
        for action in scene["actions"]:
            result = devices.apply_target(action["target"], action["state"], user, "scene", True, conn)
            for d in result["updated"]:
                changed[d["id"]] = d
            errors.extend(result["errors"])
        devices.log_event(
            f"Сценарий «{scene['name']}» запущен — затронуто устройств: {len(changed)}",
            "success",
            "scene",
            user["id"] if user else None,
            None,
            conn,
        )
    return {"scene": scene["name"], "changed": len(changed), "errors": errors, "devices": list(changed.values())}
