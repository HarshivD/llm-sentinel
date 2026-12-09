from datetime import datetime
from decimal import Decimal
from uuid import UUID
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class LLMRequestCreate(BaseModel):
    provider: str = Field(min_length=1, max_length=50)
    model_name: str = Field(min_length=1, max_length=100)

    # Optional text used for automatic token counting.
    # These fields are not persisted in the database.
    input_text: str | None = Field(default=None, max_length=200000)
    output_text: str | None = Field(default=None, max_length=200000)

    input_tokens: int | None = Field(default=None, ge=0)
    output_tokens: int | None = Field(default=None, ge=0)
    total_tokens: int | None = Field(default=None, ge=0)

    input_tokens_source: Literal[
        "provider", "local_tokenizer", "estimation", "unavailable"
    ] = "unavailable"

    output_tokens_source: Literal[
        "provider", "local_tokenizer", "estimation", "unavailable"
    ] = "unavailable"

    total_tokens_source: Literal[
        "provider", "local_tokenizer", "estimation", "derived", "unavailable"
    ] = "unavailable"

    input_cost: Decimal | None = Field(default=None, ge=0)
    output_cost: Decimal | None = Field(default=None, ge=0)
    total_cost: Decimal | None = Field(default=None, ge=0)

    currency: str = Field(default="USD", min_length=3, max_length=3)

    @field_validator("currency")
    @classmethod
    def validate_currency(cls, value):
        value = value.upper()

        if not value.isalpha():
            raise ValueError("currency must contain only letters")

        return value


class LLMRequestResponse(BaseModel):
    id: UUID
    span_record_id: UUID
    provider: str
    model_name: str
    input_tokens: int | None
    output_tokens: int | None
    total_tokens: int | None
    input_tokens_source: str
    output_tokens_source: str
    total_tokens_source: str
    input_cost: Decimal | None
    output_cost: Decimal | None
    total_cost: Decimal | None
    currency: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
