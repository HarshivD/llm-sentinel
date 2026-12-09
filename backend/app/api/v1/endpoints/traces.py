from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_db, get_current_user
from app.models.user import User
from app.models.project import Project
from app.models.trace import Trace
from app.schemas.trace import TraceCreate, TraceComplete, TraceResponse

router = APIRouter(
    prefix="/projects/{project_id}/traces",
    tags=["Traces"],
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


@router.post(
    "",
    response_model=TraceResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_trace(
    project_id: UUID,
    trace_data: TraceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = get_owned_project(project_id, db, current_user)

    new_trace = Trace(
        project_id=project.id,
        trace_id=trace_data.trace_id,
        name=trace_data.name,
        started_at=trace_data.started_at,
    )

    db.add(new_trace)
    db.commit()
    db.refresh(new_trace)

    return new_trace


@router.get(
    "",
    response_model=list[TraceResponse],
)
def list_traces(
    project_id: UUID,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    project = get_owned_project(project_id, db, current_user)

    traces = (
        db.query(Trace)
        .filter(Trace.project_id == project.id)
        .order_by(Trace.created_at.desc(), Trace.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return traces


@router.get(
    "/{trace_record_id}",
    response_model=TraceResponse,
)
def get_trace(
    project_id: UUID,
    trace_record_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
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


@router.patch(
    "/{trace_record_id}/complete",
    response_model=TraceResponse,
)
def complete_trace(
    project_id: UUID,
    trace_record_id: UUID,
    trace_data: TraceComplete,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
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

    if trace.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Trace is not pending",
        )

    ended_at = trace_data.ended_at

    if ended_at < trace.started_at:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="ended_at cannot be earlier than started_at",
        )

    duration_ms = int(
        (ended_at - trace.started_at).total_seconds() * 1000
    )

    trace.ended_at = ended_at
    trace.duration_ms = duration_ms
    trace.status = "completed"

    db.commit()
    db.refresh(trace)

    return trace
