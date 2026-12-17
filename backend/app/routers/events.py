from typing import Optional

from fastapi import APIRouter, Depends, Query

from .. import db
from ..deps import current_user

router = APIRouter(prefix="/events", tags=["Журнал событий"])


@router.get("")
def list_events(
    limit: int = Query(50, ge=1, le=300),
    kind: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    user: dict = Depends(current_user),
):
    clauses, params = [], []
    if kind:
        clauses.append("e.kind = %s")
        params.append(kind)
    if source:
        clauses.append("e.source = %s")
        params.append(source)
    where = (" WHERE " + " AND ".join(clauses)) if clauses else ""
    params.append(limit)
    return db.fetch_all(
        "SELECT e.id, e.created_at, e.kind, e.source, e.message, e.device_id, u.full_name AS user_name "
        "FROM events e LEFT JOIN users u ON u.id = e.user_id" + where + " ORDER BY e.created_at DESC, e.id DESC LIMIT %s",
        tuple(params),
    )
