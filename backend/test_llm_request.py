from decimal import Decimal

from app.core.database import SessionLocal
from app.models import Trace, Span, LLMRequest


db = SessionLocal()

try:
    # Find our existing test trace
    trace = db.query(Trace).filter(
        Trace.trace_id == "trace-demo-001"
    ).first()

    if not trace:
        raise Exception("Test trace not found.")

    # Find the LLM Generation span
    span = db.query(Span).filter(
        Span.trace_record_id == trace.id,
        Span.name == "LLM Generation"
    ).first()

    if not span:
        raise Exception("LLM Generation span not found.")

    # Check whether a request already exists
    existing_request = db.query(LLMRequest).filter(
        LLMRequest.span_record_id == span.id
    ).first()

    if existing_request:
        print("An LLM request already exists for this span.")
    else:
        request = LLMRequest(
            span_record_id=span.id,
            provider="OpenAI",
            model_name="GPT-4.1",
            input_tokens=1200,
            output_tokens=450,
            total_tokens=1650,
            input_cost=Decimal("0.00400000"),
            output_cost=Decimal("0.00600000"),
            total_cost=Decimal("0.01000000"),
            currency="USD",
        )

        db.add(request)
        db.commit()

        print("LLM request created successfully!")

        print(f"Provider: {request.provider}")
        print(f"Model: {request.model_name}")
        print(f"Input tokens: {request.input_tokens}")
        print(f"Output tokens: {request.output_tokens}")
        print(f"Total tokens: {request.total_tokens}")
        print(f"Total cost: {request.total_cost} {request.currency}")

except Exception as error:
    db.rollback()
    print("Error:", error)

finally:
    db.close()
