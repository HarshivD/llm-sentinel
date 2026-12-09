from fastapi import APIRouter

from app.api.v1.endpoints import (
    health,
    auth,
    projects,
    traces,
    spans,
    llm_requests,
    evaluations,
)

api_router = APIRouter()

api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(projects.router)
api_router.include_router(traces.router)
api_router.include_router(spans.router)
api_router.include_router(llm_requests.router)
api_router.include_router(evaluations.router)
