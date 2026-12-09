from typing import Literal

from pydantic import BaseModel, Field


EvaluationMetric = Literal[
    "relevance",
    "faithfulness",
    "correctness",
]


class EvaluationRequest(BaseModel):
    input_text: str = Field(min_length=1)
    output_text: str = Field(min_length=1)

    context: str | None = None
    reference_answer: str | None = None

    evaluator_provider: str = Field(
        min_length=1,
        max_length=50,
    )

    evaluator_model: str = Field(
        min_length=1,
        max_length=100,
    )

    metrics: list[EvaluationMetric] = Field(
        default_factory=lambda: [
            "relevance",
            "faithfulness",
            "correctness",
        ],
        min_length=1,
    )


from datetime import datetime
from uuid import UUID

from pydantic import ConfigDict


class EvaluationResponse(BaseModel):
    id: UUID
    llm_request_id: UUID
    evaluation_method: str
    metric_name: str
    score: float | None
    verdict: str
    reason: str | None
    evaluator_model: str | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
