
from fastapi import APIRouter, Depends

from app.dependencies import get_current_user
from app.agent.genie import chat_with_genie
from app.agent.conversation import ChatRequest, ChatResponse

router = APIRouter(prefix="/api/agent", tags=["Genie Agent"])


@router.post("/chat", response_model=ChatResponse)
def genie_chat(
    request: ChatRequest,
    user=Depends(get_current_user),
):
    result = chat_with_genie(
        message=request.message,
        history=request.history,
        user=user,
        pending_confirmation_id=request.confirmation_id,
    )
    return result
