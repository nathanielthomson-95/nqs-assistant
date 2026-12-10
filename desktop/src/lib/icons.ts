/**
 * Precedent icon vocabulary.
 *
 * One icon per concept. Use these imports instead of picking from lucide
 * ad-hoc so the same concept shows the same icon wherever it appears.
 * If a new concept appears that isn't here, add it here first (with a
 * short comment on why that icon was chosen), then use it. Keeps the
 * visual language intentional.
 */
export {
  // Modules (sidebar + page headers)
  MessageSquareText as AskIcon,        // Compliance Q&A
  Calculator as RatioIcon,              // Ratio calculator
  Eye as ObservationIcon,               // Observation (raw capture: "what I saw")
  NotebookPen as ReflectionIcon,        // Reflection (processed thinking)
  Target as QipIcon,                    // QIP goal / improvement
  Sparkles as StrengthIcon,             // QIP strength
  Target as ImprovementIcon,            // QIP improvement
  Wand2 as WizardIcon,                  // First-time wizard, guided flows
  Settings as SettingsIcon,             // Settings
  FileText as PolicyIcon,               // Policies
  ScrollText as DecisionsIcon,          // Decision log
  AlertOctagon as IncidentIcon,         // Incidents
  BadgeCheck as QualificationIcon,      // Qualifications
  ClipboardCheck as SelfAssessIcon,     // Self-assessment
  ListChecks as ScenariosIcon,          // Scenarios

  // Actions
  Plus as AddIcon,                      // New / add / create
  Save as SaveIcon,                     // Save
  Edit3 as EditIcon,                    // Edit
  Trash2 as DeleteIcon,                 // Delete / remove
  X as DismissIcon,                     // Dismiss / close / remove-one
  Check as ConfirmIcon,                 // Confirm / complete
  ArrowRight as NextIcon,               // Next / proceed
  ArrowLeft as BackIcon,                // Back / previous
  Search as SearchIcon,                 // Search / scan
  ExternalLink as OpenInNewIcon,        // Open link in new context
  Info as InfoIcon,                     // Info / hint
  Loader2 as LoadingIcon,               // Loading spinner

  // Evidence kinds
  Link2 as LinkEvidenceIcon,            // External link evidence
  FileText as DocumentEvidenceIcon,     // Document / file evidence
  MessageSquare as NoteEvidenceIcon,    // Note evidence
  MessageSquare as ReflectionEvidenceIcon, // Reflection-as-evidence

  // Observation metadata
  Clock as DurationIcon,                // Duration (minutes)
  MapPin as SettingIcon,                // Setting (location)
  Users as ChildrenIcon,                // Children involved

  // Status / state
  CheckCircle2 as AchievedIcon,         // Achieved status
  CircleDashed as ProposedIcon,         // Proposed / draft status
  CircleDot as OnlineStatusIcon,        // Online/offline dot
} from "lucide-react";
