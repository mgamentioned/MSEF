import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.consent import (
    CONSENT_VALID_DAYS,
    MAX_CONSENT_EMAILS_PER_DAY,
    consent_request_email,
    hash_token,
    mask_email,
)
from app.database import get_db
from app.deps import CurrentUser
from app.mailer import send_email
from app.models import Invite, PendingSignup, User
from app.schemas.invites import (
    InviteCreate,
    InviteInfo,
    InviteOut,
    JoinIn,
    JoinOut,
)

router = APIRouter(prefix="/invites", tags=["invites"])

DbSession = Annotated[Session, Depends(get_db)]

# which roles each kind of user is allowed to invite
INVITE_ROLES_FOR = {
    "admin": {"teacher", "mentor"},
    "teacher": {"student"},
}

# these links can only be used once
SINGLE_USE_ROLES = {"teacher", "mentor"}


def invite_is_usable(invite: Invite | None) -> bool:
    if invite is None or invite.role == "admin":
        return False
    if invite.expires_at <= datetime.now(UTC):
        return False
    return not (invite.max_uses is not None and invite.use_count >= invite.max_uses)


@router.post("", response_model=InviteOut)
def create_invite(data: InviteCreate, user: CurrentUser, db: DbSession):
    allowed = INVITE_ROLES_FOR.get(user.role)
    if not allowed:
        raise HTTPException(status_code=403, detail="You can't create invites")

    if data.role is None:
        # teachers only have one choice, so it's the default for them
        if len(allowed) > 1:
            raise HTTPException(
                status_code=422,
                detail="Choose a role: " + " or ".join(sorted(allowed)),
            )
        role = next(iter(allowed))
    else:
        role = data.role
        if role not in allowed:
            raise HTTPException(status_code=403, detail=f"You can't invite a {role}")

    max_uses = 1 if role in SINGLE_USE_ROLES else data.max_uses

    invite = Invite(
        token=secrets.token_urlsafe(32),
        role=role,
        created_by_id=user.id,
        expires_at=datetime.now(UTC) + timedelta(days=data.expires_in_days),
        max_uses=max_uses,
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)
    return invite


@router.get("", response_model=list[InviteOut])
def my_invites(user: CurrentUser, db: DbSession):
    """The invites the logged-in user created, newest first."""
    return (
        db.query(Invite)
        .filter(Invite.created_by_id == user.id, Invite.role != "admin")
        .order_by(Invite.created_at.desc())
        .all()
    )


@router.get("/students")
def my_joined_students(user: CurrentUser, db: DbSession):
    if user.role != "teacher":
        raise HTTPException(
            status_code=403, detail="Only teachers can view their joined students"
        )
    students = (
        db.query(User)
        .join(Invite, User.invite_id == Invite.id)
        .filter(
            Invite.created_by_id == user.id,
            Invite.role == "student",
            User.role == "student",
            User.is_active.is_(True),
        )
        .order_by(User.created_at.desc())
        .all()
    )
    return [
        {
            "id": student.id,
            "email": student.email,
            "joined_at": student.created_at,
        }
        for student in students
    ]


@router.get("/check/{token}", response_model=InviteInfo)
def check_invite(token: str, db: DbSession):
    """Lets the /join page confirm a link is valid before showing the form."""
    invite = db.query(Invite).filter(Invite.token == token).first()
    if not invite_is_usable(invite):
        raise HTTPException(status_code=404, detail="Invalid or expired invite")
    return invite


@router.post("/join", response_model=JoinOut)
def join(data: JoinIn, db: DbSession, background: BackgroundTasks):
    email = data.email.lower()

    # lock the invite row so two people can't use the last spot at the same time
    invite = (
        db.query(Invite).filter(Invite.token == data.token).with_for_update().first()
    )
    if not invite_is_usable(invite):
        raise HTTPException(status_code=404, detail="Invalid or expired invite")

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists. Please log in.",
        )

    if invite.role != "student":
        # teachers and mentors are adults, so they get their account straight away
        db.add(User(email=email, role=invite.role, invite_id=invite.id))
        invite.use_count += 1
        db.commit()
        return JoinOut(message="Account created. You can now log in.", role=invite.role)

    # Students need a parent or guardian's permission first. No account exists yet:
    # it is created when the parent approves (see routers/signups.py).
    parent = (data.parent_email or "").strip().lower()
    if not parent:
        raise HTTPException(
            status_code=400, detail="Enter a parent or guardian's email address."
        )
    if parent == email:
        raise HTTPException(
            status_code=400,
            detail="The parent or guardian's email has to be different from your own.",
        )

    now = datetime.now(UTC)
    recent = (
        db.query(PendingSignup)
        .filter(
            or_(
                PendingSignup.student_email == email,
                PendingSignup.parent_email == parent,
            ),
            PendingSignup.created_at >= now - timedelta(days=1),
        )
        .count()
    )
    if recent >= MAX_CONSENT_EMAILS_PER_DAY:
        raise HTTPException(
            status_code=429,
            detail="We've already sent several approval emails. Please try again tomorrow.",
        )

    # a new request replaces any earlier one from this student, so only the latest link works
    db.query(PendingSignup).filter(
        PendingSignup.student_email == email, PendingSignup.status == "pending"
    ).update({"status": "replaced"}, synchronize_session=False)

    token = secrets.token_urlsafe(32)
    db.add(
        PendingSignup(
            invite_id=invite.id,
            student_email=email,
            parent_email=parent,
            token_hash=hash_token(token),
            expires_at=now + timedelta(days=CONSENT_VALID_DAYS),
        )
    )
    db.commit()

    background.add_task(send_email, *consent_request_email(parent, email, token))
    return JoinOut(
        message="We've asked your parent or guardian to approve your account.",
        role="student",
        needs_parent_approval=True,
        parent_email_hint=mask_email(parent),
    )
