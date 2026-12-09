import json
import os
import urllib.request
import urllib.error
from datetime import datetime, timezone
from uuid import UUID, uuid4

from app.core.database import SessionLocal
from app.models import Span

PROJECT_ID = UUID("1f9b54f7-8824-4e90-8ad1-61c96bf47860")
TRACE_ID = UUID("1b37f1d2-c410-4b70-9d26-ba650e769099")
API_BASE = "http://127.0.0.1:8098/api/v1"

token = os.getenv("SENTINEL_TOKEN") or os.getenv("LLM_SENTINEL_TOKEN")
if not token:
    raise SystemExit("Set SENTINEL_TOKEN or LLM_SENTINEL_TOKEN first.")

# Synthetic conversation only.
input_text = "Explain how an LLM generates a response."
output_text = "An LLM generates responses by predicting tokens based on context."

# Create a fresh synthetic LLM span.
db = SessionLocal()

try:
    span = Span(
        trace_record_id=TRACE_ID,
        span_id=f"auto-token-{uuid4().hex[:12]}",
        name="Automatic Tokenization API Test",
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

# Send TEXT only. Sentinel must calculate the token counts.
payload = {
    "provider": "SyntheticProvider",
    "model_name": "qwen3.8-flash-next",
    "input_text": input_text,
    "output_text": output_text,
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
    with urllib.request.urlopen(request, timeout=30) as response:
        result = json.loads(response.read())

        print("\nAPI status:", response.status)
        print("\nSentinel response:")
        print(json.dumps(result, indent=2))

        if (
            result.get("input_tokens") is not None
            and result.get("output_tokens") is not None
            and result.get("input_tokens_source") == "local_tokenizer"
            and result.get("output_tokens_source") == "local_tokenizer"
        ):
            print("\nSUCCESS: Sentinel automatically tokenized the text.")
        else:
            print("\nCHECK REQUIRED: Automatic tokenization did not produce both counts.")

except urllib.error.HTTPError as error:
    print("\nAPI error:", error.code)
    print(error.read().decode())

except Exception as error:
    print("\nRequest failed:", error)
