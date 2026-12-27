
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.dependencies import get_current_user
from app.services.order_service import (
    preview_order,
    place_order,
    get_order_history,
    track_order,
    cancel_order,
    simulate_order_status
)

router = APIRouter(prefix="/api/orders", tags=["orders"])


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(min_length=20, max_length=100)
    high_value_acknowledged: bool = False


@router.post("/preview")
def order_preview(user=Depends(get_current_user)):
    return preview_order(user)


@router.post("/place")
def order_place(
    request: PlaceOrderRequest,
    user=Depends(get_current_user)
):
    return place_order(
        user=user,
        confirmation_id=request.confirmation_id,
        high_value_acknowledged=request.high_value_acknowledged
    )


@router.get("")
def order_history(user=Depends(get_current_user)):
    return get_order_history(user)


@router.get("/{order_id}")
def order_tracking(
    order_id: str,
    user=Depends(get_current_user)
):
    return track_order(user, order_id)


@router.post("/{order_id}/cancel")
def order_cancellation(
    order_id: str,
    user=Depends(get_current_user)
):
    return cancel_order(user, order_id)


@router.post("/{order_id}/simulate")
def order_status_simulation(
    order_id: str,
    user=Depends(get_current_user)
):
    return simulate_order_status(user, order_id)
