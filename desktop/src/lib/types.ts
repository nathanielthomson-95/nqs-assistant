/**
 * API types. Mirrors the backend's app/schemas.py.
 *
 * Kept hand-written rather than generated because the backend's OpenAPI
 * is the authoritative source and these are small enough to maintain.
 * Imported by every page and by the store.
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

export interface RatioRequest {
  under_24_months: number;
  over_24_under_36_months: number;
  over_36_months_preschool_and_under: number;
  jurisdiction: Jurisdiction;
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
  minimum_two_educators_rule_applied: boolean;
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
