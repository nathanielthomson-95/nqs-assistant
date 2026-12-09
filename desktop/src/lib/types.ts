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
