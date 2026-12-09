from datetime import datetime, timezone

from app.core.database import SessionLocal
from app.models import User, Project, Trace, Span


db = SessionLocal()

try:
    # Find the existing test user and project
    user = db.query(User).filter(
        User.email == "testuser@example.com"
    ).first()

    if not user:
        raise Exception("Test user not found. Run test_user_projects.py first.")

    project = db.query(Project).filter(
        Project.user_id == user.id,
        Project.name == "LLM Evaluation Dashboard"
    ).first()

    if not project:
        raise Exception("Test project not found.")

    # Create a trace
    trace = Trace(
        project_id=project.id,
        trace_id="trace-demo-001",
        name="AI Chat Request",
        status="completed",
        started_at=datetime.now(timezone.utc),
        ended_at=datetime.now(timezone.utc),
        duration_ms=4500,
    )

    db.add(trace)
    db.flush()

    # Create a parent span
    retrieval_span = Span(
        trace_record_id=trace.id,
        span_id="span-retrieval-001",
        name="Document Retrieval",
        span_type="retrieval",
        status="completed",
        started_at=datetime.now(timezone.utc),
        duration_ms=2500,
    )

    db.add(retrieval_span)
    db.flush()

    # Create two child spans under Document Retrieval
    vector_search = Span(
        trace_record_id=trace.id,
        span_id="span-vector-001",
        parent_span_id=retrieval_span.id,
        name="Vector Search",
        span_type="retrieval",
        status="completed",
        started_at=datetime.now(timezone.utc),
        duration_ms=1800,
    )

    reranking = Span(
        trace_record_id=trace.id,
        span_id="span-rerank-001",
        parent_span_id=retrieval_span.id,
        name="Reranking",
        span_type="retrieval",
        status="completed",
        started_at=datetime.now(timezone.utc),
        duration_ms=700,
    )

    # Create another top-level span
    llm_generation = Span(
        trace_record_id=trace.id,
        span_id="span-llm-001",
        name="LLM Generation",
        span_type="llm",
        status="completed",
        started_at=datetime.now(timezone.utc),
        duration_ms=2000,
    )

    db.add_all([
        vector_search,
        reranking,
        llm_generation,
    ])

    db.commit()

    print("Trace and spans created successfully!")
    print(f"Trace ID: {trace.trace_id}")
    print(f"Project: {project.name}")
    print("\nCreated spans:")
    print("- Document Retrieval")
    print("  - Vector Search")
    print("  - Reranking")
    print("- LLM Generation")

except Exception as error:
    db.rollback()
    print("Error:", error)

finally:
    db.close()
