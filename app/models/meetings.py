from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.auth import utcnow


class MeetingRequest(Base):
    __tablename__ = "meeting_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    mentor_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    # pending, accepted or declined
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    project_context: Mapped[str] = mapped_column(Text)
    # up to 3 start times, as UTC text like "2026-11-18T20:30:00+00:00"
    proposed_times: Mapped[list[str]] = mapped_column(JSON)
    student_timezone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # filled in when the mentor accepts
    scheduled_start: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    meeting_link: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow
    )
    responded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
