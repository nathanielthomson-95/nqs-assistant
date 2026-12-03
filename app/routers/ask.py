"""The /ask endpoints: non-streaming, streaming, and the retrieval debugger.

The non-streaming endpoint is the canonical API; the stream endpoint
assembles the same object incrementally for the UI. Both resolve
jurisdiction the same way (explicit -> centre -> none) so switching
between them never changes the retrieved set.
"""
from __future__ import annotations

import json
import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from app.database import get_db
from app.schemas import (
    ComplianceAnswer,
    Question,
    RetrievalDebugCandidate,
    RetrievalDebugRequest,
    RetrievalDebugResponse,
)
from app.services import jurisdiction as jur
from app.services.llm import (
    _build_prompt,
    _parse_answer_json,
    rewrite_query,
    streaming_answer,
    structured_answer,
)
from app.services.retrieval import (
    MIN_SIMILARITY,
    TOP_K,
    calibrate_confidence,
    format_context,
    retrieve,
    retrieve_debug,
    to_citations,
)

logger = logging.getLogger("nqs.ask")

router = APIRouter(tags=["ask"])


def _rewrite_if_requested(text: str, rewrite: bool) -> str | None:
    if not rewrite:
        return None
    try:
        return rewrite_query(text)
    except Exception as exc:
        logger.warning("query rewrite failed, falling back to original: %s", exc)
        return None


@router.post("/ask", response_model=ComplianceAnswer)
def ask(payload: Question, db: Session = Depends(get_db)) -> ComplianceAnswer:
    jurisdiction = jur.resolve(db, payload.jurisdiction, payload.centre_id)
    rewritten = _rewrite_if_requested(payload.text, payload.rewrite)
    query_text = rewritten or payload.text

    chunks = retrieve(db, query_text, jurisdiction=jurisdiction)
    citations = to_citations(chunks)
    answer = structured_answer(
        payload.text,
        format_context(chunks),
        retrieved=citations,
    )
    answer.confidence = calibrate_confidence(answer.confidence, chunks)
    answer.jurisdiction = jurisdiction
    return answer


@router.post("/ask/stream")
def ask_stream(payload: Question, db: Session = Depends(get_db)):
    """Server-sent events for progressive UI.

    Event order:
        status     -> "retrieving"
        status     -> "rewriting" (only if requested)
        citations  -> the retrieved citations, as soon as retrieval finishes
        status     -> "generating"
        answer     -> the assembled text, in chunks
        complete   -> the final ComplianceAnswer
        error      -> a terminal error

    The frontend uses the first citations event to render chips immediately
    and the complete event to finalise the answer object.
    """
    jurisdiction = jur.resolve(db, payload.jurisdiction, payload.centre_id)

    def event_generator():
        try:
            yield _event("status", {"stage": "retrieving"})

            rewritten = None
            if payload.rewrite:
                yield _event("status", {"stage": "rewriting"})
                rewritten = _rewrite_if_requested(payload.text, True)

            query_text = rewritten or payload.text
            chunks = retrieve(db, query_text, jurisdiction=jurisdiction)
            citations = to_citations(chunks)

            yield _event("citations", {
                "citations": [c.model_dump() for c in citations],
                "rewritten_query": rewritten,
                "jurisdiction": jurisdiction.value if jurisdiction else None,
            })

            yield _event("status", {"stage": "generating"})

            buffer: list[str] = []
            stream_failed = False
            try:
                for text_chunk in streaming_answer(payload.text, format_context(chunks)):
                    buffer.append(text_chunk)
                    yield _event("answer", {"delta": text_chunk})
            except Exception as exc:
                # Stream errored. If nothing has been emitted yet, we can
                # fall back to the non-streaming path and still give the
                # user an answer. If we've already sent tokens we can't
                # safely retry, so re-raise and let the outer handler
                # emit an error event.
                if buffer:
                    raise
                logger.warning("stream start failed, falling back to non-streaming: %s", exc)
                stream_failed = True

            if stream_failed:
                answer = structured_answer(
                    payload.text,
                    format_context(chunks),
                    retrieved=citations,
                )
            else:
                raw = "".join(buffer)
                try:
                    answer = _parse_answer_json(raw, citations)
                except Exception as exc:
                    logger.warning("streaming parse failed, falling back: %s", exc)
                    answer = structured_answer(
                        payload.text,
                        format_context(chunks),
                        retrieved=citations,
                    )

            answer.confidence = calibrate_confidence(answer.confidence, chunks)
            answer.jurisdiction = jurisdiction

            yield _event("complete", answer.model_dump(mode="json"))
        except Exception as exc:
            logger.exception("stream failed")
            yield _event("error", {"message": str(exc)})

    return EventSourceResponse(event_generator())


@router.post("/retrieval/debug", response_model=RetrievalDebugResponse)
def retrieval_debug(payload: RetrievalDebugRequest, db: Session = Depends(get_db)):
    """Expose what retrieval saw, including chunks dropped at the floor.

    Returns every candidate above k, each with its similarity and a flag
    for whether the current floor would keep it. The debugger view uses
    this to show why an answer was or was not grounded.
    """
    rewritten = _rewrite_if_requested(payload.text, False)  # debug does not rewrite silently
    query = payload.text

    chunks, kept = retrieve_debug(
        db,
        query,
        k=payload.k,
        jurisdiction=payload.jurisdiction,
        min_similarity=payload.min_similarity,
    )
    return RetrievalDebugResponse(
        question=payload.text,
        rewritten_question=rewritten,
        candidates=[
            RetrievalDebugCandidate(
                reference=c.source_ref,
                content=c.content,
                similarity=round(c.similarity, 4),
                jurisdiction=c.jurisdiction,
                kept=k,
            )
            for c, k in zip(chunks, kept)
        ],
        floor=payload.min_similarity,
    )


def _event(event_type: str, data: dict) -> dict:
    return {"event": event_type, "data": json.dumps(data, default=str)}
