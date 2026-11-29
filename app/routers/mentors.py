from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.models import MentorPhoto, MentorProfile, User
from app.schemas.directory import MentorPublic

router = APIRouter(prefix="/mentors", tags=["mentor directory"])

DbSession = Annotated[Session, Depends(get_db)]


def to_public(profile: MentorProfile, photo_key: str | None) -> MentorPublic:
    return MentorPublic(
        id=profile.user_id,
        first_name=profile.first_name,
        last_name=profile.last_name,
        profession=profile.profession,
        organization=profile.organization,
        expertise=profile.expertise,
        other_expertise=profile.other_expertise,
        bio=profile.bio,
        interests=profile.interests,
        other_interests=profile.other_interests,
        photo_url=f"/mentor-profile/photo/{photo_key}" if photo_key else None,
    )


def mentor_profiles(db: Session):
    """Profiles of people who are still mentors (not just anyone with a profile row)."""
    return (
        db.query(MentorProfile)
        .join(User, User.id == MentorProfile.user_id)
        .filter(User.role == "mentor")
    )


@router.get("", response_model=list[MentorPublic])
def list_mentors(user: CurrentUser, db: DbSession):
    """Everyone with a finished mentor profile. Search and filtering happen in the browser."""
    profiles = (
        mentor_profiles(db)
        .order_by(MentorProfile.first_name, MentorProfile.last_name)
        .all()
    )
    ids = [p.user_id for p in profiles]
    keys = {}
    if ids:
        rows = (
            db.query(MentorPhoto.user_id, MentorPhoto.key)
            .filter(MentorPhoto.user_id.in_(ids))
            .all()
        )
        keys = {user_id: key for user_id, key in rows}
    return [to_public(p, keys.get(p.user_id)) for p in profiles]


@router.get("/{mentor_id}", response_model=MentorPublic)
def get_mentor(mentor_id: int, user: CurrentUser, db: DbSession):
    profile = mentor_profiles(db).filter(MentorProfile.user_id == mentor_id).first()
    if profile is None:
        raise HTTPException(status_code=404, detail="Mentor not found")
    photo = db.query(MentorPhoto.key).filter(MentorPhoto.user_id == mentor_id).first()
    return to_public(profile, photo[0] if photo else None)
