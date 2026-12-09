from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class SpanCreate(BaseModel):
    span_id: str = Field(min_length=1, max_length=100)
    parent_span_id: UUID | None = None
    name: str = Field(min_length=1, max_length=150)
    span_type: str = Field(min_length=1, max_length=50)
    started_at: datetime

    @field_validator("started_at")
    @classmethod
    def validate_started_at(cls, value):
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("started_at must include a timezone")
        return value


class SpanComplete(BaseModel):
    ended_at: datetime

    @field_validator("ended_at")
    @classmethod
    def validate_ended_at(cls, value):
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("ended_at must include a timezone")
        return value


class SpanResponse(BaseModel):
    id: UUID
    trace_record_id: UUID
    span_id: str
    parent_span_id: UUID | None
    name: str
    span_type: str
    status: str
    started_at: datetime
    ended_at: datetime | None
    duration_ms: int | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
