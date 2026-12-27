from app.mcp.server import mcp
from bson import ObjectId
from fastapi import HTTPException
from mcp.server.fastmcp import Context

from app.database import get_database
from app.security import decode_access_token

from app.services.restaurant_service import (
    search_restaurants as search_restaurants_service
)

from app.services.menu_service import get_restaurant_menu

from app.services.cart_service import (
    add_to_cart as add_to_cart_service,
    get_user_cart,
)

from app.services.order_service import (
    preview_order as preview_order_service,
    place_order as place_order_service,
    track_order as track_order_service,
    cancel_order as cancel_order_service,
)


def get_mcp_user(ctx: Context):
    """Authenticate MCP request using its Bearer token."""

    request = ctx.request_context.request

    if request is None:
        raise HTTPException(401, "HTTP request required")

    authorization = request.headers.get("authorization", "")

    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Bearer token required")

    token = authorization.split(" ", 1)[1].strip()

    try:
        payload = decode_access_token(token)
        user_id = payload["sub"]

        if not ObjectId.is_valid(user_id):
            raise ValueError("Invalid user ID")

    except Exception:
        raise HTTPException(401, "Invalid or expired token")

    user = get_database().users.find_one({
        "_id": ObjectId(user_id)
    })

    if not user:
        raise HTTPException(401, "User not found")

    return user


@mcp.tool()
def search_restaurants(
    ctx: Context,
    city: str | None = None,
    cuisine: str | None = None,
    is_open: bool | None = None,
    query: str | None = None,
    limit: int = 10,
    skip: int = 0,
):
    """Search restaurants using city, cuisine and availability filters."""

    user = get_mcp_user(ctx)

    selected_city = city or user.get("city")

    if not selected_city:
        raise HTTPException(400, "Please provide a city")

    return search_restaurants_service(
    city=selected_city,
    cuisine=cuisine,
    is_open=is_open,
    query=query,
    limit=limit,
    skip=skip,
    user_profile=user,
)


@mcp.tool()
def get_menu(
    ctx: Context,
    restaurant_id: str,
    query: str | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
    limit: int = 50,
    skip: int = 0,
):
    """Get menu filtered by dietary profile and allergens."""

    user = get_mcp_user(ctx)

    # Dietary preferences are handled by the user's profile,
    # not by searching dish names.
    if query and query.strip().lower() in {
        "jain", "jain food", "jain dishes",
        "vegetarian", "veg food", "veg dishes"
    }:
        query = None

    return get_restaurant_menu(
        restaurant_id=restaurant_id,
        user_profile=user,
        query=query,
        min_price=min_price,
        max_price=max_price,
        limit=limit,
        skip=skip,
    )



@mcp.tool()
def add_to_cart(
    ctx: Context,
    dish_id: str,
    quantity: int = 1,
):
    """Add a dish to the authenticated user's cart."""

    user = get_mcp_user(ctx)

    return add_to_cart_service(user, dish_id, quantity)


@mcp.tool()
def view_cart(ctx: Context):
    """View the authenticated user's shopping cart."""

    user = get_mcp_user(ctx)

    return get_user_cart(user)


@mcp.tool()
def preview_order(ctx: Context):
    """Preview the cart and generate a confirmation ID. Does not place the order."""

    user = get_mcp_user(ctx)

    return preview_order_service(user)


@mcp.tool()
def place_order(
    ctx: Context,
    confirmation_id: str,
    high_value_acknowledged: bool = False,
):
    """Place an order using a valid preview confirmation ID, only after explicit user approval."""

    user = get_mcp_user(ctx)

    return place_order_service(
        user,
        confirmation_id,
        high_value_acknowledged,
    )


@mcp.tool()
def track_order(
    ctx: Context,
    order_id: str,
):
    """Track an order belonging to the authenticated user."""

    user = get_mcp_user(ctx)

    return track_order_service(user, order_id)


@mcp.tool()
def cancel_order(
    ctx: Context,
    order_id: str,
):
    """Cancel an eligible order belonging to the authenticated user."""

    user = get_mcp_user(ctx)

    return cancel_order_service(user, order_id)
