import json
import re
from uuid import UUID

from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.orm import Session

from app.models.evaluation import Evaluation
from app.models.llm_request import LLMRequest
from app.schemas.evaluation import EvaluationRequest
from app.services.evaluation_prompts import build_evaluation_prompt
from app.services.llm_provider import generate


PASS_THRESHOLD = 0.7


class JudgeResponse(BaseModel):
    score: float = Field(ge=0.0, le=1.0)
    reason: str = Field(min_length=1)


def parse_judge_response(response: str) -> JudgeResponse:
    """Extract and validate the judge model's JSON response."""

    cleaned = response.strip()

    # Remove optional Markdown JSON fences.
    cleaned = re.sub(
        r"^```(?:json)?\s*|\s*```$",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()

    # Handle responses containing text around the JSON object.
    if not cleaned.startswith("{"):
        start = cleaned.find("{")
        end = cleaned.rfind("}")

        if start == -1 or end == -1 or end < start:
            raise ValueError("Evaluator did not return a valid JSON object.")

        cleaned = cleaned[start:end + 1]

    try:
        data = json.loads(cleaned)
        return JudgeResponse.model_validate(data)

    except (json.JSONDecodeError, ValidationError) as exc:
        raise ValueError(
            f"Invalid evaluation response from judge model: {exc}"
        ) from exc


def evaluate_llm_request(
    db: Session,
    llm_request_id: UUID,
    evaluation_request: EvaluationRequest,
) -> list[Evaluation]:
    """Evaluate an LLM request and save its metric results."""

    llm_request = db.get(LLMRequest, llm_request_id)

    if llm_request is None:
        raise ValueError("LLM request not found.")

    results = []

    try:
        for metric in evaluation_request.metrics:
            system_prompt, user_prompt = build_evaluation_prompt(
                metric=metric,
                input_text=evaluation_request.input_text,
                output_text=evaluation_request.output_text,
                context=evaluation_request.context,
                reference_answer=evaluation_request.reference_answer,
            )

            judge_output = generate(
                provider=evaluation_request.evaluator_provider,
                model=evaluation_request.evaluator_model,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=0.0,
            )

            judge_result = parse_judge_response(judge_output)

            verdict = (
                "pass"
                if judge_result.score >= PASS_THRESHOLD
                else "fail"
            )

            evaluation = Evaluation(
                llm_request_id=llm_request_id,
                evaluation_method="llm_judge",
                metric_name=metric,
                score=judge_result.score,
                verdict=verdict,
                reason=judge_result.reason,
                evaluator_model=evaluation_request.evaluator_model,
            )

            results.append(evaluation)

        db.add_all(results)
        db.commit()

        for result in results:
            db.refresh(result)

        return results

    except Exception:
        db.rollback()
        raise
