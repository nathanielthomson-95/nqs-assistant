"""Test harness.

The autouse fixture stubs every path that would reach the Gemini API, so
the full suite runs offline in CI. Patches target the names where they
are USED (app.routers.ask), not where they are defined, which is the one
rule to remember with monkeypatching.
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

import app.models as _models  # noqa: F401 - registers tables on Base.metadata
from app.database import Base, get_db
from app.main import app
from app.schemas import Citation, ComplianceAnswer

TEST_DATABASE_URL = "postgresql+psycopg2://nqs:localdev@localhost:5432/nqs_test"

engine = create_engine(TEST_DATABASE_URL)
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False)


@pytest.fixture
def db_session():
    """Fresh tables for every test.

    The extension is created here rather than assumed, because CI
    provisions a blank Postgres on every run.
    """
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    Base.metadata.create_all(engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)


STUB_ANSWER = ComplianceAnswer(
    headline="One educator to four children.",
    answer="For children from birth to 24 months, the ratio is 1:4.",
    confidence="high",
    citations=[Citation(reference="Regulation 123", content="stub content", similarity=0.88)],
)


@pytest.fixture(autouse=True)
def no_real_llm_calls(monkeypatch):
    """Stub every path that would reach the Gemini API.

    The router imports these names, so the patch targets
    app.routers.ask.retrieve and app.routers.ask.structured_answer.
    Centres and documents tests never hit these paths, so the patches are
    cheap.
    """
    monkeypatch.setattr(
        "app.routers.ask.retrieve",
        lambda db, question, k=8, jurisdiction=None, min_similarity=0.55: [],
    )
    monkeypatch.setattr(
        "app.routers.ask.retrieve_debug",
        lambda db, question, k, jurisdiction, min_similarity: ([], []),
    )
    monkeypatch.setattr("app.routers.ask.to_citations", lambda chunks: [])
    monkeypatch.setattr(
        "app.routers.ask.structured_answer",
        lambda question, context="", retrieved=None: STUB_ANSWER,
    )
    monkeypatch.setattr(
        "app.routers.ask.calibrate_confidence",
        lambda model_confidence, chunks: model_confidence,
    )
    monkeypatch.setattr(
        "app.routers.ask.rewrite_query",
        lambda q: "educator to child ratio, Regulation 123",
    )


@pytest.fixture
def client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    yield TestClient(app)
    app.dependency_overrides.clear()
