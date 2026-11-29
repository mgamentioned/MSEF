from datetime import datetime, timedelta, timezone
from typing import Annotated
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.deps import CurrentUser
from app.mailer import format_when, send_email
from app.models import (
    MeetingRequest,
    MentorPhoto,
    MentorProfile,
    MentorSchedule,
    StudentProfile,
    User,
)
from app.routers.availability import (
    SESSION_MINUTES,
    accepted_starts,
    open_slots,
    overlaps,
)
from app.schemas.meetings import (
    AcceptIn,
    MentorBrief,
    RequestCreate,
    RequestOut,
    StudentBrief,
)

router = APIRouter(prefix="/meeting-requests", tags=["meeting requests"])

DbSession = Annotated[Session, Depends(get_db)]

MAX_PENDING_PER_STUDENT = 5


def as_utc(moment: datetime) -> datetime:
    return (
        moment.replace(tzinfo=timezone.utc)
        if moment.tzinfo is None
        else moment.astimezone(timezone.utc)
    )


def clean_link(raw: str) -> str:
    """The mentor can use any video platform, as long as it's a real https link."""
    link = raw.strip()
    parts = urlparse(link)
    host = parts.hostname or ""
    if (
        parts.scheme != "https"
        or "." not in host
        or parts.username
        or parts.password
        or any(ch.isspace() for ch in link)
    ):
        raise HTTPException(
            status_code=400,
            detail="Enter the full meeting link, starting with https://",
        )
    return link


def require_role(user: User, role: str) -> None:
    if user.role != role:
        raise HTTPException(status_code=403, detail=f"Only {role}s can do this")


# ---- building responses ----


def build_out(
    db: Session, requests: list[MeetingRequest], viewer: User
) -> list[RequestOut]:
    if not requests:
        return []
    student_ids = {r.student_id for r in requests}
    mentor_ids = {r.mentor_id for r in requests}
    students = {
        p.user_id: p
        for p in db.query(StudentProfile)
        .filter(StudentProfile.user_id.in_(student_ids))
        .all()
    }
    mentors = {
        p.user_id: p
        for p in db.query(MentorProfile)
        .filter(MentorProfile.user_id.in_(mentor_ids))
        .all()
    }
    photos = dict(
        db.query(MentorPhoto.user_id, MentorPhoto.key)
        .filter(MentorPhoto.user_id.in_(mentor_ids))
        .all()
    )

    now = datetime.now(timezone.utc)
    taken = []
    if viewer.role == "mentor":
        taken = accepted_starts(db, viewer.id, now - timedelta(minutes=SESSION_MINUTES))

    results = []
    for r in requests:
        proposed = [as_utc(datetime.fromisoformat(t)) for t in r.proposed_times]
        unavailable = []
        if viewer.role == "mentor" and r.status == "pending":
            unavailable = [t for t in proposed if t <= now or overlaps(t, taken)]

        sp, mp = students.get(r.student_id), mentors.get(r.mentor_id)
        photo_key = photos.get(r.mentor_id)
        results.append(
            RequestOut(
                id=r.id,
                status=r.status,
                created_at=as_utc(r.created_at),
                responded_at=as_utc(r.responded_at) if r.responded_at else None,
                project_context=r.project_context,
                proposed_times=proposed,
                unavailable_times=unavailable,
                scheduled_start=as_utc(r.scheduled_start)
                if r.scheduled_start
                else None,
                meeting_link=r.meeting_link if r.status == "accepted" else None,
                mentor=MentorBrief(
                    id=r.mentor_id,
                    first_name=mp.first_name,
                    last_name=mp.last_name,
                    profession=mp.profession,
                    photo_url=f"/mentor-profile/photo/{photo_key}"
                    if photo_key
                    else None,
                )
                if mp
                else None,
                student=StudentBrief(
                    id=r.student_id,
                    first_name=sp.first_name,
                    last_name=sp.last_name,
                    school=sp.school,
                    grade=sp.grade,
                    project_title=sp.project_title,
                    project_stage=sp.project_stage,
                    support_needs=sp.support_needs,
                )
                if sp
                else None,
            )
        )
    return results


# ---- endpoints ----


@router.post("", response_model=RequestOut)
def create_request(
    data: RequestCreate, user: CurrentUser, db: DbSession, background: BackgroundTasks
):
    """A student asks one mentor to meet, offering up to 3 times."""
    require_role(user, "student")
    student = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    if student is None:
        raise HTTPException(status_code=400, detail="Please finish your profile first")

    mentor = (
        db.query(MentorProfile)
        .join(User, User.id == MentorProfile.user_id)
        .filter(User.role == "mentor", MentorProfile.user_id == data.mentor_id)
        .first()
    )
    if mentor is None:
        raise HTTPException(status_code=404, detail="Mentor not found")

    pending = (
        db.query(MeetingRequest)
        .filter(
            MeetingRequest.student_id == user.id, MeetingRequest.status == "pending"
        )
        .all()
    )
    if any(r.mentor_id == data.mentor_id for r in pending):
        raise HTTPException(
            status_code=409,
            detail="You already have a pending request with this mentor. Wait for their reply first.",
        )
    if len(pending) >= MAX_PENDING_PER_STUDENT:
        raise HTTPException(
            status_code=409,
            detail=f"You can have up to {MAX_PENDING_PER_STUDENT} requests waiting at once.",
        )

    times = sorted({t.astimezone(timezone.utc) for t in data.times})
    now = datetime.now(timezone.utc)
    open_starts = {start for start, _ in open_slots(db, data.mentor_id, now)}
    if any(t not in open_starts for t in times):
        raise HTTPException(
            status_code=400,
            detail="One of those times isn't available any more. Please choose again.",
        )

    student_tz = None
    if data.timezone:
        try:
            ZoneInfo(data.timezone)
            student_tz = data.timezone
        except Exception:
            student_tz = None

    request = MeetingRequest(
        student_id=user.id,
        mentor_id=data.mentor_id,
        project_context=data.project_context,
        proposed_times=[t.isoformat() for t in times],
        student_timezone=student_tz,
    )
    db.add(request)
    db.commit()
    db.refresh(request)

    # tell the mentor, in their own timezone
    mentor_user = db.get(User, data.mentor_id)
    schedule = (
        db.query(MentorSchedule)
        .filter(MentorSchedule.user_id == data.mentor_id)
        .first()
    )
    tz_name = schedule.timezone if schedule else None
    time_lines = "\n".join(f"  - {format_when(t, tz_name)}" for t in times)
    background.add_task(
        send_email,
        mentor_user.email,
        f"New meeting request from {student.first_name}",
        f"Hi {mentor.first_name},\n\n"
        f"{student.first_name} {student.last_name[:1]}. ({student.school}, grade {student.grade}) "
        f"would like to meet with you about their science fair project, "
        f'"{student.project_title}".\n\n'
        f"They suggested these times ({SESSION_MINUTES} minutes each):\n{time_lines}\n\n"
        "Choose a time and add your meeting link here:\n"
        f"{settings.app_url}/requests\n\n"
        "Thank you for supporting young scientists.\n- MSEF",
    )

    return build_out(db, [request], user)[0]


@router.get("/mine", response_model=list[RequestOut])
def my_requests(user: CurrentUser, db: DbSession):
    """A student's own requests, or the requests sent to a mentor. Newest first."""
    if user.role == "student":
        column = MeetingRequest.student_id
    elif user.role == "mentor":
        column = MeetingRequest.mentor_id
    else:
        raise HTTPException(
            status_code=403, detail="Only students and mentors have requests"
        )
    requests = (
        db.query(MeetingRequest)
        .filter(column == user.id)
        .order_by(MeetingRequest.created_at.desc())
        .all()
    )
    return build_out(db, requests, user)


def get_own_pending(db: Session, mentor: User, request_id: int) -> MeetingRequest:
    # lock this mentor's row so two accepts can't book overlapping times at once
    db.query(User).filter(User.id == mentor.id).with_for_update().first()
    request = (
        db.query(MeetingRequest)
        .filter(MeetingRequest.id == request_id, MeetingRequest.mentor_id == mentor.id)
        .with_for_update()
        .first()
    )
    if request is None:
        raise HTTPException(status_code=404, detail="Request not found")
    if request.status != "pending":
        raise HTTPException(
            status_code=409, detail="This request has already been answered"
        )
    return request


@router.post("/{request_id}/accept", response_model=RequestOut)
def accept_request(
    request_id: int,
    data: AcceptIn,
    user: CurrentUser,
    db: DbSession,
    background: BackgroundTasks,
):
    """The mentor picks one of the student's times and adds a meeting link."""
    require_role(user, "mentor")
    request = get_own_pending(db, user, request_id)

    chosen = data.time.astimezone(timezone.utc)
    proposed = [as_utc(datetime.fromisoformat(t)) for t in request.proposed_times]
    if chosen not in proposed:
        raise HTTPException(
            status_code=400, detail="Choose one of the times the student suggested"
        )

    now = datetime.now(timezone.utc)
    if chosen <= now:
        raise HTTPException(status_code=400, detail="That time has already passed")
    if overlaps(
        chosen, accepted_starts(db, user.id, now - timedelta(minutes=SESSION_MINUTES))
    ):
        raise HTTPException(
            status_code=409, detail="You already have a meeting at that time"
        )

    link = clean_link(data.meeting_link)

    request.status = "accepted"
    request.scheduled_start = chosen
    request.meeting_link = link
    request.responded_at = now
    db.commit()
    db.refresh(request)

    student = (
        db.query(StudentProfile)
        .filter(StudentProfile.user_id == request.student_id)
        .first()
    )
    mentor = db.query(MentorProfile).filter(MentorProfile.user_id == user.id).first()
    student_user = db.get(User, request.student_id)
    mentor_name = f"{mentor.first_name} {mentor.last_name}" if mentor else "Your mentor"
    background.add_task(
        send_email,
        student_user.email,
        f"Your meeting with {mentor.first_name if mentor else 'your mentor'} is confirmed",
        f"Hi {student.first_name if student else 'there'},\n\n"
        f"Good news! {mentor_name} accepted your meeting request.\n\n"
        f"When: {format_when(chosen, request.student_timezone)} ({SESSION_MINUTES} minutes)\n"
        f"Join here: {link}\n\n"
        "A few tips:\n"
        "  - Join a minute or two early.\n"
        "  - Have your project question, and any data or sketches, ready to share.\n\n"
        f"You can see this meeting any time at {settings.app_url}\n\n"
        "- MSEF",
    )
    return build_out(db, [request], user)[0]


@router.post("/{request_id}/decline", response_model=RequestOut)
def decline_request(
    request_id: int, user: CurrentUser, db: DbSession, background: BackgroundTasks
):
    require_role(user, "mentor")
    request = get_own_pending(db, user, request_id)
    request.status = "declined"
    request.responded_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(request)

    student = (
        db.query(StudentProfile)
        .filter(StudentProfile.user_id == request.student_id)
        .first()
    )
    mentor = db.query(MentorProfile).filter(MentorProfile.user_id == user.id).first()
    student_user = db.get(User, request.student_id)
    mentor_first = mentor.first_name if mentor else "Your mentor"
    background.add_task(
        send_email,
        student_user.email,
        f"An update on your request to meet with {mentor_first}",
        f"Hi {student.first_name if student else 'there'},\n\n"
        f"{mentor_first} isn't able to meet at any of the times you suggested. "
        "That's no reflection on your project.\n\n"
        "You can try a different time, or explore other mentors here:\n"
        f"{settings.app_url}/mentors\n\n"
        "- MSEF",
    )
    return build_out(db, [request], user)[0]
