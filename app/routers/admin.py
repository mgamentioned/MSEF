from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.models import (
    MeetingRequest,
    MeetingReschedule,
    MentorPhoto,
    MentorProfile,
    MentorSchedule,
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
            "name": full_name(profile, student.email),
            "email": student.email,
            "school": profile.school if profile else None,
            "grade": profile.grade if profile else None,
            "project_title": profile.project_title if profile else None,
        }

    def mentor_data(mentor_id: int) -> dict:
        mentor, profile = mentors[mentor_id]
        return {
            "id": mentor.id,
            "name": full_name(profile, mentor.email),
            "email": mentor.email,
            "profession": profile.profession if profile else None,
        }

    return {
        "generated_at": now,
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
            if student.id not in upcoming_student_ids
        ],
    }


@router.get("/users")
def list_users(user: CurrentUser, db: DbSession):
    require_admin(user)
    users = (
        db.query(User)
        .filter(User.role.in_(("student", "mentor")))
        .order_by(User.role.asc(), User.created_at.desc())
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
            "name": full_name(
                students.get(member.id) or mentors.get(member.id), member.email
            ),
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
    if member.role not in {"student", "mentor"}:
        raise HTTPException(
            status_code=400, detail="Only student and mentor accounts can be deleted"
        )

    request_filter = or_(
        MeetingRequest.student_id == member.id,
        MeetingRequest.mentor_id == member.id,
    )
    request_ids = [
        request_id
        for (request_id,) in db.query(MeetingRequest.id).filter(request_filter).all()
    ]
    if request_ids:
        db.query(MeetingReschedule).filter(
            MeetingReschedule.request_id.in_(request_ids)
        ).delete(synchronize_session=False)
    db.query(MeetingRequest).filter(request_filter).delete(synchronize_session=False)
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
    db.delete(member)
    db.commit()
    return {"deleted_user_id": user_id}
