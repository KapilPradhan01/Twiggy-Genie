
import math
from fastapi import HTTPException

AVERAGE_SPEED_KMPH = 25
EARTH_RADIUS_KM = 6371


def get_coordinate(value, field_name):
    """Convert a coordinate to a valid float."""

    if value is None or value == "":
        raise HTTPException(
            status_code=400,
            detail=f"Missing {field_name}. Please update your delivery location."
        )

    try:
        coordinate = float(value)
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid {field_name} coordinate."
        )

    if not math.isfinite(coordinate):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid {field_name} coordinate."
        )

    return coordinate


def calculate_distance_km(lat1, lon1, lat2, lon2):
    """Calculate distance using the Haversine formula."""

    lat1, lon1, lat2, lon2 = map(
        math.radians,
        [lat1, lon1, lat2, lon2]
    )

    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(dlon / 2) ** 2
    )

    # Protect against floating-point rounding errors.
    a = max(0.0, min(1.0, a))

    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return EARTH_RADIUS_KM * c


def calculate_eta(restaurant, user):
    """Calculate estimated delivery time."""

    # Restaurant coordinates
    restaurant_lat = get_coordinate(
        restaurant.get("lat"),
        "Restaurant latitude"
    )

    restaurant_lng = get_coordinate(
        restaurant.get("lng"),
        "Restaurant longitude"
    )

    # User delivery coordinates
    user_lat = get_coordinate(
        user.get("latitude", user.get("lat")),
        "Delivery latitude"
    )

    user_lng = get_coordinate(
        user.get("longitude", user.get("lng")),
        "Delivery longitude"
    )

    # Validate coordinate ranges
    if not -90 <= restaurant_lat <= 90:
        raise HTTPException(400, "Invalid restaurant latitude.")

    if not -180 <= restaurant_lng <= 180:
        raise HTTPException(400, "Invalid restaurant longitude.")

    if not -90 <= user_lat <= 90:
        raise HTTPException(400, "Invalid delivery latitude.")

    if not -180 <= user_lng <= 180:
        raise HTTPException(400, "Invalid delivery longitude.")

    distance = calculate_distance_km(
        restaurant_lat,
        restaurant_lng,
        user_lat,
        user_lng
    )

    travel_minutes = (distance / AVERAGE_SPEED_KMPH) * 60

    return {
        "distance_km": round(distance, 2),
        "travel_minutes": round(travel_minutes),
        "prep_minutes": 0,
        "total_eta_minutes": round(travel_minutes)
    }
