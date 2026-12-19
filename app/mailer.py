import base64
import binascii
import logging
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import msal
import requests

from app.config import settings

log = logging.getLogger("msef.mailer")

GRAPH_SCOPE = ["https://graph.microsoft.com/.default"]
_msal_app = None


def _load_private_key() -> str:
    encoded_key = settings.graph_cert_private_key_b64.strip()
    if encoded_key:
        try:
            return base64.b64decode(encoded_key, validate=True).decode("utf-8")
        except (binascii.Error, UnicodeDecodeError) as exc:
            raise ValueError(
                "GRAPH_CERT_PRIVATE_KEY_B64 must be valid base64-encoded UTF-8 PEM data"
            ) from exc

    if not settings.graph_cert_path:
        raise RuntimeError(
            "Set GRAPH_CERT_PRIVATE_KEY_B64 or GRAPH_CERT_PATH to configure Graph email"
        )
    with open(settings.graph_cert_path, encoding="utf-8") as key_file:
        return key_file.read()


def _get_msal_app() -> msal.ConfidentialClientApplication:
    global _msal_app
    if _msal_app is None:
        _msal_app = msal.ConfidentialClientApplication(
            settings.graph_client_id,
            authority=f"https://login.microsoftonline.com/{settings.graph_tenant_id}",
            client_credential={
                "private_key": _load_private_key(),
                "thumbprint": settings.graph_cert_thumbprint,
            },
        )
    return _msal_app


def _get_token() -> str:
    app = _get_msal_app()
    result = app.acquire_token_silent(GRAPH_SCOPE, account=None)
    if not result:
        result = app.acquire_token_for_client(scopes=GRAPH_SCOPE)
    if "access_token" not in result:
        raise RuntimeError(result.get("error_description") or result.get("error"))

    return result["access_token"]


def send_email(to: str, subject: str, body: str) -> None:
    """Sends a plain-text email via Microsoft Graph.

    Never raises: if sending fails the problem is logged and the app carries on,
    so a mail outage can't break logging in or answering a request.
    """
    subject = " ".join(subject.split())  # no line breaks allowed in a subject

    if settings.email_backend != "graph":
        print(
            f"\n===== EMAIL to {to} =====\nSubject: {subject}\n\n{body}\n===== end email =====\n"
        )
        return

    try:
        url = f"https://graph.microsoft.com/v1.0/users/{settings.graph_sender}/sendMail"
        payload = {
            "message": {
                "subject": subject,
                "body": {"contentType": "Text", "content": body},
                "toRecipients": [{"emailAddress": {"address": to}}],
            },
            "saveToSentItems": True,
        }
        resp = requests.post(
            url,
            json=payload,
            headers={"Authorization": f"Bearer {_get_token()}"},
            timeout=15,
        )
        if resp.status_code >= 400:
            log.error(
                "Graph sendMail failed %s: %s", resp.status_code, resp.text
            )  # Graph returns 202 Accepted with no body on success
    except Exception:

        log.exception("Could not send email to %s", to)


def format_when(moment: datetime, tz_name: str | None) -> str:
    """e.g. 'Wednesday, November 18 at 3:30 PM EST'."""
    try:
        tz = ZoneInfo(tz_name) if tz_name else UTC
    except Exception:  # noqa: BLE001
        tz = UTC
    local = moment.astimezone(tz)
    hour = local.hour % 12 or 12
    ampm = "AM" if local.hour < 12 else "PM"
    return f"{local.strftime('%A, %B')} {local.day} at {hour}:{local.minute:02d} {ampm} {local.tzname()}"
