import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.staticfiles import StaticFiles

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

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
FRONTEND_ROUTES = {
    "",
    "admin",
    "admin/consent",
    "admin/members",
    "availability",
    "consent",
    "find-mentors",
    "invite-links",
    "join",
    "profile",
    "requests",
    "teacher/students",
}
API_PREFIXES = {
    "admin",
    "auth",
    "availability",
    "invites",
    "meeting-requests",
    "mentor-profile",
    "mentors",
    "ping",
    "profile",
    "signups",
}


class FrontendStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope: dict):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            route = path.replace("\\", "/").strip("/")
            if exc.status_code != 404 or Path(route).suffix:
                raise
            if route not in FRONTEND_ROUTES and not route.startswith("find-mentors/"):
                first_segment = route.split("/", 1)[0]
                if first_segment in API_PREFIXES or first_segment == "assets":
                    raise
            return await super().get_response("index.html", scope)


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


if (FRONTEND_DIST / "index.html").is_file():
    app.mount(
        "/",
        FrontendStaticFiles(directory=str(FRONTEND_DIST), html=True),
        name="frontend",
    )
