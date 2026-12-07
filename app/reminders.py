from datetime import datetime, timedelta, timezone

from sqlalchemy import or_

from app.database import SessionLocal
from app.mailer import send_email
from app.models import MeetingRequest
from app.notify import Parties, reminder_emails

REMINDER_WINDOW = timedelta(hours=24)


def send_due_reminders(now: datetime | None = None) -> int:
    """Emails both people about meetings starting within the next 24 hours.

    Each meeting time is reminded once. A meeting that is moved gets a fresh
    reminder for its new time. Returns how many meetings were reminded.
    """
    now = now or datetime.now(timezone.utc)
    sent = 0
    with SessionLocal() as db:
        due_ids = [
            row[0]
            for row in db.query(MeetingRequest.id)
            .filter(
                MeetingRequest.status == "accepted",
                MeetingRequest.scheduled_start > now,
                MeetingRequest.scheduled_start <= now + REMINDER_WINDOW,
            )
            .all()
        ]
        for request_id in due_ids:
            request = db.get(MeetingRequest, request_id)
            start = request.scheduled_start
            # claim it before sending, so two copies of the app can't both send
            claimed = (
                db.query(MeetingRequest)
                .filter(
                    MeetingRequest.id == request_id,
                    MeetingRequest.status == "accepted",
                    or_(
                        MeetingRequest.reminder_sent_for.is_(None),
                        MeetingRequest.reminder_sent_for != start,
                    ),
                )
                .update({"reminder_sent_for": start}, synchronize_session=False)
            )
            db.commit()
            if not claimed:
                continue
            db.refresh(request)
            if start.tzinfo is None:
                start = start.replace(tzinfo=timezone.utc)
            for message in reminder_emails(
                Parties(db, request), start, request.meeting_link
            ):
                send_email(*message)
            sent += 1
    return sent
