"""FastAPI application wiring.

Order matters here: logging first so every other import's log line goes to
the right place; middleware wraps the app; routers are registered last.
Each router owns one area of the API and declares its own prefix.
"""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.logging_config import configure as configure_logging
from app.middleware import RateLimitMiddleware, RequestContextMiddleware
from app.routers import ask, centres, content, documents, evals, observations, qip, ratios, reflections, system

configure_logging()


def create_app() -> FastAPI:
    """App factory. Using a factory makes it easy to spin up a fresh app
    for tests, and leaves room for test-only wiring without touching
    production imports."""
    app = FastAPI(
        title="NQS Assistant",
        description=(
            "A compliance question-answering tool for Australian early "
            "childhood education and care centres. Ask a plain-language "
            "question, get an answer with citations back to the exact "
            "regulation or standard."
        ),
        version=settings.version,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(RateLimitMiddleware, requests_per_minute=settings.rate_limit_per_minute)
    app.add_middleware(RequestContextMiddleware)

    app.include_router(system.router)
    app.include_router(ask.router)
    app.include_router(ratios.router)
    app.include_router(evals.router)
    app.include_router(centres.router)
    app.include_router(documents.router)
    app.include_router(content.router)
    app.include_router(reflections.router)
    app.include_router(observations.router)
    app.include_router(qip.router)
    return app


app = create_app()
