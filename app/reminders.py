from datetime import UTC, datetime, timedelta

from sqlalchemy import or_

from app.database import SessionLocal
from app.mailer import send_email
from app.models import MeetingRequest
from app.notify import Parties, reminder_emails

REMINDER_WINDOW = timedelta(hours=24)
HOUR_REMINDER_WINDOW = timedelta(hours=1)


def send_due_reminders(now: datetime | None = None) -> int:
    """Email both participants 24 hours and one hour before accepted meetings.

    Each reminder is sent once per meeting time. A moved meeting gets fresh
    reminders for its new time. Returns the number of reminders sent.
    """
    now = now or datetime.now(UTC)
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
            if start.tzinfo is None:
                start = start.replace(tzinfo=UTC)
            for window, field_name, one_hour_before in (
                (REMINDER_WINDOW, "reminder_sent_for", False),
                (HOUR_REMINDER_WINDOW, "hour_reminder_sent_for", True),
            ):
                if start > now + window:
                    continue

                marker = getattr(MeetingRequest, field_name)
                # Claim each reminder before sending, so app instances do not duplicate it.
                claimed = (
                    db.query(MeetingRequest)
                    .filter(
                        MeetingRequest.id == request_id,
                        MeetingRequest.status == "accepted",
                        or_(marker.is_(None), marker != start),
                    )
                    .update({field_name: start}, synchronize_session=False)
                )
                db.commit()
                if not claimed:
                    continue

                db.refresh(request)
                for message in reminder_emails(
                    Parties(db, request),
                    start,
                    request.meeting_link,
                    one_hour_before=one_hour_before,
                ):
                    send_email(*message)
                sent += 1
    return sent
