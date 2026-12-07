from datetime import datetime
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, Field, StringConstraints

Context = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
]
Link = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
OptionalLink = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]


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


class CancelIn(BaseModel):
    reason: Note | None = None


class RescheduleCreate(BaseModel):
    times: list[AwareDatetime] = Field(min_length=1, max_length=3)
    note: Note | None = None
    meeting_link: OptionalLink | None = (
        None  # mentors only: a new link for the new time
    )


class RescheduleAccept(BaseModel):
    time: AwareDatetime
    meeting_link: OptionalLink | None = None  # mentors only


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


class RescheduleOut(BaseModel):
    proposed_by: str  # student or mentor
    proposed_times: list[datetime]
    # proposed times that have passed or clash with another meeting
    unavailable_times: list[datetime]
    note: str | None
    created_at: datetime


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
    meeting_link: str | None  # only filled in while the meeting is confirmed
    cancelled_by: str | None
    cancel_reason: str | None
    cancelled_at: datetime | None
    reschedule: RescheduleOut | None  # a move waiting for a reply, if any
    mentor: MentorBrief | None
    student: StudentBrief | None
