from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TraceCreate(BaseModel):
    trace_id: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=150)
    started_at: datetime

    @field_validator("started_at")
    @classmethod
    def validate_started_at(cls, value):
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("started_at must include a timezone")
        return value


class TraceComplete(BaseModel):
    ended_at: datetime

    @field_validator("ended_at")
    @classmethod
    def validate_ended_at(cls, value):
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("ended_at must include a timezone")
        return value


class TraceResponse(BaseModel):
    id: UUID
    project_id: UUID
    trace_id: str
    name: str
    status: str
    started_at: datetime
    ended_at: datetime | None
    duration_ms: int | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
