
from fastapi import APIRouter, Depends, Query

from app.dependencies import get_current_user
from app.services.restaurant_service import search_restaurants

router = APIRouter(prefix="/api/restaurants", tags=["restaurants"])


@router.get("/search")
def restaurant_search(
    city: str | None = None,
    cuisine: str | None = None,
    is_open: bool | None = None,
    query: str | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    skip: int = Query(default=0, ge=0),
    user=Depends(get_current_user)
):
    selected_city = city or user.get("city")

    return search_restaurants(
        city=selected_city,
        cuisine=cuisine,
        is_open=is_open,
        query=query,
        limit=limit,
        skip=skip
    )
