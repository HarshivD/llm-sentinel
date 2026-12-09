from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_db, get_current_user
from app.models.user import User
from app.models.project import Project
from app.models.trace import Trace
from app.models.span import Span
from app.schemas.span import SpanCreate, SpanComplete, SpanResponse

router = APIRouter(
    prefix="/projects/{project_id}/traces/{trace_record_id}/spans",
    tags=["Spans"],
)


def get_owned_project(
    project_id: UUID,
    db: Session,
    current_user: User,
):
    project = (
        db.query(Project)
        .filter(
            Project.id == project_id,
            Project.user_id == current_user.id,
        )
        .first()
    )

    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )

    return project


def get_project_trace(
    project_id: UUID,
    trace_record_id: UUID,
    db: Session,
    current_user: User,
):
    project = get_owned_project(project_id, db, current_user)

    trace = (
        db.query(Trace)
        .filter(
            Trace.id == trace_record_id,
            Trace.project_id == project.id,
        )
        .first()
    )

    if trace is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trace not found",
        )

    return trace


@router.post(
    "",
    response_model=SpanResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_span(
    project_id: UUID,
    trace_record_id: UUID,
    span_data: SpanCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trace = get_project_trace(
        project_id, trace_record_id, db, current_user
    )

    if trace.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot add spans to a trace that is not pending",
        )

    if span_data.parent_span_id is not None:
        parent_span = (
            db.query(Span)
            .filter(
                Span.id == span_data.parent_span_id,
                Span.trace_record_id == trace.id,
            )
            .first()
        )

        if parent_span is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Parent span not found in this trace",
            )

    new_span = Span(
        trace_record_id=trace.id,
        span_id=span_data.span_id,
        parent_span_id=span_data.parent_span_id,
        name=span_data.name,
        span_type=span_data.span_type,
        started_at=span_data.started_at,
    )

    db.add(new_span)
    db.commit()
    db.refresh(new_span)

    return new_span


@router.get(
    "",
    response_model=list[SpanResponse],
)
def list_spans(
    project_id: UUID,
    trace_record_id: UUID,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trace = get_project_trace(
        project_id, trace_record_id, db, current_user
    )

    spans = (
        db.query(Span)
        .filter(Span.trace_record_id == trace.id)
        .order_by(Span.created_at.desc(), Span.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return spans


@router.get(
    "/{span_record_id}",
    response_model=SpanResponse,
)
def get_span(
    project_id: UUID,
    trace_record_id: UUID,
    span_record_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trace = get_project_trace(
        project_id, trace_record_id, db, current_user
    )

    span = (
        db.query(Span)
        .filter(
            Span.id == span_record_id,
            Span.trace_record_id == trace.id,
        )
        .first()
    )

    if span is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Span not found",
        )

    return span


@router.patch(
    "/{span_record_id}/complete",
    response_model=SpanResponse,
)
def complete_span(
    project_id: UUID,
    trace_record_id: UUID,
    span_record_id: UUID,
    span_data: SpanComplete,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trace = get_project_trace(
        project_id, trace_record_id, db, current_user
    )

    span = (
        db.query(Span)
        .filter(
            Span.id == span_record_id,
            Span.trace_record_id == trace.id,
        )
        .first()
    )

    if span is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Span not found",
        )

    if span.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Span is not pending",
        )

    ended_at = span_data.ended_at

    if ended_at < span.started_at:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="ended_at cannot be earlier than started_at",
        )

    duration_ms = int(
        (ended_at - span.started_at).total_seconds() * 1000
    )

    span.ended_at = ended_at
    span.duration_ms = duration_ms
    span.status = "completed"

    db.commit()
    db.refresh(span)

    return span
