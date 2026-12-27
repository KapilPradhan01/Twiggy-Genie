from typing import Literal
from pydantic import BaseModel, Field

Diet = Literal["veg", "jain", "eggetarian", "nonveg"]

class ProfileFields(BaseModel):
    diet: Diet = "veg"
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(min_length=2, max_length=80)
    budget: int = Field(default=500, ge=0, le=100000)
    address: str | None = Field(default=None, max_length=300)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)

class RegisterRequest(ProfileFields):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)

class LoginRequest(BaseModel):
    email: str
    password: str

class EvalTokenRequest(ProfileFields):
    pass

class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    diet: Diet | None = None
    allergens: list[str] | None = None
    city: str | None = Field(default=None, min_length=2, max_length=80)
    budget: int | None = Field(default=None, ge=0, le=100000)
    address: str | None = Field(default=None, max_length=300)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)

class UserPublic(BaseModel):
    id: str
    name: str
    email: str
    diet: Diet
    allergens: list[str]
    city: str
    budget: int
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None

class TokenResponse(BaseModel):
    token: str
    token_type: str = "bearer"
    user: UserPublic | None = None
