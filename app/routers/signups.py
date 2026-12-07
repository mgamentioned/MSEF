from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.consent import (
    CONSENT_VERSION,
    consent_approved_emails,
    consent_declined_email,
    hash_token,
)
from app.database import get_db
from app.mailer import send_email
from app.models import Invite, PendingSignup, User
from app.schemas.signups import ApproveIn, ConsentInfo, ConsentResult

# These endpoints are public on purpose: the secret in the emailed link is the credential.
router = APIRouter(prefix="/signups", tags=["parent approval"])

DbSession = Annotated[Session, Depends(get_db)]


def as_utc(moment: datetime) -> datetime:
    return (
        moment.replace(tzinfo=timezone.utc)
        if moment.tzinfo is None
        else moment.astimezone(timezone.utc)
    )


def find_signup(db: Session, token: str, lock: bool = False) -> PendingSignup:
    query = db.query(PendingSignup).filter(
        PendingSignup.token_hash == hash_token(token)
    )
    if lock:
        query = query.with_for_update()
    signup = query.first()
    if signup is None:
        raise HTTPException(status_code=404, detail="This link isn't valid.")
    return signup


def effective_status(signup: PendingSignup) -> str:
    if signup.status == "pending" and as_utc(signup.expires_at) <= datetime.now(
        timezone.utc
    ):
        return "expired"
    return signup.status


def require_open(signup: PendingSignup) -> None:
    status = effective_status(signup)
    if status == "expired":
        raise HTTPException(
            status_code=410,
            detail="This link has expired. Ask your student to fill in the sign-up form again.",
        )
    if status == "replaced":
        raise HTTPException(
            status_code=409,
            detail="A newer approval email was sent for this student. Please use the latest one.",
        )
    if status != "pending":
        raise HTTPException(
            status_code=409, detail="This request has already been answered."
        )


@router.get("/consent/{token}", response_model=ConsentInfo)
def get_consent(token: str, db: DbSession):
    """Shows what the parent is being asked. It changes nothing, so link scanners can't approve anything."""
    signup = find_signup(db, token)
    return ConsentInfo(
        student_email=signup.student_email,
        status=effective_status(signup),
        expires_at=as_utc(signup.expires_at),
        consent_version=CONSENT_VERSION,
    )


@router.post("/consent/{token}/approve", response_model=ConsentResult)
def approve(token: str, data: ApproveIn, db: DbSession, background: BackgroundTasks):
    if not data.confirmed:
        raise HTTPException(
            status_code=400,
            detail="Please confirm that you are this student's parent or legal guardian.",
        )
    signup = find_signup(db, token, lock=True)
    require_open(signup)

    invite = (
        db.query(Invite).filter(Invite.id == signup.invite_id).with_for_update().first()
    )
    if invite.max_uses is not None and invite.use_count >= invite.max_uses:
        raise HTTPException(
            status_code=409,
            detail="This class link is full. Please ask the student's teacher for a new one.",
        )
    if db.query(User).filter(User.email == signup.student_email).first():
        raise HTTPException(
            status_code=409, detail="This student already has an account."
        )

    db.add(User(email=signup.student_email, role="student", invite_id=invite.id))
    invite.use_count += 1
    signup.status = "approved"
    signup.parent_name = data.parent_name
    signup.consent_version = CONSENT_VERSION
    signup.responded_at = datetime.now(timezone.utc)
    db.commit()

    for message in consent_approved_emails(
        signup.student_email, signup.parent_email, data.parent_name
    ):
        background.add_task(send_email, *message)
    return ConsentResult(
        status="approved",
        message=f"Thank you. {signup.student_email} can now log in to MSEF.",
    )


@router.post("/consent/{token}/decline", response_model=ConsentResult)
def decline(token: str, db: DbSession, background: BackgroundTasks):
    signup = find_signup(db, token, lock=True)
    require_open(signup)
    signup.status = "declined"
    signup.responded_at = datetime.now(timezone.utc)
    db.commit()

    background.add_task(send_email, *consent_declined_email(signup.student_email))
    return ConsentResult(
        status="declined", message="Understood. No account will be created."
    )
