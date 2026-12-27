
from fastapi import APIRouter, Depends, Query

from app.dependencies import get_current_user
from app.services.menu_service import get_restaurant_menu

router = APIRouter(prefix="/api/restaurants", tags=["menu"])


@router.get("/{restaurant_id}/menu")
def restaurant_menu(
    restaurant_id: str,
    query: str | None = None,
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    skip: int = Query(default=0, ge=0),
    user=Depends(get_current_user),
):
    return get_restaurant_menu(
        restaurant_id=restaurant_id,
        user_profile=user,
        query=query,
        min_price=min_price,
        max_price=max_price,
        limit=limit,
        skip=skip,
    )
