from datetime import UTC, datetime, timedelta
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
    MeetingReschedule,
    MentorPhoto,
    MentorProfile,
    MentorSchedule,
    StudentProfile,
    User,
)
from app.notify import (
    Parties,
    cancelled_email,
    reschedule_accepted_email,
    reschedule_declined_email,
    reschedule_proposed_email,
)
from app.reminders import REMINDER_WINDOW
from app.routers.availability import (
    SESSION_MINUTES,
    accepted_starts,
    open_slots,
    overlaps,
)
from app.schemas.meetings import (
    AcceptIn,
    CancelIn,
    MentorBrief,
    RequestCreate,
    RequestOut,
    RescheduleAccept,
    RescheduleCreate,
    RescheduleOut,
    StudentBrief,
)

router = APIRouter(prefix="/meeting-requests", tags=["meeting requests"])

DbSession = Annotated[Session, Depends(get_db)]

MAX_PENDING_PER_STUDENT = 5


def utcnow() -> datetime:
    return datetime.now(UTC)


def as_utc(moment: datetime) -> datetime:
    return (
        moment.replace(tzinfo=UTC)
        if moment.tzinfo is None
        else moment.astimezone(UTC)
    )


def clean_text(value: str | None) -> str | None:
    return (value or "").strip() or None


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
        display_role = "coach" if role == "mentor" else role
        raise HTTPException(status_code=403, detail=f"Only {display_role}s can do this")


def party_role(user: User, request: MeetingRequest) -> str:
    """Which side of this request the user is on. Anyone else is told it doesn't exist."""
    if user.id == request.student_id:
        return "student"
    if user.id == request.mentor_id:
        return "mentor"
    raise HTTPException(status_code=404, detail="Request not found")


def lock_request(db: Session, request_id: int) -> MeetingRequest:
    """Loads a request for changing, locking the mentor first and then the request.

    Always locking in this order stops two people changing the same mentor's
    meetings at the same moment from booking clashing times or deadlocking.
    """
    mentor_id = (
        db.query(MeetingRequest.mentor_id)
        .filter(MeetingRequest.id == request_id)
        .scalar()
    )
    if mentor_id is None:
        raise HTTPException(status_code=404, detail="Request not found")
    db.query(User).filter(User.id == mentor_id).with_for_update().first()
    return (
        db.query(MeetingRequest)
        .filter(MeetingRequest.id == request_id)
        .with_for_update()
        .first()
    )


def pending_reschedule(
    db: Session, request: MeetingRequest
) -> MeetingReschedule | None:
    return (
        db.query(MeetingReschedule)
        .filter(
            MeetingReschedule.request_id == request.id,
            MeetingReschedule.status == "pending",
        )
        .with_for_update()
        .first()
    )


# ---- building responses ----


def build_out(
    db: Session, requests: list[MeetingRequest], viewer: User
) -> list[RequestOut]:
    if not requests:
        return []
    request_ids = [r.id for r in requests]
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
    users = {
        member.id: member
        for member in db.query(User)
        .filter(User.id.in_(student_ids | mentor_ids))
        .all()
    }
    photos = dict(
        db.query(MentorPhoto.user_id, MentorPhoto.key)
        .filter(MentorPhoto.user_id.in_(mentor_ids))
        .all()
    )
    reschedules = {
        rs.request_id: rs
        for rs in db.query(MeetingReschedule)
        .filter(
            MeetingReschedule.request_id.in_(request_ids),
            MeetingReschedule.status == "pending",
        )
        .all()
    }

    now = utcnow()
    # meetings each mentor has already accepted, to flag times that are no longer free
    taken: dict[int, list[datetime]] = {}
    rows = (
        db.query(MeetingRequest.mentor_id, MeetingRequest.scheduled_start)
        .filter(
            MeetingRequest.mentor_id.in_(mentor_ids),
            MeetingRequest.status == "accepted",
            MeetingRequest.scheduled_start >= now - timedelta(minutes=SESSION_MINUTES),
        )
        .all()
    )
    for mentor_id, start in rows:
        taken.setdefault(mentor_id, []).append(as_utc(start))

    results = []
    for r in requests:
        proposed = [as_utc(datetime.fromisoformat(t)) for t in r.proposed_times]
        unavailable = []
        if viewer.role == "mentor" and r.status == "pending":
            unavailable = [
                t
                for t in proposed
                if t <= now or overlaps(t, taken.get(r.mentor_id, []))
            ]

        reschedule = None
        rs = reschedules.get(r.id)
        if rs is not None and r.status == "accepted":
            times = [as_utc(datetime.fromisoformat(t)) for t in rs.proposed_times]
            own_start = as_utc(r.scheduled_start) if r.scheduled_start else None
            others = [t for t in taken.get(r.mentor_id, []) if t != own_start]
            reschedule = RescheduleOut(
                proposed_by=rs.proposed_by,
                proposed_times=times,
                unavailable_times=[t for t in times if t <= now or overlaps(t, others)],
                note=rs.note,
                created_at=as_utc(rs.created_at),
            )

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
                cancelled_by=r.cancelled_by,
                cancel_reason=r.cancel_reason,
                cancelled_at=as_utc(r.cancelled_at) if r.cancelled_at else None,
                reschedule=reschedule,
                mentor=MentorBrief(
                    id=r.mentor_id,
                    first_name=mp.first_name if mp else "Former",
                    last_name=mp.last_name if mp else "coach",
                    profession=mp.profession if mp else "Account removed",
                    photo_url=f"/mentor-profile/photo/{photo_key}"
                    if photo_key
                    else None,
                )
                if mp or not users[r.mentor_id].is_active
                else None,
                student=StudentBrief(
                    id=r.student_id,
                    first_name=sp.first_name if sp else "Former",
                    last_name=sp.last_name if sp else "student",
                    school=sp.school if sp else "Account removed",
                    grade=sp.grade if sp else 0,
                    project_title=sp.project_title if sp else "Account removed",
                    project_stage=sp.project_stage if sp else "",
                    support_needs=sp.support_needs if sp else [],
                )
                if sp or not users[r.student_id].is_active
                else None,
            )
        )
    return results


# ---- requesting and answering ----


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
        raise HTTPException(status_code=404, detail="Coach not found")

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
            detail="You already have a pending request with this coach. Wait for their reply first.",
        )
    if len(pending) >= MAX_PENDING_PER_STUDENT:
        raise HTTPException(
            status_code=409,
            detail=f"You can have up to {MAX_PENDING_PER_STUDENT} requests waiting at once.",
        )

    times = sorted({t.astimezone(UTC) for t in data.times})
    now = utcnow()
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
        except Exception:  # noqa: BLE001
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
            status_code=403, detail="Only students and coaches have requests"
        )
    requests = (
        db.query(MeetingRequest)
        .filter(column == user.id)
        .order_by(MeetingRequest.created_at.desc())
        .all()
    )
    return build_out(db, requests, user)


def get_own_pending(db: Session, mentor: User, request_id: int) -> MeetingRequest:
    request = lock_request(db, request_id)
    if request.mentor_id != mentor.id:
        raise HTTPException(status_code=404, detail="Request not found")
    if request.status != "pending":
        raise HTTPException(
            status_code=409, detail="This request is no longer waiting for a reply"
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

    chosen = data.time.astimezone(UTC)
    proposed = [as_utc(datetime.fromisoformat(t)) for t in request.proposed_times]
    if chosen not in proposed:
        raise HTTPException(
            status_code=400, detail="Choose one of the times the student suggested"
        )

    now = utcnow()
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
    if chosen - now < REMINDER_WINDOW:
        request.reminder_sent_for = chosen  # the confirmation email already covers it
    db.commit()
    db.refresh(request)

    student = (
        db.query(StudentProfile)
        .filter(StudentProfile.user_id == request.student_id)
        .first()
    )
    mentor = db.query(MentorProfile).filter(MentorProfile.user_id == user.id).first()
    student_user = db.get(User, request.student_id)
    mentor_name = f"{mentor.first_name} {mentor.last_name}" if mentor else "Your coach"
    background.add_task(
        send_email,
        student_user.email,
        f"Your meeting with {mentor.first_name if mentor else 'your coach'} is confirmed",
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
    request.responded_at = utcnow()
    db.commit()
    db.refresh(request)

    student = (
        db.query(StudentProfile)
        .filter(StudentProfile.user_id == request.student_id)
        .first()
    )
    mentor = db.query(MentorProfile).filter(MentorProfile.user_id == user.id).first()
    student_user = db.get(User, request.student_id)
    mentor_first = mentor.first_name if mentor else "Your coach"
    background.add_task(
        send_email,
        student_user.email,
        f"An update on your request to meet with {mentor_first}",
        f"Hi {student.first_name if student else 'there'},\n\n"
        f"{mentor_first} isn't able to meet at any of the times you suggested. "
        "That's no reflection on your project.\n\n"
        "You can try a different time, or explore other coaches here:\n"
        f"{settings.app_url}/find-mentors\n\n"
        "- MSEF",
    )
    return build_out(db, [request], user)[0]


# ---- cancelling ----


@router.post("/{request_id}/cancel", response_model=RequestOut)
def cancel_request(
    request_id: int,
    data: CancelIn,
    user: CurrentUser,
    db: DbSession,
    background: BackgroundTasks,
):
    """Either person can cancel a confirmed meeting. A student can also withdraw a waiting request."""
    request = lock_request(db, request_id)
    role = party_role(user, request)
    now = utcnow()
    reason = clean_text(data.reason)

    if request.status == "pending":
        if role != "student":
            raise HTTPException(
                status_code=403,
                detail="Decline a waiting request instead of cancelling it",
            )
        request.status = "cancelled"
        request.cancelled_by = "student"
        request.cancel_reason = reason
        request.cancelled_at = now
        db.commit()
        db.refresh(request)
        return build_out(db, [request], user)[0]

    if request.status != "accepted":
        raise HTTPException(status_code=409, detail="This meeting can't be cancelled")
    start = as_utc(request.scheduled_start)
    if start <= now:
        raise HTTPException(status_code=409, detail="This meeting has already started")

    request.status = "cancelled"
    request.cancelled_by = role
    request.cancel_reason = reason
    request.cancelled_at = now
    # a move that was waiting for an answer no longer matters
    db.query(MeetingReschedule).filter(
        MeetingReschedule.request_id == request.id,
        MeetingReschedule.status == "pending",
    ).update({"status": "withdrawn", "responded_at": now}, synchronize_session=False)
    db.commit()
    db.refresh(request)

    background.add_task(
        send_email, *cancelled_email(Parties(db, request), start, role, reason)
    )
    return build_out(db, [request], user)[0]


# ---- rescheduling a confirmed meeting ----


@router.post("/{request_id}/reschedule", response_model=RequestOut)
def propose_reschedule(
    request_id: int,
    data: RescheduleCreate,
    user: CurrentUser,
    db: DbSession,
    background: BackgroundTasks,
):
    """Either person suggests up to 3 new times. The meeting stays put until the other person chooses."""
    request = lock_request(db, request_id)
    role = party_role(user, request)
    if request.status != "accepted":
        raise HTTPException(
            status_code=409, detail="Only confirmed meetings can be rescheduled"
        )
    now = utcnow()
    start = as_utc(request.scheduled_start)
    if start <= now:
        raise HTTPException(status_code=409, detail="This meeting has already started")
    if pending_reschedule(db, request) is not None:
        raise HTTPException(
            status_code=409,
            detail="There's already a reschedule request waiting for a reply",
        )

    link = clean_text(data.meeting_link)
    if link:
        if role != "mentor":
            raise HTTPException(
                status_code=400, detail="Only the coach can change the meeting link"
            )
        link = clean_link(link)

    times = sorted({t.astimezone(UTC) for t in data.times})
    open_starts = {s for s, _ in open_slots(db, request.mentor_id, now)}
    if any(t not in open_starts for t in times):
        raise HTTPException(
            status_code=400,
            detail="One of those times isn't available any more. Please choose again.",
        )

    proposal = MeetingReschedule(
        request_id=request.id,
        proposed_by=role,
        proposed_times=[t.isoformat() for t in times],
        note=clean_text(data.note),
        new_link=link,
    )
    db.add(proposal)
    db.commit()
    db.refresh(request)

    background.add_task(
        send_email,
        *reschedule_proposed_email(
            Parties(db, request), start, role, times, proposal.note
        ),
    )
    return build_out(db, [request], user)[0]


@router.post("/{request_id}/reschedule/accept", response_model=RequestOut)
def accept_reschedule(
    request_id: int,
    data: RescheduleAccept,
    user: CurrentUser,
    db: DbSession,
    background: BackgroundTasks,
):
    """The other person picks one of the suggested times, and the meeting moves."""
    request = lock_request(db, request_id)
    role = party_role(user, request)
    if request.status != "accepted":
        raise HTTPException(
            status_code=409, detail="This meeting is no longer scheduled"
        )
    proposal = pending_reschedule(db, request)
    if proposal is None:
        raise HTTPException(
            status_code=404, detail="There's no reschedule request to answer"
        )
    if proposal.proposed_by == role:
        raise HTTPException(
            status_code=403, detail="You can't answer your own reschedule request"
        )

    now = utcnow()
    old_start = as_utc(request.scheduled_start)
    if old_start <= now:
        raise HTTPException(status_code=409, detail="This meeting has already started")

    chosen = data.time.astimezone(UTC)
    proposed = [as_utc(datetime.fromisoformat(t)) for t in proposal.proposed_times]
    if chosen not in proposed:
        raise HTTPException(status_code=400, detail="Choose one of the suggested times")
    if chosen <= now:
        raise HTTPException(status_code=400, detail="That time has already passed")
    others = [
        t
        for t in accepted_starts(
            db, request.mentor_id, now - timedelta(minutes=SESSION_MINUTES)
        )
        if t != old_start
    ]
    if overlaps(chosen, others):
        raise HTTPException(status_code=409, detail="That time is no longer free")

    new_link = clean_text(data.meeting_link)
    if new_link:
        if role != "mentor":
            raise HTTPException(
                status_code=400, detail="Only the coach can change the meeting link"
            )
        new_link = clean_link(new_link)
    elif proposal.new_link:
        new_link = (
            proposal.new_link
        )  # the mentor suggested this link along with the new times

    request.scheduled_start = chosen
    if new_link:
        request.meeting_link = new_link
    if chosen - now < REMINDER_WINDOW:
        request.reminder_sent_for = chosen  # this email already covers the reminder
    proposal.status = "accepted"
    proposal.chosen_time = chosen
    proposal.responded_at = now
    db.commit()
    db.refresh(request)

    background.add_task(
        send_email,
        *reschedule_accepted_email(
            Parties(db, request), proposal.proposed_by, chosen, request.meeting_link
        ),
    )
    return build_out(db, [request], user)[0]


@router.post("/{request_id}/reschedule/decline", response_model=RequestOut)
def decline_reschedule(
    request_id: int, user: CurrentUser, db: DbSession, background: BackgroundTasks
):
    """The other person says no. The meeting stays at its current time."""
    request = lock_request(db, request_id)
    role = party_role(user, request)
    if request.status != "accepted":
        raise HTTPException(
            status_code=409, detail="This meeting is no longer scheduled"
        )
    proposal = pending_reschedule(db, request)
    if proposal is None:
        raise HTTPException(
            status_code=404, detail="There's no reschedule request to answer"
        )
    if proposal.proposed_by == role:
        raise HTTPException(
            status_code=403, detail="You can't answer your own reschedule request"
        )

    proposal.status = "declined"
    proposal.responded_at = utcnow()
    db.commit()
    db.refresh(request)

    background.add_task(
        send_email,
        *reschedule_declined_email(
            Parties(db, request), proposal.proposed_by, as_utc(request.scheduled_start)
        ),
    )
    return build_out(db, [request], user)[0]


@router.post("/{request_id}/reschedule/withdraw", response_model=RequestOut)
def withdraw_reschedule(request_id: int, user: CurrentUser, db: DbSession):
    """The person who asked takes their request back."""
    request = lock_request(db, request_id)
    role = party_role(user, request)
    proposal = pending_reschedule(db, request)
    if proposal is None:
        raise HTTPException(
            status_code=404, detail="There's no reschedule request to withdraw"
        )
    if proposal.proposed_by != role:
        raise HTTPException(
            status_code=403, detail="Only the person who asked can withdraw it"
        )

    proposal.status = "withdrawn"
    proposal.responded_at = utcnow()
    db.commit()
    db.refresh(request)
    return build_out(db, [request], user)[0]
