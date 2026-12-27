from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import ping_database, create_indexes, close_database
from app.routes.auth import router as auth_router

from app.routes.restaurants import router as restaurants_router
from app.routes.menu import router as menu_router
from app.routes.cart import router as cart_router
from app.routes.orders import router as orders_router
from app.mcp.server import mcp, mcp_app
from app.routes.agent import router as agent_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    ping_database()
    create_indexes()

    async with mcp.session_manager.run():
        yield

    close_database()

app = FastAPI(title="Twiggy Genie Commerce API", version="0.1.0",
              description="Milestone 1: data foundation, auth and profiles.", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://twiggy-genie-gamma-three.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)
app.include_router(auth_router)

app.include_router(restaurants_router)
app.include_router(menu_router)
app.include_router(cart_router)
app.include_router(orders_router)
app.include_router(agent_router)

@app.get("/")
def root():
    return {"service": "Twiggy Genie API", "milestone": 1, "status": "running"}

@app.get("/health")
def health():
    return {"status": "ok"}

app.mount("/mcp", mcp_app)
