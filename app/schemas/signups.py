from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, StringConstraints

ParentName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=2, max_length=200)
]


class ConsentInfo(BaseModel):
    student_email: str
    status: str  # pending, approved, declined, expired or replaced
    expires_at: datetime
    consent_version: str


class ApproveIn(BaseModel):
    parent_name: ParentName
    confirmed: (
        bool  # "I am this student's parent or legal guardian and I give permission"
    )


class ConsentResult(BaseModel):
    status: str
    message: str
