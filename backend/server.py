import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List
import uuid
from datetime import datetime


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
from lib.db import client, db, ensure_indexes
from lib.auth import ensure_seed_data
from routers.push import router as push_router
from routers.applications import router as applications_router
from routers.accounts import router as accounts_router
from routers.auth import router as auth_router
from routers.notifications import router as notifications_router
from routers.photos import router as photos_router
from routers.services import requests_router, router as services_router, shared_router
from routers.operator import router as operator_router
from routers.payments import router as payments_router
from routers.superadmin import router as superadmin_router
from routers.whatsapp_webhook import router as whatsapp_router
from routers.routes import router as route_router
from routers.team import router as team_router
from routers.cron import router as cron_router
from routers.staff_alerts import router as staff_alerts_router
from routers.technician import router as technician_router
from routers.tutorial_video import router as tutorial_video_router
from routers.ads import router as ads_router
from routers.business import router as business_router
from routers.wa_admin import router as wa_admin_router
from routers.location import router as location_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


async def _seed() -> None:
    try:
        await ensure_seed_data()
    except Exception as exc:  # never block boot on seeding; the log names what to fix
        logger.error("ensure_seed_data: %s", exc)


# Startup runs before the yield, shutdown after it. Add your own setup/teardown here.
@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.index_task = asyncio.create_task(ensure_indexes())  # background: a big index build must not block boot
    app.state.seed_task = asyncio.create_task(_seed())
    yield
    client.close()


# Create the main app without a prefix
app = FastAPI(lifespan=lifespan)

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")
api_router.include_router(services_router)
api_router.include_router(requests_router)
api_router.include_router(shared_router)
api_router.include_router(photos_router)
api_router.include_router(notifications_router)
api_router.include_router(auth_router)
api_router.include_router(route_router)
api_router.include_router(team_router)
api_router.include_router(cron_router)
api_router.include_router(staff_alerts_router)
api_router.include_router(technician_router)
api_router.include_router(accounts_router)
api_router.include_router(operator_router)
api_router.include_router(payments_router)
api_router.include_router(superadmin_router)
api_router.include_router(tutorial_video_router)
api_router.include_router(ads_router)
api_router.include_router(business_router)
api_router.include_router(wa_admin_router)
api_router.include_router(location_router)
api_router.include_router(whatsapp_router)
api_router.include_router(push_router)
api_router.include_router(applications_router)


# Define Models
class StatusCheck(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class StatusCheckCreate(BaseModel):
    client_name: str

# Add your routes to the router instead of directly to app
@api_router.get("/")
async def root():
    return {"message": "Hello World"}

@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_dict = input.model_dump()
    status_obj = StatusCheck(**status_dict)
    _ = await db.status_checks.insert_one(status_obj.model_dump())
    return status_obj

@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    status_checks = await db.status_checks.find().to_list(1000)
    return [StatusCheck(**status_check) for status_check in status_checks]


app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Keep the /api router mounted last so every endpoint above is reachable.
app.include_router(api_router)
