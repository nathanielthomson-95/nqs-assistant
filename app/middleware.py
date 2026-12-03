"""Request-scoped middleware: request id, timing, simple rate limit.

The rate limiter is a fixed-window in-memory bucket. Fine for a single-
instance free-tier deploy and for the free Gemini key that sits behind it.
Any serious deployment would swap this for a Redis-backed limiter, but
that would be premature here.
"""
from __future__ import annotations

import logging
import time
import uuid
from collections import defaultdict, deque

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse, Response

logger = logging.getLogger("nqs.http")


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Assign a request id, time the request, log one structured line."""

    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        request.state.request_id = request_id

        started = time.perf_counter()
        response: Response = await call_next(request)
        elapsed_ms = (time.perf_counter() - started) * 1000

        response.headers["x-request-id"] = request_id
        logger.info(
            "request",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "latency_ms": round(elapsed_ms, 2),
            },
        )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Fixed-window per-IP limit on model-calling endpoints.

    Only applies to the paths listed; everything else is unlimited, so
    health checks and the stats endpoint never contribute to the budget.
    """

    LIMITED_PATHS = {"/ask", "/ask/stream", "/retrieval/debug"}

    def __init__(self, app, requests_per_minute: int):
        super().__init__(app)
        self.requests_per_minute = requests_per_minute
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        if request.url.path not in self.LIMITED_PATHS:
            return await call_next(request)

        now = time.monotonic()
        window_start = now - 60
        ip = request.client.host if request.client else "unknown"
        bucket = self._buckets[ip]

        while bucket and bucket[0] < window_start:
            bucket.popleft()

        if len(bucket) >= self.requests_per_minute:
            retry_after = max(1, int(60 - (now - bucket[0])))
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Rate limit exceeded.",
                    "retry_after": retry_after,
                },
                headers={"retry-after": str(retry_after)},
            )

        bucket.append(now)
        return await call_next(request)
