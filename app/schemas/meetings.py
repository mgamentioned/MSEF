from datetime import datetime
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, Field, StringConstraints

Context = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
]
Link = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]


class RequestCreate(BaseModel):
    mentor_id: int
    times: list[AwareDatetime] = Field(min_length=1, max_length=3)
    project_context: Context
    timezone: str | None = Field(
        default=None, max_length=64
    )  # the student's own timezone


class AcceptIn(BaseModel):
    time: AwareDatetime  # which of the student's times the mentor chose
    meeting_link: Link


class MentorBrief(BaseModel):
    id: int
    first_name: str
    last_name: str
    profession: str
    photo_url: str | None


class StudentBrief(BaseModel):
    id: int
    first_name: str
    last_name: str
    school: str
    grade: int
    project_title: str
    project_stage: str
    support_needs: list[str]


class RequestOut(BaseModel):
    id: int
    status: str
    created_at: datetime
    responded_at: datetime | None
    project_context: str
    proposed_times: list[datetime]
    # for the mentor: proposed times that have passed or clash with a meeting they already accepted
    unavailable_times: list[datetime]
    scheduled_start: datetime | None
    meeting_link: str | None  # only filled in once accepted
    mentor: MentorBrief | None
    student: StudentBrief | None
