from bson import ObjectId
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.database import get_database
from app.security import decode_access_token

_bearer = HTTPBearer(auto_error=False)

def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)):
    if credentials is None:
        raise HTTPException(401, "Bearer token required", headers={"WWW-Authenticate": "Bearer"})
    try:
        payload = decode_access_token(credentials.credentials)
        if not ObjectId.is_valid(payload["sub"]):
            raise ValueError("Bad subject")
    except Exception:
        raise HTTPException(401, "Invalid or expired bearer token",
                            headers={"WWW-Authenticate": "Bearer"})
    user = get_database().users.find_one({"_id": ObjectId(payload["sub"])})
    if not user:
        raise HTTPException(401, "User no longer exists")
    return user
