from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[dict] = Field(default_factory=list, max_length=20)
    confirmation_id: str | None = None


class ChatResponse(BaseModel):
    reply: str
    history: list[dict]
    confirmation_id: str | None = None
    order_preview: dict | None = None
    order_placed: bool = False
    order: dict | None = None
    telemetry: dict = Field(default_factory=dict)