import certifi
from pymongo import MongoClient, ASCENDING, TEXT
from app.config import get_settings

_client = None

def get_client():
    global _client
    if _client is None:
        _client = MongoClient(
    get_settings().mongodb_uri,
    serverSelectionTimeoutMS=8000,
    appname="twiggy-genie",
    tlsCAFile=certifi.where()
)
    return _client

def get_database():
    return get_client()[get_settings().database_name]

def ping_database():
    get_client().admin.command("ping")

def create_indexes():
    db = get_database()
    db.users.create_index([("email", ASCENDING)], unique=True)
    db.users.create_index([("city", ASCENDING)])
    db.restaurants.create_index([("id", ASCENDING)], unique=True)
    db.restaurants.create_index([("city", ASCENDING), ("is_open", ASCENDING)])
    db.dishes.create_index([("id", ASCENDING)], unique=True)
    db.dishes.create_index([("restaurant_id", ASCENDING)])
    db.dishes.create_index([("name", TEXT)])

    db.carts.create_index([("user_id", ASCENDING)], unique=True)
    db.confirmations.create_index([("confirmation_id", ASCENDING)],unique=True)
    db.confirmations.create_index([("user_id", ASCENDING), ("status", ASCENDING)])
    db.confirmations.create_index([("expires_at", ASCENDING)],expireAfterSeconds=0)
    db.orders.create_index([("order_id", ASCENDING)], unique=True)
    db.orders.create_index([("confirmation_id", ASCENDING)], unique=True)
    db.orders.create_index([("user_id", ASCENDING)])

def close_database():
    global _client
    if _client is not None:
        _client.close()
        _client = None
