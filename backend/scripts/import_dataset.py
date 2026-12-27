import argparse, json
from pathlib import Path
from pymongo import ReplaceOne
from app.database import get_database, ping_database, create_indexes, close_database

def load_json(path):
    if not path.exists():
        raise FileNotFoundError(f"Missing dataset file: {path}")
    with path.open(encoding="utf-8") as f:
        rows = json.load(f)
    if not isinstance(rows, list) or not all(isinstance(x, dict) for x in rows):
        raise ValueError(f"{path.name} must be a JSON array of objects")
    ids = [x.get("id") for x in rows]
    if any(not x for x in ids) or len(ids) != len(set(ids)):
        raise ValueError(f"{path.name} has missing or duplicate IDs")
    return rows

def upsert(collection, rows):
    if rows:
        ops = [ReplaceOne({"id": row["id"]}, row, upsert=True) for row in rows]
        result = collection.bulk_write(ops, ordered=False)
        return result.upserted_count + result.modified_count
    return 0

def main():
    default_dir = Path(__file__).resolve().parents[1] / "data"
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", default=str(default_dir))
    data_dir = Path(parser.parse_args().data_dir)
    restaurants = load_json(data_dir / "restaurants.json")
    dishes = load_json(data_dir / "dishes.json")
    restaurant_ids = {r["id"] for r in restaurants}
    orphan = [d["id"] for d in dishes if d.get("restaurant_id") not in restaurant_ids]
    if orphan:
        raise ValueError(f"Dishes reference unknown restaurants: {orphan[:10]}")
    ping_database()
    create_indexes()
    db = get_database()
    print("Restaurants inserted/updated:", upsert(db.restaurants, restaurants))
    print("Dishes inserted/updated:", upsert(db.dishes, dishes))
    print("Restaurant count:", db.restaurants.count_documents({}))
    print("Dish count:", db.dishes.count_documents({}))
    odd_spice = sorted({d.get("spice_level") for d in dishes
                        if isinstance(d.get("spice_level"), (int, float))
                        and not 1 <= d["spice_level"] <= 5})
    if odd_spice:
        print("WARNING: spice levels outside README's 1-5 range:", odd_spice,
              "(original values retained)")
    close_database()

if __name__ == "__main__":
    main()
