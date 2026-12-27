
from app.database import get_client, get_database, close_database

try:
    # Test MongoDB Atlas connection
    client = get_client()
    client.admin.command("ping")

    print("Successfully connected to MongoDB Atlas!")

    # Access database
    db = get_database()

    print(f"Database name: {db.name}")

    # Display existing collections
    collections = db.list_collection_names()
    print("Existing collections:", collections)

except Exception as e:
    print("MongoDB connection failed!")
    print(f"Error: {e}")

finally:
    close_database()
