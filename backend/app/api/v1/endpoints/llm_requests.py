from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_db, get_current_user
from app.models.project import Project
from app.models.trace import Trace
from app.models.span import Span
from app.models.llm_request import LLMRequest
from app.schemas.llm_request import LLMRequestCreate, LLMRequestResponse
from app.services.token_counter import resolve_token_usage


router = APIRouter(
    prefix="/projects/{project_id}/traces/{trace_record_id}/spans/{span_record_id}/llm-request",
    tags=["LLM Requests"],
)


def get_owned_span(
    project_id: str,
    trace_record_id: str,
    span_record_id: str,
    db: Session,
    current_user,
):
    # Verify project ownership
    project = (
        db.query(Project)
        .filter(
            Project.id == project_id,
            Project.user_id == current_user.id,
        )
        .first()
    )

    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    # Verify trace belongs to the project
    trace = (
        db.query(Trace)
        .filter(
            Trace.id == trace_record_id,
            Trace.project_id == project.id,
        )
        .first()
    )

    if not trace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trace not found",
        )

    # Verify span belongs to the trace
    span = (
        db.query(Span)
        .filter(
            Span.id == span_record_id,
            Span.trace_record_id == trace.id,
        )
        .first()
    )

    if not span:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Span not found",
        )

    return span


@router.post(
    "",
    response_model=LLMRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_llm_request(
    project_id: str,
    trace_record_id: str,
    span_record_id: str,
    request_data: LLMRequestCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    span = get_owned_span(
        project_id,
        trace_record_id,
        span_record_id,
        db,
        current_user,
    )

    # LLM requests must be associated with LLM spans
    if span.span_type != "llm":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="LLM requests can only be recorded against LLM spans",
        )

    # Prevent duplicate LLM request records
    existing_request = (
        db.query(LLMRequest)
        .filter(LLMRequest.span_record_id == span.id)
        .first()
    )

    if existing_request:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An LLM request is already recorded for this span",
        )

    # Resolve provider counts and automatically tokenize missing counts.
    token_usage = resolve_token_usage(
        model_name=request_data.model_name,
        input_text=request_data.input_text,
        output_text=request_data.output_text,
        provider_input_tokens=request_data.input_tokens,
        provider_output_tokens=request_data.output_tokens,
        provider_total_tokens=request_data.total_tokens,
    )

    # Create LLM request record.
    # Conversation text is intentionally not persisted.
    llm_request = LLMRequest(
        span_record_id=span.id,
        provider=request_data.provider,
        model_name=request_data.model_name,
        input_tokens=token_usage["input_tokens"],
        output_tokens=token_usage["output_tokens"],
        total_tokens=token_usage["total_tokens"],
        input_tokens_source=token_usage["input_tokens_source"],
        output_tokens_source=token_usage["output_tokens_source"],
        total_tokens_source=token_usage["total_tokens_source"],
        input_cost=request_data.input_cost,
        output_cost=request_data.output_cost,
        total_cost=request_data.total_cost,
        currency=request_data.currency,
    )

    db.add(llm_request)
    db.commit()
    db.refresh(llm_request)

    return llm_request


@router.get(
    "",
    response_model=LLMRequestResponse,
)
def get_llm_request(
    project_id: str,
    trace_record_id: str,
    span_record_id: str,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    span = get_owned_span(
        project_id,
        trace_record_id,
        span_record_id,
        db,
        current_user,
    )

    llm_request = (
        db.query(LLMRequest)
        .filter(LLMRequest.span_record_id == span.id)
        .first()
    )

    if not llm_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="LLM request not found for this span",
        )

    return llm_request
