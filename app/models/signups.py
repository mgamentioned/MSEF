from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.auth import utcnow


class PendingSignup(Base):
    """A student who used an invite link and is waiting for a parent or guardian to approve.

    No account exists until the parent approves. After that, this row stays as the
    record of who gave permission, when, and for which version of the wording.
    """

    __tablename__ = "pending_signups"

    id: Mapped[int] = mapped_column(primary_key=True)
    invite_id: Mapped[int] = mapped_column(ForeignKey("invites.id"), index=True)
    student_email: Mapped[str] = mapped_column(String(255), index=True)
    parent_email: Mapped[str] = mapped_column(String(255), index=True)
    # only a fingerprint of the link's secret is kept, never the secret itself
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    # pending, approved, declined, expired, or replaced (the student asked for a newer email)
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    parent_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    consent_version: Mapped[str | None] = mapped_column(String(20), nullable=True)
