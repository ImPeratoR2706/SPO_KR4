from fastapi import APIRouter, Depends

from ..deps import current_user
from ..schemas import CommandIn
from ..services import assistant

router = APIRouter(prefix="/assistant", tags=["Голосовой помощник"])


@router.post("/command")
def command(body: CommandIn, user: dict = Depends(current_user)):
    return assistant.run(body.text, user)


@router.get("/examples")
def examples(user: dict = Depends(current_user)):
    return assistant.EXAMPLES
