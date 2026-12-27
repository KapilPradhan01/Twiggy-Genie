
import re
from datetime import datetime
from zoneinfo import ZoneInfo
from fastapi import HTTPException
from app.database import get_database


def search_restaurants(
    city: str,
    cuisine: str | None = None,
    is_open: bool | None = None,
    query: str | None = None,
    limit: int = 20,
    skip: int = 0,
    user_profile: dict | None = None,
):
    db = get_database()

    filters = {
        "city": {
            "$regex": f"^{re.escape(city.strip())}$",
            "$options": "i"
        }
    }

    if cuisine:
        filters["cuisine"] = {
            "$regex": re.escape(cuisine.strip()),
            "$options": "i"
        }

    if is_open is not None:
        filters["is_open"] = is_open

    if query:
        safe_query = re.escape(query.strip())
        filters["$or"] = [
            {"name": {"$regex": safe_query, "$options": "i"}},
            {"description": {"$regex": safe_query, "$options": "i"}},
            {"cuisine": {"$regex": safe_query, "$options": "i"}}
        ]

    # Filter restaurants based on the user's dietary profile.
    if user_profile:
        diet = user_profile.get("diet", "veg")

        allowed_types = {
            "veg": ["veg"],
            "jain": ["veg"],
            "eggetarian": ["veg", "egg"],
            "nonveg": ["veg", "egg", "nonveg"],
        }.get(diet)

        if not allowed_types:
            raise HTTPException(400, "Invalid dietary preference")

        dish_filters = {
            "veg_type": {"$in": allowed_types}
        }

        if diet == "jain":
            dish_filters["jain_friendly"] = True

        allergens = {
            str(item).strip().lower()
            for item in user_profile.get("allergens", [])
        }

        suitable_dishes = db.dishes.find(
            dish_filters,
            {"_id": 0, "restaurant_id": 1, "allergens": 1}
        )

        eligible_restaurants = set()

        for dish in suitable_dishes:
            dish_allergens = {
                str(item).strip().lower()
                for item in dish.get("allergens", [])
            }

            if not allergens.intersection(dish_allergens):
                eligible_restaurants.add(dish["restaurant_id"])

        filters["id"] = {"$in": list(eligible_restaurants)}

    total = db.restaurants.count_documents(filters)

    restaurants = list(
        db.restaurants.find(filters, {"_id": 0})
        .sort("rating", -1)
        .skip(skip)
        .limit(limit)
    )

    return {
        "total": total,
        "limit": limit,
        "skip": skip,
        "restaurants": restaurants
    }


def validate_restaurant_availability(restaurant: dict):
    # Check restaurant's availability flag
    if not restaurant.get("is_open", False):
        raise HTTPException(
            status_code=400,
            detail="This restaurant is currently closed."
        )

    # Read operating hours
    open_hours = restaurant.get("open_hours")

    if not open_hours:
        raise HTTPException(
            status_code=400,
            detail="Restaurant operating hours are unavailable."
        )

    try:
        start_time, end_time = open_hours.split("-")

        start = datetime.strptime(start_time.strip(), "%H:%M").time()
        end = datetime.strptime(end_time.strip(), "%H:%M").time()

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid restaurant operating hours."
        )

    current_time = datetime.now(
        ZoneInfo("Asia/Kolkata")
    ).time()

    # Normal operating hours
    if start < end:
        available = start <= current_time < end

    # Overnight operating hours, e.g. 18:00-02:00
    else:
        available = current_time >= start or current_time < end

    if not available:
        raise HTTPException(
            status_code=400,
            detail=f"Restaurant is closed. Operating hours: {open_hours}"
        )

    return True