from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import (
    auth,
    availability,
    invites,
    meeting_requests,
    mentor,
    mentors,
    profile,
)

app = FastAPI(title="MSEF")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(availability.router)
app.include_router(invites.router)
app.include_router(profile.router)
app.include_router(mentor.router)
app.include_router(mentors.router)
app.include_router(meeting_requests.router)


@app.get("/ping")
def ping():
    return {"message": "pong"}
