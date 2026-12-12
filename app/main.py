import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.reminders import send_due_reminders
from app.routers import (
    admin,
    auth,
    availability,
    invites,
    meeting_requests,
    mentor,
    mentors,
    profile,
    signups,
)

log = logging.getLogger("msef.reminders")


async def reminder_loop():
    """Every few minutes, email people about meetings that are coming up."""
    while True:
        try:
            await asyncio.to_thread(send_due_reminders)
        except Exception:
            log.exception("Reminder check failed")
        await asyncio.sleep(settings.reminder_check_seconds)


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = asyncio.create_task(reminder_loop()) if settings.reminders_enabled else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="MSEF", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings.cors_origins.split(",")
        if origin.strip()
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(availability.router)
app.include_router(invites.router)
app.include_router(profile.router)
app.include_router(mentor.router)
app.include_router(mentors.router)
app.include_router(meeting_requests.router)
app.include_router(signups.router)


@app.get("/ping")
def ping():
    return {"message": "pong"}
