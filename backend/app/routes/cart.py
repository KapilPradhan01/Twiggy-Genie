
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.dependencies import get_current_user
from app.services.cart_service import (
    get_user_cart,
    add_to_cart,
    update_cart_item,
    remove_cart_item
)

router = APIRouter(prefix="/api/cart", tags=["cart"])


class CartItemRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=20)


class CartUpdateRequest(BaseModel):
    quantity: int = Field(ge=1, le=20)


@router.get("")
def view_cart(user=Depends(get_current_user)):
    return get_user_cart(user)


@router.post("/items")
def add_item(
    request: CartItemRequest,
    user=Depends(get_current_user)
):
    return add_to_cart(
        user=user,
        dish_id=request.dish_id,
        quantity=request.quantity
    )


@router.patch("/items/{dish_id}")
def update_item(
    dish_id: str,
    request: CartUpdateRequest,
    user=Depends(get_current_user)
):
    return update_cart_item(
        user=user,
        dish_id=dish_id,
        quantity=request.quantity
    )


@router.delete("/items/{dish_id}")
def remove_item(
    dish_id: str,
    user=Depends(get_current_user)
):
    return remove_cart_item(user, dish_id)
