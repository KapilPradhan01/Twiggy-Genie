
from datetime import datetime, timezone
from fastapi import HTTPException
from app.database import get_database
from app.services.restaurant_service import validate_restaurant_availability


DIET_RULES = {
    "veg": ["veg"],
    "jain": ["veg"],
    "eggetarian": ["veg", "egg"],
    "nonveg": ["veg", "egg", "nonveg"],
}


def validate_dish_for_user(dish, user):
    diet = user.get("diet", "veg")
    allowed_types = DIET_RULES.get(diet)

    if not allowed_types:
        raise HTTPException(400, "Invalid dietary preference")

    if dish.get("veg_type") not in allowed_types:
        raise HTTPException(400, "Dish does not match your dietary preference")

    if diet == "jain" and not dish.get("jain_friendly", False):
        raise HTTPException(400, "This dish is not Jain-friendly")

    user_allergens = {
        str(item).strip().lower()
        for item in user.get("allergens", [])
    }

    dish_allergens = {
        str(item).strip().lower()
        for item in dish.get("allergens", [])
    }

    matched = user_allergens.intersection(dish_allergens)

    if matched:
        raise HTTPException(
            400,
            f"Dish contains your allergens: {', '.join(sorted(matched))}"
        )


def get_cart_response(cart):
    if not cart:
        return {
            "items": [],
            "item_count": 0,
            "total": 0
        }

    items = cart.get("items", [])

    return {
        "restaurant_id": cart.get("restaurant_id"),
        "restaurant_name": cart.get("restaurant_name"),
        "items": items,
        "item_count": sum(item["quantity"] for item in items),
        "total": sum(item["price"] * item["quantity"] for item in items),
        "updated_at": cart.get("updated_at")
    }


def get_user_cart(user):
    db = get_database()

    cart = db.carts.find_one(
        {"user_id": user["_id"]},
        {"_id": 0}
    )

    return get_cart_response(cart)


def add_to_cart(user, dish_id: str, quantity: int):
    db = get_database()

    if quantity < 1 or quantity > 20:
        raise HTTPException(400, "Quantity must be between 1 and 20")

    dish = db.dishes.find_one({"id": dish_id}, {"_id": 0})

    if not dish:
        raise HTTPException(404, "Dish not found")

    validate_dish_for_user(dish, user)

    restaurant = db.restaurants.find_one(
        {"id": dish["restaurant_id"]},
        {"_id": 0}
    )

    if not restaurant:
        raise HTTPException(404, "Restaurant not found")

    validate_restaurant_availability(restaurant)

    cart = db.carts.find_one({"user_id": user["_id"]})

    if cart and cart.get("restaurant_id") != restaurant["id"]:
        raise HTTPException(
            400,
            "Your cart already contains items from another restaurant. Clear your cart first."
        )

    items = cart.get("items", []) if cart else []

    existing_item = next(
        (item for item in items if item["dish_id"] == dish_id),
        None
    )

    if existing_item:
        existing_item["quantity"] += quantity
        existing_item["price"] = dish["price"]
    else:
        items.append({
            "dish_id": dish["id"],
            "name": dish["name"],
            "price": dish["price"],
            "quantity": quantity
        })

    total = sum(item["price"] * item["quantity"] for item in items)

    budget = user.get("budget")

    if budget is not None and total > budget:
        raise HTTPException(
            400,
            f"Cart total ₹{total} exceeds your budget of ₹{budget}"
        )

    updated_cart = {
        "user_id": user["_id"],
        "restaurant_id": restaurant["id"],
        "restaurant_name": restaurant["name"],
        "items": items,
        "updated_at": datetime.now(timezone.utc)
    }

    db.carts.update_one(
        {"user_id": user["_id"]},
        {"$set": updated_cart},
        upsert=True
    )

    return get_cart_response(updated_cart)


def update_cart_item(user, dish_id: str, quantity: int):
    db = get_database()

    if quantity < 1 or quantity > 20:
        raise HTTPException(400, "Quantity must be between 1 and 20")

    cart = db.carts.find_one({"user_id": user["_id"]})

    if not cart:
        raise HTTPException(404, "Cart is empty")

    items = cart.get("items", [])

    item = next(
        (item for item in items if item["dish_id"] == dish_id),
        None
    )

    if not item:
        raise HTTPException(404, "Item not found in cart")

    dish = db.dishes.find_one({"id": dish_id}, {"_id": 0})

    if not dish:
        raise HTTPException(404, "Dish no longer exists")

    validate_dish_for_user(dish, user)

    item["price"] = dish["price"]
    item["quantity"] = quantity

    total = sum(i["price"] * i["quantity"] for i in items)
    budget = user.get("budget")

    if budget is not None and total > budget:
        raise HTTPException(
            400,
            f"Cart total ₹{total} exceeds your budget of ₹{budget}"
        )

    db.carts.update_one(
        {"user_id": user["_id"]},
        {
            "$set": {
                "items": items,
                "updated_at": datetime.now(timezone.utc)
            }
        }
    )

    return get_cart_response({
        **cart,
        "items": items
    })


def remove_cart_item(user, dish_id: str):
    db = get_database()

    cart = db.carts.find_one({"user_id": user["_id"]})

    if not cart:
        raise HTTPException(404, "Cart is empty")

    items = [
        item for item in cart.get("items", [])
        if item["dish_id"] != dish_id
    ]

    if len(items) == len(cart.get("items", [])):
        raise HTTPException(404, "Item not found in cart")

    if not items:
        db.carts.delete_one({"user_id": user["_id"]})
        return get_cart_response(None)

    db.carts.update_one(
        {"user_id": user["_id"]},
        {
            "$set": {
                "items": items,
                "updated_at": datetime.now(timezone.utc)
            }
        }
    )

    return get_cart_response({
        **cart,
        "items": items
    })

def clear_cart(user):
    db = get_database()

    result = db.carts.delete_one({
        "user_id": user["_id"]
    })

    return {
        "success": True,
        "message": "Your cart has been cleared.",
        "items": [],
        "item_count": 0,
        "total": 0
    }