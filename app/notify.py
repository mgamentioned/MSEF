"""Who the people in a meeting are, and the wording of every email about meetings."""
from datetime import datetime

from sqlalchemy.orm import Session

from app.config import settings
from app.mailer import format_when
from app.models import (
    MeetingRequest,
    MentorProfile,
    MentorSchedule,
    StudentProfile,
    User,
)

SESSION_MINUTES = 30


class Parties:
    """The student and mentor on a request, with their names, emails and timezones."""

    def __init__(self, db: Session, request: MeetingRequest):
        self.mentor_id = request.mentor_id
        self.student_user = db.get(User, request.student_id)
        self.mentor_user = db.get(User, request.mentor_id)
        self.student = db.query(StudentProfile).filter(StudentProfile.user_id == request.student_id).first()
        self.mentor = db.query(MentorProfile).filter(MentorProfile.user_id == request.mentor_id).first()
        schedule = db.query(MentorSchedule).filter(MentorSchedule.user_id == request.mentor_id).first()
        self.tz = {"student": request.student_timezone, "mentor": schedule.timezone if schedule else None}

    @property
    def student_first(self) -> str:
        return self.student.first_name if self.student else "there"

    @property
    def student_short(self) -> str:  # "Sam S."
        return f"{self.student.first_name} {self.student.last_name[:1]}." if self.student else "A student"

    @property
    def mentor_first(self) -> str:
        return self.mentor.first_name if self.mentor else "your coach"

    @property
    def mentor_full(self) -> str:
        return f"{self.mentor.first_name} {self.mentor.last_name}" if self.mentor else "Your coach"

    def email(self, role: str) -> str:
        return (self.student_user if role == "student" else self.mentor_user).email

    def first(self, role: str) -> str:
        return self.student_first if role == "student" else self.mentor_first

    def name(self, role: str) -> str:  # how the other person is named in an email
        return self.student_short if role == "student" else self.mentor_full

    def when(self, role: str, moment: datetime) -> str:
        return format_when(moment, self.tz[role])


def other(role: str) -> str:
    return "mentor" if role == "student" else "student"


def _quoted(label: str, text: str | None) -> str:
    return f'{label}: "{text}"\n\n' if text else ""


# Each function below returns (to, subject, body), ready for send_email.


def cancelled_email(p: Parties, start: datetime, by_role: str, reason: str | None):
    to_role = other(by_role)
    if by_role == "student":
        return (
            p.email("mentor"),
            f"{p.student_first} cancelled your meeting",
            f"Hi {p.mentor_first},\n\n"
            f"{p.student_short} cancelled your meeting scheduled for {p.when('mentor', start)}.\n\n"
            + _quoted("Their message", reason)
            + "That time is open again for other students.\n\n- MSEF",
        )
    return (
        p.email("student"),
        f"{p.mentor_first} had to cancel your meeting",
        f"Hi {p.student_first},\n\n"
        f"{p.mentor_full} had to cancel your meeting scheduled for {p.when(to_role, start)}.\n\n"
        + _quoted(f"Message from {p.mentor_first}", reason)
        + "That's no reflection on your project. You can pick another time with "
        f"{p.mentor_first}, or explore other coaches:\n"
        f"{settings.app_url}/find-mentors/{p.mentor_id}\n\n- MSEF",
    )


def reschedule_proposed_email(p: Parties, current: datetime, by_role: str, times: list[datetime], note: str | None):
    to_role = other(by_role)
    lines = "\n".join(f"  - {p.when(to_role, t)}" for t in times)
    where = f"{settings.app_url}/requests" if to_role == "mentor" else settings.app_url
    return (
        p.email(to_role),
        f"{p.first(by_role)} would like to move your meeting",
        f"Hi {p.first(to_role)},\n\n"
        f"{p.name(by_role)} would like to move your meeting.\n\n"
        f"Currently: {p.when(to_role, current)}\n\n"
        f"Suggested new times ({SESSION_MINUTES} minutes each):\n{lines}\n\n"
        + _quoted("Note", note)
        + "Your meeting stays as planned until you choose. Review the request here:\n"
        f"{where}\n\n- MSEF",
    )


def reschedule_accepted_email(p: Parties, proposer: str, new_start: datetime, link: str | None):
    answerer = other(proposer)
    return (
        p.email(proposer),
        "Your meeting has been moved",
        f"Hi {p.first(proposer)},\n\n"
        f"{p.name(answerer)} agreed to move your meeting.\n\n"
        f"New time: {p.when(proposer, new_start)} ({SESSION_MINUTES} minutes)\n"
        + (f"Join here: {link}\n" if link else "")
        + f"\nYou can see it any time at {settings.app_url}\n\n- MSEF",
    )


def reschedule_declined_email(p: Parties, proposer: str, current: datetime):
    answerer = other(proposer)
    return (
        p.email(proposer),
        "About your reschedule request",
        (f"Hi {p.first(proposer)},\n\n"
        f"{p.name(answerer)} can't move your meeting, so it stays at "
        f"{p.when(proposer, current)}.\n\n"
        "If that time no longer works for you, you can cancel the meeting or suggest "
        f"other times from your Meetings page:\n{settings.app_url}\n\n- MSEF"),
    )


def reminder_emails(
    p: Parties, start: datetime, link: str | None, *, one_hour_before: bool = False
):
    join = f"Join here: {link}\n" if link else ""
    timing = "starts in about an hour" if one_hour_before else "is coming up"
    student = (
        p.email("student"),
        f"Reminder: your meeting with {p.mentor_first} {timing}",
        (f"Hi {p.student_first},\n\n"
        f"A reminder: your meeting with {p.mentor_full} {timing}.\n\n"
        f"When: {p.when('student', start)} ({SESSION_MINUTES} minutes)\n{join}\n"
        "Can't make it? You can reschedule or cancel from your Meetings page:\n"
        f"{settings.app_url}\n\n- MSEF"),
    )
    school = f" ({p.student.school}, grade {p.student.grade})" if p.student else ""
    mentor = (
        p.email("mentor"),
        f"Reminder: your meeting with {p.student_first} {timing}",
        (f"Hi {p.mentor_first},\n\n"
        f"A reminder: your meeting with {p.student_short}{school} {timing}.\n\n"
        f"When: {p.when('mentor', start)} ({SESSION_MINUTES} minutes)\n{join}\n"
        "Can't make it? You can reschedule or cancel from your Meetings page:\n"
        f"{settings.app_url}\n\n- MSEF"),
    )
    return [student, mentor]
