import math
from fastapi import HTTPException


AVERAGE_SPEED_KMPH = 25


def calculate_distance_km(lat1, lon1, lat2, lon2):
    """Calculate distance between two coordinates using Haversine formula."""

    earth_radius_km = 6371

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

    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return earth_radius_km * c


def calculate_eta(restaurant, user):
    """Calculate total estimated delivery time."""

    restaurant_lat = restaurant.get("lat")
    restaurant_lng = restaurant.get("lng")

    user_lat = user.get("latitude")
    user_lng = user.get("longitude")

    if None in (restaurant_lat, restaurant_lng, user_lat, user_lng):
        raise HTTPException(
            status_code=400,
            detail="Restaurant or delivery coordinates are missing."
        )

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