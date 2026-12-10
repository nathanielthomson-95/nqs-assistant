/**
 * API types. Mirrors the backend's app/schemas.py.
 */

export type Jurisdiction =
  | "NSW"
  | "VIC"
  | "QLD"
  | "WA"
  | "SA"
  | "TAS"
  | "ACT"
  | "NT";

export const JURISDICTIONS: { code: Jurisdiction; label: string }[] = [
  { code: "NSW", label: "New South Wales" },
  { code: "VIC", label: "Victoria" },
  { code: "QLD", label: "Queensland" },
  { code: "WA", label: "Western Australia" },
  { code: "SA", label: "South Australia" },
  { code: "TAS", label: "Tasmania" },
  { code: "ACT", label: "Australian Capital Territory" },
  { code: "NT", label: "Northern Territory" },
];

export type Confidence = "high" | "medium" | "low";

export interface Citation {
  reference: string;
  content: string;
  similarity: number;
  jurisdiction: Jurisdiction | null;
}

export interface ComplianceAnswer {
  headline: string;
  answer: string;
  confidence: Confidence;
  citations: Citation[];
  caveat: string | null;
  jurisdiction: Jurisdiction | null;
}

export interface Question {
  text: string;
  centre_id?: number | null;
  jurisdiction?: Jurisdiction | null;
  rewrite?: boolean;
}

/** Two calculation modes for Regulation 123 educator-to-child ratios.
 * per_room (default, safe): each age band ceiled to a whole educator
 *   then summed. For services that staff dedicated age-grouped rooms.
 * service_wide: fractional educators summed across bands then ceiled once.
 *   For genuine mixed-age settings under Regulation 123(2). */
export type RatioMode = "per_room" | "service_wide";

export interface RatioRequest {
  under_24_months: number;
  over_24_under_36_months: number;
  over_36_months_preschool_and_under: number;
  jurisdiction: Jurisdiction;
  mode: RatioMode;
}

export interface RatioBreakdown {
  label: string;
  children: number;
  ratio: string;
  educators_required: number;
  regulation: string;
}

export interface RatioResponse {
  educators_required: number;
  alternate_mode_educators_required: number;
  minimum_two_educators_rule_applied: boolean;
  mode: RatioMode;
  breakdown: RatioBreakdown[];
  jurisdiction: Jurisdiction;
  notes: string[];
}

export interface HealthResponse {
  status: "ok" | "degraded";
  version: string;
  uptime_seconds: number;
  database: "connected" | "disconnected";
  chunks_ingested: number;
  environment: string;
}

// --- Content sync (local offline mirror) ---

export interface ContentVersion {
  /** ISO-8601 string; max(documents.created_at) on the server. */
  latest_at: string;
  chunk_count: number;
}

export interface ChunkRef {
  id: number;
  content_hash: string;
  source_ref: string;
  jurisdiction: Jurisdiction | null;
  document_id: number;
}

export interface ContentManifest {
  chunks: ChunkRef[];
  latest_at: string;
}

export interface ChunkData {
  id: number;
  content: string;
  content_hash: string;
  source_ref: string;
  jurisdiction: Jurisdiction | null;
  document_id: number;
  document_title: string;
}

export interface ChunksBulkRequest {
  ids: number[];
}

export interface ChunksBulkResponse {
  chunks: ChunkData[];
}

export interface SyncResult {
  changed: boolean;
  added: number;
  updated: number;
  removed: number;
  totalLocal: number;
  latestAt: string;
}

export type SyncPhase =
  | "idle"
  | "checking"
  | "manifest"
  | "downloading"
  | "writing"
  | "done"
  | "error";

export interface SyncProgress {
  phase: SyncPhase;
  fraction?: number;
  message?: string;
}

// --- Reflections ---

export type ReflectionKind = "individual" | "team" | "critical";

export type ReflectionAttachmentKind = "photo" | "note" | "link" | "file";

export interface ReflectionAttachment {
  kind: ReflectionAttachmentKind;
  url?: string | null;
  caption?: string | null;
}

export interface Reflection {
  id: number;
  title: string | null;
  body: string;
  kind: ReflectionKind;
  nqs_quality_areas: string[];
  nqs_elements: string[];
  eylf_outcomes: string[];
  mtop_outcomes: string[];
  veyldf_outcomes: string[];
  tags: string[];
  attachments: ReflectionAttachment[];
  children: string[];
  jurisdiction: Jurisdiction | null;
  centre_id: number | null;
  author: string;
  reflected_on: string;
  mood: string | null;
  is_private: boolean;
  created_at: string;
  updated_at: string;
  /** When this reflection was promoted from an observation, the source id. */
  promoted_from_observation_id: number | null;
}

export interface ReflectionCreate {
  title?: string | null;
  body: string;
  kind?: ReflectionKind;
  nqs_quality_areas?: string[];
  nqs_elements?: string[];
  eylf_outcomes?: string[];
  mtop_outcomes?: string[];
  veyldf_outcomes?: string[];
  tags?: string[];
  attachments?: ReflectionAttachment[];
  children?: string[];
  jurisdiction?: Jurisdiction | null;
  centre_id?: number | null;
  author: string;
  reflected_on?: string | null;
  mood?: string | null;
  is_private?: boolean;
}

export type ReflectionUpdate = Partial<ReflectionCreate>;

// --- Observations ---

/** Raw-capture observations. Lightweight by design - no framework tags,
 * no analysis. Educators promote them to reflections when ready to think
 * them through. The observation is not consumed on promotion; it stays
 * as the raw record and the reflection carries a back-reference. */
export interface Observation {
  id: number;
  body: string;
  observed_on: string;
  author: string;
  children: string[];
  duration_minutes: number | null;
  setting: string | null;
  centre_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface ObservationCreate {
  body: string;
  observed_on?: string | null;
  author: string;
  children?: string[];
  duration_minutes?: number | null;
  setting?: string | null;
  centre_id?: number | null;
}

export type ObservationUpdate = Partial<ObservationCreate>;

export interface ObservationPromoteRequest {
  title?: string | null;
  kind?: ReflectionKind;
}

// Framework lookup payload from /frameworks

export interface FrameworkItem {
  id: string;
  label: string;
  description: string;
}

export interface Frameworks {
  nqs_quality_areas: FrameworkItem[];
  nqs_elements: FrameworkItem[];
  eylf_outcomes: FrameworkItem[];
  mtop_outcomes: FrameworkItem[];
  veyldf_outcomes: FrameworkItem[];
  reflection_kinds: FrameworkItem[];
}

// --- QIP (Quality Improvement Plan) ---
//
// Mirrors backend app/schemas.py. See services/qip.py for persistence.

export type QipKind = "strength" | "improvement";
export type QipStatus = "proposed" | "active" | "achieved" | "carried_forward";
export type QipQualityArea = "1" | "2" | "3" | "4" | "5" | "6" | "7";
export type ExceedingTheme =
  | "critical_reflection"
  | "embedded_practice"
  | "meaningful_engagement";

export type QipEvidenceKind =
  | "reflection"
  | "document"
  | "note"
  | "external";

export interface QipProgressNote {
  date: string;
  note: string;
  author: string;
}

/** Mirrors backend app/schemas.py QipEvidence. kind=reflection carries
 * reflection_id + a caption/note; kind=external carries url + caption;
 * kind=document or note carries just caption and note. */
export interface QipEvidence {
  kind: QipEvidenceKind;
  reflection_id?: number | null;
  caption?: string | null;
  url?: string | null;
  note?: string | null;
}

export interface QipGoal {
  id: number;
  title: string;
  quality_area: QipQualityArea;
  kind: QipKind;
  status: QipStatus;
  current_practice: string;
  goal_statement: string;
  strategies: string;
  success_measure: string;
  responsibility: string | null;
  timeframe_text: string | null;
  target_date: string | null;
  family_input: string | null;
  child_voice: string | null;
  nqs_elements: string[];
  eylf_outcomes: string[];
  mtop_outcomes: string[];
  veyldf_outcomes: string[];
  exceeding_themes: ExceedingTheme[];
  progress_notes: QipProgressNote[];
  evidence: QipEvidence[];
  centre_id: number | null;
  author: string;
  created_at: string;
  updated_at: string;
  /** Set when the goal was created from a suggestion via "Use as draft". */
  source_suggestion_fingerprint: string | null;
  /** Reflection IDs the originating suggestion cited. Empty for hand-written goals. */
  source_reflection_ids: number[];
}

export interface QipGoalCreate {
  title: string;
  quality_area: QipQualityArea;
  kind: QipKind;
  status?: QipStatus;
  current_practice?: string;
  goal_statement?: string;
  strategies?: string;
  success_measure?: string;
  responsibility?: string | null;
  timeframe_text?: string | null;
  target_date?: string | null;
  family_input?: string | null;
  child_voice?: string | null;
  nqs_elements?: string[];
  eylf_outcomes?: string[];
  mtop_outcomes?: string[];
  veyldf_outcomes?: string[];
  exceeding_themes?: ExceedingTheme[];
  progress_notes?: QipProgressNote[];
  evidence?: QipEvidence[];
  centre_id?: number | null;
  author: string;
  source_suggestion_fingerprint?: string | null;
  source_reflection_ids?: number[];
}

/** Returns true when all four Reg 55 body sections have content, marking
 * the goal as ready to be surfaced at A&R. */
export function isGoalComplete(goal: QipGoal): boolean {
  return Boolean(
    goal.current_practice.trim() &&
      goal.goal_statement.trim() &&
      goal.strategies.trim() &&
      goal.success_measure.trim(),
  );
}

export type QipGoalUpdate = Partial<QipGoalCreate>;

// --- QIP pattern-surfacing assist (Session 2a) ---

export interface QipSuggestionReason {
  reflection_id: number;
  reflection_date: string; // ISO date
  quote: string;
}

export interface SuggestionFrameworkTags {
  nqs_elements: string[];
  eylf_outcomes: string[];
  mtop_outcomes: string[];
  veyldf_outcomes: string[];
}

export interface QipSuggestion {
  fingerprint: string;
  title: string;
  quality_area: QipQualityArea;
  kind: QipKind;
  pattern_summary: string;
  reasons: QipSuggestionReason[];
  cited_reflection_ids: number[];
  framework_tags: SuggestionFrameworkTags;
}

export interface QipCoverageGap {
  quality_area: QipQualityArea;
  reflection_count: number;
  note: string;
}

export interface QipSuggestRequest {
  recency_days?: number;
  author: string;
  centre_id?: number | null;
}

export interface QipSuggestResponse {
  suggestions: QipSuggestion[];
  coverage_gaps: QipCoverageGap[];
  reflections_analyzed: number;
  window_start: string;
  window_end: string;
}

export interface QipDismissSuggestion {
  fingerprint: string;
  author: string;
  centre_id?: number | null;
  suggestion_title: string;
  suggestion_qa: QipQualityArea;
  suggestion_kind: QipKind;
  cited_reflection_ids: number[];
}

/** Human-readable labels and hints for the UI. The hint is the one-line
 * plain-language gist of what the QA is actually about, so the educator
 * doesn't have to remember the official wording. */
export const QIP_QUALITY_AREAS: {
  id: QipQualityArea;
  label: string;
  hint: string;
}[] = [
  { id: "1", label: "Educational program and practice", hint: "What you plan, how you program, how children learn." },
  { id: "2", label: "Children's health and safety", hint: "Food, sleep, hygiene, supervision, keeping children safe." },
  { id: "3", label: "Physical environment", hint: "The spaces indoors and out, resources, sustainability." },
  { id: "4", label: "Staffing arrangements", hint: "Ratios, qualifications, continuity, how the team works together." },
  { id: "5", label: "Relationships with children", hint: "How educators relate to children; children's relationships with each other." },
  { id: "6", label: "Collaborative partnerships", hint: "Families and the wider community." },
  { id: "7", label: "Governance and leadership", hint: "How the service is led, policies, continuous improvement." },
];

export const EXCEEDING_THEMES: {
  id: ExceedingTheme;
  label: string;
  hint: string;
}[] = [
  {
    id: "embedded_practice",
    label: "Practice is embedded in service operations",
    hint: "It's just how we do things, not a one-off.",
  },
  {
    id: "critical_reflection",
    label: "Practice is informed by critical reflection",
    hint: "The team reflects, challenges, and refines.",
  },
  {
    id: "meaningful_engagement",
    label: "Practice is shaped by meaningful engagement with families and/or the community",
    hint: "Families and community genuinely shape what we do.",
  },
];

// Link assist

export interface ReflectionAssistSuggestion {
  id: string;
  label: string;
  reason: string;
}

export interface ReflectionAssistResult {
  suggested_kind: ReflectionKind | null;
  nqs_quality_areas: ReflectionAssistSuggestion[];
  nqs_elements: ReflectionAssistSuggestion[];
  eylf_outcomes: ReflectionAssistSuggestion[];
  mtop_outcomes: ReflectionAssistSuggestion[];
  veyldf_outcomes: ReflectionAssistSuggestion[];
  /** Server-side error that prevented the assist from completing.
   * When set, the UI should show this instead of the "no suggestions" state. */
  error?: string | null;
}
