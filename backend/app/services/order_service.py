
import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.database import get_database
from app.services.cart_service import validate_dish_for_user
from app.services.restaurant_service import validate_restaurant_availability

from bson import ObjectId
from app.services.eta_service import calculate_eta


def create_cart_hash(cart):
    """Create a stable hash of the exact cart contents."""
    snapshot = {
        "restaurant_id": cart["restaurant_id"],
        "items": sorted(
            [
                {
                    "dish_id": item["dish_id"],
                    "quantity": item["quantity"],
                    "price": item["price"],
                }
                for item in cart.get("items", [])
            ],
            key=lambda item: item["dish_id"]
        )
    }

    encoded = json.dumps(
        snapshot,
        sort_keys=True,
        separators=(",", ":")
    ).encode("utf-8")

    return hashlib.sha256(encoded).hexdigest()


def preview_order(user):
    db = get_database()

    cart = db.carts.find_one({"user_id": user["_id"]})

    if not cart or not cart.get("items"):
        raise HTTPException(400, "Your cart is empty")

    restaurant = db.restaurants.find_one(
        {"id": cart["restaurant_id"]},
        {"_id": 0}
    )

    if not restaurant:
        raise HTTPException(404, "Restaurant not found")

    validate_restaurant_availability(restaurant)

    # Revalidate every dish against current database data and user profile.
    verified_items = []
    total = 0

    for item in cart["items"]:
        dish = db.dishes.find_one(
            {"id": item["dish_id"]},
            {"_id": 0}
        )

        if not dish:
            raise HTTPException(
                400,
                f"Dish {item['dish_id']} is no longer available"
            )

        if dish["restaurant_id"] != restaurant["id"]:
            raise HTTPException(400, "Invalid restaurant/cart combination")

        validate_dish_for_user(dish, user)

        quantity = item["quantity"]
        price = dish["price"]

        verified_items.append({
            "dish_id": dish["id"],
            "name": dish["name"],
            "price": price,
            "quantity": quantity,
            "subtotal": price * quantity,
            "prep_minutes": dish.get("prep_minutes", 0)
        })

        total += price * quantity

    total_prep_minutes = sum(
    item["prep_minutes"] * item["quantity"]
    for item in verified_items
    )

    budget = user.get("budget")

    if budget is not None and total > budget:
        raise HTTPException(
            400,
            f"Order total ₹{total} exceeds your budget of ₹{budget}"
        )

    # The ₹2,000 confirmation threshold is enforced by the backend.
    # Preview always requires explicit user approval before placement.
    confirmation_id = secrets.token_urlsafe(32)

    # Build a snapshot using the verified current prices.
    verified_cart = {
        "restaurant_id": restaurant["id"],
        "items": [
            {
                "dish_id": item["dish_id"],
                "quantity": item["quantity"],
                "price": item["price"]
            }
            for item in verified_items
        ]
    }

    cart_hash = create_cart_hash(verified_cart)

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=10)

    eta = calculate_eta(restaurant, user)
    eta["prep_minutes"] = total_prep_minutes
    eta["total_eta_minutes"] = (
        eta["travel_minutes"] + total_prep_minutes
    )

    db.confirmations.insert_one({
        "confirmation_id": confirmation_id,
        "user_id": user["_id"],
        "cart_hash": cart_hash,
        "restaurant_id": restaurant["id"],
        "items": verified_items,
        "total": total,
        "eta": eta,
        "status": "PENDING",
        "created_at": now,
        "expires_at": expires_at
    })

    return {
        "confirmation_id": confirmation_id,
        "status": "AWAITING_USER_CONFIRMATION",
        "restaurant": restaurant["name"],
        "items": verified_items,
        "total": total,
        "currency": "INR",
        "eta": eta,
        "expires_at": expires_at,
        "message": "Please review your order and explicitly confirm before placing it."
    }


def place_order(user, confirmation_id: str, high_value_acknowledged: bool = False):
    db = get_database()
    now = datetime.now(timezone.utc)

    # Find a confirmation belonging to this user.
    confirmation = db.confirmations.find_one({
        "confirmation_id": confirmation_id,
        "user_id": user["_id"],
        "status": "PENDING",
        "expires_at": {"$gt": now}
    })

    if not confirmation:
        raise HTTPException(
            400,
            "Invalid, expired, or already-used confirmation ID"
        )

    # Additional acknowledgement for high-value orders.
    if confirmation["total"] > 2000 and not high_value_acknowledged:
        raise HTTPException(
            400,
            "Order exceeds ₹2,000. Explicit additional acknowledgement is required."
        )

    cart = db.carts.find_one({"user_id": user["_id"]})

    if not cart or not cart.get("items"):
        raise HTTPException(400, "Your cart is empty")

    # Check that the cart is exactly the one that was previewed.
    current_hash = create_cart_hash(cart)

    if current_hash != confirmation["cart_hash"]:
        raise HTTPException(
            400,
            "Cart has changed since preview. Please preview your order again."
        )

    restaurant = db.restaurants.find_one(
        {"id": confirmation["restaurant_id"]},
        {"_id": 0}
    )

    if not restaurant:
      raise HTTPException(400, "Restaurant is no longer available")

    validate_restaurant_availability(restaurant)

    # Revalidate dishes and prices before accepting the order.
    verified_items = []
    total = 0

    for item in confirmation["items"]:
        dish = db.dishes.find_one(
            {"id": item["dish_id"]},
            {"_id": 0}
        )

        if not dish or dish["restaurant_id"] != restaurant["id"]:
            raise HTTPException(400, "A dish is no longer available")

        validate_dish_for_user(dish, user)

        if dish["price"] != item["price"]:
            raise HTTPException(
                400,
                "A dish price has changed. Please preview your order again."
            )

        verified_items.append(item)
        total += dish["price"] * item["quantity"]

    budget = user.get("budget")

    if budget is not None and total > budget:
        raise HTTPException(400, "Order exceeds your budget")

    if total != confirmation["total"]:
        raise HTTPException(400, "Order total has changed")

    # Claim the confirmation atomically so it cannot be used twice.
    claimed = db.confirmations.find_one_and_update(
        {
            "_id": confirmation["_id"],
            "status": "PENDING",
            "expires_at": {"$gt": now}
        },
        {
            "$set": {
                "status": "PROCESSING",
                "processing_at": now
            }
        }
    )

    if not claimed:
        raise HTTPException(
            400,
            "Confirmation has already been used or expired"
        )

    order_id = "ORD-" + secrets.token_hex(6).upper()

    order = {
        "order_id": order_id,
        "confirmation_id": confirmation_id,
        "user_id": user["_id"],
        "restaurant_id": restaurant["id"],
        "restaurant_name": restaurant["name"],
        "items": verified_items,
        "total": total,
        "currency": "INR",
        "status": "PLACED",
        "created_at": now,
        "updated_at": now
    }

    try:
        db.orders.insert_one(order)

        db.confirmations.update_one(
            {"_id": confirmation["_id"], "status": "PROCESSING"},
            {"$set": {"status": "USED", "used_at": now}}
        )

        db.carts.delete_one({"user_id": user["_id"]})

    except Exception:
        # Allow retry if order creation failed before an order was saved.
        db.confirmations.update_one(
            {"_id": confirmation["_id"], "status": "PROCESSING"},
            {"$set": {"status": "PENDING"}}
        )
        raise

    return {
        "order_id": order_id,
        "status": "PLACED",
        "restaurant": restaurant["name"],
        "items": verified_items,
        "total": total,
        "currency": "INR",
        "message": "Your order has been placed successfully."
    }


ORDER_STATUSES = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED"
]



def get_order_history(user):
    db = get_database()

    orders = list(
        db.orders.find(
            {"user_id": user["_id"]},
            {"_id": 0, "user_id": 0}
        ).sort("created_at", -1)
    )

    return {
        "total": len(orders),
        "orders": orders
    }




def track_order(user, order_id: str):
    db = get_database()

    order = db.orders.find_one(
        {
            "order_id": order_id,
            "user_id": user["_id"]
        },
        {"_id": 0, "user_id": 0}
    )

    if not order:
        raise HTTPException(404, "Order not found")
    return order
    




def cancel_order(user, order_id: str):
    db = get_database()

    order = db.orders.find_one({
        "order_id": order_id,
        "user_id": user["_id"]
    })

    if not order:
        raise HTTPException(404, "Order not found")

    if order["status"] not in ["PLACED", "ACCEPTED"]:
        raise HTTPException(
            400,
            f"Order cannot be cancelled at status {order['status']}"
        )

    now = datetime.now(timezone.utc)

    result = db.orders.update_one(
        {
            "_id": order["_id"],
            "status": {"$in": ["PLACED", "ACCEPTED"]}
        },
        {
            "$set": {
                "status": "CANCELLED",
                "updated_at": now,
                "cancelled_at": now
            }
        }
    )

    if result.modified_count == 0:
        raise HTTPException(
            400,
            "Order status changed. Cancellation is not possible."
        )

    return {
        "order_id": order_id,
        "status": "CANCELLED",
        "message": "Your order has been cancelled."
    }


def simulate_order_status(user, order_id: str):
    db = get_database()

    order = db.orders.find_one({
        "order_id": order_id,
        "user_id": user["_id"]
    })

    if not order:
        raise HTTPException(404, "Order not found")

    current_status = order["status"]

    if current_status in ["DELIVERED", "CANCELLED"]:
        raise HTTPException(
            400,
            f"Order is already {current_status}"
        )

    current_index = ORDER_STATUSES.index(current_status)
    next_status = ORDER_STATUSES[current_index + 1]

    now = datetime.now(timezone.utc)

    db.orders.update_one(
        {"_id": order["_id"], "status": current_status},
        {
            "$set": {
                "status": next_status,
                "updated_at": now
            }
        }
    )

    return {
        "order_id": order_id,
        "previous_status": current_status,
        "current_status": next_status,
        "updated_at": now,
        "message": f"Order status updated to {next_status}"
    }


