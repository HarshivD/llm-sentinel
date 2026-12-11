# LLM Sentinel

**An observability and evaluation platform for LLM-powered applications.**

LLM Sentinel captures, organizes, and monitors telemetry from applications built on Large Language Models. It gives you one place to track application executions, model requests, token consumption, and evaluation records.

![Python](https://img.shields.io/badge/Python-3.x-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Status](https://img.shields.io/badge/status-core%20complete-brightgreen)

> **Project type:** Personal portfolio project built to explore the engineering behind LLM observability platforms: API design, trace and span modeling, token accounting, database management, and monitoring.

---

## Table of Contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Features](#features)
- [Architecture](#architecture)
- [Token Usage Resolution](#token-usage-resolution)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [API Documentation](#api-documentation)
- [Testing](#testing)
- [Design Decisions](#design-decisions)
- [Current Scope and Limitations](#current-scope-and-limitations)
- [Roadmap](#roadmap)
- [Project Status](#project-status)
- [Author](#author)

---

## Overview

External AI applications send telemetry to LLM Sentinel over a REST API. The backend validates each request, processes it, and stores it in PostgreSQL. A React dashboard then lets you browse projects, traces, and evaluation records.

The project concentrates on the infrastructure layer of LLM applications:

- Telemetry ingestion through a versioned REST API
- A trace and span data model for representing application executions
- Token usage resolution with explicit provenance
- Secure authentication and project-level data separation
- A dashboard for inspecting the collected data

---

## Screenshots

### Application overview

Summary metrics for the selected project and time range (total requests, average latency, total tokens, total cost), a request volume chart, and evaluation quality results.

![Application overview](docs/images/dashboard.png)

### Trace details

A single trace from a voice agent, broken into its spans (ASR, LLM, TTS) with timing, status, and parent span for each.

![Trace details with spans](docs/images/trace-detail.png)

### LLM request inside a span

Expanding the LLM span shows the request record: provider, model, input, output, and total tokens, cost fields, and any linked evaluations.

![LLM request details](docs/images/trace-llm-request.png)

### Authentication

JWT-secured sign-in to the observability workspace.

<p align="center">
  <img src="docs/images/login.png" alt="Sign-in page" width="420">
</p>

---

## Features

| Feature | Description |
|---|---|
| **Project management** | Organize observability data across multiple projects. |
| **Trace tracking** | Represent a complete application execution as a single trace. |
| **Span tracking** | Monitor individual operations within a trace. |
| **LLM request tracking** | Capture provider, model name, and request-level metadata. |
| **Token usage resolution** | Use provider-reported counts, or fall back to local tokenizer calculations. |
| **Token provenance** | Record whether each count came from a provider, a local tokenizer, a derivation, or is unavailable. |
| **Authentication** | JWT-based API access with Argon2 password hashing. |
| **Evaluation records** | A foundation for storing and managing evaluation results. |
| **Dashboard** | React interface with an overview of requests, latency, tokens, cost, and evaluation quality, plus project, trace, and evaluation views. |

---

## Architecture

LLM Sentinel uses a client-server architecture. The backend is a layered FastAPI application: requests pass through authentication and validation, then business logic, then the ORM into PostgreSQL.

### System Architecture

```mermaid
flowchart TD
    A[External AI Applications] -->|HTTP / REST| B[FastAPI Backend]
    B --> C[Authentication - JWT]
    C --> D[Request Validation - Pydantic]
    D --> E[Business Logic - Services]
    E --> F[SQLAlchemy ORM]
    F --> G[(PostgreSQL)]
    G --> H[React Frontend]
    H --> I[Observability Dashboard]
```

### Trace and Span Model

A **trace** is one complete application execution. A **span** is a single operation inside that execution. An **LLM request** record captures the details of a specific model call attached to a span.

```
Trace
 |-- Span: Receive Request
 |-- Span: Retrieve Context
 |-- Span: LLM Inference
 |       |-- LLM Request
 |             |-- Provider
 |             |-- Model
 |             |-- Input Tokens
 |             |-- Output Tokens
 |             |-- Total Tokens
 |-- Span: Return Response
```

---

## Token Usage Resolution

Different providers report token usage differently, and sometimes not at all. LLM Sentinel resolves token counts from whichever source is available and records where each number came from.

| Method | When it is used |
|---|---|
| **Provider-reported** | The LLM provider returns token counts directly. |
| **Local tokenization** | Provider usage is unavailable, and input or output text is supplied for a supported model. Counts are calculated with Hugging Face Transformers. |
| **Derived** | Total usage is calculated from the input and output token counts that are available. |
| **Unavailable** | Neither provider data nor enough text is available, so the value stays unknown. |

```mermaid
flowchart TD
    S[Incoming LLM request record] --> P{Provider usage reported?}
    P -- Yes --> PR[Use provider counts]
    P -- No --> T{Text supplied for a supported model?}
    T -- Yes --> LT[Count with local tokenizer]
    T -- No --> D{Some counts available?}
    D -- Yes --> DR[Derive remaining totals]
    D -- No --> U[Mark as unavailable]
```

### Token Provenance

Every resolved count is stored with its source:

| Source | Description |
|---|---|
| `Provider` | Reported by the LLM provider |
| `Local Tokenizer` | Calculated using a model-specific tokenizer |
| `Derived` | Calculated from available token counts |
| `Unavailable` | Token usage could not be determined |

> **Accuracy note:** Local tokenizer counts are estimates. They can differ from provider-reported usage because of hidden prompts, conversation history, tool calls, and provider-specific processing.
>
> **Unknown values are stored as `NULL`, never `0`,** so missing data is never mistaken for zero usage.

---

## Technology Stack

| Category | Technologies |
|---|---|
| **Languages** | Python, TypeScript, JavaScript, SQL |
| **Backend** | FastAPI, Uvicorn (ASGI server) |
| **Frontend** | React, Vite, Axios |
| **Database** | PostgreSQL, SQLAlchemy (ORM), Alembic (migrations) |
| **Validation** | Pydantic |
| **Authentication** | JWT, Argon2 |
| **Tokenization** | Hugging Face Transformers |
| **Testing** | Python `unittest` |
| **Version control** | Git, GitHub |

---

## Project Structure

```
llm-sentinel/
|-- backend/
|   |-- app/
|   |   |-- api/         # Route handlers (versioned under /api/v1)
|   |   |-- core/        # Configuration, security, shared utilities
|   |   |-- models/      # SQLAlchemy models
|   |   |-- schemas/     # Pydantic request/response schemas
|   |   |-- services/    # Business logic (including token resolution)
|   |-- alembic/         # Database migrations
|   |-- test_token_counter_resolver.py
|-- frontend/            # React + Vite dashboard
|-- alembic.ini
|-- .gitignore
|-- README.md
```

---

## Getting Started

### Prerequisites

- Python 3.10 or newer
- Node.js 18 or newer
- PostgreSQL 13 or newer

### 1. Clone the repository

```bash
git clone https://github.com/<your-username>/llm-sentinel.git
cd llm-sentinel
```

### 2. Set up the database

Create a PostgreSQL database for the project:

```bash
createdb llm_sentinel
```

### 3. Configure the backend

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file in `backend/` with your settings. Adjust the names to match your configuration:

```env
DATABASE_URL=postgresql://<user>:<password>@localhost:5432/llm_sentinel
SECRET_KEY=<a-long-random-string>
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

### 4. Run database migrations

```bash
alembic upgrade head
```

### 5. Start the backend

```bash
uvicorn app.main:app --reload --port 8098
```

The API is now available at `http://127.0.0.1:8098`.

### 6. Start the frontend

```bash
cd ../frontend
npm install
npm run dev
```

The dashboard is served by Vite (by default at `http://localhost:5173`).

---

## API Documentation

All application endpoints live under the `/api/v1/` prefix.

| Area | Purpose |
|---|---|
| Authentication | Register, log in, and obtain JWT tokens |
| Projects | Create and manage projects |
| Traces | Create and query traces |
| Spans | Record operations within a trace |
| LLM requests | Record model calls and token usage |
| Evaluations | Store and manage evaluation records |
| Health | Service health checks |

Interactive documentation (Swagger UI) is available once the backend is running:

**http://127.0.0.1:8098/docs**

### Example: recording an LLM request

The request below is illustrative. Check Swagger UI for the exact paths and fields.

```bash
curl -X POST http://127.0.0.1:8098/api/v1/llm-requests \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "span_id": "<span-id>",
    "provider": "openai",
    "model": "gpt-4o-mini",
    "input_text": "What is observability?",
    "output_text": "Observability is the ability to understand a system from its outputs."
  }'
```

Because no provider usage is supplied here, the token counts are resolved with the local tokenizer when the model is supported, and the response records that source.

---

## Testing

Run the token resolution tests from the `backend/` directory:

```bash
python -m unittest test_token_counter_resolver.py
```

---

## Design Decisions

- **Provenance over precision.** Token counts are never silently guessed. Each value carries its source, so users can judge how much to trust it.
- **`NULL` means unknown.** Missing token data is stored as `NULL` rather than `0`, which keeps analytics honest.
- **Trace, span, and request separation.** Splitting an execution into three levels allows detailed inspection of one model call without losing the context of the whole run.
- **Layered backend.** Routes, schemas, services, and models are kept in separate modules so business logic (such as token resolution) can be tested without the web layer.
- **Versioned API.** Everything sits under `/api/v1/`, so the API can evolve without breaking existing clients.

---

## Current Scope and Limitations

**Included in the current implementation**

- REST API-based telemetry ingestion
- Trace and span data organization
- LLM request tracking
- Token usage resolution with provenance
- Authentication and project management
- Frontend dashboard
- Evaluation record management (foundation)

**Not included yet**

- Automatic instrumentation of LLM applications
- OpenTelemetry integration
- Third-party evaluation frameworks
- Advanced latency and cost analytics

---

## Roadmap

The items below are planned, not implemented.

### Instrumentation and observability

- [ ] OpenTelemetry for standardized traces, metrics, and logs
- [ ] Automatic instrumentation of supported LLM applications
- [ ] Distributed tracing across multiple services
- [ ] LangSmith integration for established tracing and evaluation workflows

### LLM application integrations

- [ ] LangChain integration (workflows, prompts, model interfaces)
- [ ] LangGraph integration (stateful, multi-step workflows)
- [ ] Provider-specific integrations for token usage collection

### Evaluation

- [ ] DeepEval for relevance, faithfulness, hallucination, and correctness
- [ ] Ragas for RAG evaluation (retrieval and answer quality)
- [ ] Expanded evaluation metrics and benchmarking

### Analytics and dashboard

- [ ] Latency and cost analytics
- [ ] Enhanced dashboards and visualizations

### Engineering

- [ ] Docker and Docker Compose setup
- [ ] CI pipeline (tests and linting on every push)
- [ ] Expanded automated test coverage

---

## Project Status

**Core implementation completed. Future enhancements planned.**

LLM Sentinel is a personal portfolio project built to explore and implement the engineering concepts behind LLM observability platforms.

---

## Author

**<Your Name>**
[GitHub](https://github.com/<your-username>) | [LinkedIn](https://www.linkedin.com/in/<your-profile>)
