import json
import os
import urllib.request
import urllib.error
from datetime import datetime, timezone
from uuid import UUID, uuid4

from app.core.database import SessionLocal
from app.models import Span
from app.services.token_counter import resolve_token_usage

PROJECT_ID = UUID("1f9b54f7-8824-4e90-8ad1-61c96bf47860")
TRACE_ID = UUID("1b37f1d2-c410-4b70-9d26-ba650e769099")
API_BASE = "http://127.0.0.1:8098/api/v1"

token = os.getenv("SENTINEL_TOKEN")
if not token:
    raise SystemExit("SENTINEL_TOKEN is not set.")

input_text = "Explain how an LLM generates a response."
output_text = "An LLM generates responses by predicting tokens based on context."

# 1. Resolve token usage locally.
usage = resolve_token_usage(
    model_name="qwen3-8b",
    input_text=input_text,
    output_text=output_text,
)

print("Token usage resolved:")
print(json.dumps(usage, indent=2))

# 2. Create a fresh synthetic LLM span.
db = SessionLocal()

try:
    span = Span(
        trace_record_id=TRACE_ID,
        span_id=f"sentinel-sdk-{uuid4().hex[:12]}",
        name="Synthetic Token Integration Test",
        span_type="llm",
        status="completed",
        started_at=datetime.now(timezone.utc),
        duration_ms=1000,
    )

    db.add(span)
    db.commit()
    db.refresh(span)
    span_record_id = span.id

finally:
    db.close()

# 3. Send counts and provenance to Sentinel.
payload = {
    "provider": "SyntheticProvider",
    "model_name": usage["model_name"],
    "input_tokens": usage["input_tokens"],
    "output_tokens": usage["output_tokens"],
    "total_tokens": usage["total_tokens"],
    "input_tokens_source": usage["input_tokens_source"],
    "output_tokens_source": usage["output_tokens_source"],
    "total_tokens_source": usage["total_tokens_source"],
    "currency": "USD",
}

url = (
    f"{API_BASE}/projects/{PROJECT_ID}/traces/{TRACE_ID}"
    f"/spans/{span_record_id}/llm-request"
)

request = urllib.request.Request(
    url,
    data=json.dumps(payload).encode("utf-8"),
    headers={
        "Content-Type": "application/json",
        "Authorization": f"Bearer {token}",
    },
    method="POST",
)

try:
    with urllib.request.urlopen(request, timeout=20) as response:
        print("\nAPI status:", response.status)
        print("API response:")
        print(json.dumps(json.loads(response.read()), indent=2))

except urllib.error.HTTPError as error:
    print("\nAPI error:", error.code)
    print(error.read().decode())

except Exception as error:
    print("\nRequest failed:", error)
