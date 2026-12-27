
from fastapi import HTTPException
from app.database import get_database


DIET_RULES = {
    "veg": ["veg"],
    "jain": ["veg"],
    "eggetarian": ["veg", "egg"],
    "nonveg": ["veg", "egg", "nonveg"],
}


def get_restaurant_menu(
    restaurant_id: str,
    user_profile: dict,
    query: str | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
    limit: int = 50,
    skip: int = 0,
):
    db = get_database()

    restaurant = db.restaurants.find_one(
        {"id": restaurant_id},
        {"_id": 0}
    )

    if not restaurant:
        raise HTTPException(
            status_code=404,
            detail="Restaurant not found"
        )

    diet = user_profile.get("diet", "veg")
    allowed_types = DIET_RULES.get(diet)

    if not allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Invalid dietary preference"
        )

    allergens = {
        str(item).strip().lower()
        for item in user_profile.get("allergens", [])
    }

    filters = {
        "restaurant_id": restaurant_id,
        "veg_type": {"$in": allowed_types},
    }

    if query:
        filters["name"] = {
            "$regex": query.strip(),
            "$options": "i"
        }

    if min_price is not None or max_price is not None:
        filters["price"] = {}
        if min_price is not None:
            filters["price"]["$gte"] = min_price
        if max_price is not None:
            filters["price"]["$lte"] = max_price

    dishes = list(
        db.dishes.find(filters, {"_id": 0})
        .sort("rating", -1)
    )

    safe_dishes = []

    for dish in dishes:
        if diet == "jain" and not dish.get("jain_friendly", False):
            continue

        dish_allergens = {
            str(item).strip().lower()
            for item in dish.get("allergens", [])
        }

        if allergens.intersection(dish_allergens):
            continue

        safe_dishes.append(dish)

    total = len(safe_dishes)
    paginated_dishes = safe_dishes[skip:skip + limit]

    return {
        "restaurant": restaurant,
        "diet": diet,
        "excluded_allergens": sorted(allergens),
        "total": total,
        "limit": limit,
        "skip": skip,
        "dishes": paginated_dishes,
    }
