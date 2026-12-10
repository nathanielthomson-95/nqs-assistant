"""Request and response models.

Phase 3 shape: headline + answer + Citation objects that carry the retrieved
text so the UI can expand them without a second round trip. Jurisdiction is
accepted on each request and filtered against at retrieval time; it is also
stored on Centre and can be resolved by centre_id.
"""
from datetime import date, datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Jurisdiction(str, Enum):
    """Australian states and territories where the National Law applies.

    The National Law is applied by each state and territory, and Chapter 7 of
    the National Regulations carries jurisdiction-specific transitional
    provisions. Ratios, qualifications and some notification timeframes
    differ between them, so a centre's jurisdiction decides which chunks are
    in scope.
    """
    NSW = "NSW"
    VIC = "VIC"
    QLD = "QLD"
    WA = "WA"
    SA = "SA"
    TAS = "TAS"
    ACT = "ACT"
    NT = "NT"


Confidence = Literal["high", "medium", "low"]


class Citation(BaseModel):
    """A single source extract the model may draw on.

    reference  : "Regulation 123, page 134" - matches source_ref on the chunk
    content    : the chunk text itself, so the UI can expand it in place
    similarity : cosine similarity against the question, 0 to 1
    jurisdiction: null for base regulations, set for Chapter 7 provisions
    """
    reference: str
    content: str
    similarity: float = Field(ge=0.0, le=1.0)
    jurisdiction: Jurisdiction | None = None


class ComplianceAnswer(BaseModel):
    """The response from /ask.

    headline is the one-line lead a director reads first; answer is the
    short explanation beneath it; citations carry the evidence the UI can
    expand. confidence combines the model's own assessment with the top
    retrieval similarity, so a confident answer backed by a 0.6 chunk is
    not labelled high.
    """
    headline: str
    answer: str
    confidence: Confidence
    citations: list[Citation] = []
    caveat: str | None = None
    jurisdiction: Jurisdiction | None = None


class Question(BaseModel):
    """A question posted to /ask or /ask/stream.

    centre_id and jurisdiction both resolve to a jurisdiction at retrieval
    time, in that order: an explicit jurisdiction wins, then the centre's,
    then no filter (base regulations only).
    """
    text: str = Field(min_length=5, max_length=500)
    centre_id: int | None = None
    jurisdiction: Jurisdiction | None = None
    rewrite: bool = Field(
        default=False,
        description=(
            "Expand the question into search terms via a short LLM call "
            "before embedding. Costs one extra call; helps on terse or "
            "jargon-free wording."
        ),
    )


# --- Streaming ---

StreamEventType = Literal[
    "status",      # intermediate state: retrieving, rewriting, generating
    "citations",   # retrieved citations, emitted as soon as retrieval finishes
    "headline",    # the headline, emitted as soon as the model produces it
    "answer",      # full answer text, emitted once complete
    "complete",    # final ComplianceAnswer object
    "error",       # a terminal error
]


class StreamEvent(BaseModel):
    """One event in the /ask/stream SSE channel.

    The frontend reads these as EventSource messages. 'complete' always
    carries the full ComplianceAnswer; everything else is progressive
    enrichment to show the UI early.
    """
    type: StreamEventType
    data: dict


# --- Ratios ---

RatioMode = Literal["per_room", "service_wide"]


class RatioRequest(BaseModel):
    """A snapshot of a room: how many children of each age band are present.

    All counts default to zero. Totals are checked against the operational
    rules in the response (minimum two educators from the second child
    onwards, for example).

    mode selects the calculation method:
    - "per_room" (default, safe): each age band ceiled to a whole educator
      then summed. Models dedicated age-grouped rooms where an educator
      cannot physically share two rooms at once.
    - "service_wide": fractional educators summed across bands then ceiled
      once. Only valid for genuine mixed-age settings under Reg 123(2).
    """
    under_24_months: int = Field(default=0, ge=0, le=200)
    over_24_under_36_months: int = Field(default=0, ge=0, le=200)
    over_36_months_preschool_and_under: int = Field(default=0, ge=0, le=200)
    jurisdiction: Jurisdiction = Jurisdiction.NSW
    mode: RatioMode = "per_room"


class RatioBreakdown(BaseModel):
    """Per-age-band breakdown. educators_required is the EXACT fraction
    the band contributes, regardless of mode; the UI can show "0.40" so
    a director can see how the band adds up."""
    label: str
    children: int
    ratio: str
    educators_required: float
    regulation: str


class RatioResponse(BaseModel):
    educators_required: int
    alternate_mode_educators_required: int
    minimum_two_educators_rule_applied: bool
    mode: RatioMode
    breakdown: list[RatioBreakdown]
    jurisdiction: Jurisdiction
    notes: list[str] = []


# --- Debug / observability ---

class RetrievalDebugRequest(BaseModel):
    text: str = Field(min_length=3, max_length=500)
    jurisdiction: Jurisdiction | None = None
    k: int = Field(default=12, ge=1, le=30)
    min_similarity: float = Field(default=0.0, ge=0.0, le=1.0)


class RetrievalDebugCandidate(BaseModel):
    reference: str
    content: str
    similarity: float
    jurisdiction: Jurisdiction | None
    kept: bool


class RetrievalDebugResponse(BaseModel):
    question: str
    rewritten_question: str | None
    candidates: list[RetrievalDebugCandidate]
    floor: float


# --- Content sync (Precedent desktop offline mirror) ---

class ContentVersion(BaseModel):
    """Cheap signal returned by /content/version.

    `latest_at` is the max(documents.created_at) in the store. Clients
    record it after every successful sync and only pull the manifest if
    it has advanced.
    """
    latest_at: datetime
    chunk_count: int


class ChunkRef(BaseModel):
    """One row in the content manifest. Carries no body text so the whole
    manifest stays light; `content_hash` lets the client spot changed
    chunks without downloading them.
    """
    id: int
    content_hash: str
    source_ref: str
    jurisdiction: Jurisdiction | None
    document_id: int


class ContentManifest(BaseModel):
    chunks: list[ChunkRef]
    latest_at: datetime


class ChunkData(BaseModel):
    """Full chunk text returned by /content/chunks. Includes the parent
    document title so the client can render a chunk without a second
    round trip.
    """
    id: int
    content: str
    content_hash: str
    source_ref: str
    jurisdiction: Jurisdiction | None
    document_id: int
    document_title: str


class ChunksBulkRequest(BaseModel):
    ids: list[int] = Field(..., min_length=1, max_length=500)


class ChunksBulkResponse(BaseModel):
    chunks: list[ChunkData]


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    version: str
    uptime_seconds: float
    database: Literal["connected", "disconnected"]
    chunks_ingested: int
    environment: str


class StatsResponse(BaseModel):
    chunks_ingested: int
    chunks_with_embeddings: int
    chunks_by_jurisdiction: dict[str, int]
    centres: int
    documents: int


# --- Evaluation ---

class EvalCaseResult(BaseModel):
    question: str
    passed: bool
    detail: str
    expected_refusal: bool
    retrieved_refs: list[str]


class EvalRun(BaseModel):
    id: int
    ran_at: datetime
    total: int
    passed: int
    pass_rate: float
    notes: str | None = None


class EvalRunDetail(EvalRun):
    cases: list[EvalCaseResult]


# --- CRUD (unchanged in shape, jurisdiction added to Centre) ---

class DocumentCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    body: str = Field(min_length=1)
    source_url: str | None = None
    centre_id: int | None = None


class DocumentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    body: str
    source_url: str | None
    created_at: datetime
    centre_id: int | None


class CentreCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    state: Jurisdiction


class CentreRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    state: Jurisdiction


# --- Reflections ---

class ReflectionKind(str, Enum):
    """individual : an educator's own reflection
    team       : reached with colleagues (team meeting, programming)
    critical   : the ACECQA Exceeding theme; interrogates assumptions"""
    INDIVIDUAL = "individual"
    TEAM = "team"
    CRITICAL = "critical"


class ReflectionAttachmentKind(str, Enum):
    """photo : an image (child's work, provocation, environment)
    note   : a free-text note added as attachment rather than body
    link   : a URL (framework guide, article, document)
    file   : a document the educator uploaded"""
    PHOTO = "photo"
    NOTE = "note"
    LINK = "link"
    FILE = "file"


class ReflectionAttachment(BaseModel):
    kind: ReflectionAttachmentKind
    url: str | None = None
    caption: str | None = None


class ReflectionBase(BaseModel):
    """Fields shared across create and read. Framework tag lists carry
    the string ids defined in app.services.frameworks (e.g. "1.3.2" for
    an NQS element; "3" for an EYLF outcome). Tag ids are strings to
    match what the client renders as chips."""
    title: str | None = Field(default=None, max_length=300)
    body: str = Field(min_length=1)
    kind: ReflectionKind = ReflectionKind.INDIVIDUAL
    nqs_quality_areas: list[str] = []
    nqs_elements: list[str] = []
    eylf_outcomes: list[str] = []
    mtop_outcomes: list[str] = []
    veyldf_outcomes: list[str] = []
    tags: list[str] = []
    attachments: list[ReflectionAttachment] = []
    children: list[str] = []
    jurisdiction: Jurisdiction | None = None
    centre_id: int | None = None
    author: str = Field(min_length=1, max_length=200)
    reflected_on: date | None = None
    mood: str | None = Field(default=None, max_length=40)
    is_private: bool = True


class ReflectionCreate(ReflectionBase):
    pass


class ReflectionUpdate(BaseModel):
    """Partial update. Any field left unset is untouched; lists set to []
    clear the field."""
    title: str | None = Field(default=None, max_length=300)
    body: str | None = Field(default=None, min_length=1)
    kind: ReflectionKind | None = None
    nqs_quality_areas: list[str] | None = None
    nqs_elements: list[str] | None = None
    eylf_outcomes: list[str] | None = None
    mtop_outcomes: list[str] | None = None
    veyldf_outcomes: list[str] | None = None
    tags: list[str] | None = None
    attachments: list[ReflectionAttachment] | None = None
    children: list[str] | None = None
    jurisdiction: Jurisdiction | None = None
    centre_id: int | None = None
    author: str | None = Field(default=None, min_length=1, max_length=200)
    reflected_on: date | None = None
    mood: str | None = Field(default=None, max_length=40)
    is_private: bool | None = None


class ReflectionRead(ReflectionBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime
    promoted_from_observation_id: int | None = None


# --- Observations ---

class ObservationBase(BaseModel):
    """Raw capture of what an educator saw. No framework tags; analysis
    happens at the reflection layer, not here. duration_minutes and setting
    are optional context the educator can skip."""
    body: str = Field(min_length=1)
    observed_on: date | None = None
    author: str = Field(min_length=1, max_length=200)
    children: list[str] = []
    duration_minutes: int | None = Field(default=None, ge=0, le=720)
    setting: str | None = Field(default=None, max_length=200)
    centre_id: int | None = None


class ObservationCreate(ObservationBase):
    pass


class ObservationUpdate(BaseModel):
    """Partial update. Any unset field is untouched."""
    body: str | None = Field(default=None, min_length=1)
    observed_on: date | None = None
    author: str | None = Field(default=None, min_length=1, max_length=200)
    children: list[str] | None = None
    duration_minutes: int | None = Field(default=None, ge=0, le=720)
    setting: str | None = Field(default=None, max_length=200)
    centre_id: int | None = None


class ObservationRead(ObservationBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class ObservationPromoteRequest(BaseModel):
    """Optional overrides when promoting an observation to a reflection.
    If title is unset, the reflection opens with no title (educator adds
    one as they write). kind defaults to 'individual'; the educator can
    change it from the reflection edit flow."""
    title: str | None = Field(default=None, max_length=300)
    kind: ReflectionKind = ReflectionKind.INDIVIDUAL


# --- QIP ---

class QipKind(str, Enum):
    """strength    : a current practice the service celebrates and plans to keep
    improvement : an area the service wants to lift

    QIPs under ACECQA's expectation document BOTH; a plan that lists
    only improvements and no strengths misses the mandate."""
    STRENGTH = "strength"
    IMPROVEMENT = "improvement"


class QipStatus(str, Enum):
    """proposed         : drafted, not yet acted on
    active           : in effect and being worked on
    achieved         : outcome reached
    carried_forward  : rolled into the next planning cycle (not done, not dropped)"""
    PROPOSED = "proposed"
    ACTIVE = "active"
    ACHIEVED = "achieved"
    CARRIED_FORWARD = "carried_forward"


class ExceedingTheme(str, Enum):
    """The three themes a service must demonstrate at the standard level
    to be rated Exceeding NQS for that standard."""
    CRITICAL_REFLECTION = "critical_reflection"
    EMBEDDED_PRACTICE = "embedded_practice"
    MEANINGFUL_ENGAGEMENT = "meaningful_engagement"


class QipQualityArea(str, Enum):
    """The seven NQS Quality Areas. Stored as strings "1".."7"."""
    QA1 = "1"
    QA2 = "2"
    QA3 = "3"
    QA4 = "4"
    QA5 = "5"
    QA6 = "6"
    QA7 = "7"


class QipProgressNote(BaseModel):
    """One note appended to a goal over time. 'author' is free text now,
    user_id FK when auth lands."""
    date: date
    note: str = Field(min_length=1)
    author: str = Field(min_length=1, max_length=200)


class QipEvidenceKind(str, Enum):
    """reflection : links to a Reflection row by id
    document   : a file or external link
    note       : a free-text note
    external   : a reference outside the system (ACECQA guide page etc)"""
    REFLECTION = "reflection"
    DOCUMENT = "document"
    NOTE = "note"
    EXTERNAL = "external"


class QipEvidence(BaseModel):
    kind: QipEvidenceKind
    reflection_id: int | None = None
    caption: str | None = None
    url: str | None = None
    note: str | None = None


class QipGoalBase(BaseModel):
    """Fields shared across create and read. All long-text body fields
    default to empty string so a goal can be saved as a bare title +
    QA + kind and fleshed out later. This matches how ACECQA say
    services actually build QIPs - iteratively, not in one sitting."""
    title: str = Field(min_length=1, max_length=300)
    quality_area: QipQualityArea
    kind: QipKind
    status: QipStatus = QipStatus.PROPOSED

    current_practice: str = ""
    goal_statement: str = ""
    strategies: str = ""
    success_measure: str = ""

    responsibility: str | None = Field(default=None, max_length=200)
    timeframe_text: str | None = Field(default=None, max_length=200)
    target_date: date | None = None

    family_input: str | None = None
    child_voice: str | None = None

    nqs_elements: list[str] = []
    eylf_outcomes: list[str] = []
    mtop_outcomes: list[str] = []
    veyldf_outcomes: list[str] = []
    exceeding_themes: list[ExceedingTheme] = []

    progress_notes: list[QipProgressNote] = []
    evidence: list[QipEvidence] = []

    centre_id: int | None = None
    author: str = Field(min_length=1, max_length=200)

    # Provenance - set when creating from a suggestion. Both nullable;
    # hand-written goals leave them empty.
    source_suggestion_fingerprint: str | None = Field(
        default=None, max_length=64
    )
    source_reflection_ids: list[int] = []


class QipGoalCreate(QipGoalBase):
    pass


class QipGoalUpdate(BaseModel):
    """Partial update. Any field left unset is untouched; lists set to
    [] clear the field. Empty strings on body fields are allowed and
    mean 'cleared', matching how educators iterate."""
    title: str | None = Field(default=None, min_length=1, max_length=300)
    quality_area: QipQualityArea | None = None
    kind: QipKind | None = None
    status: QipStatus | None = None

    current_practice: str | None = None
    goal_statement: str | None = None
    strategies: str | None = None
    success_measure: str | None = None

    responsibility: str | None = Field(default=None, max_length=200)
    timeframe_text: str | None = Field(default=None, max_length=200)
    target_date: date | None = None

    family_input: str | None = None
    child_voice: str | None = None

    nqs_elements: list[str] | None = None
    eylf_outcomes: list[str] | None = None
    mtop_outcomes: list[str] | None = None
    veyldf_outcomes: list[str] | None = None
    exceeding_themes: list[ExceedingTheme] | None = None

    progress_notes: list[QipProgressNote] | None = None
    evidence: list[QipEvidence] | None = None

    centre_id: int | None = None
    author: str | None = Field(default=None, min_length=1, max_length=200)

    source_suggestion_fingerprint: str | None = Field(default=None, max_length=64)
    source_reflection_ids: list[int] | None = None


class QipGoalRead(QipGoalBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


# --- QIP suggest (Session 2a) ---

class QipSuggestionReason(BaseModel):
    """One piece of evidence backing a suggestion.

    The whole point of this feature is that reasoning must be auditable:
    a short quoted snippet from a specific reflection, with the reflection's
    id and date so the educator can open the source to check. No AI prose
    summaries - the quote is the reason.
    """
    reflection_id: int
    reflection_date: date
    quote: str = Field(min_length=1, max_length=500)


class SuggestionFrameworkTags(BaseModel):
    """Union of framework tags from the reflections that back a suggestion.

    This is a mechanical roll-up, not an AI judgement: whichever tags the
    educator chose when writing each cited reflection, surfaced together
    at the goal level. The educator reviews and unticks any that apply to
    the reflection but not to the goal.
    """
    nqs_elements: list[str] = []
    eylf_outcomes: list[str] = []
    mtop_outcomes: list[str] = []
    veyldf_outcomes: list[str] = []


class QipSuggestion(BaseModel):
    """A candidate QIP goal surfaced from a pattern across reflections.

    Never writes the goal itself. 'title' is a short label the educator
    might rewrite entirely; 'pattern_summary' is one sentence stating the
    pattern Gemini noticed, not a draft of the goal statement.

    'framework_tags' is the union of tags from the cited reflections. Safe
    to pre-populate on the goal with a review step; the educator decides
    whether each tag applies at the goal level too.
    """
    fingerprint: str = Field(min_length=16, max_length=64)
    title: str = Field(min_length=1, max_length=200)
    quality_area: QipQualityArea
    kind: QipKind
    pattern_summary: str = Field(min_length=1, max_length=400)
    reasons: list[QipSuggestionReason] = Field(min_length=3)
    cited_reflection_ids: list[int] = Field(min_length=3)
    framework_tags: SuggestionFrameworkTags = SuggestionFrameworkTags()


class CoverageGap(BaseModel):
    """A QA that is thinly or not at all reflected on in the window.

    Surfaced as awareness, not as a proposed goal. Finger-wagging goal
    proposals in underrepresented QAs read poorly; a gentle "thin
    coverage: QA4, QA7" lets the educator decide what to do with it.
    """
    quality_area: QipQualityArea
    reflection_count: int = Field(ge=0)
    note: str = Field(min_length=1, max_length=200)


class QipSuggestRequest(BaseModel):
    """Trigger a scan over the author's reflections.

    recency_days : how far back to look. 30-180 is the UI range; the
                   service clamps outside that to avoid a scan either so
                   narrow it's meaningless or so broad it drags in
                   already-addressed material.
    author       : scopes reflections and fingerprint dedupe per user.
    centre_id    : optional; when set, scopes to that centre's
                   reflections too.
    """
    recency_days: int = Field(default=60, ge=7, le=365)
    author: str = Field(min_length=1, max_length=200)
    centre_id: int | None = None


class QipSuggestResponse(BaseModel):
    """The scan result.

    suggestions           : at most 5, each citing >= 3 reflections.
    coverage_gaps         : QAs with thin coverage in the window.
    reflections_analyzed  : how many reflections the scan looked at.
    window_start / end    : the dates Gemini actually saw, so the UI
                            can caption the scan honestly.
    """
    suggestions: list[QipSuggestion] = []
    coverage_gaps: list[CoverageGap] = []
    reflections_analyzed: int = Field(ge=0)
    window_start: date
    window_end: date


class QipDismissSuggestion(BaseModel):
    """Dismiss a specific suggestion so it doesn't come back.

    Keyed by the fingerprint the server computed and returned on the
    original scan. Metadata snapshot (title, QA, kind, cited ids) is
    stored so we can learn later without re-deriving the suggestion.
    """
    fingerprint: str = Field(min_length=16, max_length=64)
    author: str = Field(min_length=1, max_length=200)
    centre_id: int | None = None
    suggestion_title: str = Field(min_length=1, max_length=300)
    suggestion_qa: QipQualityArea
    suggestion_kind: QipKind
    cited_reflection_ids: list[int] = []
