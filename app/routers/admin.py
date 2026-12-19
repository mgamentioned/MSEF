from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.models import (
    Invite,
    LoginCode,
    MeetingRequest,
    MeetingReschedule,
    MentorPhoto,
    MentorProfile,
    MentorSchedule,
    PendingSignup,
    StudentProfile,
    User,
)

router = APIRouter(prefix="/admin", tags=["admin"])

DbSession = Annotated[Session, Depends(get_db)]


def require_admin(user: User) -> None:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Only admins can view this page")


def full_name(profile: StudentProfile | MentorProfile | None, email: str) -> str:
    if profile is None:
        return email
    return f"{profile.first_name} {profile.last_name}"


def as_utc(moment: datetime) -> datetime:
    return (
        moment.replace(tzinfo=UTC)
        if moment.tzinfo is None
        else moment.astimezone(UTC)
    )


def consent_status(signup: PendingSignup, now: datetime) -> str:
    if signup.status == "pending" and as_utc(signup.expires_at) <= now:
        return "expired"
    return signup.status


@router.get("/dashboard")
def dashboard(user: CurrentUser, db: DbSession):
    require_admin(user)
    now = datetime.now(UTC)

    student_rows = (
        db.query(User, StudentProfile)
        .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
        .filter(User.role == "student")
        .order_by(User.created_at.desc())
        .all()
    )
    mentor_rows = (
        db.query(User, MentorProfile)
        .outerjoin(MentorProfile, MentorProfile.user_id == User.id)
        .filter(User.role == "mentor")
        .all()
    )
    students = {student.id: (student, profile) for student, profile in student_rows}
    mentors = {mentor.id: (mentor, profile) for mentor, profile in mentor_rows}

    upcoming = (
        db.query(MeetingRequest)
        .filter(
            MeetingRequest.status == "accepted",
            MeetingRequest.scheduled_start >= now,
        )
        .order_by(MeetingRequest.scheduled_start.asc())
        .all()
    )
    pending = (
        db.query(MeetingRequest)
        .filter(MeetingRequest.status == "pending")
        .order_by(MeetingRequest.created_at.asc())
        .all()
    )
    pending_consents = db.query(PendingSignup).filter(
        PendingSignup.status == "pending"
    ).all()

    upcoming_student_ids = {request.student_id for request in upcoming}
    pending_by_student: dict[int, int] = {}
    for request in pending:
        pending_by_student[request.student_id] = (
            pending_by_student.get(request.student_id, 0) + 1
        )

    def student_data(student_id: int) -> dict:
        student, profile = students[student_id]
        return {
            "id": student.id,
            "name": (
                full_name(profile, student.email)
                if student.is_active
                else "Former student"
            ),
            "email": student.email if student.is_active else None,
            "school": profile.school if profile and student.is_active else None,
            "grade": profile.grade if profile and student.is_active else None,
            "project_title": (
                profile.project_title if profile and student.is_active else None
            ),
        }

    def mentor_data(mentor_id: int) -> dict:
        mentor, profile = mentors[mentor_id]
        return {
            "id": mentor.id,
            "name": (
                full_name(profile, mentor.email)
                if mentor.is_active
                else "Former mentor"
            ),
            "email": mentor.email if mentor.is_active else None,
            "profession": (
                profile.profession if profile and mentor.is_active else None
            ),
        }

    return {
        "generated_at": now,
        "pending_consent_count": sum(
            consent_status(signup, now) == "pending"
            for signup in pending_consents
        ),
        "upcoming_meetings": [
            {
                "id": request.id,
                "scheduled_start": as_utc(request.scheduled_start),
                "student": student_data(request.student_id),
                "mentor": mentor_data(request.mentor_id),
            }
            for request in upcoming
        ],
        "pending_requests": [
            {
                "id": request.id,
                "created_at": as_utc(request.created_at),
                "proposed_time_count": len(request.proposed_times),
                "student": student_data(request.student_id),
                "mentor": mentor_data(request.mentor_id),
            }
            for request in pending
        ],
        "students_awaiting": [
            {
                **student_data(student.id),
                "pending_request_count": pending_by_student.get(student.id, 0),
            }
            for student, _ in student_rows
            if student.is_active and student.id not in upcoming_student_ids
        ],
    }


@router.get("/consent-queue")
def consent_queue(user: CurrentUser, db: DbSession):
    require_admin(user)
    now = datetime.now(UTC)
    signups = (
        db.query(PendingSignup)
        .filter(PendingSignup.status == "pending")
        .order_by(PendingSignup.created_at.asc())
        .all()
    )
    return [
        {
            "id": signup.id,
            "student_email": signup.student_email,
            "parent_email": signup.parent_email,
            "created_at": as_utc(signup.created_at),
            "expires_at": as_utc(signup.expires_at),
            "status": consent_status(signup, now),
        }
        for signup in signups
    ]


@router.get("/meeting-history")
def meeting_history(
    user: CurrentUser,
    db: DbSession,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    require_admin(user)
    query = db.query(MeetingRequest)
    total = query.count()
    requests = (
        query.order_by(
            MeetingRequest.scheduled_start.desc().nullslast(),
            MeetingRequest.created_at.desc(),
        )
        .offset(offset)
        .limit(limit)
        .all()
    )
    if not requests:
        return {"items": [], "total": total, "limit": limit, "offset": offset}

    user_ids = {
        participant_id
        for request in requests
        for participant_id in (request.student_id, request.mentor_id)
    }
    users = {
        member.id: member
        for member in db.query(User).filter(User.id.in_(user_ids)).all()
    }
    students = {
        profile.user_id: profile
        for profile in db.query(StudentProfile)
        .filter(StudentProfile.user_id.in_(user_ids))
        .all()
    }
    mentors = {
        profile.user_id: profile
        for profile in db.query(MentorProfile)
        .filter(MentorProfile.user_id.in_(user_ids))
        .all()
    }

    def participant(user_id: int, role: str) -> dict:
        member = users[user_id]
        profile = (students if role == "student" else mentors).get(user_id)
        return {
            "name": (
                f"Former {role}"
                if not member.is_active
                else full_name(profile, member.email)
            ),
            "email": member.email if member.is_active else None,
        }

    return {
        "items": [
            {
                "id": request.id,
                "status": request.status,
                "date": as_utc(request.scheduled_start or request.created_at),
                "student": participant(request.student_id, "student"),
                "mentor": participant(request.mentor_id, "mentor"),
            }
            for request in requests
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/users")
def list_users(user: CurrentUser, db: DbSession):
    require_admin(user)
    users = (
        db.query(User)
        .filter(
            User.role.in_(("admin", "student", "mentor")),
            or_(User.is_active.is_(True), User.role == "admin"),
        )
        .order_by(User.role.asc(), User.is_active.desc(), User.created_at.desc())
        .all()
    )
    user_ids = [member.id for member in users]
    students = {
        profile.user_id: profile
        for profile in db.query(StudentProfile)
        .filter(StudentProfile.user_id.in_(user_ids))
        .all()
    } if user_ids else {}
    mentors = {
        profile.user_id: profile
        for profile in db.query(MentorProfile)
        .filter(MentorProfile.user_id.in_(user_ids))
        .all()
    } if user_ids else {}

    return [
        {
            "id": member.id,
            "email": member.email,
            "role": member.role,
            "is_active": member.is_active,
            "name": (
                member.email
                if member.role == "admin"
                else full_name(
                    students.get(member.id) or mentors.get(member.id), member.email
                )
            ),
            "is_self": member.id == user.id,
            "school": students[member.id].school if member.id in students else None,
            "grade": students[member.id].grade if member.id in students else None,
            "project_title": (
                students[member.id].project_title
                if member.id in students
                else None
            ),
            "profession": (
                mentors[member.id].profession if member.id in mentors else None
            ),
        }
        for member in users
    ]


@router.delete("/users/{user_id}")
def delete_user(user_id: int, user: CurrentUser, db: DbSession):
    require_admin(user)
    member = db.get(User, user_id)
    if member is None:
        raise HTTPException(status_code=404, detail="User not found")
    if not member.is_active:
        raise HTTPException(status_code=404, detail="User not found")
    if member.role == "admin":
        if member.id == user.id:
            raise HTTPException(
                status_code=409,
                detail="You can't revoke your own admin access. Ask another admin to do it.",
            )
        active_admins = (
            db.query(User)
            .filter(User.role == "admin", User.is_active.is_(True))
            .with_for_update()
            .all()
        )
        if len(active_admins) <= 1:
            raise HTTPException(
                status_code=409,
                detail="The last active admin can't be deactivated.",
            )
    elif member.role not in {"student", "mentor"}:
        raise HTTPException(
            status_code=400, detail="Only student and mentor accounts can be deleted"
        )

    original_email = member.email
    if member.role != "admin":
        member.email = f"removed-{member.id}@deleted.invalid"
    member.is_active = False
    now = datetime.now(UTC)
    if member.role in {"student", "mentor"}:
        related_requests = (
            db.query(MeetingRequest)
            .filter(
                or_(
                    MeetingRequest.student_id == member.id,
                    MeetingRequest.mentor_id == member.id,
                )
            )
            .all()
        )
        for request in related_requests:
            scheduled_start = (
                as_utc(request.scheduled_start) if request.scheduled_start else None
            )
            if request.status == "pending" or (
                request.status == "accepted"
                and scheduled_start
                and scheduled_start >= now
            ):
                request.status = "cancelled"
                request.cancelled_by = "admin"
                request.cancel_reason = "Account deactivated by an administrator."
                request.cancelled_at = now
            db.query(MeetingReschedule).filter(
                MeetingReschedule.request_id == request.id,
                MeetingReschedule.status == "pending",
            ).update(
                {"status": "withdrawn", "responded_at": now},
                synchronize_session=False,
            )
    db.query(LoginCode).filter(LoginCode.email == original_email).delete(
        synchronize_session=False
    )
    if member.role == "admin":
        db.query(Invite).filter(
            Invite.created_by_id == member.id,
            or_(Invite.max_uses.is_(None), Invite.use_count < Invite.max_uses),
        ).update(
            {Invite.max_uses: Invite.use_count},
            synchronize_session=False,
        )
    else:
        db.query(StudentProfile).filter(StudentProfile.user_id == member.id).delete(
            synchronize_session=False
        )
        db.query(MentorProfile).filter(MentorProfile.user_id == member.id).delete(
            synchronize_session=False
        )
        db.query(MentorPhoto).filter(MentorPhoto.user_id == member.id).delete(
            synchronize_session=False
        )
        db.query(MentorSchedule).filter(MentorSchedule.user_id == member.id).delete(
            synchronize_session=False
        )
    db.commit()
    return {"deactivated_user_id": user_id, "meeting_history_preserved": True}
