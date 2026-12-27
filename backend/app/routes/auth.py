from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError
from app.database import get_database
from app.dependencies import get_current_user
from app.schemas import RegisterRequest, LoginRequest, EvalTokenRequest, ProfileUpdate, TokenResponse, UserPublic
from app.security import hash_password, verify_password, create_access_token

router = APIRouter(prefix="/api", tags=["auth and profiles"])

def to_public(user):
    return UserPublic(id=str(user["_id"]), name=user["name"], email=user["email"],
        diet=user["diet"], allergens=user.get("allergens", []), city=user["city"],
        budget=user.get("budget", 500), address=user.get("address"),
        latitude=user.get("latitude"), longitude=user.get("longitude"))

@router.post("/auth/register", response_model=TokenResponse, status_code=201)
def register(data: RegisterRequest):
    db = get_database()
    doc = data.model_dump(exclude={"password"})
    doc["email"] = data.email.strip().lower()
    doc["allergens"] = sorted({x.strip().lower() for x in data.allergens if x.strip()})
    doc.update(password_hash=hash_password(data.password), role="user")
    try:
        result = db.users.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "Email is already registered")
    user = db.users.find_one({"_id": result.inserted_id})
    return TokenResponse(token=create_access_token(str(result.inserted_id), user["email"]),
                         user=to_public(user))

@router.post("/auth/login", response_model=TokenResponse)
def login(data: LoginRequest):
    email = data.email.strip().lower()
    user = get_database().users.find_one({"email": email})
    if not user or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(401, "Incorrect email or password")
    return TokenResponse(token=create_access_token(str(user["_id"]), email), user=to_public(user))

@router.post("/eval/token")
def eval_token(data: EvalTokenRequest):
    email = f"eval-{uuid4().hex}@twiggy.local"
    doc = data.model_dump()
    doc.update(name="Evaluation User", email=email,
               password_hash=hash_password(uuid4().hex + "Aa9!"), role="evaluation")
    doc["allergens"] = sorted({x.strip().lower() for x in data.allergens if x.strip()})
    result = get_database().users.insert_one(doc)
    return {"token": create_access_token(str(result.inserted_id), email)}

@router.get("/users/me", response_model=UserPublic)
def me(user=Depends(get_current_user)):
    return to_public(user)

@router.patch("/users/me", response_model=UserPublic)
def update_me(data: ProfileUpdate, user=Depends(get_current_user)):
    changes = data.model_dump(exclude_unset=True)
    if "allergens" in changes and changes["allergens"] is not None:
        changes["allergens"] = sorted({x.strip().lower() for x in changes["allergens"] if x.strip()})
    if changes:
        get_database().users.update_one({"_id": user["_id"]}, {"$set": changes})
        user = get_database().users.find_one({"_id": user["_id"]})
    return to_public(user)
