import logging
import smtplib
from datetime import datetime, timezone
from email.message import EmailMessage
from zoneinfo import ZoneInfo

from app.config import settings

log = logging.getLogger("msef.mailer")


def send_email(to: str, subject: str, body: str) -> None:
    """Sends a plain-text email.

    Never raises: if sending fails the problem is logged and the app carries on,
    so a mail outage can't break logging in or answering a request.
    """
    subject = " ".join(subject.split())  # no line breaks allowed in a subject

    if settings.email_backend != "smtp":
        print(
            f"\n===== EMAIL to {to} =====\nSubject: {subject}\n\n{body}\n===== end email =====\n"
        )
        return

    try:
        message = EmailMessage()
        message["From"] = settings.email_from
        message["To"] = to
        message["Subject"] = subject
        message.set_content(body)

        if settings.smtp_port == 465:
            server = smtplib.SMTP_SSL(
                settings.smtp_host, settings.smtp_port, timeout=15
            )
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15)
            server.starttls()
        with server:
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(message)
    except Exception:
        log.exception("Could not send email to %s", to)


def format_when(moment: datetime, tz_name: str | None) -> str:
    """e.g. 'Wednesday, November 18 at 3:30 PM EST'."""
    try:
        tz = ZoneInfo(tz_name) if tz_name else timezone.utc
    except Exception:
        tz = timezone.utc
    local = moment.astimezone(tz)
    hour = local.hour % 12 or 12
    ampm = "AM" if local.hour < 12 else "PM"
    return f"{local.strftime('%A, %B')} {local.day} at {hour}:{local.minute:02d} {ampm} {local.tzname()}"
