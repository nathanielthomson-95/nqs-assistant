// Mirrors app/schemas.py. Kept hand-written rather than generated to stay
// small and reviewable; the backend's OpenAPI is the source of truth.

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

/** Two calculation modes for Regulation 123.
 * per_room (default, safe): each age band ceiled to a whole educator then summed.
 * service_wide: fractional educators summed across bands then ceiled once. */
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

export interface StatsResponse {
  chunks_ingested: number;
  chunks_with_embeddings: number;
  chunks_by_jurisdiction: Record<string, number>;
  centres: number;
  documents: number;
}

export interface RetrievalDebugCandidate {
  reference: string;
  content: string;
  similarity: number;
  jurisdiction: Jurisdiction | null;
  kept: boolean;
}

export interface RetrievalDebugResponse {
  question: string;
  rewritten_question: string | null;
  candidates: RetrievalDebugCandidate[];
  floor: number;
}

export interface EvalRun {
  id: number;
  ran_at: string;
  total: number;
  passed: number;
  pass_rate: number;
  notes: string | null;
}

export interface EvalCaseResult {
  question: string;
  passed: boolean;
  detail: string;
  expected_refusal: boolean;
  retrieved_refs: string[];
}

export interface EvalRunDetail extends EvalRun {
  cases: EvalCaseResult[];
}
