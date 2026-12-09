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
