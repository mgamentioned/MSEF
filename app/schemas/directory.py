from pydantic import BaseModel


class MentorPublic(BaseModel):
    """What students are allowed to see about a mentor. No email."""

    id: int  # the mentor's user id
    first_name: str
    last_name: str
    profession: str
    organization: str | None
    expertise: list[str]
    other_expertise: str | None
    bio: str
    interests: list[str]
    other_interests: str | None
    photo_url: str | None
