"""Parent or guardian approval for student sign-ups: settings, helpers, and email wording.

The wording below is a starting point. MSEF should review it and change anything
that doesn't match its own policies. If you change what parents agree to, change
CONSENT_VERSION too, so records show which wording each parent saw.
"""

import hashlib

from app.config import settings

CONSENT_VERSION = "v2"
CONSENT_VALID_DAYS = 7
MAX_CONSENT_EMAILS_PER_DAY = 3  # per student address and per parent address


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def mask_email(email: str) -> str:
    """'jane.doe@gmail.com' -> 'j***@gmail.com'"""
    name, _, domain = email.partition("@")
    return f"{name[:1]}***@{domain}"


# Each function returns (to, subject, body), ready for send_email.


def consent_request_email(parent_email: str, student_email: str, token: str):
    link = f"{settings.app_url}/consent?token={token}"
    return (
        parent_email,
        f"Please review: MSEF account request for {student_email}",
        (
            "Hello,\n\n"
            f"{student_email} was invited by a teacher to join the Massachusetts Science + "
            "Engineering Fair (MSEF) coaching platform, and gave this address as their "
            "parent or guardian's email.\n\n"
            "MSEF connects high school students with adult volunteer coaches for their "
            "science fair projects. We need your permission before an account is created.\n\n"
            "What your student will be able to do:\n"
            "  - Create a profile with their name, school, grade, and science fair project details.\n"
            "  - Browse coach profiles and request 30-minute video meetings.\n"
            "  - Join meetings by video, using a link the coach provides.\n"
            "  - There is no direct messaging between students and coaches on this platform.\n\n"
            "What coaches can see: the name, school, grade, and project details of students "
            "who ask to meet them. Coaches do not see student email addresses until a match has been approved.\n\n"
            f"To read the details and approve or decline, open this link (valid for {CONSENT_VALID_DAYS} days):\n"
            f"{link}\n\n"
            "If you don't recognize this request, you can ignore this email. No account "
            "will be created unless you approve.\n\n"
            "- MSEF"
        ),
    )


def consent_approved_emails(student_email: str, parent_email: str, parent_name: str):
    student = (
        student_email,
        "Your MSEF account is ready",
        "Hi,\n\n"  # noqa: ISC004
        "Your parent or guardian approved your MSEF account, so you can log in now.\n\n"
        f"Go to {settings.app_url}, enter your email, and we'll send you a 6-digit code. "
        "After you log in, you'll set up your profile.\n\n"
        "- MSEF",
    )
    parent = (
        parent_email,
        f"You approved an MSEF account for {student_email}",
        (
            f"Thank you, {parent_name}.\n\n"
            f"You gave permission for {student_email} to use the MSEF coaching platform. "
            "If you have questions about your student's account, please contact the MSEF team.\n\n"
            "- MSEF"
        ),
    )
    return [student, parent]


def consent_declined_email(student_email: str):
    return (
        student_email,
        "About your MSEF account request",
        (
            "Hi,\n\n"
            "We weren't able to set up your MSEF account, because your parent or guardian "
            "didn't approve the request. If you think this was a mistake, please talk with "
            "them or with your teacher.\n\n"
            "- MSEF"
        ),
    )
