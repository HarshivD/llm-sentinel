from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_db, get_current_user
from app.models.evaluation import Evaluation
from app.models.llm_request import LLMRequest
from app.models.project import Project
from app.models.span import Span
from app.models.trace import Trace
from app.schemas.evaluation import EvaluationRequest, EvaluationResponse
from app.services.evaluation_service import evaluate_llm_request


router = APIRouter()


def get_owned_llm_request(
    project_id: UUID,
    trace_record_id: UUID,
    span_record_id: UUID,
    llm_request_id: UUID,
    db: Session,
    current_user,
):
    llm_request = (
        db.query(LLMRequest)
        .join(Span, LLMRequest.span_record_id == Span.id)
        .join(Trace, Span.trace_record_id == Trace.id)
        .join(Project, Trace.project_id == Project.id)
        .filter(
            LLMRequest.id == llm_request_id,
            Span.id == span_record_id,
            Trace.id == trace_record_id,
            Project.id == project_id,
            Project.user_id == current_user.id,
        )
        .first()
    )

    if llm_request is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="LLM request not found in the specified project.",
        )

    return llm_request


@router.post(
    "/projects/{project_id}/traces/{trace_record_id}/spans/"
    "{span_record_id}/llm-requests/{llm_request_id}/evaluations",
    response_model=list[EvaluationResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_evaluations(
    project_id: UUID,
    trace_record_id: UUID,
    span_record_id: UUID,
    llm_request_id: UUID,
    evaluation_request: EvaluationRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    get_owned_llm_request(
        project_id,
        trace_record_id,
        span_record_id,
        llm_request_id,
        db,
        current_user,
    )

    try:
        results = evaluate_llm_request(
            db=db,
            llm_request_id=llm_request_id,
            evaluation_request=evaluation_request,
        )

        return results

    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc

    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Evaluation failed: {str(exc)}",
        ) from exc


@router.get(
    "/projects/{project_id}/traces/{trace_record_id}/spans/"
    "{span_record_id}/llm-requests/{llm_request_id}/evaluations",
    response_model=list[EvaluationResponse],
)
def get_evaluations(
    project_id: UUID,
    trace_record_id: UUID,
    span_record_id: UUID,
    llm_request_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    llm_request = get_owned_llm_request(
        project_id,
        trace_record_id,
        span_record_id,
        llm_request_id,
        db,
        current_user,
    )

    evaluations = (
        db.query(Evaluation)
        .filter(Evaluation.llm_request_id == llm_request.id)
        .order_by(Evaluation.created_at.asc(), Evaluation.id.asc())
        .all()
    )

    return evaluations
